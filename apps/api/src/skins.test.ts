/**
 * Premium full-body skins end to end (IMPL-0040): public catalogue and asset, admin upload/CRUD on the real
 * migrations, the private R2 bucket, native refusals and the schema guard. No test reaches a provider.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FULL_SKIN_LIMITS, NATIVE_FULL_SKINS, countSkinFaces, type FullSkinDefinition, type SkinVoxel } from "@vila/shared/game/full-skins";

import { configuredVars, devVar } from "../test/config.mjs";
import { createD1, type TestD1 } from "../test/d1.mjs";
import { createR2, type TestR2 } from "../test/r2.mjs";
import { handleApi, type Env } from "./api";
import { sha256Hex } from "./crypto";

const ORIGIN = "https://play.example";
const ROYAL = "00000000-0000-4000-8000-000000000101";
let db: TestD1;
let r2: TestR2;
let env: Env;

const request = (method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string>; cookie?: string | null; origin?: string | null } = {}) => {
  const headers: Record<string, string> = { ...init.headers };
  if (init.origin !== null) headers.Origin = init.origin ?? ORIGIN;
  if (init.cookie !== null) headers.Cookie = `__Host-vila_session=${init.cookie ?? "admin"}`;
  return handleApi(new Request(`https://api.example${path}`, { method, headers, body: init.body }), env);
};

const call = async (method: string, path: string, body?: unknown, cookie: string | null = "admin", origin: string | null = ORIGIN) => {
  const response = await request(method, path, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    cookie,
    origin,
  });
  const raw = await response.text();
  return { status: response.status, body: raw ? JSON.parse(raw) : null, headers: response.headers };
};

const count = (table: string) => db.sql(`SELECT COUNT(*) AS n FROM ${table}`)[0].n as number;
const rowOf = (slug: string) => db.sql("SELECT * FROM skins WHERE slug = ?", slug)[0] as Record<string, unknown>;

async function seed() {
  for (const [id, role] of [
    ["admin", "admin"],
    ["player", "player"],
  ] as const) {
    await db.prepare("INSERT INTO users(id,name,nickname,nickname_key,city,email,role,verified_at) VALUES(?,?,?,?,?,?,?,?)")
      .bind(id, id, id, id, "Recife", `${id}@example.test`, role, "2026-01-01")
      .run();
    await db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await sha256Hex(id), id, "2099-01-01").run();
  }
}

/** A valid normalized definition, cloneable from a native kit, with the fields the upload overrides. */
const definitionJson = (slug: string, name: string, vfx = "none") => {
  const definition = JSON.parse(JSON.stringify(NATIVE_FULL_SKINS[0])) as Record<string, unknown>;
  definition.slug = slug;
  definition.name = name;
  definition.vfx = vfx;
  return JSON.stringify(definition);
};

/** Six sparse parts and three dense attachments: under the voxel/surface budget, over the greedy face budget. */
const overBudgetDefinition = (slug: string, name: string): FullSkinDefinition => {
  const voxel = (x: number, y: number, z: number): SkinVoxel => [x, y, z, "#112233"];
  const lone = (x: number, y: number) => [voxel(x, y, 0)];
  return {
    version: 1,
    type: "full_character",
    slug,
    name,
    size: 0.1,
    parts: { head: lone(0, 10), torso: lone(0, 5), legL: lone(-1, 0), legR: lone(1, 0), armL: lone(-3, 6), armR: lone(3, 6) },
    attachments: [0, 1, 2].map((a) => ({
      id: `orb_${a}`,
      voxels: Array.from({ length: 100 }, (_, i) => voxel((i % 10) * 2, 20 + a * 5 + Math.floor(i / 10) * 2, 0)),
      size: 0.1,
      pivot: [0, 0, 0] as [number, number, number],
      parent: "torso" as const,
      animation: "float" as const,
      phase: 0,
    })),
    rig: { headY: 10, hipY: 4, shoulderY: 7, legLX: -1, legRX: 1, armLX: -3, armRX: 3 },
    emissive: [],
    glow: [],
    vfx: "none",
  };
};

