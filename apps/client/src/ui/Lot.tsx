import { useEffect, useRef, useState } from "react";

import { lotNumber } from "@vila/shared/accounts/contract";
import { errorText } from "@vila/shared/accounts/errors";
import { NGO_SOCIAL_NETWORKS, NGO_TAGS, type NgoSocialLinks } from "@vila/shared/accounts/validate";
import { formatBrl } from "@vila/shared/donations/contract";
import { questState } from "@vila/shared/game/quests";
import { useVila } from "../game/store";
import { api, useAccount } from "../lib/account";
import { fetchPublicNgo, fetchLogo, fetchNgoDonationInfo, recordDonationRedirect, type PublicNgo, type LotInfo, type NgoDonationInfo } from "../lib/api";
import { UNLISTED_LABEL } from "../lib/lots";
import { ActionConfigRetry } from "./Account";
import { BlobImage } from "./BlobImage";
import { LotModeration, useLotModerating } from "./LotModeration";
import { Panel, Status } from "./Panel";
import { PixDonation } from "./PixDonation";
import { SheetFlow, SheetNotice, SheetSection } from "./sheet";

/**
 * Lot / NGO house (P03, DEC-028) and NGO HUD (P04, DEC-029). An administrator in moderation mode also gets the
 * moderation actions of the house (IMPL-0021, `LotModeration`); `onChanged` reads the lots again after one.
 *
 * Donations (IMPL-0023; PROPOSTA, only when `/config` says `donations`): a published house offers the NGO's own
 * Pix (AbacatePay sub-account) or its validated payment page. A redirected payment happens outside the Vila and
 * credits nothing by itself; the note says so. With the flag off the honest disabled state stays (IMPL-0002).
 *
 * The public gallery (IMPL-0018, PROPOSTA) is drawn only when the API already answers photos (the flag is off in
 * production); a failure or an empty list simply leaves the section out.
 *
 * `unlisted`: the API answered its lots and this one is not among them (`lib/lots.ts`): the lot is drawn, but
 * it cannot take an application yet. Its panel says it is being prepared, with no invitation to apply, and the
 * visit is not recorded as progress.
 */
