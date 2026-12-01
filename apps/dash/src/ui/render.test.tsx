/**
 * What each screen renders before any request answers (server-side render, no browser): the honest states, the
 * labels and roles the browser checks rely on (`scripts/verify.mjs`, `apps/client/scripts/verify-accounts.mjs`),
 * and the absence of anything that pretends to work.
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ApplicationDetail, Me, NgoPayment, UserSummary } from "@vila/shared/accounts/contract";
import type { ApplicationFile } from "@vila/shared/accounts/files";
import { BLOCK_MESSAGE_ERROR } from "@vila/shared/accounts/moderation";

import type { AdminSkin, AdminSkinPurchase } from "../lib/api";

import { dateTime } from "../lib/format";
import type { UserAction } from "../lib/moderation";

import { Applications, LogoRemovalConfirmation, Review } from "./Applications";
import { Audit } from "./Audit";
import { NgoPaymentConfig, PaidByDestination, previewOf } from "./Donations";
import { Lots, LotTable } from "./Lots";
import { Pending } from "./Pending";
import { Shell } from "./Shell";
import { PurchaseTable, SkinEditor, SkinTable, SkinUpload, Skins, uploadProblem } from "./Skins";
import { Blocked, NotAdmin, SignIn } from "./SignIn";
import { Flags, System } from "./System";
import { focusAfterAction, SanctionsNote, UserConfirmation, Users, UserTable } from "./Users";

const html = (el: ReactElement) => renderToStaticMarkup(el);
const count = (text: string, part: string) => text.split(part).length - 1;

describe("internal paid donation totals", () => {
  it("shows unavailable for an older overview and real zeros for an empty database", () => {
    const legacy = html(<PaidByDestination rows={undefined} />);
    expect(legacy).toContain("Totais por destino indisponíveis");
    expect(legacy).not.toContain("<table");
    const empty = html(<PaidByDestination rows={[{ scope: "total", ngo_id: null, ngo_name: null, pix_count: 0, pix_gross_cents: 0, proof_count: 0, proof_amount_cents: 0 }]} />);
    expect(empty).toContain("Total geral");
    expect(empty).toContain("0,00");
  });

  it("renders paid Pix and manual proof separately for an NGO", () => {
    const row = { scope: "ngo" as const, ngo_id: "fixture", ngo_name: "Associação Exemplo", pix_count: 1, pix_gross_cents: 725, proof_count: 1, proof_amount_cents: 500 };
    const page = html(<PaidByDestination rows={[row]} />);
    expect(page).toContain("Associação Exemplo");
    expect(page).toContain('data-label="Bruto Pix"');
    expect(page).toContain("7,25");
    expect(page).toContain('data-label="Valor documentado"');
    expect(page).toContain("5,00");
    expect(html(<PaidByDestination rows={[{ ...row, ngo_id: null, ngo_name: null }]} />)).toContain("ONG sem vínculo");
  });
});
const ADMIN: Me = { id: "u1", name: "Ana Lima", nickname: "ana_lima", city: "Recife", email: "ana@example.com", role: "admin" };

const DETAIL: ApplicationDetail = {
  application: {
    id: "3f2b8c1e-9a4d-4e6f-8b1a-0c2d3e4f5a6b",
    name: "Associação Exemplo",
    cnpj: "11222333000181",
    openedOn: "2020-03-10",
    city: "São Paulo",
    declarations: { activeCnpj: true, oneYear: true, fundsConfirmable: true },
    fundsConfirmation: "Extratos mensais da conta da organização.",
    summary: "Apoio escolar para crianças do bairro.",
    description: "Reforço escolar, leitura e atividades culturais no contraturno.",
    tags: ["children", "education"],
    projects: [{ title: "Leitura em roda", description: "Encontros semanais." }],
    lotId: "plaza-03",
    status: "submitted",
    revision: 2,
    reviewNote: null,
    createdAt: "2026-11-10T12:00:00.000Z",
    updatedAt: "2026-11-11T12:00:00.000Z",
  },
  applicant: { nickname: "ong_teste" },
  history: [{ at: "2026-11-10T12:00:00.000Z", action: "ngo.submit", detail: null, actor: "ong_teste" }],
  files: [],
};
const review = (over: Partial<ApplicationDetail["application"]>, rest: Partial<ApplicationDetail> = {}, filesOn = true) =>
  html(<Review id={DETAIL.application.id} d={{ ...DETAIL, ...rest, application: { ...DETAIL.application, ...over } }} filesOn={filesOn} onDetail={() => {}} />);

const LOGO: ApplicationFile = { id: "aaaaaaaa-0000-4000-8000-000000000001", kind: "logo", contentType: "image/png", size: 186_368, createdAt: "2026-11-10T12:05:00.000Z" };
const PDF: ApplicationFile = { id: "aaaaaaaa-0000-4000-8000-000000000002", kind: "document", contentType: "application/pdf", size: 1_572_864, createdAt: "2026-11-10T12:06:00.000Z" };
const SCAN: ApplicationFile = { id: "aaaaaaaa-0000-4000-8000-000000000003", kind: "document", contentType: "image/jpeg", size: 734, createdAt: "2026-11-11T09:00:00.000Z" };

describe("sign-in", () => {
  it("asks only for the e-mail and offers no account creation", () => {
    const page = html(<SignIn />);
    expect(page).toContain("<h1>Entrar</h1>");
    expect(page).toContain("E-mail da sua conta");
    expect(page).toMatch(/<button class="btn btn--primary" disabled="">Enviar link de acesso<\/button>/);
    expect(count(page, "<input")).toBe(1);
    expect(count(page, 'src="/logo-vilanoeldobem.png"')).toBe(1);
    expect(page).toContain('alt="Vila Noel do Bem"');
    expect(page).not.toMatch(/Criar conta<\/button>|<nav/);
  });

  it("shows why the person is back at sign-in", () => {
    expect(html(<SignIn notice="Sua sessão terminou. Entre de novo." />)).toMatch(/role="alert"[^>]*>Sua sessão terminou/);
  });

  it("gives a signed-in non-admin a refusal and a way out, nothing else", () => {
    const page = html(<NotAdmin user={{ ...ADMIN, role: "player" }} onSignOut={() => {}} />);
    expect(page).toContain("<h1>Apenas administradores</h1>");
    expect(count(page, "<button")).toBe(1);
    expect(page).toContain(">Sair</button>");
    expect(page).not.toMatch(/<nav|<a |<table|ana@example\.com|Ana Lima/);
    // Nobody is told a role was taken unless it was.
    expect(page).not.toMatch(/foi retirado|data-state="demoted"/);
  });

  it("tells an administrator demoted while using the dashboard what happened, with the same single way out", () => {
    const page = html(<NotAdmin user={{ ...ADMIN, role: "player" }} demoted onSignOut={() => {}} />);
    expect(page).toContain("<h1>Apenas administradores</h1>");
    expect(page).toMatch(/<p role="alert" data-state="demoted">O papel de administrador de @ana_lima foi retirado enquanto o painel estava aberto\./);
    expect([count(page, "<button"), page.includes(">Sair</button>")]).toEqual([1, true]);
    expect(page).not.toMatch(/<nav|<a |<table|ana@example\.com|Ana Lima/);
  });

  it("shows a blocked account that it is blocked and the message as written, with only a way out (IMPL-0021)", () => {
    const message = "Sua conta foi bloqueada por desrespeitar outras pessoas.\nFale com a equipe se achar que foi um engano.";
    const page = html(<Blocked user={{ ...ADMIN, role: "player", blocked: { message, at: "2026-11-12T10:00:00.000Z" } }} onSignOut={() => {}} />);
    expect(page).toContain("<h1>Conta bloqueada</h1>");
    expect(page).toContain('data-state="blocked"');
    expect(page).toContain("A conta @ana_lima foi bloqueada pela administração da Vila");
    expect(page).toContain(`<strong>Mensagem da administração</strong> (${dateTime("2026-11-12T10:00:00.000Z")}):`);
    // Word for word, line break included (the style keeps it); nothing of it is interpreted.
    expect(page).toContain(`<p class="message" data-field="block-message">${message}</p>`);
    expect([count(page, "<button"), page.includes(">Sair</button>")]).toEqual([1, true]);
    // No dashboard: no menu, no link, no table, no field; and never the e-mail or the name.
    expect(page).not.toMatch(/<nav|<a |<table|<input|<textarea|ana@example\.com|Ana Lima/);
    // The same screen whatever the role the API reports.
    expect(html(<Blocked user={{ ...ADMIN, blocked: { message, at: "2026-11-12T10:00:00.000Z" } }} onSignOut={() => {}} />)).not.toMatch(/<nav|<a |<table/);
    // Markup in a message is text.
    expect(html(<Blocked user={{ ...ADMIN, role: "player", blocked: { message: "<b>oi</b> <script>x</script>", at: "" } }} onSignOut={() => {}} />)).toContain("&lt;b&gt;oi&lt;/b&gt; &lt;script&gt;x&lt;/script&gt;");
    // The API could not read the message (a block lifted at that instant): still blocked, still only a way out.
    const bare = html(<Blocked user={{ ...ADMIN, role: "player", blocked: { message: "", at: "" } }} onSignOut={() => {}} />);
    expect([bare.includes("<h1>Conta bloqueada</h1>"), bare.includes('data-field="block-message"'), count(bare, "<button")]).toEqual([true, false, 1]);
  });
});

describe("shell", () => {
  it("lists every section, marks the current one and never shows the e-mail or the name", () => {
    const page = html(
      <Shell route={{ section: "audit" }} user={ADMIN} onSignOut={() => {}}>
        <p>conteúdo</p>
      </Shell>
    );
    for (const [href, label] of [["#/applications", "Candidaturas"], ["#/lots", "ONGs e terrenos"], ["#/skins", "Skins"], ["#/audit", "Auditoria"], ["#/users", "Usuários e permissões"], ["#/system", "Sistema"], ["#/pending", "Pendentes"]])
      expect(page).toContain(`href="${href}"`), expect(page).toContain(`>${label}</a>`);
    expect(page).toContain('<nav class="menu" aria-label="Seções">');
    expect(page).toContain('<a href="#/audit" aria-current="page">Auditoria</a>');
    expect(count(page, 'aria-current="page"')).toBe(1);
    expect(page).toContain("@ana_lima");
    expect(page).not.toMatch(/ana@example\.com|Ana Lima/);
    expect(count(page, 'src="/logo-vilanoeldobem.png"')).toBe(1);
    // The first focusable element is the skip link.
    expect(page.indexOf("Pular para o conteúdo")).toBeLessThan(page.indexOf("<nav"));
  });

  it("says there is no session while accounts are off", () => {
    const page = html(
      <Shell route={{ section: "system" }} user={null} onSignOut={() => {}}>
        <p>conteúdo</p>
      </Shell>
    );
    expect(page).toContain("Sem sessão");
    expect(page).not.toContain(">Sair</button>");
  });
});

it("links the exact current application on each lot and keeps public rows free of review links", () => {
  const id = DETAIL.application.id;
  const page = html(<LotTable rows={[
    { id: "plaza-01", state: "available", ngo_name: null },
    { id: "plaza-02", state: "published", ngo_name: "Casa pública" },
    { id: "plaza-03", state: "published", ngo_name: "Associação", applicationId: id, applicationStatus: "published" },
  ]} />);
  expect(count(page, 'href="#/applications/')).toBe(1);
  expect(page).toContain(`href="#/applications/${id}">Aprovada e publicada</a>`);
  expect(page).toContain("Casa pública");
});

describe("sections with accounts off", () => {
  it("say why they are empty, with no data and no button", () => {
    for (const [name, page] of [
      ["applications", html(<Applications locked />)],
      ["audit", html(<Audit locked />)],
      ["users", html(<Users locked />)],
      ["skins", html(<Skins locked skinsOn />)],
    ] as const) {
      expect([name, count(page, 'data-state="accounts-off"')]).toEqual([name, 1]);
      expect([name, page.includes("Contas desligadas")]).toEqual([name, true]);
      expect([name, count(page, "<button"), count(page, "<table")]).toEqual([name, 0, 0]);
    }
    expect(html(<Lots locked />)).toContain('data-state="accounts-off"');
  });

  it("keep the sanction policy as a PROPOSTA note, and offer no action before the accounts are read", () => {
    for (const page of [html(<Users locked />), html(<Users locked={false} accountId="u1" />)]) {
      expect(page).toContain("PROPOSTA (IMPL-0021): bloqueio de conta — política de sanções pendente");
      for (const text of ["OQ-11", "DEC-037", "<code>ACCOUNT_BLOCK_ENABLED</code>", "pergunta aberta para o dono do produto", "não tem prazo nem", "não é avisada por e-mail"]) expect(page).toContain(text);
      expect(count(page, 'data-state="pending"')).toBe(1);
      expect(count(page, "<button")).toBe(0);
      // Whether the block is on is said only once the API has said it.
      expect(page).not.toContain("data-flag-note");
    }
  });
});

describe("accounts: roles and block (IMPL-0021)", () => {
  /**
   * What the list endpoint would look like if it ever leaked personal data: the e-mail and the name are in the
   * fixture on purpose, to prove that nothing on screen comes from them.
   */
  const account = (over: Partial<UserSummary> & { name: string; email: string }): UserSummary => ({ id: "", nickname: "", role: "player", city: "Recife", createdAt: "2026-11-01T12:00:00.000Z", verified: true, blocked: false, ...over });
  const SELF = account({ id: "a0000000-0000-4000-8000-000000000001", nickname: "ana_lima", role: "admin", name: "Ana Lima", email: "ana@example.com" });
  const OTHER_ADMIN = account({ id: "c0000000-0000-4000-8000-000000000003", nickname: "caio", role: "admin", name: "Caio Souza", email: "caio@example.com", city: "Olinda" });
  const PLAYER = account({ id: "b0000000-0000-4000-8000-000000000002", nickname: "bia", name: "Beatriz Rocha", email: "bia@example.com", verified: false });
  const BLOCKED = account({ id: "d0000000-0000-4000-8000-000000000004", nickname: "dani", name: "Daniela Reis", email: "dani@example.com", blocked: true });
  const ALL = [SELF, OTHER_ADMIN, PLAYER, BLOCKED];
  const PERSONAL = /ana@example\.com|caio@example\.com|bia@example\.com|dani@example\.com|Ana Lima|Caio Souza|Beatriz Rocha|Daniela Reis|@example|mailto:/;

  const table = (blockOn: boolean, selfId: string | undefined = SELF.id, users = ALL) => html(<UserTable users={users} selfId={selfId} blockOn={blockOn} onAction={() => {}} />);
  /** The HTML of one account's row. */
  const rowOf = (page: string, user: UserSummary) => {
    const start = page.indexOf(`<tr role="row" data-row="${user.id}">`);
    expect(start).toBeGreaterThan(-1);
    return page.slice(start, page.indexOf("</tr>", start));
  };
  const buttons = (row: string) => [...row.matchAll(/<button type="button" class="btn btn--small"( disabled="")? data-action="([a-z]+)" aria-label="([^"]+)">([^<]+)<\/button>/g)].map((m) => `${m[4]} [${m[2]}] (${m[3]})${m[1] ? " disabled" : ""}`);

  it("shows nickname, shared role label, city, verification and the block, and never an e-mail or a name", () => {
    const page = table(true);
    expect(page).toContain("<caption>Contas</caption>");
    for (const column of ["Nome na Vila", "Papel", "Cidade", "Criada em", "Confirmação por e-mail", "Situação", "Ações"]) expect(page).toContain(`<th scope="col" role="columnheader">${column}</th>`);
    const cells = (user: UserSummary) => [...rowOf(page, user).matchAll(/<td role="cell" data-label="([^"]+)">(.*?)<\/td>/g)].slice(0, 6).map((m) => `${m[1]}: ${m[2]}`);
    const nameCell = (user: UserSummary, name = user.nickname) => `Nome na Vila: <div>${name}<br/><code class="muted" title="ID da conta">${user.id}</code></div>`;
    expect(cells(SELF)).toEqual([nameCell(SELF, "ana_lima (você)"), 'Papel: <span class="nowrap">Administrador</span>', "Cidade: Recife", `Criada em: ${dateTime(SELF.createdAt)}`, "Confirmação por e-mail: Confirmada", "Situação: —"]);
    expect(cells(OTHER_ADMIN)).toEqual([nameCell(OTHER_ADMIN), 'Papel: <span class="nowrap">Administrador</span>', "Cidade: Olinda", `Criada em: ${dateTime(OTHER_ADMIN.createdAt)}`, "Confirmação por e-mail: Confirmada", "Situação: —"]);
    expect(cells(PLAYER)).toEqual([nameCell(PLAYER), 'Papel: <span class="nowrap">Padrão</span>', "Cidade: Recife", `Criada em: ${dateTime(PLAYER.createdAt)}`, "Confirmação por e-mail: Pendente", "Situação: —"]);
    expect(cells(BLOCKED).slice(1)).toEqual(['Papel: <span class="nowrap">Padrão</span>', "Cidade: Recife", `Criada em: ${dateTime(BLOCKED.createdAt)}`, "Confirmação por e-mail: Confirmada", 'Situação: <span class="status" data-status="blocked">Bloqueada</span>']);
    expect(count(page, "Bloqueada")).toBe(1);
    // The old local label is gone: the role reads as the shared contract says.
    expect(page).not.toContain("Jogador");
    for (const flag of [true, false]) expect(table(flag)).not.toMatch(PERSONAL);
  });

  it("offers no role change and no block on one's own row, and says why", () => {
    for (const blockOn of [true, false]) {
      const row = rowOf(table(blockOn), SELF);
      expect([blockOn, count(row, "<button")]).toEqual([blockOn, 0]);
      expect(row).toContain('<span class="muted">Você não pode mudar o próprio papel.</span>');
    }
    expect(rowOf(table(true), SELF)).toContain("Também não pode bloquear a própria conta.");
    // The same account is an ordinary row for another administrator.
    expect(buttons(rowOf(table(true, OTHER_ADMIN.id), SELF))).toEqual(["Tornar padrão [demote] (Tornar padrão: @ana_lima)"]);
  });

  it("offers no block on an administrator's row, and says to remove the role first", () => {
    const row = rowOf(table(true), OTHER_ADMIN);
    expect(buttons(row)).toEqual(["Tornar padrão [demote] (Tornar padrão: @caio)"]);
    expect(row).toContain('<span class="muted">Remova o papel de administrador antes de bloquear esta conta.</span>');
    expect(row).not.toMatch(/Bloquear conta|data-action="block"/);
  });

  it("hides the block with the flag off but still offers the unblock", () => {
    const on = table(true), off = table(false);
    expect(buttons(rowOf(on, PLAYER))).toEqual(["Tornar administrador [promote] (Tornar administrador: @bia)", "Bloquear conta [block] (Bloquear conta: @bia)"]);
    expect(buttons(rowOf(off, PLAYER))).toEqual(["Tornar administrador [promote] (Tornar administrador: @bia)"]);
    expect([count(on, 'data-action="block"'), count(off, 'data-action="block"'), off.includes("Bloquear conta")]).toEqual([1, 0, false]);
    for (const page of [on, off]) {
      expect(buttons(rowOf(page, BLOCKED))).toEqual(["Desbloquear [unblock] (Desbloquear: @dani)"]);
      expect(rowOf(page, BLOCKED)).toContain("Desbloqueie a conta antes de torná-la administradora.");
    }
    // With the flag off nobody is told to remove a role in order to block.
    expect(off).not.toContain("Remova o papel de administrador");
  });

  it("offers nothing when it does not know who is signed in, and disables every action while a request is out", () => {
    const anonymous = html(<UserTable users={ALL} selfId={undefined} blockOn onAction={() => {}} />);
    expect(count(anonymous, "<button")).toBe(0);
    const busy = html(<UserTable users={ALL} selfId={SELF.id} blockOn busy onAction={() => {}} />);
    expect([count(busy, "<button"), count(busy, 'disabled=""')]).toEqual([4, 4]);
  });

  it("opens the confirmation and shows the result right below the row they are about", () => {
    const page = html(<UserTable users={ALL} selfId={SELF.id} blockOn onAction={() => {}} detailOf={(u) => (u.id === PLAYER.id ? <p>detalhe de {u.nickname}</p> : undefined)} />);
    expect(count(page, 'class="table__detail"')).toBe(1);
    expect(page.slice(page.indexOf(`data-row="${PLAYER.id}"`))).toMatch(/^[^]*?<\/tr><tr role="row" class="table__detail"><td role="cell" colSpan="7">\s*<p>detalhe de bia<\/p><\/td><\/tr>/i);
  });

  const confirmation = (action: UserAction, props: Partial<Parameters<typeof UserConfirmation>[0]> = {}) => html(<UserConfirmation action={action} nickname="bia" userId={PLAYER.id} onConfirm={() => {}} onCancel={() => {}} {...props} />);
  const confirmButtons = (page: string) => [...page.matchAll(/<button type="button" class="btn[^"]*"( disabled="")?[^>]*>([^<]+)<\/button>/g)].map((m) => `${m[2]}${m[1] ? " (disabled)" : ""}`);

  it("asks to confirm a role change in a second step that names the account and states the consequence", () => {
    const promote = confirmation("promote");
    expect(promote).toMatch(/<section class="confirm" data-confirm="promote" aria-labelledby="([^"]+)"><h3 id="\1" tabindex="-1">Tornar @bia administrador\?<\/h3>/);
    expect(promote).toContain("@bia terá acesso a este painel e poderes de moderação no jogo");
    expect(promote).toMatch(/<label class="check"><input type="checkbox"\/>Confirmo que @bia deve ser administrador<\/label>/);
    const demote = confirmation("demote");
    expect(demote).toContain('data-confirm="demote"');
    expect(demote).toContain("Tornar @bia padrão?");
    expect(demote).toContain("@bia perderá o acesso a este painel");
    for (const [page, label] of [[promote, "Tornar administrador"], [demote, "Tornar padrão"]] as const) {
      // Nothing can be sent before the tick: the button starts disabled, and there is a way back.
      expect(confirmButtons(page)).toEqual([`${label} (disabled)`, "Cancelar"]);
      expect(page).toContain('title="Confirme antes de continuar"');
      // Not a form: no implicit submission by Enter, and no text to write for a role change.
      expect(page).not.toMatch(/<form|<textarea|type="submit"/);
    }
  });

  it("asks for the message to the person before a block, labelled as something they will read, and states the effect", () => {
    const page = confirmation("block");
    expect(page).toContain('data-confirm="block"');
    expect(page).toContain("Bloquear a conta de @bia?");
    expect(page).toContain('<span class="field__label">Mensagem para a pessoa (ela vai ler)</span>');
    expect(page).toContain("De 10 a 1000 caracteres. A pessoa lê este texto como foi escrito, ao tentar entrar. Não é uma anotação interna");
    expect(count(page, "<textarea")).toBe(1);
    for (const effect of ["Todas as sessões de @bia são encerradas", "só consegue ler a mensagem abaixo, sair e excluir a própria conta", "vale até um administrador desbloquear"]) expect(page).toContain(effect);
    expect(page).toContain("Confirmo o bloqueio e sei que @bia vai ler esta mensagem");
    expect(confirmButtons(page)).toEqual(["Bloquear conta (disabled)", "Cancelar"]);
    expect(page).not.toMatch(/<form|type="submit"/);
    // The unblock is confirmed too, with nothing to write.
    const unblock = confirmation("unblock");
    expect(unblock).toContain("Desbloquear a conta de @bia?");
    expect(confirmButtons(unblock)).toEqual(["Desbloquear (disabled)", "Cancelar"]);
    expect(unblock).not.toContain("<textarea");
  });

  it("shows a refusal inside the confirmation, the field's own error by the field, and locks everything while sending", () => {
    const refused = confirmation("demote", { error: "Esta pessoa é a única administradora. A Vila precisa de pelo menos um administrador." });
    expect(refused).toMatch(/<p class="error" role="alert">Esta pessoa é a única administradora\. A Vila precisa de pelo menos um administrador\.<\/p>/);
    const field = confirmation("block", { fieldError: BLOCK_MESSAGE_ERROR, message: "curta" });
    expect(field).toContain(`<span class="field__error" role="alert">${BLOCK_MESSAGE_ERROR}</span>`);
    expect(field).toContain(">curta</textarea>");
    const busy = confirmation("block", { busy: true, message: "Mensagem para a pessoa." });
    expect(confirmButtons(busy)).toEqual(["Enviando… (disabled)", "Cancelar (disabled)"]);
    expect(busy).toMatch(/<textarea disabled=""/);
    expect(busy).toMatch(/<input type="checkbox" disabled=""\/>/);
  });

  it("sends the focus to the result line, not to the row, after a refusal that makes the list be read again", () => {
    // Done: the row already shows what the API answered, so its first button keeps the focus.
    expect(focusAfterAction({ ok: true })).toBe("row");
    // Refused as out of date: the buttons of that row are about to change or leave with the row. A focused
    // button that unmounts drops the focus to <body>; the result line stays (it is focusable and announced).
    expect(focusAfterAction({ ok: false })).toBe("outcome");
    const page = html(<UserTable users={ALL} selfId={SELF.id} blockOn onAction={() => {}} detailOf={(u) => (u.id === PLAYER.id ? <p role="alert" tabIndex={-1} data-outcome="error">recusado</p> : undefined)} />);
    expect(page).toContain('<p role="alert" tabindex="-1" data-outcome="error">recusado</p>');
  });

  it("says in the PROPOSTA note whether the block works in this API", () => {
    const on = html(<SanctionsNote blockOn />), off = html(<SanctionsNote blockOn={false} />);
    expect(on).toContain('<p data-flag-note="on">Nesta API o bloqueio está ligado.</p>');
    expect(off).toContain('data-flag-note="off"');
    expect(off).toContain("não é possível bloquear contas. Um bloqueio já registrado continua valendo e pode ser desfeito aqui.");
    for (const page of [on, off]) expect([count(page, 'data-state="pending"'), page.includes("OQ-11"), count(page, "<button")]).toEqual([1, true, 0]);
  });
});