const metadata = (slug: string, name: string, extra: Record<string, string> = {}) => ({
  slug,
  name,
  description: "Skin de teste.",
  priceCents: "2990",
  isPaid: "true",
  vfxPreset: "snow",
  ...extra,
});

async function upload(file: Blob, filename: string, fields: Record<string, string>, cookie = "admin", origin: string | null = ORIGIN) {
  const form = new FormData();
  form.set("file", new File([file], filename, { type: "application/octet-stream" }));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const response = await request("POST", "/admin/skins", { body: form, cookie, origin });
  const raw = await response.text();
  return { status: response.status, body: raw ? JSON.parse(raw) : null, headers: response.headers };
}

const uploadJson = (slug: string, name: string, extra: Record<string, string> = {}, cookie = "admin") =>
  upload(new Blob([definitionJson(slug, name)], { type: "application/json" }), `${slug}.json`, metadata(slug, name, extra), cookie);

const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
const chunk = (id: string, content: number[], children: number[] = []) => [
  ...id.split("").map((c) => c.charCodeAt(0)), ...u32(content.length), ...u32(children.length), ...content, ...children,
];
const header = [86, 79, 88, 32, ...u32(150)];
/** A minimal humanoid .vox: six non-empty parts for autoRigVox. */
const humanoidVox = () => {
  const voxels: Array<[number, number, number, number]> = [];
  for (let x = 3; x <= 5; x++) for (let y = 8; y <= 11; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
  for (let x = 3; x <= 5; x++) for (let y = 4; y <= 7; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
  for (const x0 of [2, 5]) for (let x = x0; x <= x0 + 1; x++) for (let y = 1; y <= 3; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
  for (const x0 of [0, 7]) for (let x = x0; x <= x0 + 1; x++) for (let y = 4; y <= 7; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
  const xyzi = [...u32(voxels.length), ...voxels.flat()];
  const children = [...chunk("SIZE", [...u32(9), ...u32(12), ...u32(4)]), ...chunk("XYZI", xyzi)];
  return new Uint8Array([...header, ...chunk("MAIN", [], children)]);
};

beforeEach(async () => {
  db = createD1();
  r2 = createR2();
  env = {
    DB: db,
    FILES: r2,
    ENVIRONMENT: "test",
    ALLOWED_ORIGINS: ORIGIN,
    ACCOUNT_ORIGINS: ORIGIN,
    ACCOUNTS_ENABLED: "true",
    SKINS_ENABLED: "true",
    SKIN_PURCHASES_ENABLED: "true",
  };
  await seed();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("public catalogue and flags", () => {
  it("is dark while the flag is off", async () => {
    env.SKINS_ENABLED = "false";
    expect(await call("GET", "/skins", undefined, null)).toMatchObject({ status: 404, body: { error: "skins_disabled" } });
    expect((await call("GET", "/admin/skins")).status).toBe(404);
  });

  it("lists only active skins, at 2990 cents, without asset keys", async () => {
    const listed = await call("GET", "/skins", undefined, null);
    expect(listed.status).toBe(200);
    expect(listed.body.skins).toHaveLength(5);
    expect(listed.body.skins.every((skin: { priceCents: number; builtin: boolean; isPaid: boolean }) => skin.priceCents === 2990 && skin.builtin && skin.isPaid)).toBe(true);
    const text = JSON.stringify(listed.body);
    expect(text).not.toContain("asset_key");
    expect(text).not.toContain("assetKey");

    expect((await call("PATCH", `/admin/skins/${ROYAL}`, { isActive: false })).status).toBe(200);
    expect((await call("GET", "/skins", undefined, null)).body.skins).toHaveLength(4);
  });

  it("requires an allowed page origin and an admin for every admin route", async () => {
    expect((await call("GET", "/admin/skins", undefined, "player")).status).toBe(403);
    expect((await call("GET", "/admin/skins", undefined, "admin", "https://evil.example")).status).toBe(403);
    expect((await uploadJson("ninja_skin", "Ninja", {}, "player")).status).toBe(403);
  });

  it("answers 503 schema_outdated on a database without migration 0017", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    db = createD1({ upTo: 16 });
    env.DB = db;
    const response = await call("GET", "/skins", undefined, null);
    expect([response.status, response.body]).toEqual([503, { error: "schema_outdated" }]);
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("admin uploads", () => {
  it("creates a custom JSON skin inactive, stores normalized bytes in R2 and audits it", async () => {
    const created = await uploadJson("test_json_skin", "Skin de Teste", { vfxPreset: "frost" });
    expect(created.status).toBe(201);
    expect(created.body.skin).toMatchObject({ slug: "test_json_skin", name: "Skin de Teste", isActive: false, builtin: false, priceCents: 2990, vfxPreset: "frost", purchases: 0, entitlements: 0 });
    expect(created.body.skin.assetHash).toMatch(/^[a-f0-9]{16}$/);
    expect(created.body.definition).toMatchObject({ slug: "test_json_skin", name: "Skin de Teste", vfx: "frost" });

    const row = rowOf("test_json_skin");
    expect(row.asset_key).toBe(`skins/${created.body.skin.id}/${created.body.skin.assetHash}.json`);
    expect(created.body.skin.assetKey).toBe(row.asset_key);
    const stored = JSON.parse(new TextDecoder().decode(r2.bytes(row.asset_key as string)));
    expect(stored).toEqual(created.body.definition);
    const audit = db.sql("SELECT actor, action, subject, detail FROM audit_events WHERE action = 'skin.create'")[0];
    expect(audit).toMatchObject({ actor: "admin", action: "skin.create", subject: `skin:${created.body.skin.id}` });
    expect(audit.detail).not.toContain("voxels");

    // Always inactive on create: it only appears in the catalogue after a PATCH.
    expect((await call("GET", "/skins", undefined, null)).body.skins.map((skin: { slug: string }) => skin.slug)).not.toContain("test_json_skin");
    expect((await call("PATCH", `/admin/skins/${created.body.skin.id}`, { isActive: true })).status).toBe(200);
    expect((await call("GET", "/skins", undefined, null)).body.skins.map((skin: { slug: string }) => skin.slug)).toContain("test_json_skin");
  });

  it("auto-rigs a .vox upload and applies the submitted name, slug and VFX", async () => {
    const created = await upload(new Blob([humanoidVox()]), "character.vox", metadata("test_vox_skin", "Skin Vox", { vfxPreset: "gold_sparks" }));
    expect(created.status).toBe(201);
    expect(created.body.definition).toMatchObject({ slug: "test_vox_skin", name: "Skin Vox", vfx: "gold_sparks", type: "full_character" });
    for (const part of ["head", "torso", "legL", "legR", "armL", "armR"]) expect(created.body.definition.parts[part].length).toBeGreaterThan(0);
    expect(r2.keys()).toHaveLength(1);
  });

  it("counts the five native kits inside the client's greedy face budget", () => {
    const counts = NATIVE_FULL_SKINS.map((skin) => [skin.slug, countSkinFaces(skin)] as const);
    for (const [slug, faces] of counts) expect(faces, slug).toBeLessThanOrEqual(FULL_SKIN_LIMITS.faces);
    expect(counts).toEqual([
      ["full_royal_elf", 449],
      ["full_imperial_nutcracker", 427],
      ["full_frost_guardian", 486],
      ["full_arcane_snowman", 436],
      ["full_celestial_reindeer", 493],
    ]);
  });

  it("rejects an upload and a stored preview over the client's greedy face budget", async () => {
    const definition = overBudgetDefinition("too_many_faces", "Muitas Faces");
    expect(countSkinFaces(definition)).toBeGreaterThan(FULL_SKIN_LIMITS.faces);
    const rejected = await upload(new Blob([JSON.stringify(definition)]), "too_many_faces.json", metadata("too_many_faces", "Muitas Faces"));
    expect([rejected.status, rejected.body.error]).toEqual([400, "invalid_skin"]);
    expect(rejected.body.fields.file).toBeTruthy();
    expect(count("skins")).toBe(5);
    expect(r2.keys()).toHaveLength(0);

    // An asset stored before this guard must not preview as if it fit the client budget.
    const id = crypto.randomUUID();
    const key = `skins/${id}/0000000000000000.json`;
    await r2.put(key, new TextEncoder().encode(JSON.stringify(definition)));
    await db
      .prepare("INSERT INTO skins (id, slug, name, price_cents, is_paid, is_active, vfx_preset, asset_key, asset_hash) VALUES (?,?,?,2990,1,1,'none',?,?)")
      .bind(id, "too_many_faces", "Muitas Faces", key, "0000000000000000")
      .run();
    const preview = await call("GET", `/admin/skins/${id}/preview`);
    expect([preview.status, preview.body.error]).toEqual([404, "skin_asset_unavailable"]);
  });

  it("refuses a duplicate slug, a missing file and a wrong extension", async () => {
    expect((await uploadJson("test_json_skin", "Skin de Teste")).status).toBe(201);
    const duplicate = await uploadJson("test_json_skin", "Outra Skin");
    expect([duplicate.status, duplicate.body.error]).toEqual([409, "skin_exists"]);
    expect(count("skins")).toBe(6);

    const form = new FormData();
    form.set("slug", "no_file_skin");
    form.set("name", "Sem arquivo");
    const missing = await request("POST", "/admin/skins", { body: form });
    expect([missing.status, (await missing.json()) as unknown]).toEqual([400, { error: "skin_file_required" }]);

    const wrong = await upload(new Blob(["not a skin"]), "skin.txt", metadata("wrong_type_skin", "Tipo errado"));
    expect([wrong.status, wrong.body.error]).toEqual([415, "skin_file_type"]);

    const badSlug = await upload(new Blob([definitionJson("bad_slug", "Skin")]), "skin.json", metadata("Bad Slug", "Skin"));
    expect([badSlug.status, badSlug.body.error]).toEqual([400, "invalid_slug"]);
    const huge = await upload(new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]), "huge.json", metadata("huge_skin", "Huge"));
    expect([huge.status, huge.body.error]).toEqual([413, "skin_file_too_large"]);
  });

  it("previews native and custom rows", async () => {
    const native = await call("GET", `/admin/skins/${ROYAL}/preview`);
    expect(native.status).toBe(200);
    expect(native.body.definition.slug).toBe("full_royal_elf");
    const custom = await uploadJson("preview_skin", "Preview");
    const preview = await call("GET", `/admin/skins/${custom.body.skin.id}/preview`);
    expect(preview.body).toMatchObject({ skin: { slug: "preview_skin" }, definition: { slug: "preview_skin" } });
  });

  it("validates the PATCH metadata before touching D1", async () => {
    const bad = await call("PATCH", `/admin/skins/${ROYAL}`, { priceCents: 100, isPaid: true });
    expect(bad.status).toBe(400);
    expect(bad.body.fields.priceCents).toContain("R$ 2,00");
    expect(rowOf("full_royal_elf").price_cents).toBe(2990);
    const badVfx = await call("PATCH", `/admin/skins/${ROYAL}`, { vfxPreset: "lava" });
    expect([badVfx.status, badVfx.body.fields.vfxPreset]).toEqual([400, expect.stringContaining("efeito")]);
    const updated = await call("PATCH", `/admin/skins/${ROYAL}`, { name: "Elfo Renomeado", priceCents: 3990 });
    expect(updated.body.skin).toMatchObject({ name: "Elfo Renomeado", priceCents: 3990 });
    expect(db.sql("SELECT action FROM audit_events WHERE action = 'skin.update'")).toHaveLength(1);
  });

  it("refuses to delete a native skin", async () => {
    const refused = await call("DELETE", `/admin/skins/${ROYAL}`);
    expect([refused.status, refused.body.error]).toEqual([409, "skin_builtin"]);
    expect(count("skins")).toBe(5);
  });

  it("deletes a custom skin and its R2 object, but not one with purchases or entitlements", async () => {
    const created = await uploadJson("delete_me", "Delete Me");
    const id = created.body.skin.id as string;
    const key = created.body.skin.assetKey as string;
    expect((await call("DELETE", `/admin/skins/${id}`)).status).toBe(204);
    expect(db.sql("SELECT 1 AS x FROM skins WHERE id = ?", id)).toEqual([]);
    expect(r2.bytes(key)).toBeUndefined();
    expect(db.sql("SELECT action FROM audit_events WHERE action = 'skin.delete'")).toHaveLength(1);

    const kept = await uploadJson("keep_me", "Keep Me");
    db.sql("INSERT INTO user_skin_entitlements (user_id, skin_id, source) VALUES ('player', ?, 'admin')", kept.body.skin.id);
    const refused = await call("DELETE", `/admin/skins/${kept.body.skin.id}`);
    expect([refused.status, refused.body.error]).toEqual([409, "skin_has_purchases"]);
    expect(count("skins")).toBe(6);
  });

  it("keeps the R2 asset readable when the guarded row delete does not apply", async () => {
    const created = await uploadJson("guard_me", "Guard Me");
    const id = created.body.skin.id as string;
    const key = created.body.skin.assetKey as string;
    vi.spyOn(db, "batch").mockResolvedValueOnce([
      { meta: { changes: 0 } },
      { meta: { changes: 0 } },
      { meta: { changes: 0 } },
    ] as never);
    const refused = await call("DELETE", `/admin/skins/${id}`);
    expect([refused.status, refused.body.error]).toEqual([404, "skin_not_found"]);
    expect(db.sql("SELECT 1 AS x FROM skins WHERE id = ?", id)).toHaveLength(1);
    expect(r2.bytes(key)).toBeDefined();
  });
});

describe("catalogue asset and shipping state", () => {
  it("serves the custom asset with an immutable cache only for the current hash", async () => {
    const created = await uploadJson("asset_skin", "Asset Skin");
    expect((await call("PATCH", `/admin/skins/${created.body.skin.id}`, { isActive: true })).status).toBe(200);
    const hash = created.body.skin.assetHash as string;

    const cached = await request("GET", `/skins/asset_skin/asset?v=${hash}`, { cookie: null });
    expect(cached.status).toBe(200);
    expect(cached.headers.get("Content-Type")).toBe("application/json");
    expect(cached.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(await cached.json()).toMatchObject({ slug: "asset_skin", name: "Asset Skin" });

    const uncached = await request("GET", "/skins/asset_skin/asset?v=0000000000000000", { cookie: null });
    expect(uncached.headers.get("Cache-Control")).toBe("no-store");
    expect((await request("GET", "/skins/full_royal_elf/asset", { cookie: null })).status).toBe(404);

    expect((await call("PATCH", `/admin/skins/${created.body.skin.id}`, { isActive: false })).status).toBe(200);
    expect((await request("GET", `/skins/asset_skin/asset?v=${hash}`, { cookie: null })).status).toBe(404);
  });

  it("keeps both flags on in production, staging and the dev script", () => {
    expect(configuredVars("SKINS_ENABLED")).toEqual(["true", "true"]);
    expect(configuredVars("SKIN_PURCHASES_ENABLED")).toEqual(["true", "true"]);
    expect(devVar("SKINS_ENABLED")).toBe("true");
    expect(devVar("SKIN_PURCHASES_ENABLED")).toBe("true");
  });
});
