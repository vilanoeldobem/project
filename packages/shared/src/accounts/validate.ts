/**
 * Validation for accounts (P13) and NGO applications (P12), shared by the client forms and the API
 * (IMPL-0011). CONFIRMADO: the four registration fields (DEC-038) and the three DEC-015 criteria.
 * Everything else here (lengths, nickname charset, field list of the application, tags, the 1-year
 * measurement) is PROPOSTA until the docs repository decides it (PEN-013, PEN-019, G08).
 * Error messages are user-facing pt-BR copy.
 */

import { lotById } from "../game/world";
import { validateExternalDonationUrl, type NgoPaymentMethod } from "../donations/contract";

export interface Registration {
  name: string;
  nickname: string;
  city: string;
  email: string;
}

export type Errors<T> = Partial<Record<keyof T, string>>;

/** Trims, turns control characters (NUL, ESC, line breaks…) into spaces and collapses whitespace. */
const clean = (v: unknown, max: number) =>
  // eslint-disable-next-line no-control-regex
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().replace(/\s+/g, " ").slice(0, max + 1) : "";

const NICKNAME_RE = /^[\p{L}\p{N}_][\p{L}\p{M}\p{N} ._'’-]*$/u;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,189}\.[^\s@]{2,}$/;

export function normaliseEmail(v: unknown): string {
  return clean(v, 254).toLowerCase();
}

export function validateRegistration(input: Partial<Record<keyof Registration, unknown>>): { value: Registration; errors: Errors<Registration> } {
  const value: Registration = {
    name: clean(input.name, 80),
    nickname: clean(typeof input.nickname === "string" ? input.nickname.normalize("NFC") : input.nickname, 20),
    city: clean(input.city, 60),
    email: normaliseEmail(input.email),
  };
  const errors: Errors<Registration> = {};
  if (value.name.length < 2 || value.name.length > 80) errors.name = "Digite seu nome (2 a 80 caracteres).";
  if (value.nickname.length > 20 || !NICKNAME_RE.test(value.nickname))
    errors.nickname = "Digite um nome de até 20 caracteres, começando com letra, número ou sublinhado.";
  if (value.city.length < 2 || value.city.length > 60) errors.city = "Digite sua cidade (2 a 60 caracteres).";
  if (!EMAIL_RE.test(value.email) || value.email.length > 254) errors.email = "Digite um e-mail válido.";
  return { value, errors };
}

/* --------------------------------------------------------------- NGO (P12) */

/** Action tags (DEC-028 "tags de atuação"; list is PROPOSTA). Labels are pt-BR. */
export const NGO_TAGS = {
  children: "Crianças",
  elderly: "Pessoas idosas",
  animals: "Animais",
  education: "Educação",
  health: "Saúde",
  food: "Alimentação",
  housing: "Moradia",
  environment: "Meio ambiente",
  culture: "Cultura",
  sport: "Esporte",
  disability: "Pessoas com deficiência",
  women: "Mulheres",
} as const;
export type NgoTag = keyof typeof NGO_TAGS;

export interface NgoProject {
  title: string;
  description: string;
}

interface NgoPresentation {
  summary: string;
  description: string;
  tags: NgoTag[];
  projects: NgoProject[];
}

export interface NgoPublicProfile extends NgoPresentation {
  city: string;
  website: string;
  contactEmail: string;
  socialLinks?: NgoSocialLinks;
}

export const NGO_SOCIAL_NETWORKS = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
} as const;

export type NgoSocialLinks = Partial<Record<keyof typeof NGO_SOCIAL_NETWORKS, string>>;

export interface NgoApplication extends NgoPresentation {
  socialLinks?: NgoSocialLinks;
  publishPresentationOnApproval?: true;
  peoplePer100Brl?: number;
  // 1. Dados da organização
  name: string;
  cnpj: string; // digits only
  openedOn: string; // YYYY-MM-DD
  city: string;
  // 2. Documentos e comprovações (declarations; document upload is not part of this version)
  declarations: { activeCnpj: boolean; oneYear: boolean; fundsConfirmable: boolean };
  fundsConfirmation: string;
  /**
   * How the organisation wants to receive donations (IMPL-0023, PROPOSTA). Absent means "abacatepay": older
   * applications and clients keep working. `donationUrl` is required (and validated) only for "external_link".
   */
  paymentMethod?: NgoPaymentMethod;
  donationUrl?: string;
  // 4. Revisão e envio
  lotId: string;
}