describe("pending areas", () => {
  it("are three labelled notes: no button, no link, no number", () => {
    const page = html(<Pending />);
    expect(count(page, 'data-state="pending"')).toBe(3);
    for (const title of ["Doações", "Indicadores", "Documentos e logos das ONGs"]) expect(page).toContain(`>${title}</strong>`);
    for (const id of ["PEN-004", "PEN-006", "IMPL-0002", "DEC-027", "PEN-019", "OQ-12", "IMPL-0017"]) expect(page).toContain(id);
    expect(page).not.toMatch(/<button|<a |<input|R\$|\d+%/);
  });

  it("say that uploads exist behind a flag and what is still undecided, without naming a document", () => {
    const page = html(<Pending />);
    expect(page).not.toContain("ainda não recebe arquivos");
    expect(page).toContain("<code>NGO_FILES_ENABLED</code>");
    expect(page).toContain("desligada em produção");
    expect(page).toContain("quais documentos uma ONG deve enviar (PEN-019)");
    expect(page).toContain("por quanto tempo os arquivos ficam guardados (OQ-12)");
    expect(page).toContain("nenhum documento é exigido");
    expect(page).not.toMatch(/estatuto|\bata\b|certid|comprovante|balanço/i);
  });
});

describe("system", () => {
  it("links to the realtime server instead of reading it", () => {
    const page = html(<System />);
    expect(page).toMatch(/<a class="btn btn--small" href="http:\/\/localhost:8788\/health" target="_blank" rel="noopener noreferrer">/);
    expect(page).toContain("http://localhost:8787");
  });

  it("shows the two moderation flags the same way as the other flags (IMPL-0021)", () => {
    const page = html(<Flags config={{ accounts: true, quests: false, files: true, withdrawal: false, moderation: { presence: false, block: true } }} />);
    const lines = [...page.matchAll(/<dt>([^<]+) <code class="muted">([^<]+)<\/code><\/dt><dd data-flag="([^"]+)">([^<]+)<\/dd>/g)].map((m) => [m[1], m[2], m[3], m[4]]);
    expect(lines).toEqual([
      ["Contas, XP no servidor, candidaturas e análise", "accounts", "accounts", "Ligado"],
      ["Missões narrativas quests-v1 (PROPOSTA)", "quests", "quests", "Desligado"],
      ["Logo e documentos nas candidaturas (PROPOSTA)", "files", "files", "Ligado"],
      ["Retirada de ONG publicada (PROPOSTA)", "withdrawal", "withdrawal", "Desligado"],
      ["Remoção de visitante de uma sala do jogo (PROPOSTA)", "moderation.presence", "moderation.presence", "Desligado"],
      ["Bloqueio de conta (PROPOSTA)", "moderation.block", "moderation.block", "Ligado"],
    ]);
    // Never the raw group, and an API that sends nothing says so.
    expect(page).not.toMatch(/\{|&quot;/);
    expect(html(<Flags config={{}} />)).toContain("A API não informou nenhuma bandeira.");
  });
});

describe("link to one application (IMPL-0021)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says the application was not found for a malformed address, with the way back and without asking the API", () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const page = html(<Applications unknown locked={false} accountId={ADMIN.id} />);
    expect(page).toContain('<h1 tabindex="-1">Candidatura não encontrada</h1>');
    expect(page).toMatch(/data-state="not-found"><strong class="notice__title">Candidatura não encontrada\.<\/strong>/);
    expect(page).toContain('href="#/applications">Voltar à lista</a>');
    expect(page).not.toMatch(/Carregando|<button|<textarea/);
    expect(fetched).not.toHaveBeenCalled();
    // With accounts off the section keeps its honest "contas desligadas" state.
    expect(html(<Applications unknown locked />)).toContain('data-state="accounts-off"');
  });

  it("opens the detail of a well-formed id (a loading state first, never a blank screen)", () => {
    const page = html(<Applications id={DETAIL.application.id} locked={false} accountId={ADMIN.id} />);
    expect(page).toContain('<h1 tabindex="-1">Carregando…</h1>');
    expect(page).toContain('href="#/applications">Voltar à lista</a>');
    expect(page).not.toContain("não encontrada");
  });
});

