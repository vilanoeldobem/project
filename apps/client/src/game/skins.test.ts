import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_LOOK } from "@vila/shared/game/cosmetics";
import { NATIVE_FULL_SKINS } from "@vila/shared/game/full-skins";

import { useSkins } from "./skins";
import { useVila } from "./store";

const summary = (slug: string, paid = true, assetHash: string | null = null) => ({
  id: slug, slug, name: slug, description: "", priceCents: paid ? 2990 : 0, isPaid: paid,
  tier: "mythic" as const, vfxPreset: "sparks" as const, assetHash, builtin: true,
});

beforeEach(() => {
  useSkins.setState({
    status: "ready",
    catalog: NATIVE_FULL_SKINS.map((s) => summary(s.slug, true)),
    definitions: Object.fromEntries(NATIVE_FULL_SKINS.map((s) => [`${s.slug}:native`, s])),
    owned: new Set(),
    entitlements: "ready",
  });
  useVila.setState({ fullSkinId: null, look: DEFAULT_LOOK });
});

describe("full-skin catalogue and entitlements", () => {
  it("resolves a native reference and its definition without the API", () => {
    expect(useSkins.getState().refOf("full_royal_elf")).toEqual({ slug: "full_royal_elf", hash: "native" });
    expect(useSkins.getState().definitionOf("full_royal_elf")?.type).toBe("full_character");
  });

  it("clears a paid selection that is not owned and keeps an owned one", () => {
    useVila.setState({ fullSkinId: "full_royal_elf" });
    useSkins.getState().sanitizeFullSkin("user-1");
    expect(useVila.getState().fullSkinId).toBeNull();
    useSkins.setState({ owned: new Set(["full_royal_elf"]) });
    useVila.setState({ fullSkinId: "full_royal_elf" });
    useSkins.getState().sanitizeFullSkin("user-1");
    expect(useVila.getState().fullSkinId).toBe("full_royal_elf");
  });

  it("keeps a free custom skin and resolves it by slug + hash", () => {
    const custom = { ...summary("xmas_free", false, "0123456789abcdef"), builtin: false };
    const definition = { ...NATIVE_FULL_SKINS[0]!, slug: "xmas_free", name: "Xmas Free" };
    useSkins.setState({ catalog: [custom], definitions: { "xmas_free:0123456789abcdef": definition }, owned: new Set() });
    useVila.setState({ fullSkinId: "xmas_free" });
    useSkins.getState().sanitizeFullSkin(null);
    expect(useVila.getState().fullSkinId).toBe("xmas_free");
    expect(useSkins.getState().refOf("xmas_free")).toEqual({ slug: "xmas_free", hash: "0123456789abcdef" });
    expect(useSkins.getState().definitionOf("xmas_free")).toEqual(definition);
  });

  it("drops a paid selection when a refresh fails, while a native skin and a free skin stay", async () => {
    const paid = { ...summary("paid_custom", true, "0123456789abcdef"), builtin: false };
    const free = { ...summary("free_custom", false, "0123456789abcdef"), builtin: false };
    useSkins.setState({
      catalog: [paid, free],
      owned: new Set(["paid_custom"]),
      entitlements: "ready",
    });
    const fetchMock = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      useVila.setState({ fullSkinId: "paid_custom" });
      await useSkins.getState().refreshEntitlements("user-1");
      expect(useVila.getState().fullSkinId).toBeNull();
      expect(useSkins.getState().entitlements).toBe("unknown");

      useVila.setState({ fullSkinId: "free_custom" });
      await useSkins.getState().refreshEntitlements("user-1");
      expect(useVila.getState().fullSkinId).toBe("free_custom");

      useVila.setState({ fullSkinId: "full_royal_elf" });
      await useSkins.getState().refreshEntitlements("user-1");
      expect(useVila.getState().fullSkinId).toBe("full_royal_elf");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("drops a paid custom selection when ownership is unverified, even with a stale owned set", () => {
    useSkins.setState({
      catalog: [{ ...summary("paid_custom", true, "0123456789abcdef"), builtin: false }],
      owned: new Set(["paid_custom"]),
      entitlements: "unknown",
    });
    useVila.setState({ fullSkinId: "paid_custom" });
    useSkins.getState().sanitizeFullSkin("user-1");
    expect(useVila.getState().fullSkinId).toBeNull();
  });

  it("drops a paid custom selection when the catalogue is in error", () => {
    useSkins.setState({
      status: "error",
      catalog: [{ ...summary("paid_custom", true, "0123456789abcdef"), builtin: false }],
      entitlements: "ready",
    });
    useVila.setState({ fullSkinId: "paid_custom" });
    useSkins.getState().sanitizeFullSkin("user-1");
    expect(useVila.getState().fullSkinId).toBeNull();
  });
});
