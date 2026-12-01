/**
 * Preview of a full-body skin (IMPL-0038): a 2D canvas painted from `projectSkin`, with no three.js and no CSP
 * change. It auto-rotates unless the person prefers reduced motion; dragging turns yaw and pitch.
 */
import { useEffect, useRef, useState } from "react";

import type { FullSkinDefinition } from "@vila/shared/game/full-skins";

import { projectSkin } from "../lib/skin-preview";

const clampPitch = (value: number) => Math.max(-1.2, Math.min(1.2, value));

/** `prefers-reduced-motion`: when set, the model stays still until dragged. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function SkinPreview({ definition }: { definition: FullSkinDefinition | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [angles, setAngles] = useState({ yaw: 0.6, pitch: 0.28 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const paint = useRef<() => void>(() => {});
  const reduced = useReducedMotion();

  // A slow turn, throttled: the painter is cheap, but there is no reason to redraw at 120 Hz.
  useEffect(() => {
    if (!definition || reduced || dragging) return;
    let frame = 0;
    let last = 0;
    const step = (now: number) => {
      if (now - last >= 50) {
        last = now;
        setAngles((current) => ({ ...current, yaw: current.yaw + 0.018 }));
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [definition, reduced, dragging]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !definition) {
      paint.current = () => {};
      return;
    }
    const context = element.getContext("2d");
    if (!context) return;
    const draw = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      const pixels = { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
      if (element.width !== pixels.width || element.height !== pixels.height) {
        element.width = pixels.width;
        element.height = pixels.height;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const faces = projectSkin(definition, angles.yaw, angles.pitch);
      if (faces.length === 0) return;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const face of faces)
        for (const point of face.points) {
          minX = Math.min(minX, point.x);
          maxX = Math.max(maxX, point.x);
          minY = Math.min(minY, point.y);
          maxY = Math.max(maxY, point.y);
        }
      const scale = Math.min((width - 24) / Math.max(0.001, maxX - minX), (height - 24) / Math.max(0.001, maxY - minY));
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const x0 = width / 2 - centerX * scale;
      const y0 = height / 2 + centerY * scale;
      // Consecutive faces of the same colour share one path: the painter order is kept and the draw calls drop.
      for (let at = 0; at < faces.length; ) {
        const color = faces[at].color;
        context.beginPath();
        let end = at;
        for (; end < faces.length && faces[end].color === color; end++) {
          const [first, second, third, fourth] = faces[end].points;
          context.moveTo(x0 + first.x * scale, y0 - first.y * scale);
          context.lineTo(x0 + second.x * scale, y0 - second.y * scale);
          context.lineTo(x0 + third.x * scale, y0 - third.y * scale);
          context.lineTo(x0 + fourth.x * scale, y0 - fourth.y * scale);
          context.closePath();
        }
        context.fillStyle = color;
        context.strokeStyle = color;
        context.lineWidth = 0.6;
        context.fill();
        context.stroke();
        at = end;
      }
    };
    paint.current = draw;
    draw();
  }, [definition, angles]);

  // One listener for the whole life of the canvas: a viewport change re-fits the drawing, never a new observer per turn.
  useEffect(() => {
    const redraw = () => paint.current();
    window.addEventListener("resize", redraw);
    return () => window.removeEventListener("resize", redraw);
  }, []);

  if (!definition) {
    return (
      <div className="skin-preview" data-state="empty">
        <p className="muted">Selecione uma skin para ver a prévia.</p>
      </div>
    );
  }
  return (
    <div className="skin-preview" data-skin={definition.slug}>
      <canvas
        ref={canvas}
        className="skin-preview__canvas"
        role="img"
        aria-label={`Prévia da skin ${definition.name}, em ${definition.size} unidades por voxel`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, yaw: angles.yaw, pitch: angles.pitch };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          setAngles({
            yaw: start.yaw + (event.clientX - start.x) * 0.01,
            pitch: clampPitch(start.pitch + (event.clientY - start.y) * 0.008),
          });
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
      />
      <p className="skin-preview__hint">
        Arraste para girar.{" "}
        {reduced ? "O giro automático está desligado pela preferência de movimento reduzido." : "A prévia gira sozinha."}
      </p>
    </div>
  );
}