describe("review of an application", () => {
  it("explains pending account erasure and keeps only rejection enabled for an open application", () => {
    const page = review({}, { applicant:{ nickname:"ong_teste",deletionPending:true } });
    expect(page).toContain('data-state="deletion-pending"');
    expect(page).toContain("Exclusão da conta pendente");
    expect(page).toContain("rejeitar libera o terreno sem cancelar a exclusão");
    for (const action of ["Iniciar análise","Aprovar","Pedir ajustes"])
      expect(page).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${action}</button>`));
    expect(page).toMatch(/<button class="btn">Rejeitar<\/button>/);
    expect(page).toContain('<fieldset class="checks" disabled="">');
  });

  it("shows the evidence, the three checks and the applicant by nickname only", () => {
    const page = review({});
    expect(page).toContain('<span class="status" data-status="submitted">Candidatura enviada</span>');
    expect(page).toContain("Terreno 3 · versão 2 · enviada por @ong_teste");
    for (const text of ["11222333000181", "10/03/2020", "Crianças, Educação", "Leitura em roda", "Verificação dos 3 requisitos (DEC-015)"]) expect(page).toContain(text);
    expect(count(page, 'type="checkbox"')).toBe(3);
    for (const label of ["CNPJ ativo (consultado na Receita Federal)", "Pelo menos 1 ano de existência", "Forma confiável de confirmar os recursos"]) expect(page).toContain(label);
    expect(page).toContain("Candidatura enviada · @ong_teste");
    expect(page).toContain('href="#/applications">Voltar à lista</a>');
  });

  it("offers each action only in the states that allow it, and approval only after the checks", () => {
    const buttons = (page: string) => [...page.matchAll(/<button class="btn[^"]*"( disabled="")?[^>]*>([^<]+)<\/button>/g)].map((m) => `${m[2]}${m[1] ? " (disabled)" : ""}`);
    expect(buttons(review({ status: "submitted" }))).toEqual(["Iniciar análise", "Aprovar (disabled)", "Pedir ajustes", "Rejeitar"]);
    expect(buttons(review({ status: "under_review" }))).toEqual(["Aprovar (disabled)", "Pedir ajustes", "Rejeitar"]);
    expect(buttons(review({ status: "changes_requested" }))).toEqual(["Rejeitar"]);
    expect(buttons(review({ status: "published" }))).toEqual([]);
    expect(buttons(review({ status: "rejected" }))).toEqual([]);
    expect(review({ status: "submitted" })).toContain("Mensagem para a organização (obrigatória para pedir ajustes ou não aprovar)");
    expect(review({ status: "published" })).not.toContain("<textarea");
  });

  it("shows the last message sent to the organisation", () => {
    expect(review({ status: "changes_requested", reviewNote: "Envie o relatório de 2025." })).toMatch(/Última mensagem enviada<\/strong><p>Envie o relatório de 2025\.<\/p>/);
  });
});

describe("withdrawal of a published NGO (IMPL-0020, PROPOSTA)", () => {
  const MESSAGE = "A organização pediu para sair da Vila.";
  const withdrawalReview = (over: Partial<ApplicationDetail["application"]>, rest: Partial<ApplicationDetail> = {}, withdrawalOn = true, accountId: string | undefined = ADMIN.id) =>
    html(<Review id={DETAIL.application.id} d={{ ...DETAIL, ...rest, application: { ...DETAIL.application, ...over } }} filesOn withdrawalOn={withdrawalOn} accountId={accountId} onDetail={() => {}} />);
  const buttons = (page: string) => [...page.matchAll(/<button class="btn[^"]*"( disabled="")?[^>]*>([^<]+)<\/button>/g)].map((m) => `${m[2]}${m[1] ? " (disabled)" : ""}`);

  it("offers the action only for a published NGO and only when the API has it on", () => {
    expect(buttons(withdrawalReview({ status: "published" }))).toEqual(["Retirar da Vila (disabled)"]);
    expect(buttons(withdrawalReview({ status: "published" }, {}, false))).toEqual([]);
    expect(withdrawalReview({ status: "published" }, {}, false)).not.toContain("<textarea");
    for (const status of ["submitted", "under_review", "changes_requested", "rejected", "withdrawn"] as const)
      expect([status, buttons(withdrawalReview({ status })).includes("Retirar da Vila (disabled)"), withdrawalReview({ status }).includes('data-action="withdraw"')]).toEqual([status, false, false]);
  });

  it("names the text as a message the organisation reads, says what cannot be undone and asks to confirm", () => {
    const page = withdrawalReview({ status: "published" });
    expect(page).toContain('data-action="withdraw"');
    expect(page).toContain("Mensagem para a organização (obrigatória, de 10 a 1000 caracteres)");
    expect(page).toContain("A organização lê este texto como foi escrito");
    expect(page).toContain("Não é uma anotação interna");
    expect(page).toContain('data-state="withdrawal-proposal"');
    expect(page).toContain("PROPOSTA (IMPL-0020)");
    for (const effect of ["O painel não tem como desfazer", "não consegue enviar outra candidatura", "o CNPJ continua em uso"]) expect(page).toContain(effect);
    expect(page).toContain("Entendo que a retirada não pode ser desfeita pelo painel");
    expect(count(page, "<textarea")).toBe(1);
    // Nothing is sent before the confirmation: the button starts disabled.
    expect(page).toMatch(/<button class="btn" disabled="" title="Confirme antes de retirar">Retirar da Vila<\/button>/);
  });

  it("keeps the action disabled while the owner's account erasure is pending", () => {
    const page = withdrawalReview({ status: "published" }, { applicant: { nickname: "ong_teste", deletionPending: true } });
    expect(page).toMatch(/<button class="btn" disabled="" title="Exclusão da conta pendente">Retirar da Vila<\/button>/);
    expect(page).toContain("A retirada fica indisponível enquanto a exclusão da conta do responsável não terminar.");
  });

  it("shows a withdrawn NGO with its status, the message sent and no action at all", () => {
    const page = withdrawalReview(
      { status: "withdrawn", revision: 3, withdrawal: { reason: MESSAGE, at: "2026-11-12T10:00:00.000Z" } },
      { history: [...DETAIL.history, { at: "2026-11-12T10:00:00.000Z", action: "ngo.withdraw", detail: '{"from":"published","to":"withdrawn","revision":3,"lots":["plaza-03"],"hasReason":true}', actor: "ana_lima" }] }
    );
    expect(page).toContain('<span class="status" data-status="withdrawn">Retirada da Vila</span>');
    expect(page).toContain('data-state="withdrawn"');
    expect(page).toContain(`<strong>Mensagem enviada à organização</strong> em ${dateTime("2026-11-12T10:00:00.000Z")}:`);
    expect(page).toContain(`<p data-field="withdrawal-message">${MESSAGE}</p>`);
    expect(page).toContain("o painel não tem como desfazer a retirada");
    expect(page).toContain(`${dateTime("2026-11-12T10:00:00.000Z")} · Retirada da Vila pela administração · @ana_lima`);
    expect(buttons(page)).toEqual([]);
    expect(page).not.toContain("<textarea");
    // The audit detail (lot ids, flags) is never printed in the history.
    expect(page).not.toContain("hasReason");
  });

  it("still shows the status when an older API sends no message", () => {
    const page = withdrawalReview({ status: "withdrawn" });
    expect(page).toContain('data-state="withdrawn"');
    expect(page).not.toContain("Mensagem enviada à organização");
  });
});

describe("logo removal by the administration (IMPL-0021)", () => {
  /** `accountId: null` is a screen that does not know who is signed in. */
  const logoReview = (over: Partial<ApplicationDetail["application"]>, rest: Partial<ApplicationDetail> = {}, accountId: string | null = ADMIN.id, filesOn = true) =>
    html(<Review id={DETAIL.application.id} d={{ ...DETAIL, files: [LOGO, PDF], ...rest, application: { ...DETAIL.application, ...over } }} filesOn={filesOn} accountId={accountId ?? undefined} onDetail={() => {}} />);
  const REMOVE = /<button type="button" class="btn btn--small" data-action="remove-logo"( disabled="")? title="([^"]*)">Remover logo<\/button>/;

  it("offers the removal beside the files whenever the NGO has a logo, in any status, also with uploads off", () => {
    for (const status of ["submitted", "under_review", "changes_requested", "published", "rejected", "withdrawn"] as const) {
      const match = REMOVE.exec(logoReview({ status }));
      expect([status, match?.[1], match?.[2]]).toEqual([status, undefined, ""]);
    }
    expect(logoReview({}, {}, ADMIN.id, false)).toMatch(REMOVE);
    // Between the logo and the documents, in the files section.
    const page = logoReview({});
    expect(page.indexOf("<h3>Logo</h3>")).toBeLessThan(page.indexOf('data-action="remove-logo"'));
    expect(page.indexOf('data-action="remove-logo"')).toBeLessThan(page.indexOf("<h3>Documentos</h3>"));
  });

  it("does not offer it without a logo or without knowing who is signed in, and waits for a pending account erasure", () => {
    expect(logoReview({}, { files: [PDF] })).not.toContain("Remover logo");
    expect(logoReview({}, { files: [] })).not.toContain("Remover logo");
    expect(logoReview({}, {}, null)).not.toContain("Remover logo");
    const deleting = REMOVE.exec(logoReview({}, { applicant: { nickname: "ong_teste", deletionPending: true } }));
    expect([deleting?.[1], deleting?.[2]]).toEqual([' disabled=""', "Exclusão da conta pendente"]);
  });

  it("removes nothing before a confirmation that names the organisation, the version on screen and what cannot be undone", () => {
    // The first button only opens the second step: until then there is no confirmation on screen.
    expect(logoReview({})).not.toMatch(/data-confirm|type="checkbox"[^>]*\/>Entendo que o logo/);
    const page = html(<LogoRemovalConfirmation name="Associação Exemplo" revision={2} onConfirm={() => {}} onCancel={() => {}} />);
    expect(page).toMatch(/<section class="confirm" data-confirm="remove-logo" aria-labelledby="([^"]+)"><h3 id="\1" tabindex="-1">Remover o logo de Associação Exemplo\?<\/h3>/);
    for (const text of ["se a organização está publicada, na casa dela na Vila", "O painel não tem como desfazer", "(hoje: versão 2)", "fica registrada na auditoria"]) expect(page).toContain(text);
    expect(page).toContain("Entendo que o logo será apagado e que o painel não tem como desfazer");
    expect(page).toMatch(/<button type="button" class="btn btn--primary" disabled="" title="Confirme antes de continuar">Remover logo<\/button>/);
    expect(page).toContain(">Cancelar</button>");
    expect(page).not.toMatch(/<form|type="submit"/);
    const refused = html(<LogoRemovalConfirmation name="Associação Exemplo" revision={2} error="A organização enviou uma nova versão enquanto esta tela estava aberta. Revise a versão atual." onConfirm={() => {}} onCancel={() => {}} />);
    expect(refused).toMatch(/<p class="error" role="alert">A organização enviou uma nova versão enquanto esta tela estava aberta\. Revise a versão atual\.<\/p>/);
  });

  it("announces the result in a live region that is always there", () => {
    for (const page of [logoReview({}), logoReview({}, { files: [] })]) expect(page).toContain('<div aria-live="polite" data-result="remove-logo"></div>');
  });

  it("labels the removal in the history, without the file id", () => {
    const history = [{ at: "2026-11-12T10:00:00.000Z", action: "ngo.logo_remove", detail: JSON.stringify({ file: LOGO.id, revision: 3 }), actor: "ana_lima" }];
    const page = logoReview({}, { history });
    const list = page.slice(page.indexOf('<ol class="history">'));
    expect(list).toContain(`${dateTime("2026-11-12T10:00:00.000Z")} · Logo removido pela administração · @ana_lima`);
    expect(list).not.toMatch(/aaaaaaaa-0000|ngo\.logo_remove/);
  });
});

describe("files of an application (IMPL-0017)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The part of the review between the "Arquivos" heading and the eligibility checks. */
  const filesOf = (page: string) => page.slice(page.indexOf("<h2>Arquivos</h2>"), page.indexOf('<fieldset class="checks">'));

  it("lists the logo and the numbered documents with type, size and date, and no file name or id", () => {
    const section = filesOf(review({}, { files: [LOGO, PDF, SCAN] }));
    expect(section).toContain("<h3>Logo</h3>");
    expect(section).toContain(`PNG · 182 KB · enviado em ${dateTime(LOGO.createdAt)}`);
    expect(section).toContain("<h3>Documentos</h3>");
    expect(section).toContain(`<strong>Documento 1</strong> <span class="muted">PDF · 1,5 MB · enviado em ${dateTime(PDF.createdAt)}</span>`);
    expect(section).toContain(`<strong>Documento 2</strong> <span class="muted">JPEG · 734 bytes · enviado em ${dateTime(SCAN.createdAt)}</span>`);
    expect(count(section, 'data-file="logo"')).toBe(1);
    expect(count(section, 'data-file="document"')).toBe(2);
    expect(section).toContain("Cada download de documento fica registrado na auditoria.");
    for (const file of [LOGO, PDF, SCAN]) expect(section).not.toContain(file.id);
    expect(section).not.toMatch(/data-state="(empty|files-off)"/);
  });

  it("offers a document only as a download button: no link, no preview, nothing the browser fetches by itself", () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const section = filesOf(review({}, { files: [LOGO, PDF, SCAN] }));
    expect([...section.matchAll(/<button class="btn btn--small" aria-label="([^"]+)">([^<]+)<\/button>/g)].map((m) => [m[1], m[2]])).toEqual([
      ["Baixar documento 1", "Baixar"],
      ["Baixar documento 2", "Baixar"],
    ]);
    expect(count(section, "<button")).toBe(2);
    // The logo preview appears only once its bytes arrive (an object URL); until then, no image at all.
    expect(section).toContain("Carregando o logo…");
    expect(section).not.toMatch(/<img|<a |<iframe|<embed|<object|href=|src=|\/files\//);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("says which kind is missing when only one was sent", () => {
    const onlyLogo = filesOf(review({}, { files: [LOGO] }));
    expect(onlyLogo).toContain("Nenhum documento enviado.");
    expect(onlyLogo).not.toMatch(/<button|registrado na auditoria/);
    const onlyDocument = filesOf(review({}, { files: [PDF] }));
    expect(onlyDocument).toContain("Nenhum logo enviado.");
    expect(onlyDocument).not.toContain("Carregando o logo");
    expect(count(onlyDocument, "<button")).toBe(1);
  });

  it("has an explicit empty state when nothing was sent", () => {
    const section = filesOf(review({}));
    expect(section).toContain('<p class="muted" data-state="empty">Nenhum arquivo enviado.</p>');
    expect(section).not.toMatch(/<button|<h3|data-state="files-off"/);
  });

  it("says uploads are off instead of showing an empty list (flag off, or an API that sends no files)", () => {
    for (const rest of [{}, { files: undefined as unknown as ApplicationFile[] }]) {
      const section = filesOf(review({}, rest, false));
      expect(count(section, 'data-state="files-off"')).toBe(1);
      expect(section).toContain("Envio de arquivos desligado");
      expect(section).toContain("<code>NGO_FILES_ENABLED</code>");
      expect(section).not.toMatch(/Nenhum arquivo enviado|<button|<h3|data-state="empty"/);
    }
  });

  it("still shows the files that exist when uploads are off: an approval must not publish a logo nobody saw", () => {
    const logo: ApplicationFile = { id: "f0000000-0000-4000-8000-000000000001", kind: "logo", contentType: "image/png", size: 2048, createdAt: "2026-11-12T12:00:00.000Z" };
    const document: ApplicationFile = { id: "f0000000-0000-4000-8000-000000000002", kind: "document", contentType: "application/pdf", size: 4096, createdAt: "2026-11-12T12:01:00.000Z" };
    const section = filesOf(review({}, { files: [logo, document] }, false));
    expect(count(section, 'data-state="files-off"')).toBe(1);
    expect(section).toContain("continuam valendo");
    expect(count(section, 'data-file="logo"')).toBe(1);
    expect(count(section, 'data-file="document"')).toBe(1);
    expect(section).toContain("Baixar documento 1");
  });

  it("labels file events in the history by kind, never by the file id", () => {
    const history = [
      { at: "2026-11-10T12:05:00.000Z", action: "ngo.file_add", detail: JSON.stringify({ kind: "logo", file: LOGO.id, revision: 2 }), actor: "ong_teste" },
      { at: "2026-11-10T12:06:00.000Z", action: "ngo.file_remove", detail: JSON.stringify({ kind: "document", file: PDF.id, revision: 3 }), actor: "ong_teste" },
      { at: "2026-11-11T10:00:00.000Z", action: "ngo.file_read", detail: JSON.stringify({ kind: "document", file: PDF.id }), actor: "ana_lima" },
    ];
    const page = review({}, { history });
    const list = page.slice(page.indexOf('<ol class="history">'));
    expect(list).toContain("Arquivo enviado (logo) · @ong_teste");
    expect(list).toContain("Arquivo removido (documento) · @ong_teste");
    expect(list).toContain("Documento baixado pela administração · @ana_lima");
    expect(list).not.toMatch(/aaaaaaaa-0000|ngo\.file_/);
  });
});

describe("donations in the dashboard (IMPL-0023, PROPOSTA)", () => {
  const pix: NgoPayment = { method: "abacatepay", donationUrl: null, subAccountId: null, ngoPercentBps: 9500, fixedFeeCents: 80, linkValidated: false, updatedAt: null };
  const link: NgoPayment = { ...pix, method: "external_link", donationUrl: "https://example.org/doar" };

  it.each([
    [undefined, "none", false],
    [pix, "pix_pending", false],
    [{ ...pix, subAccountId: "sacc_fixture" }, "pix_configured", false],
    [link, "link_pending", true],
    [{ ...link, linkValidated: true }, "link_validated", false],
    [{ ...link, linkValidated: true, donationUrl: null }, "link_pending", true],
  ] as const)("renders saved receiving state and validates the form (%s)", (payment, state, disabled) => {
    const page = html(<NgoPaymentConfig ngoId="fixture" revision={1} accountId={ADMIN.id} published payment={payment} />);
    expect(page).toContain(`data-payment-saved="${state}"`);
    expect(page).not.toContain("Pedido na candidatura");
    expect(page).not.toContain("sacc_fixture");
    expect(page).not.toContain("data-payment-publication");
    expect(page.includes('disabled=""')).toBe(disabled);
  });

  it("keeps the original request distinct from the saved method and from publication", () => {
    const page = html(<NgoPaymentConfig ngoId="fixture" revision={1} published={false} requested={{ method: "external_link", donationUrl: link.donationUrl! }} payment={pix} />);
    expect(page).toContain('data-payment-saved="pix_pending"');
    expect(page).toContain("Pedido na candidatura: link próprio (https://example.org/doar)");
    expect(page).toContain('data-payment-publication="unpublished"');
    expect(page).toContain('disabled=""');
  });

  it.each([["", "80"], ["95", ""], ["95,005", "80"], ["95", "80,5"], ["95", "79"], ["40", "80"]])(
    "does not prepare a global or NGO split with percentage %s and fee %s", (percent, fee) => {
      expect(previewOf(percent, fee)).toHaveProperty("error");
      expect(previewOf(percent, fee).config).toBeUndefined();
    }
  );

  it("previews the exact basis points and integer cents used for saving", () => {
    expect(previewOf("95,50", "80")).toEqual({ config: { ngoPercentBps: 9550, fixedFeeCents: 80 }, ngo: "R$ 1,11", vila: "R$ 0,89" });
  });

  it("shows the management area only with the flag on and an admin account on screen", () => {
    const on = html(<Pending donationsOn accountId={ADMIN.id} />);
    expect(on).toContain("Doações e AbacatePay (PROPOSTA)");
    expect(on).not.toContain("A Vila não processa nenhuma doação hoje");
    // Accounts off: the same honest note as before, and no management form.
    for (const page of [html(<Pending donationsOn={false} accountId={ADMIN.id} />), html(<Pending donationsOn accountId={ADMIN.id} locked />), html(<Pending donationsOn />)]) {
      expect(page).toContain("A Vila não processa nenhuma doação hoje");
      expect(page).not.toContain("data-action=\"global-donation\"");
    }
  });

  it("explains the payment configuration inside the review, with the split preview of the R$ 2,00 minimum", () => {
    const page = html(
      <Review id={DETAIL.application.id} d={DETAIL} filesOn donationsOn accountId={ADMIN.id} onDetail={() => {}} />
    );
    expect(page).toContain('data-action="payment-config"');
    expect(page).toContain("Recebimento de doações (PROPOSTA)");
    expect(page).toContain("AbacatePay (subconta Pix pelo CNPJ)");
    expect(page).toContain("Link próprio de pagamento (HTTPS)");
    expect(page).toContain("Em uma doação de R$ 2,00: parcela da ONG R$ 1,10 · parcela da Vila R$ 0,90.");
    expect(page).toContain("Salvar configuração de pagamento");
    // Flag off: the review is exactly what it was before.
    expect(review({})).not.toContain('data-action="payment-config"');
    // A withdrawn NGO cannot configure how it receives donations.
    expect(
      html(
        <Review
          id={DETAIL.application.id}
          d={{ ...DETAIL, application: { ...DETAIL.application, status: "withdrawn" } }}
          filesOn
          donationsOn
          accountId={ADMIN.id}
          onDetail={() => {}}
        />
      )
    ).not.toContain('data-action="payment-config"');
  });
});

describe("skins in the dashboard (IMPL-0040)", () => {
  const skin = (over: Partial<AdminSkin>): AdminSkin => ({
    id: "00000000-0000-4000-8000-000000000101",
    slug: "full_royal_elf",
    name: "Elfo Real da Oficina",
    description: "Túnica verde, detalhes dourados e um gorro com sino.",
    priceCents: 2990,
    isPaid: true,
    isActive: true,
    tier: "mythic",
    vfxPreset: "sparks",
    assetHash: null,
    builtin: true,
    purchases: 3,
    entitlements: 2,
    ...over,
  });
  const NATIVE = skin({});
  const CUSTOM = skin({
    id: "00000000-0000-4000-8000-000000000106",
    slug: "full_custom_fixture",
    name: "Skin de Teste",
    priceCents: 0,
    isPaid: false,
    isActive: false,
    vfxPreset: "none",
    assetHash: "0123456789abcdef",
    builtin: false,
    purchases: 0,
    entitlements: 0,
  });
  const purchase = (over: Partial<AdminSkinPurchase>): AdminSkinPurchase => ({
    id: "00000000-0000-4000-8000-000000000901",
    nickname: "ana_lima",
    skinSlug: "full_royal_elf",
    skinName: "Elfo Real da Oficina",
    amountCents: 2990,
    status: "paid",
    createdAt: "2026-11-30T12:00:00.000Z",
    paidAt: "2026-11-30T12:01:00.000Z",
    ...over,
  });

  it("shows the honest locked and skins-off states, with nothing to act on and no request", () => {
    const locked = html(<Skins locked skinsOn />);
    expect(count(locked, 'data-state="accounts-off"')).toBe(1);
    expect(locked).toContain("Contas desligadas");
    expect([count(locked, "<button"), count(locked, "<table"), locked.includes("Carregando")]).toEqual([0, 0, false]);
    const off = html(<Skins locked={false} skinsOn={false} accountId={ADMIN.id} />);
    expect(count(off, 'data-state="skins-off"')).toBe(1);
    expect(off).toContain("SKINS_ENABLED");
    expect(off).not.toMatch(/<button|<table|<input|Carregando/);
  });

  it("has an explicit empty catalogue and lists every row with price, state, origin, VFX and purchases", () => {
    const empty = html(<SkinTable rows={[]} selectedId={null} onSelect={() => {}} />);
    expect(empty).toContain('data-state="empty"');
    expect(empty).toContain("Nenhuma skin cadastrada");
    expect(empty).not.toContain("<table");
    const page = html(<SkinTable rows={[NATIVE, CUSTOM]} selectedId={NATIVE.id} onSelect={() => {}} />);
    expect(count(page, '<tr role="row" data-row=')).toBe(2);
    for (const text of ["Elfo Real da Oficina", "full_royal_elf", "R$ 29,90", "Paga", "Ativa", "Nativa", "Faíscas", "Skin de Teste", "full_custom_fixture", "R$ 0,00", "Grátis", "Inativa", "Personalizada", "Nenhum"]) expect(page).toContain(text);
    expect(page).toContain('data-label="Compras">3<');
    expect(page).toContain('data-label="Acessos">2<');
    expect(page).toContain('data-label="Acessos">—<');
    expect(page).toContain('aria-pressed="true"');
    expect(page).toContain(">Fechar</button>");
    expect(page).not.toContain("Excluir");
  });

  it("edits a native skin from its local definition, with no delete, and offers delete only for a custom one", () => {
    const native = html(<SkinEditor skin={NATIVE} accountId={ADMIN.id} onSaved={() => {}} onDeleted={() => {}} />);
    expect(native).toContain('class="skin-preview" data-skin="full_royal_elf"');
    expect(native).toContain("Skin nativa: não pode ser excluída.");
    expect(native).not.toContain("Excluir skin");
    expect(native).toContain("R$ 29,90 · 2990 centavos");
    expect(native).toMatch(/<button type="button" class="btn btn--primary">Salvar alterações<\/button>/);
    for (const option of ["Nenhum", "Faíscas", "Faíscas douradas", "Neve", "Geada", "Poeira estelar"]) expect(native).toContain(`>${option}</option>`);
    const custom = html(<SkinEditor skin={CUSTOM} accountId={ADMIN.id} onSaved={() => {}} onDeleted={() => {}} />);
    expect(custom).toContain(">Excluir skin</button>");
    expect(custom).not.toContain("Skin nativa: não pode ser excluída.");
    expect(custom).toContain("Carregando…");
  });

  it("uploads .vox or .json into an inactive draft and publishes only after the preview", () => {
    const page = html(<SkinUpload accountId={ADMIN.id} onSaved={() => {}} />);
    expect(page).toContain('accept=".vox,.json,application/json"');
    expect(page).toContain("criada <strong>inativa</strong>");
    expect(page).toContain("Preço ainda inválido.");
    expect(page).not.toContain('data-action="skin-draft"');
    expect(page).toMatch(/<button type="button" class="btn btn--primary" disabled="">Enviar e criar rascunho<\/button>/);
    const file = new File(["x"], "skin.json", { type: "application/json" });
    expect(uploadProblem(null, "full_x", "Nome", "", 0, false)).toContain("Escolha um arquivo");
    expect(uploadProblem(new File(["x"], "skin.png"), "full_x", "Nome", "", 0, false)).toContain(".vox ou .json");
    expect(uploadProblem(new File([new Uint8Array(2 * 1024 * 1024 + 1)], "skin.vox"), "full_x", "Nome", "", 0, false)).toContain("2 MiB");
    expect(uploadProblem(file, "X", "Nome", "", 0, false)).toContain("3 a 40");
    expect(uploadProblem(file, "full_x", "", "", 0, false)).toContain("nome");
    expect(uploadProblem(file, "full_x", "Nome", "", null, false)).toContain("preço");
    expect(uploadProblem(file, "full_x", "Nome", "", 199, true)).toContain("R$ 2,00");
    expect(uploadProblem(file, "full_x", "Nome", "Descrição", 199, false)).toBe("");
  });

  it("lists purchases for reconciliation without an e-mail and without any action", () => {
    const empty = html(<PurchaseTable rows={[]} />);
    expect(empty).toContain('data-state="empty"');
    expect(empty).not.toContain("<table");
    const rows = [purchase({}), purchase({ id: "00000000-0000-4000-8000-000000000902", nickname: "bia", status: "pending", paidAt: null })];
    const page = html(<PurchaseTable rows={rows} />);
    expect(page).toContain("Elfo Real da Oficina");
    expect(page).toContain("@ana_lima");
    expect(page).toContain("@bia");
    expect(page).toContain("R$ 29,90");
    expect(page).toContain("Paga");
    expect(page).toContain("Aguardando pagamento");
    expect(page).not.toMatch(/@example\.com|mailto:|<button|<a /);
  });
});
