/**
 * The P08 provador and inventory: ten categories, a live portrait, the free items the visitor owns and the paid
 * full-body skin shelf with its real Pix checkout (IMPL-0040). The ten-slot paid layers remain hidden: they are
 * never equipped and "Ver compra" still says the purchase is unavailable (D21/PEN-022). No price, no currency
 * and no timer for those layers; the only price is the one on the full-body shelf.
 */
import { useEffect, useState } from "react";

import { formatBrl } from "@vila/shared/donations/contract";
import {
  DEFAULT_LOOK,
  isPaid,
  SLOT_LABELS,
  SLOTS,
  type Cosmetic,
  type Slot,
} from "@vila/shared/game/cosmetics";
import {
  COSMETICS_V2,
  isUnlockedIn,
  requirementIn,
  unlockedIdsIn,
  wearIn,
} from "@vila/shared/game/cosmetics-v2";
import { STORY_CATALOG } from "@vila/shared/game/quests-v2/catalog";
import { useAccount } from "../lib/account";
import type { SkinSummary } from "../lib/api";
import { useSkins } from "../game/skins";
import { useVila } from "../game/store";
import { SkinPurchase } from "./SkinPurchase";
import { shopSlots } from "../game/wardrobe";
import { AvatarPortrait } from "./AvatarPortrait";
import { SheetSection } from "./sheet";

const ICONS: Record<Slot, string> = {
  helmet: "🎅",
  blouse: "👕",
  pants: "👖",
  dress: "👗",
  shoes: "👢",
  back: "🎒",
  face: "🥸",
  handLeft: "🤚",
  handRight: "✋",
  special: "✨",
};

/**
 * The ten-slot paid previews stay hidden: what may be shown about those layers to an audience that likely includes
 * minors is PEN-022, still open (D21/PEN-022). The full-body skin shelf sells separately (IMPL-0040); the catalogue
 * keeps the paid layer entries, and turning this on shows their cards, "Ver compra" and the unavailable note.
 */
export const SHOW_PAID_PREVIEWS = false;

const stateOf = (c: Cosmetic, on: boolean, owned: boolean): "equipped" | "paid" | "owned" | "locked" =>
  on ? "equipped" : isPaid(c) ? "paid" : owned ? "owned" : "locked";

