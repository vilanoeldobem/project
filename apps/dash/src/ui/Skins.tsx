/**
 * Full-body skins in the backoffice (IMPL-0038). Flat HTML like the other admin screens: the catalogue with its
 * prices and counts, the edit form of one row, an upload form that always creates an inactive draft, the preview
 * of the uploaded definition, and the read-only list of purchases for reconciliation.
 *
 * The API validates every field and enforces the admin role. Nothing on this screen invents a skin: values come
 * from the API, and an empty catalogue says so.
 */
import { useCallback, useState } from "react";

import { ApiError, errorText } from "@vila/shared/accounts/errors";
import { formatBrl, parseBrlToCents } from "@vila/shared/donations/contract";
import { FULL_SKIN_SLUG, nativeFullSkin, type FullSkinDefinition, type SkinVfx } from "@vila/shared/game/full-skins";

import type { AdminSkin, AdminSkinPurchase } from "../lib/api";
import { dateTime } from "../lib/format";
import { useLoad } from "../lib/hooks";
import { api } from "../lib/services";
import { AccountsOff, Confirmation, DataTable, Field, Live, Notice, PageHead, Status } from "./common";
import { SkinPreview } from "./SkinPreview";

export const VFX_LABEL: Record<SkinVfx, string> = {
  none: "Nenhum",
  sparks: "Faíscas",
  gold_sparks: "Faíscas douradas",
  snow: "Neve",
  frost: "Geada",
  stardust: "Poeira estelar",
};

export const VFX_OPTIONS: ReadonlyArray<{ value: SkinVfx; label: string }> = (Object.keys(VFX_LABEL) as SkinVfx[]).map((value) => ({ value, label: VFX_LABEL[value] }));

const PURCHASE_LABEL: Record<string, string> = {
  creating: "Criando cobrança",
  pending: "Aguardando pagamento",
  unknown: "Situação desconhecida",
  failed: "Falhou",
  paid: "Paga",
  refunded: "Estornada",
  under_dispute: "Em disputa",
  expired: "Expirada",
  cancelled: "Cancelada",
};

const MAX_BYTES = 2 * 1024 * 1024;
/** R$ 29,90 → "29,90", the way the field is edited. */
const brlInput = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const fieldErrorsOf = (error: unknown): Record<string, string> => (error instanceof ApiError ? error.fields : {});

export function Skins({ locked, skinsOn, accountId }: { locked: boolean; skinsOn: boolean; accountId?: string }) {
  return (
    <>
      <PageHead
        title="Skins"
        lead="As skins completas vendidas na loja: catálogo, preço, publicação e a prévia do arquivo enviado. A API valida o modelo e só publica o que passar pelo limite de faces."
      />
      {locked ? (
        <AccountsOff what="nenhuma skin pode ser cadastrada, editada ou vendida" />
      ) : !skinsOn ? (
        <Notice state="skins-off" title="Skins desligadas" tone="warn">
          <p>
            Esta API está com as skins desligadas (<code>SKINS_ENABLED</code>): o catálogo não é lido, nada é enviado e nenhuma skin é vendida
            aqui. A área aparece quando o serviço for ligado.
          </p>
        </Notice>
      ) : (
        <SkinsAdmin accountId={accountId} />
      )}
    </>
  );
}

function SkinsAdmin({ accountId }: { accountId?: string }) {
  const list = useLoad<{ skins: AdminSkin[] }>(() => api.adminSkins(), "admin-skins");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const selected = list.data?.skins.find((skin) => skin.id === selectedId) ?? null;
  const changed = (text: string) => {
    setMessage(text);
    list.reload();
  };
  return (
    <>
      <section data-action="skin-catalogue">
        <h2>Catálogo</h2>
        <p className="muted">
          Cinco skins nativas fazem parte do jogo; skins personalizadas são enviadas como <code>.vox</code> ou <code>.json</code>. Uma skin nova nasce
          inativa: confira a prévia antes de publicar.
        </p>
        <Live loading={list.loading} error={list.error} onRetry={list.reload}>
          {list.data && <SkinTable rows={list.data.skins} selectedId={selectedId} onSelect={(id) => setSelectedId(id === selectedId ? null : id)} />}
        </Live>
        <div aria-live="polite">{message && <p role="status">{message}</p>}</div>
      </section>
      {selected && (
        <SkinEditor
          key={selected.id}
          skin={selected}
          accountId={accountId}
          onSaved={(skin) => changed(`Skin “${skin.name}” salva.`)}
          onDeleted={() => {
            setSelectedId(null);
            changed("Skin excluída.");
          }}
        />
      )}
      <SkinUpload accountId={accountId} onSaved={(skin) => { setSelectedId(skin.id); changed(`Skin “${skin.name}” ${skin.isActive ? "publicada" : "criada como rascunho"}.`); }} />
      <SkinPurchases />
    </>
  );
}

