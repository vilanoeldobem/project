/**
 * NGO application (P12; DEC-015 criteria, DEC-037 admin approval, DEC-028 house content). Four steps from the
 * wireframe: "Dados da organização", "Documentos e comprovações", "Apresentação e projetos", "Revisão e
 * envio". The field list is PROPOSTA (G08/PEN-019); documents are declared in the form. With uploads on in the API
 * (IMPL-0017, PROPOSTA) a sent application also takes a logo and optional documents: see `ApplicationFiles`.
 * An NGO the administration withdrew from the village (IMPL-0020, PROPOSTA) is shown as such, with the message the
 * administration wrote to the organisation; it cannot be edited or sent again.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { type Application, lotNumber, STATUS_LABEL } from "@vila/shared/accounts/contract";
import { errorText } from "@vila/shared/accounts/errors";
import { fileErrorText, type ApplicationFile, type FileCheck } from "@vila/shared/accounts/files";
import { APPLICATION_STEP, formatBrDate, maskBrDate, NGO_TAGS, parseBrDate, type NgoApplication, validateApplication } from "@vila/shared/accounts/validate";
import { LOTS } from "@vila/shared/game/world";

import { mapDots } from "../game/map";
import { useVila } from "../game/store";
import { api, ApiError, useAccount } from "../lib/account";
import { fetchLots, type LotInfo } from "../lib/api";
import { checkUpload, fileAccept, fileHint } from "../lib/files";
import { Field } from "./Account";
import { ApplicationFiles } from "./ApplicationFiles";
import { VillageMap } from "./MapPanel";
import { NgoPresentationFields, NgoSocialLinksFields } from "./NgoPresentationFields";
import { Panel, Status } from "./Panel";
import { SheetFlow, SheetSection, SheetSteps } from "./sheet";

const STEPS = ["Dados da organização", "Documentos e comprovações", "Apresentação pública", "Revisão e envio"] as const;

const EMPTY: NgoApplication = {
  name: "",
  cnpj: "",
  openedOn: "",
  city: "",
  declarations: { activeCnpj: false, oneYear: false, fundsConfirmable: false },
  fundsConfirmation: "",
  summary: "",
  description: "",
  tags: [],
  projects: [],
  lotId: "",
};

/** The wizard's starting form: a new application, or the saved one with the payment mode the API stored. */
export function initialApplication(app: Application | null, lotId?: string): NgoApplication {
  const base = app ?? { ...EMPTY, lotId: lotId ?? "" };
  return {
    ...base,
    publishPresentationOnApproval: true,
    paymentMethod: app?.ngoPayment?.method ?? app?.paymentMethod ?? "abacatepay",
    donationUrl: app?.ngoPayment?.donationUrl ?? app?.donationUrl ?? "",
  };
}