export function Wardrobe({ shopId }: { shopId?: string }) {
  const slots = shopId ? shopSlots(shopId) : SLOTS;
  const [slot, setSlot] = useState<Slot>(slots[0]);
  const [preview, setPreview] = useState<string | null>(null);
  const [fullPreview, setFullPreview] = useState<string | null>(null);
  const [buying, setBuying] = useState<SkinSummary | null>(null);
  const [paidNote, setPaidNote] = useState(false);
  const [onlyOwned, setOnlyOwned] = useState(false);
  const look = useVila((s) => s.look);
  const progress = useVila((s) => s.progress);
  const appearance = useVila((s) => s.appearance);
  const fullSkinId = useVila((s) => s.fullSkinId);
  const setFullSkin = useVila((s) => s.setFullSkin);
  const requireLocalAccount = useVila((s) => s.requireLocalAccount);
  const setLook = useVila((s) => s.setLook);
  const accounts = useAccount((s) => s.enabled);
  const skinsOn = useAccount((s) => s.skins);
  const skinPurchases = useAccount((s) => s.skinPurchases);
  const user = useAccount((s) => s.user);
  const catalog = useSkins((s) => s.catalog);
  const definitions = useSkins((s) => s.definitions);
  const ownedSkins = useSkins((s) => s.owned);
  const fullShelf = !shopId && accounts && skinsOn && skinPurchases;
  const portraitSlug = fullPreview ?? fullSkinId;
  const previewSkin = useSkins((s) => (portraitSlug ? s.definitionOf(portraitSlug) : null));
  const previewSkinName = fullPreview ? catalog.find((s) => s.slug === fullPreview)?.name ?? "Skin" : "";
  const premiseSkin = fullPreview ? catalog.find((s) => s.slug === fullPreview) ?? null : null;
  const owned = unlockedIdsIn(COSMETICS_V2, progress);
  const freeCount = COSMETICS_V2.filter((c) => !isPaid(c)).length;
  const ownedCount = COSMETICS_V2.filter((c) => !isPaid(c) && isUnlockedIn(COSMETICS_V2, c, progress)).length;
  const items = COSMETICS_V2.filter((c) => c.slot === slot && (SHOW_PAID_PREVIEWS || !isPaid(c)) && (!onlyOwned || owned.has(c.id)));
  const previewItem = !fullPreview && preview ? COSMETICS_V2.find((c) => c.id === preview) ?? null : null;
  const previewLook = previewItem ? wearIn(COSMETICS_V2, look, previewItem.id) : look;

  useEffect(() => {
    if (!fullShelf) return;
    for (const skin of catalog) if (skin.assetHash) void useSkins.getState().loadDefinition(skin.slug, skin.assetHash);
  }, [fullShelf, catalog]);

  return (
    <div className="wardrobe" data-owned={ownedCount} data-free={freeCount} data-preview={preview ?? ""}>
      <div className="wardrobe__preview">
        <SheetSection n={2} icon="🧍" title="Avatar (prévia)">
          <div className="wardrobe__portrait">
            <AvatarPortrait
              look={previewLook}
              appearance={appearance}
              fullSkin={previewSkin}
              size={12}
              label={fullPreview ? `Prévia de ${previewSkinName}` : previewItem ? `Prévia de ${previewItem.name}` : "Seu personagem"}
            />
          </div>
          <p className="wardrobe__caption">{fullPreview ? `Prévia: ${previewSkinName}` : previewItem ? `Prévia: ${previewItem.name}` : "Seu visual atual"}</p>
          {(previewItem || fullPreview) && (
            <div className="actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPreview(null);
                  setFullPreview(null);
                }}
              >
                Voltar ao meu visual
              </button>
            </div>
          )}
          {previewItem && !owned.has(previewItem.id) && (
            <p className="note">Prévia: o item não está no seu inventário; nada é equipado.</p>
          )}
          {premiseSkin && !(premiseSkin.isPaid ? ownedSkins.has(premiseSkin.slug) : true) && (
            <p className="note">Prévia: a skin não está no seu inventário; nada é equipado.</p>
          )}
          {previewLook.dress !== DEFAULT_LOOK.dress && (
            <p className="note">Vestido não combina com blusa e calça: uma peça sai quando a outra entra.</p>
          )}
        </SheetSection>
      </div>

      <div className="wardrobe__body">
        {fullShelf && (
          <section className="skin-shop" data-skin-shop data-skins={catalog.length}>
            <h3>Skins completas</h3>
            <p className="note">
              Substituem o personagem inteiro. Pagamento pela AbacatePay; a skin é liberada só depois da confirmação.
            </p>
            <ul className="item-grid">
              {catalog.map((skin) => {
                const on = fullSkinId === skin.slug;
                const paid = skin.isPaid;
                const owned = !paid || ownedSkins.has(skin.slug);
                const definition = definitions[`${skin.slug}:${skin.assetHash ?? "native"}`] ?? null;
                const state = on ? "equipped" : owned ? "owned" : "paid";
                return (
                  <li key={skin.slug} className="item-card" data-item-id={skin.slug} data-sale={paid ? "paid" : "free"} data-state={state}>
                    <button
                      type="button"
                      className="item-card__thumb"
                      aria-label={`Provar ${skin.name}`}
                      onClick={() => {
                        setFullPreview(skin.slug);
                        setPreview(null);
                        setBuying(null);
                      }}
                    >
                      <AvatarPortrait look={look} appearance={appearance} fullSkin={definition} size={5.5} label={skin.name} />
                      <span>{skin.name}</span>
                      <span className={`item-card__chip${paid ? " item-card__chip--paid" : ""}`}>{paid ? formatBrl(skin.priceCents) : "Grátis"}</span>
                    </button>
                    <p className="item-card__state">{on ? "Em uso" : owned ? "Já é sua" : "Exclusiva"}</p>
                    <button
                      type="button"
                      className={owned && !on ? "btn btn--primary" : "btn"}
                      disabled={on}
                      onClick={(e) => {
                        if (on) return;
                        if (owned) {
                          if (paid && !requireLocalAccount("skin")) return;
                          const thumb = e.currentTarget.closest("li")?.querySelector<HTMLButtonElement>(".item-card__thumb");
                          setFullSkin(skin.slug);
                          setFullPreview(null);
                          requestAnimationFrame(() => thumb?.focus());
                          return;
                        }
                        if (!user) {
                          requireLocalAccount("skin");
                          return;
                        }
                        setBuying(skin);
                        setFullPreview(skin.slug);
                      }}
                    >
                      {on ? "Em uso" : owned ? "Equipar" : user ? "Comprar" : "Entre para comprar"}
                    </button>
                  </li>
                );
              })}
            </ul>
            {catalog.length === 0 && <p className="note">Nenhuma skin ativa.</p>}
            {buying && <SkinPurchase key={buying.slug} skin={buying} onClose={() => setBuying(null)} />}
          </section>
        )}

        <SheetSection n={1} icon="🗂️" title="Selecionar categoria">
          <div className="category-tabs">
            {slots.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={slot === s}
                data-slot={s}
                onClick={() => {
                  setSlot(s);
                  setPreview(null);
                  setPaidNote(false);
                }}
              >
                <span aria-hidden="true">{ICONS[s]}</span>
                <span>{SLOT_LABELS[s]}</span>
              </button>
            ))}
          </div>
        </SheetSection>

        <div className="wardrobe__inventory">
          <p className="note" data-owned-count={`${ownedCount} de ${freeCount}`}>
            No inventário: {ownedCount} de {freeCount} visuais gratuitos.
          </p>
          <label className="env-check">
            <input type="checkbox" checked={onlyOwned} onChange={(e) => setOnlyOwned(e.target.checked)} />
            Só o que eu tenho
          </label>
        </div>

        <SheetSection n={3} icon="👕" title={`Itens da categoria: ${SLOT_LABELS[slot]}`}>
          <ul className="item-grid">
            {items.map((c) => {
              const on = look[c.slot] === c.id;
              const open = owned.has(c.id);
              const paid = isPaid(c);
              return (
                <li
                  key={c.id}
                  className="item-card"
                  data-item-id={c.id}
                  data-slot={c.slot}
                  data-sale={paid ? "paid" : "free"}
                  data-state={stateOf(c, on, open)}
                >
                  <button type="button" className="item-card__thumb" aria-label={`Provar ${c.name}, ${paid ? "pago" : "grátis"}`} onClick={() => { setPreview(c.id); setPaidNote(false); }}>
                    <AvatarPortrait look={wearIn(COSMETICS_V2, look, c.id)} appearance={appearance} size={5.5} label={c.name} />
                    <span>{c.name}</span>
                    <span className={`item-card__chip${paid ? " item-card__chip--paid" : ""}`}>{paid ? "Pago" : "Grátis"}</span>
                  </button>
                  <p className="item-card__state">{on ? "Em uso" : open ? "Já disponível" : paid ? "" : requirementIn(STORY_CATALOG, c)}</p>
                  <button
                    type="button"
                    className={open && !on && !paid ? "btn btn--primary" : "btn"}
                    disabled={!paid && (!open || on)}
                    onClick={(e) => {
                      if (paid) {
                        setPaidNote(true);
                        return;
                      }
                      if (!open || on) return;
                      // Keep this button mounted through the equip: it becomes "Em uso" and focus moves to the preview.
                      const thumb = e.currentTarget.closest("li")?.querySelector<HTMLButtonElement>(".item-card__thumb");
                      const current = useVila.getState();
                      if (!current.requireLocalAccount("wardrobe")) return;
                      if (!isUnlockedIn(COSMETICS_V2, c, current.progress)) return;
                      setLook(wearIn(COSMETICS_V2, current.look, c.id));
                      requestAnimationFrame(() => thumb?.focus());
                      setPreview(null);
                      setPaidNote(false);
                    }}
                  >
                    {paid ? "Ver compra" : on ? "Em uso" : "Equipar"}
                  </button>
                </li>
              );
            })}
          </ul>
          {items.length === 0 && <p className="note">Você ainda não tem itens nesta categoria.</p>}
          {paidNote && (
            <p className="note" role="status" data-paid-note>
              A compra de visuais não está disponível.
            </p>
          )}
          {SHOW_PAID_PREVIEWS && <p className="note">Visuais pagos são compras de aparência. Doações são separadas.</p>}
        </SheetSection>
      </div>
    </div>
  );
}