export function Lot({ lotId, info, unlisted = false, onChanged = () => {} }: { lotId: string; info?: LotInfo; unlisted?: boolean; onChanged?: () => void }) {
  const record = useVila((s) => s.record);
  const open = useVila((s) => s.open);
  useEffect(() => {
    if (!unlisted) record("causes-visit-lot", lotId);
  }, [record, lotId, unlisted]);
  // newest-house-visit (PROPOSTA quests-v1): only a published house with a real NGO counts.
  useEffect(() => {
    if (info?.state !== "published" || !info.ngo_name) return;
    if (questState(useVila.getState().progress, "newest-house-visit") !== "active") return;
    useVila.getState().record("newest-house-visit", lotId);
    useVila.getState().notify("Visita registrada! Leve a notícia a Dona Guida.");
  }, [info?.state, info?.ngo_name, lotId]);
  const n = lotNumber(lotId);
  const accounts = useAccount((s) => s.enabled);
  const representative = useAccount((s) => s.user && !s.user.blocked && !s.user.deletionPending ? s.user.id : null);
  const donations = useAccount((s) => s.donations || s.externalDonations);
  const actionConfigUnavailable = useAccount((s) => s.actionConfigUnavailable);
  const ngoId = info?.state === "published" ? (info.ngo_id ?? null) : null;
  /** `undefined` while loading, `null` when the read failed. */
  const [donationInfo, setDonationInfo] = useState<NgoDonationInfo | null | undefined>(undefined);
  const [donationError, setDonationError] = useState("");
  const liveRecipient = useRef<string | null>(null);
  useEffect(() => {
    liveRecipient.current = ngoId;
    return () => { liveRecipient.current = null; };
  }, [ngoId]);
  const [opening, setOpening] = useState(false);
  const [presentation, setPresentation] = useState<PublicNgo | null>(null);
  const [editableHouse, setEditableHouse] = useState<{ ngoId: string; account: string } | null>(null);
  const publicNgo = presentation?.id === ngoId ? presentation : null;
  const photos = publicNgo?.photos;
  useEffect(() => {
    // Another house reuses this component: never show the previous NGO's name, split or stats while loading.
    setDonationInfo(undefined);
    setDonationError("");
    if (!ngoId) return;
    let live = true;
    if (donations) fetchNgoDonationInfo(ngoId).then((result) => live && setDonationInfo(result));
    fetchPublicNgo(ngoId).then((result) => live && setPresentation(result));
    return () => {
      live = false;
    };
  }, [donations, ngoId]);
  useEffect(() => {
    if (!ngoId || !representative) return;
    const controller = new AbortController();
    api.applications(controller.signal).then(({ applications }) => {
      if (controller.signal.aborted) return;
      const ownsHouse = applications.some((application) => application.id === ngoId && application.status === "published");
      setEditableHouse(ownsHouse ? { ngoId, account: representative } : null);
    }).catch(() => {
      if (!controller.signal.aborted) setEditableHouse(null);
    });
    return () => controller.abort();
  }, [ngoId, representative]);

  /** The payment happens on the NGO's own page; the Vila only logs that it sent the visitor there. */
  const openExternal = async () => {
    const vila = useVila.getState();
    if (!ngoId) return;
    if (vila.localActor && (liveRecipient.current !== ngoId || donationInfo?.ngoId !== ngoId ||
        !donationInfo.enabled || donationInfo.method !== "external_link")) {
      setDonationError("As informações desta casa mudaram. Reabra a casa para ver o destinatário atual.");
      return;
    }
    if (!vila.requireLocalAccount("donation")) return;
    const actor = vila.localActor?.() ?? undefined;
    setOpening(true);
    setDonationError("");
    try {
      const result = actor ? await api.localRedirect(ngoId, actor) : await recordDonationRedirect(ngoId);
      if (liveRecipient.current !== ngoId || (actor && useVila.getState().localActor?.() !== actor)) return;
      if (result?.url) window.location.assign(result.url);
      else setDonationError("O link desta ONG não está disponível agora.");
    } catch (e) {
      setDonationError(errorText(e));
    } finally {
      setOpening(false);
    }
  };
  const moderation = useLotModerating();

  if (info?.state === "published" && info.ngo_name) {
    const withPhotos = Boolean(photos && photos.length > 0);
    return (
      <Panel
        kicker={`Terreno ${n}`}
        title={info.ngo_name}
        subtitle="ONG aprovada"
        // The NGO's public logo (IMPL-0017), when it has one and it loads.
        mark={info.ngo_logo ? <BlobImage className="logo panel__mark" source={info.ngo_logo} load={fetchLogo} alt={`Logo de ${info.ngo_name}`} /> : <span className="panel__icon" aria-hidden="true">🏡</span>}
        sheet
        board="P04"
        // The key changes when the moderation section leaves (role lost, mode off, signed out): the focus that
        // was in it goes back to the dialog.
        contentKey={moderation ? "published:moderation" : "published"}
      >
        <SheetSection n={1} icon="📖" title="Sobre a ONG">
          {publicNgo?.profilePending ? (
            <p className="note">A ONG ainda está preparando a apresentação da casinha.</p>
          ) : (
            <>
              {(publicNgo?.summary ?? info.ngo_summary) && <p className="lead">{publicNgo?.summary ?? info.ngo_summary}</p>}
              {publicNgo?.description && <p>{publicNgo.description}</p>}
              {publicNgo?.city && <p><strong>Cidade de atuação</strong> · {publicNgo.city}</p>}
              {publicNgo?.tags?.length ? (
                <>
                  <h3>Áreas de atuação</h3>
                  <ul className="ngo-house__tags">
                    {publicNgo.tags.map(tag => <li key={tag}>{NGO_TAGS[tag]}</li>)}
                  </ul>
                </>
              ) : null}
              {publicNgo?.projects?.length ? (
                <>
                  <h3>Projetos</h3>
                  <ul className="ngo-house__projects">{publicNgo.projects.map((project, index) => (
                    <li key={index}>{project.description ? (
                      <details><summary>{project.title}</summary><p>{project.description}</p></details>
                    ) : <strong>{project.title}</strong>}</li>
                  ))}</ul>
                </>
              ) : null}
              {(publicNgo?.website || publicNgo?.contactEmail) && (
                <div className="actions">
                  {publicNgo.website && <a className="btn" href={publicNgo.website} target="_blank" rel="noopener noreferrer">Site oficial da ONG</a>}
                  {publicNgo.contactEmail && <a className="btn" href={`mailto:${encodeURIComponent(publicNgo.contactEmail).replace("%40", "@")}`}>E-mail institucional</a>}
                </div>
              )}
              {publicNgo?.socialLinks && Object.keys(publicNgo.socialLinks).length > 0 && (
                <>
                  <h3>Redes sociais</h3>
                  <div className="actions">
                    {(Object.entries(publicNgo.socialLinks) as Array<[keyof NgoSocialLinks, string]>).map(([network, url]) => (
                      <a key={network} className="btn btn--small" href={url} target="_blank" rel="noopener noreferrer">{NGO_SOCIAL_NETWORKS[network]}</a>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {editableHouse && editableHouse.ngoId === ngoId && editableHouse.account === representative && (
            <button type="button" className="btn" onClick={() => open({ kind: "ngo-profile", ngoId })}>Editar apresentação da casinha</button>
          )}
        </SheetSection>
        <SheetSection n={2} icon="📊" title="Impacto estimado da ONG">
          <dl className="facts">
            <dt>Pessoas impactadas</dt>
            <dd>{publicNgo?.impact?.estimatedPeople?.toLocaleString("pt-BR") ?? "—"}</dd>
            {publicNgo?.impact && (
              <>
                <dt>Pessoas a cada R$ 100 doados</dt>
                <dd>{publicNgo.impact.peoplePer100Brl.toLocaleString("pt-BR")}</dd>
              </>
            )}
          </dl>
          <p className="note">{publicNgo?.impact
            ? "Estimativa da ONG aplicada às doações confirmadas para ela."
            : "Aguardando a estimativa informada pela ONG."}</p>
        </SheetSection>
        {photos && photos.length > 0 && (
          <SheetSection n={3} icon="🖼️" title="Fotos">
            <div className="sheet-photos">
              {photos.map((photo) => (
                <BlobImage key={photo.id} source={photo.url} load={fetchLogo} alt={photo.caption || "Foto da ONG"} />
              ))}
            </div>
          </SheetSection>
        )}
        <SheetSection n={withPhotos ? 4 : 3} icon="❤️" title="Doação voluntária">
          <p className="note">Destinatário: esta ONG</p>
          {actionConfigUnavailable && ngoId ? <ActionConfigRetry /> : donations && ngoId ? (
            donationInfo === undefined ? (
              <p className="note">Carregando as doações desta ONG…</p>
            ) : donationInfo === null ? (
              <>
                <button className="btn btn--primary" disabled>
                  Doar para esta ONG
                </button>
                <p className="note">Não foi possível carregar o recebimento desta ONG agora. Tente reabrir a casa.</p>
              </>
            ) : !donationInfo.enabled ? (
              <>
                <button className="btn btn--primary" disabled>
                  Doar para esta ONG
                </button>
                <p className="note">O recebimento de doações desta casa ainda não foi configurado pela administração.</p>
              </>
            ) : donationInfo.method === "external_link" ? (
              <>
                <DonationStats donations={donationInfo.confirmedDonations} cents={donationInfo.confirmedAmountCents} />
                <button className="btn btn--primary" disabled={opening} onClick={() => void openExternal()}>
                  {opening ? "Abrindo…" : "Doar para esta ONG"}
                </button>
                <p className="note">
                  O pagamento ocorre no meio próprio da ONG. Redirecionamentos não geram crédito automático de doação nem de Título sem
                  comprovação.
                </p>
              </>
            ) : (
              <>
                <DonationStats donations={donationInfo.confirmedDonations} cents={donationInfo.confirmedAmountCents} />
                <details key={ngoId} className="ngo-house__pix">
                  <summary className="btn btn--primary">Doar para esta ONG</summary>
                  <PixDonation
                    targetKind="ngo"
                    lotId={lotId}
                    ngoId={ngoId}
                    recipientName={donationInfo.name}
                    ngoPercentBps={donationInfo.ngoPercentBps}
                    fixedFeeCents={donationInfo.fixedFeeCents}
                    minAmountCents={donationInfo.minAmountCents}
                  />
                </details>
              </>
            )
          ) : (
            <>
              <button className="btn btn--primary" disabled>
                Doar para esta ONG
              </button>
              <p className="note">Pagamento ainda não habilitado.</p>
            </>
          )}
          {donationError && (
            <p className="form__error" role="alert">
              {donationError}
            </p>
          )}
          <p className="note">Doar é voluntário. Jogar nunca é uma doação.</p>
        </SheetSection>
        <button className="btn btn--small" onClick={() => open({ kind: "memory" })}>Jogar gratuitamente</button>
        {info.ngo_id && <LotModeration ngoId={info.ngo_id} name={info.ngo_name} onChanged={onChanged} />}
      </Panel>
    );
  }

  if (unlisted) {
    return (
      <Panel board="P03" sheet icon="🏡" title={UNLISTED_LABEL} subtitle={`Terreno ${n}`}>
        <p className="lead">Este terreno ainda não recebe candidaturas.</p>
        <p className="note">Os terrenos que já recebem candidaturas aparecem em “Explorar ONGs” como “Terreno disponível”.</p>
      </Panel>
    );
  }

  if (info?.state === "reserved") {
    return (
      <Panel board="P03" sheet icon="🏡" title="Terreno reservado" subtitle={`Terreno ${n}`} contentKey="reserved">
        <p className="lead">Este terreno está reservado para uma organização aprovada.</p>
      </Panel>
    );
  }

  const inReview = info && info.state !== "available";
  return (
    // The key sends the focus back to the dialog when a withdrawal (IMPL-0021) takes the house off this panel.
    <Panel
      board="P03"
      sheet
      icon="🏡"
      title={inReview ? "Em análise — casa ainda não publicada" : "Terreno disponível"}
      subtitle={`Terreno ${n}`}
      contentKey={info?.state ?? "unknown"}
    >
      {inReview && (
        <SheetNotice tone="pending" icon="⏳">
          Candidatura em análise
        </SheetNotice>
      )}
      <SheetSection n={1} icon="📋" title="Candidatura da ONG">
        {inReview ? (
          <p>
            Casa ainda não publicada. <Status>Em análise</Status>
          </p>
        ) : (
          <p className="lead">Terreno disponível para uma organização social aprovada.</p>
        )}
        <h4>Critérios para participar</h4>
        <ol className="bullets">
          <li>CNPJ ativo.</li>
          <li>Pelo menos 1 ano de existência.</li>
          <li>Meio confiável de confirmar os valores destinados à organização.</li>
        </ol>
        <p>Toda candidatura passa por análise da administração. Só a aprovação publica a casa na Vila.</p>
        <div className="actions">
          {accounts ? (
            <button className="btn btn--primary" disabled={Boolean(inReview)} onClick={() => open({ kind: "ngo", lotId })}>
              {inReview ? "Candidatura em análise" : "Candidatar minha ONG"}
            </button>
          ) : (
            <button className="btn" disabled>
              Conheça o cadastro
            </button>
          )}
          <button className="btn" onClick={() => open({ kind: "invite" })}>
            Indicar uma ONG
          </button>
        </div>
        {!accounts && <p className="note">O cadastro de ONGs abre em breve.</p>}
      </SheetSection>
      <SheetFlow
        steps={["Terreno disponível", "Análise administrativa", "Casa publicada após aprovação"]}
        current={inReview ? 1 : 0}
      />
    </Panel>
  );
}

/** Paid donations of a house, as the public donation route reports them: no donor data, no invented numbers. */
function DonationStats({ donations, cents }: { donations: number; cents: number }) {
  return (
    <p className="note" data-donation-stats>
      {donations === 0 ? "Nenhuma doação confirmada ainda." : `${donations} ${donations === 1 ? "doação confirmada" : "doações confirmadas"} · ${formatBrl(cents)}.`}
    </p>
  );
}
