/**
 * Real Pix checkout for one full-body skin (IMPL-0040). The provider confirms the payment; nothing here marks a
 * skin as owned. A sandbox charge may be simulated only with the API's `devMode` (never in production).
 */
import { useEffect, useRef, useState } from "react";

import { ApiError, errorText } from "@vila/shared/accounts/errors";
import { formatBrl } from "@vila/shared/donations/contract";

import { useAccount } from "../lib/account";
import { createSkinPurchase, fetchSkinPurchase, simulateSkinPurchase, type SkinPurchase as Purchase, type SkinSummary } from "../lib/api";
import { useSkins } from "../game/skins";
import { useVila } from "../game/store";

const STATUS: Record<string, string> = {
  creating: "Gerando o Pix…",
  pending: "Aguardando o pagamento",
  unknown: "Pagamento em análise",
  failed: "Não foi possível gerar o Pix",
  paid: "Pagamento confirmado",
  refunded: "Pagamento estornado",
  under_dispute: "Pagamento em disputa",
  expired: "Código expirado",
  cancelled: "Cobrança cancelada",
};

const LIVE: Record<string, true> = { creating: true, pending: true };
const DEAD: Record<string, true> = { expired: true, cancelled: true, failed: true };

export function SkinPurchase({ skin, onClose }: { skin: SkinSummary; onClose: () => void }) {
  const user = useAccount((s) => s.user);
  const owned = useSkins((s) => s.owned);
  const refreshEntitlements = useSkins((s) => s.refreshEntitlements);
  const setFullSkin = useVila((s) => s.setFullSkin);
  const notify = useVila((s) => s.notify);
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const paid = useRef(false);
  const purchaseUser = useRef<string | null>(null);
  const mounted = useRef(true);
  const pending = purchase?.status === "pending";
  const creating = purchase?.status === "creating";
  const dead = Boolean(purchase && DEAD[purchase.status]);

  // The panel opens below the shelf; on a phone, bring it into view after "Comprar".
  useEffect(() => {
    const panelEl = panel.current;
    if (!panelEl || !window.matchMedia?.("(max-width: 759px)").matches) return;
    panelEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    panelEl.focus({ preventScroll: true });
  }, []);

  // One checkout belongs to one account: a sign-out or switch clears everything and stops the old poll.
  useEffect(() => {
    purchaseUser.current = null;
    paid.current = false;
    setPurchase(null);
    setError("");
    setCopied(false);
  }, [user?.id]);

  useEffect(() => {
    if (!purchase || !LIVE[purchase.status] || purchaseUser.current !== user?.id) return;
    const accountId = user?.id;
    let live = true;
    const timer = setInterval(() => {
      void fetchSkinPurchase(purchase.id, true).then((answer) => {
        if (live && answer && accountId && useAccount.getState().user?.id === accountId) setPurchase(answer.purchase);
      });
    }, 3000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [purchase, user?.id]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!purchase || purchase.status !== "paid" || paid.current || !user || purchaseUser.current !== user.id) return;
    paid.current = true;
    const accountId = user.id;
    const slug = skin.slug;
    const name = skin.name;
    void (async () => {
      try {
        await refreshEntitlements(accountId);
      } catch {
        if (!mounted.current || purchaseUser.current !== accountId || useAccount.getState().user?.id !== accountId) return;
        paid.current = false;
        setError("Não foi possível confirmar a skin na sua conta agora. Tente de novo em instantes.");
        return;
      }
      if (!mounted.current || purchaseUser.current !== accountId || useAccount.getState().user?.id !== accountId) return;
      if (!useSkins.getState().owned.has(slug)) {
        paid.current = false;
        setError("O pagamento consta como confirmado, mas a skin ainda não está liberada na sua conta. Tente de novo em instantes.");
        return;
      }
      setFullSkin(slug);
      notify(`${name} liberada. Bom passeio!`);
    })();
  }, [purchase, refreshEntitlements, setFullSkin, skin.slug, skin.name, user, notify]);

  const create = async () => {
    if (!user || busy) return;
    const accountId = user.id;
    setBusy(true);
    setError("");
    setCopied(false);
    paid.current = false;
    try {
      const answer = await createSkinPurchase(skin.slug, { accountId, idempotencyKey: crypto.randomUUID() });
      if (useAccount.getState().user?.id !== accountId) return;
      purchaseUser.current = accountId;
      setPurchase(answer.purchase);
    } catch (e) {
      setError(e instanceof ApiError ? errorText(e) : "Não foi possível gerar o Pix.");
    } finally {
      setBusy(false);
    }
  };

  const simulate = async () => {
    if (!purchase || busy || !user || purchase.status !== "pending") return;
    setBusy(true);
    setError("");
    try {
      const answer = await simulateSkinPurchase(purchase.id);
      if (useAccount.getState().user?.id !== user.id) return;
      setPurchase(answer.purchase);
    } catch (e) {
      setError(e instanceof ApiError ? errorText(e) : "Não foi possível simular o pagamento.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!purchase || busy || !user) return;
    setBusy(true);
    setError("");
    try {
      const answer = await fetchSkinPurchase(purchase.id, true);
      if (useAccount.getState().user?.id !== user.id) return;
      if (!answer) {
        setError("Não foi possível verificar agora. Tente de novo em instantes.");
        return;
      }
      setPurchase(answer.purchase);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!purchase?.brCode) return;
    try {
      await navigator.clipboard.writeText(purchase.brCode);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Não foi possível copiar automaticamente. Selecione o código abaixo.");
    }
  };

  return (
    <section ref={panel} tabIndex={-1} className="skin-purchase" data-skin-purchase={skin.slug} aria-live="polite">
      <h3>{skin.name}</h3>
      <p className="lead">Valor: {formatBrl(skin.priceCents)} · pagamento pela AbacatePay.</p>
      <p className="note">A skin é liberada só depois que a AbacatePay confirmar o pagamento. Doações são separadas.</p>
      {!user && <p className="note">Entre na sua conta para comprar esta skin.</p>}
      {!purchase && user && (
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void create()}>
            {busy ? "Gerando…" : "Gerar Pix"}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
        </div>
      )}
      {purchase && (
        <>
          <p className="status" data-purchase-status={purchase.status}>
            {STATUS[purchase.status] ?? purchase.status}
          </p>
          {creating && <p className="note">Aguardando a cobrança do provedor. O QR Code aparece aqui quando estiver pronto.</p>}
          {pending && purchase.brCodeBase64 && <img className="skin-purchase__qr" src={purchase.brCodeBase64} alt="QR Code Pix da skin" />}
          {pending && purchase.brCode && (
            <>
              <code style={{ display: "block", overflowWrap: "anywhere" }}>{purchase.brCode}</code>
              <div className="actions">
                <button type="button" className="btn" onClick={() => void copy()}>
                  {copied ? "Copiado" : "Copiar código Pix"}
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => void verify()}>
                  {busy ? "Verificando…" : "Já paguei, verificar"}
                </button>
              </div>
              {purchase.expiresAt && <p className="note">Este código vale até {new Date(purchase.expiresAt).toLocaleString("pt-BR")}.</p>}
            </>
          )}
          {dead && (
            <>
              <p className="note">Este código não pode mais ser pago. Gere um novo Pix para tentar de novo.</p>
              <div className="actions">
                <button type="button" className="btn btn--primary" disabled={busy || !user} onClick={() => void create()}>
                  {busy ? "Gerando…" : "Gerar novo Pix"}
                </button>
              </div>
            </>
          )}
          {purchase.devMode && import.meta.env.MODE !== "production" && pending && (
            <div className="actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void simulate()}>
                Simular pagamento (sandbox)
              </button>
            </div>
          )}
          {purchase.status === "paid" && (
            <p className="note">
              {owned.has(skin.slug) ? "Skin liberada. Ela já pode ser equipada." : "Pagamento confirmado. A liberação pode levar alguns instantes."}
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={onClose}>
              Fechar
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