export function NgoApplicationPanel({ lotId }: { lotId?: string }) {
  const user = useAccount((s) => s.user);
  const open = useVila((s) => s.open);
  const [app, setApp] = useState<Application | null | undefined>(undefined);
  /** Metadata only (IMPL-0017); empty with uploads off or an API that does not know them. */
  const [files, setFiles] = useState<ApplicationFile[]>([]);
  const [socialContractUploads, setSocialContractUploads] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      api.application().then((r) => {
        setApp(r.application);
        setFiles(r.files ?? []);
        setSocialContractUploads(r.socialContractUploads === true);
      }),
    []
  );
  // A blocked account (IMPL-0021, PROPOSTA) cannot read or send an application: nothing is asked of the API.
  const blocked = Boolean(user?.blocked);
  useEffect(() => {
    if (!user || blocked) return;
    load().catch((e) => setError(errorText(e)));
  }, [user, blocked, load]);
  const waitingReview = app?.status === "submitted" || app?.status === "under_review";
  useEffect(() => {
    if (!user || blocked || !waitingReview) return;
    const interval = window.setInterval(() => {
      if (!document.hidden) void load().catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [user, blocked, waitingReview, load]);

  if (!user)
    return (
      <Panel board="P12" sheet icon="📋" title="Cadastro de ONGs" subtitle="Candidatura">
        <SheetSection n={1} icon="📝" title="Entre para candidatar sua ONG">
          <p className="lead">A candidatura é feita por uma conta da Vila (nome, nickname, cidade e e-mail).</p>
          <button className="btn btn--primary" onClick={() => open({ kind: "account", then: { kind: "ngo", lotId } })}>
            Entrar ou criar conta
          </button>
        </SheetSection>
      </Panel>
    );
  if (blocked)
    return (
      <Panel board="P12" sheet icon="📋" title="Cadastro de ONGs" subtitle="Candidatura">
        <p className="lead" data-state="blocked">
          Sua conta está bloqueada pela administração da Vila: a candidatura de ONG não pode ser lida, enviada nem alterada.
        </p>
        <button className="btn btn--primary" onClick={() => open({ kind: "account" })}>
          Ler a mensagem da administração
        </button>
      </Panel>
    );
  if (app === undefined)
    return (
      <Panel board="P12" sheet icon="📋" title="Cadastro de ONGs" subtitle="Candidatura">
        {error ? <p className="form__error">{error}</p> : <p>Carregando sua candidatura…</p>}
      </Panel>
    );
  if (app && !editing)
    return (
      <ApplicationStatusView
        app={app}
        files={files}
        socialContractUploads={socialContractUploads}
        onEdit={() => setEditing(true)}
        onFiles={(changed, revision) => {
          setFiles(changed);
          setApp((current) => current && { ...current, revision });
        }}
        onStale={load}
      />
    );
  return (
    <Wizard initial={initialApplication(app, lotId)} saved={app} socialContractUploads={socialContractUploads}
      hasContract={files.some((file) => file.kind === "social_contract")} onDone={(application, attachments) => {
      setApp(application);
      setFiles(attachments);
      setEditing(false);
    }} />
  );
}

/** What the applicant sees about an application already sent. Exported for the render test. */
export function ApplicationStatusView({
  app,
  files,
  socialContractUploads = false,
  onEdit,
  onFiles,
  onStale,
}: {
  app: Application;
  files: ApplicationFile[];
  socialContractUploads?: boolean;
  onEdit: () => void;
  onFiles: (files: ApplicationFile[], revision: number) => void;
  onStale: () => Promise<unknown>;
}) {
  const canEdit = app.status === "changes_requested" || app.status === "rejected";
  const withdrawn = app.status === "withdrawn";
  const unpublished = app.status === "unpublished";
  const filesOn = useAccount((s) => s.files);
  const open = useVila((s) => s.open);
  return (
    // A removed file takes its buttons away: the key sends the focus back to the dialog.
    <Panel board="P12" sheet icon="📋" title={app.name} subtitle={STATUS_LABEL[app.status]} contentKey={files.map((f) => f.id).join()}>
      <p>
        <Status>{STATUS_LABEL[app.status]}</Status> · Terreno {lotNumber(app.lotId)}
        {withdrawn ? " (liberado)" : ""} · versão {app.revision}
      </p>
      <SheetFlow
        steps={
          ["Candidatura enviada", "Análise administrativa", "Casa publicada após aprovação",
            ...(withdrawn ? ["Retirada da Vila pela administração"] : unpublished ? ["Despublicada pela administração"] : [])]
        }
        current={withdrawn || unpublished ? 3 : app.status === "submitted" ? 0 : app.status === "published" ? 2 : 1}
      />
      <p className="note">
        A análise é feita pela administração da Vila; a casa só aparece depois da aprovação.
      </p>
      {withdrawn ? (
        <>
          <p className="note" data-state="withdrawn">
            A administração retirou esta organização da Vila: a casa não aparece mais e o terreno foi liberado. Esta candidatura não pode ser editada nem
            reenviada.
          </p>
          {app.withdrawal && (
            <div className="callout">
              <strong>Mensagem da administração</strong>
              <p>{app.withdrawal.reason}</p>
            </div>
          )}
        </>
      ) : unpublished ? (
        <p className="note">A administração despublicou a casinha. O terreno continua reservado para sua ONG.</p>
      ) : (
        app.status !== "published" && <p className="note">A casa só aparece na Vila depois da aprovação da administração.</p>
      )}
      {app.reviewNote && (
        <div className="callout">
          <strong>Mensagem da análise</strong>
          <p>{app.reviewNote}</p>
        </div>
      )}
      {canEdit && (
        <button className="btn btn--primary" onClick={onEdit}>
          Editar e reenviar
        </button>
      )}
      {app.status === "published" && (
        <button className="btn btn--primary" onClick={() => open({ kind: "ngo-profile" })}>
          Gerenciar apresentação da casinha
        </button>
      )}
      {(filesOn || socialContractUploads) && (
        <ApplicationFiles status={app.status} files={files} generalUploads={filesOn}
          socialContractUploads={socialContractUploads} onChange={onFiles} onStale={onStale} />
      )}
    </Panel>
  );
}

function Wizard({ initial, saved, socialContractUploads, hasContract, onDone }: {
  initial: NgoApplication;
  saved: Application | null;
  socialContractUploads: boolean;
  hasContract: boolean;
  onDone: (a: Application, files: ApplicationFile[]) => void;
}) {
  const [form, setForm] = useState<NgoApplication>(initial);
  const [step, setStep] = useState(1);
  /** The opening date as it is typed (dd/mm/aaaa); the form keeps the ISO day the API stores. */
  const [openedOnText, setOpenedOnText] = useState(() => formatBrDate(initial.openedOn));
  const [impactText, setImpactText] = useState(() => initial.peoplePer100Brl?.toString() ?? "");
  const [shown, setShown] = useState<Partial<Record<keyof NgoApplication, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkSaved, setCheckSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const [contractFile, setContractFile] = useState<Extract<FileCheck, { ok: true }> | null>(null);
  const [checkingContract, setCheckingContract] = useState(false);
  const [contractError, setContractError] = useState("");
  const [lots, setLots] = useState<Record<string, LotInfo>>({});
  const filesOn = useAccount((s) => s.files);
  const refreshLots = useCallback(async () => {
    const result = await fetchLots("no-store");
    if (result) setLots(Object.fromEntries(result.lots.map((lot) => [lot.id, lot])));
  }, []);
  useEffect(() => void refreshLots(), [refreshLots]);
  const heldLot = saved?.status === "changes_requested" ? saved.lotId : undefined;
  const available = useMemo(() => LOTS.filter(({ id }) => {
    const state = lots[id]?.state;
    return state === "available" || (id === heldLot && state === "application_sent");
  }), [lots, heldLot]);
  const availableIds = useMemo(() => new Set(available.map(({ id }) => id)), [available]);
  const validate = () => validateApplication({
    ...form,
    peoplePer100Brl: impactText === "" ? undefined : Number(impactText),
  }, new Date(), true);
  const { errors } = validate();
  const stepErrors = (n: number) => Object.fromEntries(Object.entries(errors).filter(([k]) => APPLICATION_STEP[k as keyof NgoApplication] === n));
  const set = <K extends keyof NgoApplication>(k: K, v: NgoApplication[K]) => setForm({ ...form, [k]: v });
  const chooseContract = async (file: File) => {
    setContractFile(null);
    setContractError("");
    setCheckingContract(true);
    try {
      const checked = await checkUpload("social_contract", file);
      if (checked.ok) setContractFile(checked);
      else setContractError(fileErrorText(checked.error, "social_contract"));
    } catch {
      setContractError("Não foi possível ler o arquivo. Escolha o PDF novamente.");
    } finally {
      setCheckingContract(false);
    }
  };
  const next = () => {
    const found = stepErrors(step);
    setShown(found);
    if (!Object.keys(found).length) setStep(step + 1);
  };
  const recover = async () => {
    setBusy(true);
    try {
      const { application, files } = await api.application();
      if (application === undefined) throw new ApiError(0, "network");
      if (saved && application?.id === saved.id && application.revision < saved.revision) {
        setError("A consulta retornou uma versão anterior. Confira novamente para obter a candidatura atual.");
        return;
      }
      if (application && (application.id !== saved?.id || application.revision !== saved.revision || application.status !== saved.status)) {
        if (contractFile && !files?.some((file) => file.kind === "social_contract"))
          useVila.getState().notify("Candidatura encontrada. Anexe o contrato social nos arquivos da candidatura.");
        onDone(application, files ?? []);
      } else {
        setCheckSaved(false);
        setError("");
        setNotice("O envio não aparece na candidatura. Seus dados continuam no formulário para você enviar novamente.");
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    const { value, errors: found } = validate();
    if (Object.keys(found).length) {
      setShown(found);
      setStep(Math.min(...Object.keys(found).map((k) => APPLICATION_STEP[k as keyof NgoApplication])));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const owner = useAccount.getState().user?.id;
    try {
      if (!owner || useAccount.getState().user?.id !== owner) throw new ApiError(409, "account_changed");
      const { application, files } = await api.submitApplication(value, saved?.revision ?? 0);
      if (!application) throw new ApiError(0, "network");
      if (contractFile) {
        try {
          const sent = await api.uploadFile("social_contract", contractFile.type, contractFile.bytes, owner);
          useVila.getState().notify("Candidatura e contrato social enviados.");
          onDone({ ...application, revision: sent.revision }, [...(files ?? []), sent.file]);
        } catch {
          useVila.getState().notify("Candidatura enviada. Confira o contrato social na seção de arquivos.");
          onDone(application, files ?? []);
        }
        return;
      }
      useVila.getState().notify("Candidatura enviada! A administração da Vila vai analisar.");
      onDone(application, files ?? []);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500 ||
          ["application_active", "application_changed", "application_withdrawn"].includes(e.code))) {
        setCheckSaved(true);
        setError("Confira a candidatura salva na Vila para verificar o resultado do envio.");
        return;
      }
      if (e instanceof ApiError && e.code === "lot_unavailable") {
        setForm((current) => ({ ...current, lotId: "" }));
        void refreshLots();
      }
      if (e instanceof ApiError && Object.keys(e.fields).length) {
        setShown(e.fields as typeof shown);
        setStep(Math.min(...Object.keys(e.fields).map((k) => APPLICATION_STEP[k as keyof NgoApplication] ?? 4)));
      }
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const decl = form.declarations;
  const ownPaymentLink = form.paymentMethod === "external_link";
  return (
    <Panel board="P12" sheet icon="📋" title="Cadastro da ONG" subtitle="Candidatura">
      <SheetSteps label="Etapas da candidatura" steps={STEPS} current={step - 1} />
      <SheetSection n={step} icon="📝" title={STEPS[step - 1]}>
      <div className="form">
        {step === 1 && (
          <>
            <Field label="Nome da organização *" error={shown.name}>
              <input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={120} />
            </Field>
            <Field label="CNPJ *" error={shown.cnpj} hint="Só números ou no formato 00.000.000/0000-00.">
              <input value={form.cnpj} onChange={(e) => set("cnpj", e.target.value)} inputMode="numeric" maxLength={18} />
            </Field>
            <Field
              label="Data de abertura do CNPJ *"
              error={shown.openedOn}
              hint="Use dd/mm/aaaa. A organização precisa ter pelo menos 1 ano."
            >
              <input
                value={openedOnText}
                onChange={(e) => {
                  const text = maskBrDate(e.target.value);
                  setOpenedOnText(text);
                  set("openedOn", parseBrDate(text) ?? "");
                }}
                inputMode="numeric"
                placeholder="dd/mm/aaaa"
                maxLength={10}
                autoComplete="off"
              />
            </Field>
            <Field label="Cidade da sede *" error={shown.city}>
              <input value={form.city} onChange={(e) => set("city", e.target.value)} maxLength={60} />
            </Field>
            <NgoSocialLinksFields links={form.socialLinks} error={shown.socialLinks} onChange={(links) => set("socialLinks", links)} />
          </>
        )}
        {step === 2 && (
          <>
            <fieldset className={`checks${shown.declarations ? " field--error" : ""}`}>
              <legend>Requisitos declarados — a verificar</legend>
              {(
                [
                  ["activeCnpj", "CNPJ ativo"],
                  ["oneYear", "Pelo menos 1 ano de existência"],
                  ["fundsConfirmable", "Forma confiável de confirmar os recursos recebidos"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="env-check">
                  <input type="checkbox" checked={decl[k]} onChange={(e) => set("declarations", { ...decl, [k]: e.target.checked })} />
                  {label}
                </label>
              ))}
              {shown.declarations && <span className="field__error">{shown.declarations}</span>}
            </fieldset>
            <Field
              label="Meio de recebimento de doações"
              error={shown.paymentMethod}
              hint="A equipe da Vila vai conferir a opção escolhida durante a análise."
            >
              <select
                value={form.paymentMethod ?? "abacatepay"}
                onChange={(e) => set("paymentMethod", e.target.value === "external_link" ? "external_link" : "abacatepay")}
              >
                <option value="abacatepay">Pix da Vila (AbacatePay)</option>
                <option value="external_link">Link próprio da ONG</option>
              </select>
            </Field>
            {ownPaymentLink && (
              <Field
                label="Link de doação da organização *"
                error={shown.donationUrl}
                hint="Informe o link HTTPS que a ONG já usa para receber doações."
              >
                <input
                  type="url"
                  value={form.donationUrl ?? ""}
                  onChange={(e) => set("donationUrl", e.target.value)}
                  maxLength={500}
                  placeholder="https://ong.org.br/doar"
                />
              </Field>
            )}
            <Field
              label="Como os recursos podem ser confirmados? *"
              error={shown.fundsConfirmation}
              hint={ownPaymentLink
                ? "Explique como a ONG comprova o recebimento pelo link. Ex.: relatório da plataforma e extrato da conta da organização."
                : "Explique como a ONG poderá comprovar o recebimento. Ex.: relatório de doações e extrato da conta da organização."}
            >
              <textarea value={form.fundsConfirmation} onChange={(e) => set("fundsConfirmation", e.target.value)} maxLength={1000} rows={4} />
            </Field>
            {socialContractUploads && (
              hasContract ? <p className="note">O contrato social já está anexado à candidatura.</p> : (
                <Field label="Contrato social (PDF, opcional)" hint={fileHint("social_contract")} error={contractError}>
                  <input type="file" accept={fileAccept("social_contract")} disabled={checkingContract} onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void chooseContract(file);
                  }} />
                </Field>
              )
            )}
            {contractFile && (
              <div className="actions">
                <p className="note">Arquivo selecionado para envio com a candidatura.</p>
                <button type="button" className="btn btn--small" onClick={() => {
                  setContractFile(null);
                  setContractError("");
                }}>Retirar seleção</button>
              </div>
            )}
            {filesOn ? (
              <p className="note">Depois de enviar a candidatura, você pode anexar o logo e documentos na tela da candidatura. É opcional.</p>
            ) : !socialContractUploads && (
              <p className="note">Os documentos serão pedidos pela administração durante a análise. Não envie documentos por aqui.</p>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <p className="note">Após a aprovação, a cidade, as redes sociais e a apresentação abaixo aparecem na casinha da ONG.</p>
            <NgoPresentationFields value={form} errors={shown} onChange={patch => setForm(current => ({ ...current, ...patch }))} summaryLabel="Resumo público *" />
            <Field label="Pessoas impactadas a cada R$ 100 doados *" error={shown.peoplePer100Brl}
              hint="Informe uma estimativa em número inteiro. A equipe da Vila vai conferir durante a análise.">
              <input type="number" inputMode="numeric" min={0} step={1} value={impactText}
                onChange={(event) => setImpactText(event.target.value)} />
            </Field>
          </>
        )}
        {step === 4 && (
          <>
            <Field label="Terreno desejado *" error={shown.lotId}>
              <select value={form.lotId} onChange={(e) => set("lotId", e.target.value)}>
                <option value="">Escolha um terreno disponível</option>
                {available.map((l) => (
                  <option key={l.id} value={l.id}>
                    Terreno {lotNumber(l.id)}
                  </option>
                ))}
              </select>
            </Field>
            <details className="map-picker">
              <summary className="btn">Escolher no mapa</summary>
              <p className="note">Selecione um terreno disponível no mapa. A escolha também aparece na lista acima.</p>
              <div className="map-picker__viewport">
                <VillageMap
                  dots={mapDots(lots)}
                  selection={{ available: availableIds, selected: form.lotId, onSelect: (id) => set("lotId", id) }}
                />
              </div>
              <p className="note" role="status">
                {availableIds.has(form.lotId) ? `Terreno ${lotNumber(form.lotId)} selecionado.` : "Escolha um dos terrenos disponíveis."}
              </p>
            </details>
            <dl className="facts">
              <dt>Organização</dt>
              <dd>
                {form.name} · {form.city}
              </dd>
              <dt>CNPJ</dt>
              <dd>
                {form.cnpj} · aberto em {formatBrDate(form.openedOn) || "—"}
              </dd>
              <dt>Resumo</dt>
              <dd>{form.summary}</dd>
              <dt>Áreas</dt>
              <dd>{form.tags.map((t) => NGO_TAGS[t]).join(", ")}</dd>
              <dt>Pessoas impactadas a cada R$ 100 doados</dt>
              <dd>{Number(impactText).toLocaleString("pt-BR")}</dd>
              <dt>Meio de recebimento de doações</dt>
              <dd>{ownPaymentLink ? "Link próprio da ONG" : "Pix da Vila (AbacatePay)"}</dd>
              {ownPaymentLink && (
                <>
                  <dt>Link de doação</dt>
                  <dd>{form.donationUrl}</dd>
                </>
              )}
              <dt>Comprovação de recebimento</dt>
              <dd>{form.fundsConfirmation}</dd>
            </dl>
            <p className="note">Ao enviar, você autoriza a publicação da apresentação e das redes sociais na casinha se a candidatura for aprovada.</p>
          </>
        )}
        {error && <p className="form__error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <div className="actions">
          {step > 1 && !checkSaved && (
            <button type="button" className="btn" disabled={busy} onClick={() => setStep(step - 1)}>
              Voltar
            </button>
          )}
          {checkSaved ? (
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void recover()}>
              {busy ? "Conferindo…" : "Conferir candidatura salva"}
            </button>
          ) : step < 4 ? (
            <button type="button" className="btn btn--primary" disabled={checkingContract} onClick={next}>
              Continuar
            </button>
          ) : (
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void submit()}>
              {busy ? "Enviando…" : "Enviar candidatura"}
            </button>
          )}
        </div>
      </div>
      </SheetSection>
    </Panel>
  );
}
