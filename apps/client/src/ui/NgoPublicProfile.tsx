import { useEffect, useRef, useState, type FormEvent } from "react";

import type { OwnNgoPublicProfile } from "@vila/shared/accounts/contract";
import { errorText } from "@vila/shared/accounts/errors";
import { validatePublicNgoProfile, type Errors, type NgoPublicProfile } from "@vila/shared/accounts/validate";

import { useVila } from "../game/store";
import { api, ApiError, useAccount } from "../lib/account";
import { Field } from "./Account";
import { NgoPresentationFields, NgoSocialLinksFields } from "./NgoPresentationFields";
import { Panel } from "./Panel";
import { SheetSection } from "./sheet";

export function NgoPublicProfilePanel({ ngoId, onPublished }: { ngoId?: string; onPublished: () => void }) {
  const user = useAccount(state => state.user);
  return <Editor key={`${user?.id ?? "visitor"}:${ngoId ?? ""}`} ngoId={ngoId}
    owner={user?.blocked || user?.deletionPending ? null : user?.id ?? null} onPublished={onPublished} />;
}

function Editor({ ngoId, owner, onPublished }: { ngoId?: string; owner: string | null; onPublished: () => void }) {
  const open = useVila(state => state.open);
  const [snapshot, setSnapshot] = useState<OwnNgoPublicProfile | null>(null);
  const [fields, setFields] = useState<NgoPublicProfile | null>(null);
  const [errors, setErrors] = useState<Errors<NgoPublicProfile>>({});
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    api.ngoPublicProfile(controller.signal, ngoId).then(({ profile }) => {
      if (!controller.signal.aborted) {
        setSnapshot(profile);
        setFields(profile.fields);
      }
    }).catch(error => {
      if (!controller.signal.aborted) setFailure(errorText(error));
    });
    return () => controller.abort();
  }, [owner, ngoId]);

  const change = (patch: Partial<NgoPublicProfile>) => {
    setFields(current => current && { ...current, ...patch });
    setErrors(current => ({ ...current, ...Object.fromEntries(Object.keys(patch).map(field => [field, undefined])) }));
  };

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || !fields || !owner || inFlight.current) return;
    setFailure("");
    const { value, errors: validation } = validatePublicNgoProfile({ ...fields });
    setErrors(validation);
    if (Object.keys(validation).length) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const { profile } = await api.publishNgoProfile(snapshot, value, owner);
      const vila = useVila.getState();
      onPublished();
      if (useAccount.getState().user?.id === owner && vila.panel.kind === "ngo-profile") {
        vila.open({ kind: "lot", lotId: profile.lotId });
        vila.notify("Apresentação publicada na casinha.");
      }
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      setFailure(errorText(error));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <Panel board="P12" sheet icon="🏡" title="Apresentação da casinha" subtitle={owner ? snapshot?.organizationName : undefined}>
      {owner && snapshot && fields ? (
        <form onSubmit={publish} noValidate>
          <p className="note">Revise o conteúdo que os visitantes verão. Se informar um contato, use o e-mail institucional da ONG.</p>
          <SheetSection n={1} icon="📖" title="Sobre a ONG">
            <NgoPresentationFields value={fields} errors={errors} onChange={change} summaryLabel="Resumo público *" disabled={saving} />
          </SheetSection>
          <SheetSection n={2} icon="✉️" title="Cidade e contato">
            <fieldset className="checks" disabled={saving}>
              <Field label="Cidade de atuação *" error={errors.city}>
                <input value={fields.city} maxLength={60} onChange={event => change({ city: event.target.value })} />
              </Field>
              <Field label="Site oficial (opcional)" error={errors.website}>
                <input type="url" value={fields.website} maxLength={500} onChange={event => change({ website: event.target.value })} />
              </Field>
              <Field label="E-mail institucional (opcional)" error={errors.contactEmail}>
                <input type="email" value={fields.contactEmail} maxLength={254} onChange={event => change({ contactEmail: event.target.value })} />
              </Field>
              <NgoSocialLinksFields links={fields.socialLinks} error={errors.socialLinks}
                onChange={(links) => change({ socialLinks: links })} />
            </fieldset>
          </SheetSection>
          <button type="submit" className="btn btn--primary" disabled={saving}>{saving ? "Publicando…" : "Publicar apresentação"}</button>
        </form>
      ) : owner && !failure ? <p role="status">Carregando a apresentação…</p> : null}
      {failure && <p className="form__error" role="alert">{failure}</p>}
      {!owner && <p>Entre com a conta responsável pela ONG aprovada para editar a apresentação.</p>}
      <button type="button" className="btn" disabled={saving} onClick={() => open({ kind: "ngo", ngoId: snapshot?.ngoId ?? ngoId })}>Voltar à candidatura</button>
    </Panel>
  );
}