/** The catalogue table; exported so the render tests can check the honest empty and loaded states without a browser. */
export function SkinTable({ rows, selectedId, onSelect }: { rows: AdminSkin[]; selectedId: string | null; onSelect: (id: string) => void }) {
  if (rows.length === 0) return <p className="muted" data-state="empty">Nenhuma skin cadastrada. Envie um arquivo .vox ou .json abaixo.</p>;
  const paid = rows.filter((skin) => skin.isPaid).length;
  return (
    <>
      <p className="muted">
        {rows.length} {rows.length === 1 ? "skin" : "skins"} · {paid} {paid === 1 ? "paga" : "pagas"} · {rows.filter((skin) => skin.isActive).length} ativas
      </p>
      <DataTable
        caption="Skins completas"
        columns={["Skin", "Preço", "Cobrança", "Situação", "Origem", "VFX", "Compras", "Acessos", "Ações"]}
        rows={rows.map((skin) => ({
          key: skin.id,
          cells: [
            <div>
              <strong>{skin.name}</strong>
              <br />
              <code className="muted">{skin.slug}</code>
            </div>,
            formatBrl(skin.priceCents),
            <Status code={skin.isPaid ? "paid" : "free"}>{skin.isPaid ? "Paga" : "Grátis"}</Status>,
            <Status code={skin.isActive ? "active" : "inactive"}>{skin.isActive ? "Ativa" : "Inativa"}</Status>,
            skin.builtin ? "Nativa" : "Personalizada",
            VFX_LABEL[skin.vfxPreset] ?? skin.vfxPreset,
            String(skin.purchases ?? 0),
            skin.entitlements ? String(skin.entitlements) : "—",
            <button type="button" className="btn btn--small" aria-pressed={selectedId === skin.id} onClick={() => onSelect(skin.id)}>
              {selectedId === skin.id ? "Fechar" : "Editar"}
            </button>,
          ],
        }))}
      />
    </>
  );
}

export function SkinEditor({ skin, accountId, onSaved, onDeleted }: { skin: AdminSkin; accountId?: string; onSaved: (skin: AdminSkin) => void; onDeleted: () => void }) {
  const native = skin.builtin ? nativeFullSkin(skin.slug) : null;
  const preview = useLoad<{ definition: FullSkinDefinition | null }>(
    () => (native ? Promise.resolve({ definition: native }) : api.adminSkinPreview(skin.id).then((answer) => ({ definition: answer.definition }))),
    `${skin.id}:${skin.builtin}`
  );
  const definition = native ?? preview.data?.definition ?? null;
  const [name, setName] = useState(skin.name);
  const [description, setDescription] = useState(skin.description);
  const [price, setPrice] = useState(brlInput(skin.priceCents));
  const [paid, setPaid] = useState(skin.isPaid);
  const [active, setActive] = useState(skin.isActive);
  const [vfx, setVfx] = useState<SkinVfx>(skin.vfxPreset);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const cents = parseBrlToCents(price);
  const priceError =
    cents === null
      ? "Informe o preço em reais, com até duas casas decimais."
      : cents > 50000
        ? "O preço máximo é R$ 500,00."
        : paid && cents < 200
          ? "Uma skin paga precisa custar pelo menos R$ 2,00."
          : "";
  const canSave = Boolean(accountId) && !busy && name.trim().length > 0 && name.trim().length <= 60 && description.trim().length <= 280 && !priceError;
  const save = async () => {
    if (!canSave || cents === null) return;
    setBusy(true);
    setFields({});
    setMessage("");
    try {
      const saved = await api.updateSkin(skin.id, {
        name: name.trim(),
        description: description.trim(),
        priceCents: cents,
        isPaid: paid,
        isActive: active,
        vfxPreset: vfx,
      });
      setMessage("Alterações salvas.");
      onSaved(saved.skin);
    } catch (e) {
      setFields(fieldErrorsOf(e));
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!accountId) return;
    setDeleting(true);
    setMessage("");
    try {
      await api.deleteSkin(skin.id);
      setConfirming(false);
      onDeleted();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setDeleting(false);
    }
  };
  return (
    <section data-action="skin-edit" data-skin={skin.slug}>
      <h2>Editar “{skin.name}”</h2>
      <p className="muted">
        {skin.builtin ? "Skin nativa: o modelo e o identificador são fixos; preço, texto, publicação e VFX podem mudar." : "Skin personalizada: o arquivo fica no armazenamento privado da API e é servido só pelo catálogo."}
      </p>
      <Live loading={preview.loading && !native} error={preview.error} onRetry={preview.reload}>
        <SkinPreview definition={definition} />
      </Live>
      <Field label="Nome" error={fields.name} hint="Até 60 caracteres.">
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Descrição" error={fields.description} hint="Até 280 caracteres. Aparece na loja do jogo.">
        <textarea value={description} maxLength={280} rows={3} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label="Preço (R$)" error={fields.priceCents ?? priceError} hint="Grátis ou a partir de R$ 2,00 quando paga.">
        <input value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} placeholder="0,00" />
      </Field>
      <p className="muted" data-preview="price">
        {cents === null ? "Preço ainda inválido." : `${formatBrl(cents)} · ${cents} centavos`}
      </p>
      <label className="check">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        Skin paga
      </label>
      <label className="check">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Ativa na loja
      </label>
      <Field label="Efeito (VFX)" error={fields.vfxPreset}>
        <select value={vfx} onChange={(e) => setVfx(e.target.value as SkinVfx)}>
          {VFX_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="actions">
        <button type="button" className="btn btn--primary" disabled={!canSave} onClick={() => void save()}>
          {busy ? "Salvando…" : "Salvar alterações"}
        </button>
        {!accountId && <p className="muted">Entre como administrador para salvar.</p>}
      </div>
      <div aria-live="polite">{message && <p role="status">{message}</p>}</div>
      {!skin.builtin &&
        (confirming ? (
          <Confirmation
            kind="delete-skin"
            title={`Excluir a skin “${skin.name}”?`}
            understood="Entendo que o arquivo sai do armazenamento e que o painel não tem como desfazer"
            confirm="Excluir skin"
            busy={deleting || !accountId}
            onConfirm={() => void remove()}
            onCancel={() => setConfirming(false)}
          >
            <p>O catálogo e o arquivo dessa skin são apagados. Skins com compras ou acessos registrados não podem ser excluídas.</p>
          </Confirmation>
        ) : (
          <div className="actions">
            <button type="button" className="btn" disabled={!accountId} onClick={() => setConfirming(true)}>
              Excluir skin
            </button>
          </div>
        ))}
      {skin.builtin && <p className="muted">Skin nativa: não pode ser excluída.</p>}
    </section>
  );
}

