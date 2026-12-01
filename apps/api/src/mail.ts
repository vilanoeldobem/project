/**
 * Transactional e-mail through Resend's HTTPS API (IMPL-0012, replaces the Cloudflare Email Service binding).
 * Sign-in links and NGO application notices in pt-BR, as plain text and HTML.
 * Addresses, links and the API key are never logged.
 */
import { HttpError } from "./http";
import type { Env } from "./api";
import type { ApplicationEmailStatus } from "@vila/shared/accounts/contract";

const RESEND_URL = "https://api.resend.com/emails";
/** Resend rejects requests without a User-Agent (403), and Workers' fetch does not send one by default. */
const USER_AGENT = "vilanoeldobem-api";
const SEND_TIMEOUT_MS = 8000;
const NOTICE_TIMEOUT_MS = 3000;
const DEFAULT_FROM = "acesso@vilanoeldobem.com.br";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Where the link opens: the game, or the backoffice dashboard for an admin who asked from it (IMPL-0015). */
export type LinkTarget = "game" | "dash";

export function loginEmail(link: string, nickname: string, target: LinkTarget = "game") {
  const subject = "Seu link para entrar na Vila Noel do Bem";
  const place = target === "dash" ? "no painel administrativo da Vila Noel do Bem" : "na Vila Noel do Bem";
  const text = [
    `Olá, ${nickname}!`,
    "",
    `Use o link abaixo para entrar ${place}. Ele vale por 15 minutos e só funciona uma vez:`,
    link,
    "",
    "Se não foi você que pediu, é só ignorar este e-mail.",
    "",
    "Vila Noel do Bem",
  ].join("\n");
  const html = `<p>Olá, ${escape(nickname)}!</p>
<p>Use o botão abaixo para entrar ${place}. Ele vale por 15 minutos e só funciona uma vez.</p>
<p><a href="${escape(link)}" style="display:inline-block;padding:12px 20px;background:#173D35;color:#FFF9ED;border-radius:10px;text-decoration:none;font-weight:700">${target === "dash" ? "Entrar no painel" : "Entrar na Vila"}</a></p>
<p style="color:#555">Se não foi você que pediu, é só ignorar este e-mail.</p>
<p>Vila Noel do Bem</p>`;
  return { subject, text, html };
}

/** True when the Worker has a Resend API key (secret `RESEND_API_KEY`); reported by `GET /health` as `mail`. */
export const mailConfigured = (env: Env) => Boolean(env.RESEND_API_KEY);

/**
 * Fail closed: the link is handed back to the caller (instead of only by e-mail) solely when the deployment
 * explicitly says it is local development or a test. A missing, misspelled or new environment name
 * ("staging") never returns it — returning it would let anyone sign in as anyone.
 */
const linkVisibleToCaller = (env: Env) => env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test";

/** Resend's machine-readable error name (`validation_error`, `rate_limit_exceeded`, …); never the message. */
async function errorName(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
  return typeof body?.name === "string" && /^[a-z_]{1,64}$/.test(body.name) ? body.name : "unknown";
}

/** Sends the sign-in link; returns it only in development/test (see `linkVisibleToCaller`). */
export async function sendLoginLink(env: Env, to: string, nickname: string, link: string, target: LinkTarget = "game"): Promise<string | undefined> {
  if (!mailConfigured(env)) {
    if (!linkVisibleToCaller(env)) throw new HttpError(503, "mail_unavailable");
    return link;
  }
  await deliver(env, to, loginEmail(link, nickname, target));
  return linkVisibleToCaller(env) ? link : undefined;
}

type Message = { subject: string; text: string; html: string };

async function deliver(env: Env, to: string, message: Message, key?: string) {
  const headers = new Headers({ Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": USER_AGENT });
  if (key) headers.set("Idempotency-Key", key);
  const body = JSON.stringify({ from: `Vila Noel do Bem <${env.MAIL_FROM || DEFAULT_FROM}>`, to: [to], ...message });
  const attempts = key ? 2 : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let response: Response;
    try {
      response = await fetch(RESEND_URL, { method: "POST", headers, body,
        signal: AbortSignal.timeout(key ? NOTICE_TIMEOUT_MS : SEND_TIMEOUT_MS) });
    } catch (error) {
      if (attempt < attempts) continue;
      console.error("mail_error", "network", error instanceof Error ? error.name : "unknown");
      throw new HttpError(503, "mail_unavailable");
    }
    if (response.ok) return;
    if (response.status >= 500 && attempt < attempts) {
      await response.body?.cancel().catch(() => undefined);
      continue;
    }
    console.error("mail_error", response.status, await errorName(response));
    throw new HttpError(503, "mail_unavailable");
  }
}

const NGO_NOTICES = {
  submitted: ["Recebemos sua candidatura de ONG", "A candidatura foi recebida e será analisada pela equipe da Vila."],
  resubmitted: ["Recebemos a atualização da sua candidatura", "A candidatura voltou para análise da equipe da Vila."],
  request_changes: ["A equipe da Vila pediu ajustes na candidatura", "Abra a candidatura para ler o que precisa ser ajustado e reenviar."],
  reject: ["Sua candidatura de ONG foi encerrada", "A candidatura foi encerrada pela equipe da Vila. Abra a candidatura para ler o motivo."],
  approve: ["Sua candidatura de ONG foi aprovada", "A casinha da organização já pode ser visitada na Vila."],
  withdraw: ["Sua ONG foi retirada da Vila", "A casinha saiu da Vila. Abra a candidatura para ler a mensagem da equipe."],
} as const;
type NgoNotice = keyof typeof NGO_NOTICES;

/** Called after the winning write commits. Delivery failure never changes the status of the saved application. */
export async function notifyNgoApplicant(env: Env, ngoId: string, name: string, event: NgoNotice, operation: string): Promise<ApplicationEmailStatus | undefined> {
  if (!mailConfigured(env)) return env.ENVIRONMENT === "production" || env.ENVIRONMENT === "staging" ? "failed" : undefined;
  try {
    const recipient = await env.DB!.prepare(`SELECT u.email FROM ngos n JOIN users u ON u.id = n.applicant_id
      WHERE n.id = ? AND u.verified_at IS NOT NULL AND u.files_deleting = 0`).bind(ngoId).first<{ email: string }>();
    if (!recipient) return "no_recipient";
    const [subject, description] = NGO_NOTICES[event];
    const link = new URL("/", env.GAME_ORIGIN ?? "https://play.vilanoeldobem.com.br").href;
    const guide = "Entre na Vila e abra Minhas ONGs para acompanhar sua candidatura.";
    const message = {
      subject,
      text: [`Organização: ${name}`, "", description, "", guide, link, "", "Vila Noel do Bem"].join("\n"),
      html: `<p>Organização: ${escape(name)}</p><p>${description}</p><p>${guide}</p><p><a href="${escape(link)}">Abrir a Vila</a></p>`,
    };
    await deliver(env, recipient.email, message, `ngo/${event}/${operation}`);
    return "accepted";
  } catch (error) {
    if (!(error instanceof HttpError)) console.error("ngo_mail_error", error instanceof Error ? error.name : "unknown");
    return "failed";
  }
}
