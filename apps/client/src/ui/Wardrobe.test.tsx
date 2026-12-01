/**
 * The P08 provador (server-side render, no browser): the full sheet has ten categories and ten cards in the
 * first one, the default is "Em uso", a free item says how to unlock, and paid previews are hidden until PEN-022
 * (`SHOW_PAID_PREVIEWS`).
 * The interactive equip/preview path is exercised in `scripts/verify-shop.mjs`.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { COSMETICS_V2, isPaid } from "@vila/shared/game/cosmetics-v2";
import { NATIVE_FULL_SKINS } from "@vila/shared/game/full-skins";

import { useAccount } from "../lib/account";
import { useSkins } from "../game/skins";
import { useVila } from "../game/store";
import { SHOW_PAID_PREVIEWS, Wardrobe } from "./Wardrobe";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const freeCount = COSMETICS_V2.filter((c) => !isPaid(c)).length;
const helmetFree = COSMETICS_V2.filter((c) => c.slot === "helmet" && !isPaid(c)).length;
const handLeftFree = COSMETICS_V2.filter((c) => c.slot === "handLeft" && !isPaid(c)).length;

describe("the wardrobe (P08)", () => {
  it("shows the ten categories, the free cards of the first category and the free inventory", () => {
    const html = renderToStaticMarkup(<Wardrobe />);
    const read = text(html);
    expect(html).toContain(`data-owned="10" data-free="${freeCount}"`);
    expect((html.match(/aria-pressed=/g) ?? []).length).toBe(10);
    expect((html.match(/data-item-id=/g) ?? []).length).toBe(helmetFree);
    for (const label of ["Capacete", "Blusa", "Calça", "Vestido", "Sapato", "Costas", "Rosto", "Mão esquerda", "Mão direita", "Especial"]) {
      expect(read).toContain(label);
    }
    expect(read).toContain(`No inventário: 10 de ${freeCount} visuais gratuitos.`);
    expect(read).toContain("Só o que eu tenho");
  });

  it("marks the default equipped and the locked free item with its requirement, and shows no paid item", () => {
    const html = renderToStaticMarkup(<Wardrobe />);
    const read = text(html);
    expect(html).toContain('data-item-id="helmet-santa" data-slot="helmet" data-sale="free" data-state="equipped"');
    expect(html).toContain('data-item-id="helmet-beanie" data-slot="helmet" data-sale="free" data-state="locked"');
    expect(SHOW_PAID_PREVIEWS).toBe(false);
    expect(html).not.toContain("helmet-crown");
    expect(html).not.toContain('data-sale="paid"');
    expect(read).toContain("Conclua: Encontre 2 presentes escondidos na praça");
    expect(read).not.toMatch(/R\$|\bpreço\b|\bmoedas?\b|\bpag(ar|amento|o)\b|\bcarrinho\b|\balug\w+\b|\bcompras?\b/i);
  });

  it("shows the equipped full skin in the portrait when no preview is chosen", () => {
    const vila = useVila.getInitialState();
    const previous = vila.fullSkinId;
    try {
      vila.fullSkinId = null;
      const portrait = /<svg class="avatar-portrait"[\s\S]*?<\/svg>/;
      const standard = renderToStaticMarkup(<Wardrobe />).match(portrait)?.[0] ?? "";
      vila.fullSkinId = "full_royal_elf";
      const html = renderToStaticMarkup(<Wardrobe />);
      expect(text(html)).toContain("Seu visual atual");
      expect(html).toContain('aria-label="Seu personagem"');
      expect(html.match(portrait)?.[0] ?? "").not.toBe(standard);
    } finally {
      vila.fullSkinId = previous;
    }
  });

  it("shows only the categories of a shop, and all of them for an unknown id", () => {
    const shop = renderToStaticMarkup(<Wardrobe shopId="shop-02" />);
    const read = text(shop);
    expect((shop.match(/aria-pressed=/g) ?? []).length).toBe(2);
    expect((shop.match(/data-item-id=/g) ?? []).length).toBe(handLeftFree);
    expect(read).toContain("Mão esquerda");
    expect(read).toContain("Mão direita");
    expect(read).not.toContain("Capacete");
    expect((renderToStaticMarkup(<Wardrobe shopId="nope" />).match(/aria-pressed=/g) ?? []).length).toBe(10);
  });
});

describe("the full-body skin shelf (IMPL-0040)", () => {
  it("shows the five premium cards with prices and keeps the ten-slot paid layers hidden", () => {
    // renderToStaticMarkup uses zustand's initial snapshot; mutate it for this SSR-only check.
    const account = useAccount.getInitialState();
    Object.assign(account, { enabled: true, skins: true, skinPurchases: true, user: null });
    const skins = useSkins.getInitialState();
    Object.assign(skins, {
      status: "ready",
      catalog: NATIVE_FULL_SKINS.map((skin) => ({
        id: skin.slug, slug: skin.slug, name: skin.name, description: "", priceCents: 2990, isPaid: true,
        tier: "mythic", vfxPreset: skin.vfx, assetHash: null, builtin: true,
      })),
      definitions: Object.fromEntries(NATIVE_FULL_SKINS.map((skin) => [`${skin.slug}:native`, skin])),
      owned: new Set(),
    });
    try {
      const html = renderToStaticMarkup(<Wardrobe />);
      const read = text(html);
      expect(html).toContain("data-skin-shop");
      expect(html.match(/data-item-id="full_/g) ?? []).toHaveLength(5);
      expect(read).toContain("Skins completas");
      expect(read).toContain("R$ 29,90");
      expect(read).toContain("Entre para comprar");
      expect(html).not.toContain("helmet-crown");
    } finally {
      Object.assign(account, { enabled: false, skins: false, skinPurchases: false, user: null });
      Object.assign(skins, { status: "off", catalog: [], owned: new Set() });
    }
  });
});