/** CNPJ check digits (Receita Federal algorithm). Rejects all-equal sequences. */
export function isValidCnpj(raw: string): boolean {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digit = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + w * Number(d[i]), 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digit(12) === Number(d[12]) && digit(13) === Number(d[13]);
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC day an ISO date names, or null when the text is not a real calendar day. */
function utcDay(iso: string): Date | null {
  if (!ISO_DAY.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  // Impossible dates (2021-02-29, 2020-04-31) would silently roll over to the next month.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? date : null;
}

/**
 * A date typed in the Brazilian order ("dd/mm/aaaa", or the eight digits alone) as the ISO day the API stores.
 * Null when the text is not a real calendar date.
 */
export function parseBrDate(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  const iso = `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
  return utcDay(iso) ? iso : null;
}

/** Groups up to eight typed digits as dd/mm/aaaa, without deciding whether the day exists. */
export function maskBrDate(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

/** An ISO day from the API ("aaaa-mm-dd") the way the UI writes dates ("dd/mm/aaaa"); empty when incomplete. */
export function formatBrDate(iso: string): string {
  return ISO_DAY.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
}

/** DEC-015 criterion 2 (≥ 1 year of existence), measured from the CNPJ opening date (PEN-013: PROPOSTA). */
export function isAtLeastOneYearOld(openedOn: string, today: Date): boolean {
  const opened = utcDay(openedOn);
  if (!opened) return false;
  const limit = new Date(Date.UTC(today.getUTCFullYear() - 1, today.getUTCMonth(), today.getUTCDate()));
  return opened <= limit;
}

export const MAX_NGO_PROJECTS = 20;

function validatePresentation(raw: Record<string, unknown>): { value: NgoPresentation; errors: Errors<NgoPresentation> } {
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t): t is NgoTag => typeof t === "string" && Object.hasOwn(NGO_TAGS, t)) : [];
  const submittedProjects = Array.isArray(raw.projects) ? raw.projects : [];
  const projects = submittedProjects
    .slice(0, MAX_NGO_PROJECTS)
    .map((p) => ({ title: clean((p as NgoProject)?.title, 80), description: clean((p as NgoProject)?.description, 400) }))
    .filter((p) => p.title || p.description);
  const value = { summary: clean(raw.summary, 280), description: clean(raw.description, 2000), tags: [...new Set(tags)].slice(0, 4), projects };
  const errors: Errors<NgoPresentation> = {};
  if (value.summary.length < 20 || value.summary.length > 280) errors.summary = "Escreva um resumo de 20 a 280 caracteres.";
  if (value.description.length < 50 || value.description.length > 2000) errors.description = "Descreva a organização (50 a 2000 caracteres).";
  if (value.tags.length === 0) errors.tags = "Escolha de 1 a 4 áreas de atuação.";
  if (submittedProjects.length > MAX_NGO_PROJECTS)
    errors.projects = `Você pode informar até ${MAX_NGO_PROJECTS} projetos.`;
  else if (projects.some((p) => p.title.length < 3 || p.title.length > 80 || p.description.length > 400))
    errors.projects = "Cada projeto precisa de um título (3 a 80 caracteres) e descrição de até 400.";
  return { value, errors };
}

function validateSocialLinks(input: unknown): { links?: NgoSocialLinks; error?: string } {
  if (input === undefined) return {};
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { error: "Informe os links das redes sociais nos campos indicados." };
  const links: NgoSocialLinks = {};
  for (const network of Object.keys(NGO_SOCIAL_NETWORKS) as Array<keyof NgoSocialLinks>) {
    const value = (input as Record<string, unknown>)[network];
    if (value === undefined || (typeof value === "string" && !value.trim())) continue;
    const text = typeof value === "string" ? value.trim() : "";
    const address = /^https?:\/\//i.test(text) ? text.replace(/^http:/i, "https:")
      : /^\/\//.test(text) ? `https:${text}` : `https://${text}`;
    const { url } = validateExternalDonationUrl(address);
    if (!url) return { error: `Informe um link HTTPS público e válido para ${NGO_SOCIAL_NETWORKS[network]}.` };
    links[network] = url;
  }
  return { links };
}

export function validatePublicNgoProfile(raw: Record<string, unknown>): { value: NgoPublicProfile; errors: Errors<NgoPublicProfile> } {
  const presentation = validatePresentation(raw);
  const city = clean(raw.city, 60);
  const website = typeof raw.website === "string" ? raw.website.trim() : "";
  const contactEmail = normaliseEmail(raw.contactEmail);
  const errors: Errors<NgoPublicProfile> = { ...presentation.errors };
  if (city.length < 2 || city.length > 60) errors.city = "Digite a cidade de atuação (2 a 60 caracteres).";
  if (website && !validateExternalDonationUrl(website).url) errors.website = "Informe um endereço HTTPS público da ONG.";
  if (contactEmail && (!EMAIL_RE.test(contactEmail) || contactEmail.length > 254)) errors.contactEmail = "Digite um e-mail institucional válido.";
  const social = validateSocialLinks(raw.socialLinks);
  if (social.error) errors.socialLinks = social.error;
  return { value: { ...presentation.value, city, website, contactEmail, ...(social.links ? { socialLinks: social.links } : {}) }, errors };
}

export function validateApplication(
  input: Partial<NgoApplication> | Record<string, unknown>,
  today: Date,
  requireImpact = false
): { value: NgoApplication; errors: Partial<Record<keyof NgoApplication, string>> } {
  const raw = input as Record<string, unknown>;
  const decl = (raw.declarations ?? {}) as Record<string, unknown>;
  const presentation = validatePresentation(raw);
  const value: NgoApplication = {
    name: clean(raw.name, 120),
    cnpj: clean(raw.cnpj, 20).replace(/\D/g, ""),
    openedOn: clean(raw.openedOn, 10),
    city: clean(raw.city, 60),
    declarations: { activeCnpj: decl.activeCnpj === true, oneYear: decl.oneYear === true, fundsConfirmable: decl.fundsConfirmable === true },
    fundsConfirmation: clean(raw.fundsConfirmation, 1000),
    ...presentation.value,
    lotId: clean(raw.lotId, 40),
  };
  const errors: Partial<Record<keyof NgoApplication, string>> = { ...presentation.errors };
  if (value.name.length < 3 || value.name.length > 120) errors.name = "Digite o nome da organização (3 a 120 caracteres).";
  if (!isValidCnpj(value.cnpj)) errors.cnpj = "CNPJ inválido. Confira os 14 números.";
  if (!isAtLeastOneYearOld(value.openedOn, today)) errors.openedOn = "A organização precisa ter pelo menos 1 ano de abertura (data do CNPJ).";
  if (value.city.length < 2 || value.city.length > 60) errors.city = "Digite a cidade da sede.";
  if (!value.declarations.activeCnpj || !value.declarations.oneYear || !value.declarations.fundsConfirmable)
    errors.declarations = "Confirme os três requisitos. A equipe da Vila vai verificar cada um.";
  if (value.fundsConfirmation.length < 20 || value.fundsConfirmation.length > 1000)
    errors.fundsConfirmation = "Explique como os recursos recebidos podem ser confirmados (20 a 1000 caracteres).";
  value.paymentMethod = raw.paymentMethod === "external_link" ? "external_link" : "abacatepay";
  value.donationUrl = "";
  if (raw.paymentMethod !== undefined && raw.paymentMethod !== value.paymentMethod)
    errors.paymentMethod = "Escolha AbacatePay ou um link próprio da organização.";
  if (value.paymentMethod === "external_link") {
    const link = validateExternalDonationUrl(raw.donationUrl);
    if (link.url) value.donationUrl = link.url;
    else errors.donationUrl = link.error;
  }
  const social = validateSocialLinks(raw.socialLinks);
  if (social.links) value.socialLinks = social.links;
  if (social.error) errors.socialLinks = social.error;
  if (raw.publishPresentationOnApproval === true) value.publishPresentationOnApproval = true;
  if (requireImpact || raw.peoplePer100Brl !== undefined) {
    const people = raw.peoplePer100Brl;
    if (typeof people === "number" && Number.isSafeInteger(people) && people >= 0) value.peoplePer100Brl = people;
    else errors.peoplePer100Brl = "Informe o número inteiro de pessoas impactadas a cada R$ 100 doados.";
  }
  // An id of the plan in force (the square or a ring): never parsed, so a new ring needs no change here.
  if (!lotById(value.lotId)) errors.lotId = "Escolha um terreno disponível.";
  return { value, errors };
}

/** Which form step (1–4) each field belongs to: lets the client jump to the first step with an error. */
export const APPLICATION_STEP: Record<keyof NgoApplication, 1 | 2 | 3 | 4> = {
  name: 1,
  cnpj: 1,
  openedOn: 1,
  city: 1,
  socialLinks: 1,
  publishPresentationOnApproval: 4,
  declarations: 2,
  fundsConfirmation: 2,
  summary: 3,
  description: 3,
  peoplePer100Brl: 3,
  tags: 3,
  projects: 3,
  paymentMethod: 2,
  donationUrl: 2,
  lotId: 4,
};
