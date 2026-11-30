import { beforeEach, expect, it } from "vitest";

import { createD1 } from "../test/d1.mjs";
import { handleApi, type Env } from "./api";
import { sha256Hex } from "./crypto";

const origin = "https://play.example";
const checks = { activeCnpj: true, oneYear: true, fundsConfirmable: true };
const application = {
  name: "Associação Pública de Exemplo", cnpj: "22345678000149", openedOn: "2020-01-01", city: "Recife",
  declarations: checks, fundsConfirmation: "Conferência privada por extrato e relatório.",
  summary: "Resumo reservado para a análise administrativa.",
  description: "Texto reservado à triagem da candidatura e à equipe que faz a análise.",
  tags: ["education"], projects: [{ title: "Projeto reservado", description: "Dados para a equipe." }], lotId: "plaza-01",
};
const fields = {
  city: "Natal", website: "https://instituto.example/programas", contactEmail: "contato@instituto.example",
  summary: "Apoio escolar e oficinas culturais para toda a comunidade.",
  description: "A associação oferece atividades educativas e culturais para jovens no bairro durante o ano.",
  tags: ["culture"], projects: [{ title: "Oficinas", description: "Encontros semanais." }],
};
let db: ReturnType<typeof createD1>;
let env: Env;

beforeEach(async () => {
  db = createD1();
  env = { DB: db, ENVIRONMENT: "test", ACCOUNTS_ENABLED: "true", ALLOWED_ORIGINS: origin, ACCOUNT_ORIGINS: origin };
  for (const id of ["owner", "admin", "unrelated"]) {
    await db.prepare(`INSERT INTO users (id, name, nickname, nickname_key, city, email, role, verified_at)
      VALUES (?,?,?,?,?,?,?,'2020-01-01')`).bind(id, id, id, id, "Recife", `${id}@example.test`, id === "admin" ? "admin" : "player").run();
    await db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)")
      .bind(await sha256Hex(id), id, "2099-01-01").run();
  }
});

const call = (path: string, user?: string, body?: object) => handleApi(new Request(origin + path, {
  method: body ? "POST" : "GET",
  headers: { Origin: origin, ...(user ? { Cookie: `__Host-vila_session=${user}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
  body: body ? JSON.stringify(body) : undefined,
}), env);

async function submit(overrides: Partial<typeof application> = {}) {
  const response = await call("/ngo/application", "owner", { ...application, ...overrides, accountId: "owner" });
  expect(response.status).toBe(201);
  return (await response.json() as { application: { id: string; revision: number } }).application;
}

async function approve({ id, revision }: Awaited<ReturnType<typeof submit>>) {
  const response = await call(`/admin/applications/${id}/decision`, "admin", { accountId: "admin", action: "approve", revision, checks });
  expect(response.status).toBe(200);
}

const publicProfile = async (id: string) => (await call(`/ngos/${id}`)).json();
const publish = (ngoId: string, revision: number, overrides: object = {}, user = "owner") =>
  call("/ngo/public-profile", user, { ...fields, ngoId, revision, accountId: user, ...overrides });

it("carries 20 projects from the application through public publication and rejects a 21st", async () => {
  const projects = Array.from({ length: 20 }, (_, i) => ({
    title: `Projeto ${i + 1} ${"育".repeat(65)}`, description: "文".repeat(400),
  }));
  const extras = [...projects, { title: "Projeto extra", description: "" }];
  const refused = await call("/ngo/application", "owner", { ...application, projects: extras, accountId: "owner" });
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({ fields: { projects: expect.any(String) } });

  const entry = await submit({ projects });
  expect(await (await call(`/admin/applications/${entry.id}`, "admin")).json()).toMatchObject({ application: { projects } });
  await approve(entry);
  const own = await call("/ngo/public-profile", "owner");
  expect(await own.json()).toMatchObject({ profile: { fields: { projects } } });
  expect((await publish(entry.id, 0, { projects: extras })).status).toBe(400);
  expect((await publish(entry.id, 0, { projects })).status).toBe(200);
  expect(await publicProfile(entry.id)).toMatchObject({ ngo: { projects } });
});

it("separates the approved application from the visitor-facing profile and lot summary", async () => {
  const entry = await submit();
  expect((await call(`/ngos/${entry.id}`)).status).toBe(404);
  expect((await call("/ngo/public-profile", "owner")).status).toBe(404);
  expect((await publish(entry.id, 0)).status).toBe(404);
  await approve(entry);

  expect(await publicProfile(entry.id)).toMatchObject({ ngo: {
    name: application.name, profilePending: true, summary: null, description: null, tags: [], projects: [], lotId: "plaza-01",
  } });
  const { lots } = await (await call("/lots")).json() as { lots: { id: string; ngo_summary: string | null }[] };
  expect(lots.find(lot => lot.id === "plaza-01")?.ngo_summary).toBeNull();
  expect(await (await call("/ngo/public-profile", "owner")).json()).toMatchObject({ profile: {
    ngoId: entry.id, revision: 0, fields: { summary: application.summary, contactEmail: "", website: "" },
  } });

  expect((await publish(entry.id, 0, { cnpj: "ignorado", name: "tentativa de trocar identidade", email: "credencial@example.test" })).status).toBe(200);
  const publicResponse = await publicProfile(entry.id);
  expect(publicResponse).toEqual({ ngo: { id: entry.id, name: application.name, ...fields, lotId: "plaza-01", photos: [] } });
  const publicText = JSON.stringify(publicResponse);
  for (const secret of [application.cnpj, application.summary, application.fundsConfirmation, "credencial@example.test"])
    expect(publicText).not.toContain(secret);
  const updated = await (await call("/lots")).json() as { lots: { id: string; ngo_summary: string | null }[] };
  expect(updated.lots.find(lot => lot.id === "plaza-01")?.ngo_summary).toBe(fields.summary);
  expect(await (await call("/ngo/application", "owner")).json()).toMatchObject({ application: { ...application, summary: application.summary } });
});

it("only accepts the responsible account and updates a specific profile revision once", async () => {
  const entry = await submit();
  await approve(entry);
  expect((await call("/ngo/public-profile")).status).toBe(401);
  expect((await call("/ngo/public-profile", "admin")).status).toBe(404);
  expect((await publish(entry.id, 0, {}, "unrelated")).status).toBe(404);
  expect((await publish(entry.id, 0, { accountId: "unrelated" })).status).toBe(409);
  const disallowed = await publish(entry.id, 0, { website: "javascript:alert(0)", contactEmail: "invalid" });
  expect(disallowed.status).toBe(400);
  expect(await disallowed.json()).toMatchObject({ fields: { website: expect.any(String), contactEmail: expect.any(String) } });
  const parallel = await Promise.all([publish(entry.id, 0), publish(entry.id, 0, { city: "Salvador" })]);
  expect(parallel.map(response => response.status).sort()).toEqual([200, 409]);
  expect((await publish(entry.id, 1, { website: "", contactEmail: "" })).status).toBe(200);
  expect(await publicProfile(entry.id)).toMatchObject({ ngo: { website: null, contactEmail: null } });

  await db.prepare("UPDATE lots SET state='available', ngo_id=NULL WHERE id=?").bind("plaza-01").run();
  expect((await call(`/ngos/${entry.id}`)).status).toBe(404);
  expect((await publish(entry.id, 2)).status).toBe(404);
});