export function SkinUpload({ accountId, onSaved }: { accountId?: string; onSaved: (skin: AdminSkin) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [paid, setPaid] = useState(false);
  const [vfx, setVfx] = useState<SkinVfx>("none");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [result, setResult] = useState<{ skin: AdminSkin; definition: FullSkinDefinition } | null>(null);
  const cents = parseBrlToCents(price);
  const problem = uploadProblem(file, slug, name, description, cents, paid);
  const canSubmit = Boolean(accountId) && !busy && !problem;
  const submit = async () => {
    if (!canSubmit || !file || cents === null) return;
    setBusy(true);
    setFields({});
    setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("slug", slug.trim());
      form.append("name", name.trim());
      form.append("description", description.trim());
      form.append("priceCents", String(cents));
      form.append("isPaid", paid ? "true" : "false");
      form.append("vfxPreset", vfx);
      const created = await api.createSkin(form);
      setResult(created);
      setMessage("Rascunho criado inativo. Confira a prévia e publique quando estiver certo.");
      onSaved(created.skin);
    } catch (e) {
      setFields(fieldErrorsOf(e));
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const publish = useCallback(async () => {
    if (!result || publishing || !accountId) return;
    setPublishing(true);
    setMessage("");
    try {
      const saved = await api.updateSkin(result.skin.id, { isActive: true });
      setResult({ ...result, skin: saved.skin });
      setMessage("Skin publicada na loja.");
      onSaved(saved.skin);
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setPublishing(false);
    }
  }, [accountId, onSaved, publishing, result]);
  return (
    <section data-action="skin-upload">
      <h2>Enviar skin</h2>
      <p className="muted">
        Aceita <code>.vox</code> (MagicaVoxel) ou <code>.json</code> (definição completa), até 2 MiB. O modelo é validado pela API e a skin é
        criada <strong>inativa</strong>: publique só depois de conferir a prévia.
      </p>
      <Field label="Arquivo" error={fields.file} hint=".vox ou .json, até 2 MiB.">
        <input type="file" accept=".vox,.json,application/json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      <Field label="Identificador (slug)" error={fields.slug} hint="Minúsculas, números e _, de 3 a 40 caracteres.">
        <input value={slug} maxLength={40} onChange={(e) => setSlug(e.target.value)} placeholder="full_minha_skin" />
      </Field>
      <Field label="Nome" error={fields.name} hint="Até 60 caracteres.">
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Descrição" error={fields.description} hint="Até 280 caracteres.">
        <textarea value={description} maxLength={280} rows={3} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label="Preço (R$)" error={fields.priceCents} hint="Use 0,00 para grátis; uma skin paga começa em R$ 2,00.">
        <input value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} placeholder="0,00" />
      </Field>
      <p className="muted" data-preview="price">
        {cents === null ? "Preço ainda inválido." : `${formatBrl(cents)} · ${cents} centavos`}
      </p>
      <label className="check">
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
        Skin paga
      </label>
      <Field label="Efeito (VFX)" error={fields.vfxPreset}>
        <select value={vfx} onChange={(e) => setVfx(e.target.value as SkinVfx)}>
          {VFX_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      {!problem && <p className="muted">Pronto para enviar. A skin será criada inativa.</p>}
      {problem && (
        <p className="field__error" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn btn--primary" disabled={!canSubmit} onClick={() => void submit()}>
          {busy ? "Enviando…" : "Enviar e criar rascunho"}
        </button>
      </div>
      {!accountId && <p className="muted">Entre como administrador para enviar.</p>}
      <div aria-live="polite">{message && <p role="status">{message}</p>}</div>
      {result && (
        <section data-action="skin-draft" data-active={result.skin.isActive}>
          <h3>{result.skin.name}</h3>
          <SkinPreview definition={result.definition} />
          <p className="muted">
            {result.skin.isActive ? "Publicada na loja." : "Rascunho inativo: ainda não aparece na loja."}
          </p>
          {!result.skin.isActive && (
            <div className="actions">
              <button type="button" className="btn btn--primary" disabled={publishing || !accountId} onClick={() => void publish()}>
                {publishing ? "Publicando…" : "Publicar"}
              </button>
            </div>
          )}
        </section>
      )}
    </section>
  );
}

/** The pt-BR reason an upload cannot be sent, empty when it can. Pure, so the tests can cover it. */
export function uploadProblem(file: File | null, slug: string, name: string, description: string, cents: number | null, paid: boolean): string {
  if (!file) return "Escolha um arquivo .vox ou .json.";
  if (!/\.(?:vox|json)$/i.test(file.name)) return "O arquivo deve terminar em .vox ou .json.";
  if (file.size > MAX_BYTES) return "O arquivo passa de 2 MiB.";
  if (!FULL_SKIN_SLUG.test(slug.trim())) return "O identificador deve ter de 3 a 40 caracteres: minúsculas, números e _.";
  if (name.trim().length === 0) return "Informe o nome da skin.";
  if (name.trim().length > 60) return "O nome passa de 60 caracteres.";
  if (description.trim().length > 280) return "A descrição passa de 280 caracteres.";
  if (cents === null) return "Informe o preço em reais, com até duas casas decimais.";
  if (paid && cents < 200) return "Uma skin paga precisa custar pelo menos R$ 2,00.";
  if (cents > 50000) return "O preço máximo é R$ 500,00.";
  return "";
}

export function SkinPurchases() {
  const purchases = useLoad<{ purchases: AdminSkinPurchase[] }>(() => api.adminSkinPurchases(), "skin-purchases");
  return (
    <section data-action="skin-purchases">
      <h3>Compras de skins</h3>
      <p className="muted">As 50 compras mais recentes. Um valor só aparece aqui depois de passar pelo provedor; nenhum e-mail é mostrado.</p>
      <Live loading={purchases.loading} error={purchases.error} onRetry={purchases.reload}>
        {purchases.data && <PurchaseTable rows={purchases.data.purchases} />}
      </Live>
    </section>
  );
}

/** The read-only purchases table; exported for the render tests (empty and loaded states, no e-mail). */
export function PurchaseTable({ rows }: { rows: AdminSkinPurchase[] }) {
  if (rows.length === 0) return <p className="muted" data-state="empty">Nenhuma compra registrada.</p>;
  return (
    <DataTable
      caption="Compras de skins"
      columns={["Skin", "Pessoa", "Valor", "Situação", "Criada em", "Paga em"]}
      rows={rows.map((purchase) => ({
        key: purchase.id,
        cells: [
          purchase.skinName,
          `@${purchase.nickname}`,
          formatBrl(purchase.amountCents),
          <Status code={purchase.status}>{PURCHASE_LABEL[purchase.status] ?? purchase.status}</Status>,
          dateTime(purchase.createdAt),
          purchase.paidAt ? dateTime(purchase.paidAt) : "—",
        ],
      }))}
    />
  );
}
