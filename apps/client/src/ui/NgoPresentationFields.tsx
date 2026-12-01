import { MAX_NGO_PROJECTS, NGO_SOCIAL_NETWORKS, NGO_TAGS, type Errors, type NgoApplication, type NgoSocialLinks, type NgoTag } from "@vila/shared/accounts/validate";

import { Field } from "./Account";

type Presentation = Pick<NgoApplication, "summary" | "description" | "tags" | "projects">;

export function NgoSocialLinksFields({ links, error, onChange, disabled }: {
  links?: NgoSocialLinks;
  error?: string;
  onChange: (links: NgoSocialLinks) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="checks" disabled={disabled}>
      <legend>Redes sociais (opcionais)</legend>
      <p className="note">Pode colar o link sem https://.</p>
      {(Object.keys(NGO_SOCIAL_NETWORKS) as Array<keyof NgoSocialLinks>).map((network) => (
        <Field key={network} label={NGO_SOCIAL_NETWORKS[network]}>
          <input type="url" maxLength={500} value={links?.[network] ?? ""}
            onChange={(event) => onChange({ ...links, [network]: event.target.value })} />
        </Field>
      ))}
      {error && <span className="field__error" role="alert">{error}</span>}
    </fieldset>
  );
}

export function NgoPresentationFields({ value, errors, onChange, summaryLabel, disabled }: {
  value: Presentation;
  errors: Errors<Presentation>;
  onChange: (patch: Partial<Presentation>) => void;
  summaryLabel: string;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="checks">
      <Field label={summaryLabel} error={errors.summary}>
        <input value={value.summary} onChange={event => onChange({ summary: event.target.value })} maxLength={280} />
      </Field>
      <Field label="Sobre a organização *" error={errors.description}>
        <textarea value={value.description} onChange={event => onChange({ description: event.target.value })} maxLength={2000} rows={5} />
      </Field>
      <fieldset className={`checks${errors.tags ? " field--error" : ""}`}>
        <legend>Áreas de atuação (até 4) *</legend>
        <div className="look__options">
          {(Object.keys(NGO_TAGS) as NgoTag[]).map(tag => {
            const selected = value.tags.includes(tag);
            return (
              <button type="button" key={tag} className={`btn btn--chip${selected ? " is-on" : ""}`} aria-pressed={selected}
                disabled={!selected && value.tags.length >= 4}
                onClick={() => onChange({ tags: selected ? value.tags.filter(item => item !== tag) : [...value.tags, tag] })}>
                {NGO_TAGS[tag]}
              </button>
            );
          })}
        </div>
        {errors.tags && <span className="field__error" role="alert">{errors.tags}</span>}
      </fieldset>
      <fieldset className="checks">
        <legend>Projetos (opcional, até {MAX_NGO_PROJECTS})</legend>
        {value.projects.map((project, index) => (
          <div key={index} className="project">
            <input aria-label={`Título do projeto ${index + 1}`} placeholder="Título do projeto" value={project.title} maxLength={80}
              onChange={event => onChange({ projects: value.projects.map((item, i) => i === index ? { ...item, title: event.target.value } : item) })} />
            <textarea aria-label={`Descrição do projeto ${index + 1}`} placeholder="Descrição curta" value={project.description} maxLength={400} rows={2}
              onChange={event => onChange({ projects: value.projects.map((item, i) => i === index ? { ...item, description: event.target.value } : item) })} />
            <button type="button" className="btn btn--small" onClick={() => onChange({ projects: value.projects.filter((_, i) => i !== index) })}>
              Remover projeto {index + 1}
            </button>
          </div>
        ))}
        {value.projects.length < MAX_NGO_PROJECTS && (
          <button type="button" className="btn btn--small" onClick={() => onChange({ projects: [...value.projects, { title: "", description: "" }] })}>
            Adicionar projeto
          </button>
        )}
        {errors.projects && <span className="field__error" role="alert">{errors.projects}</span>}
      </fieldset>
    </fieldset>
  );
}
