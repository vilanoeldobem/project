import { describe, expect, it } from "vitest";

import { APPLICATION_STEP, formatBrDate, isAtLeastOneYearOld, isValidCnpj, maskBrDate, parseBrDate, validateApplication, validateRegistration } from "./validate";

const TODAY = new Date("2026-11-11T12:00:00Z");
const VALID_APP = {
  name: "Associação Exemplo",
  cnpj: "11.222.333/0001-81",
  openedOn: "2020-03-10",
  city: "São Paulo",
  declarations: { activeCnpj: true, oneYear: true, fundsConfirmable: true },
  fundsConfirmation: "Extratos mensais da conta da organização e relatório conciliável.",
  summary: "Apoio escolar para crianças do bairro.",
  description: "Atendemos crianças de 6 a 12 anos com reforço escolar, leitura e atividades culturais no contraturno.",
  tags: ["children", "education", "nope"],
  projects: [{ title: "Leitura em roda", description: "Encontros semanais." }],
  lotId: "plaza-03",
};

describe("registration (DEC-038: exactly four fields)", () => {
  it("accepts a valid registration and normalises it", () => {
    const { value, errors } = validateRegistration({ name: "  Ana   Lima ", nickname: "ana_lima", city: "Recife", email: " Ana@Example.COM " });
    expect(errors).toEqual({});
    expect(value).toEqual({ name: "Ana Lima", nickname: "ana_lima", city: "Recife", email: "ana@example.com" });
  });

  it("rejects bad fields with pt-BR messages", () => {
    const { errors } = validateRegistration({ name: "A", nickname: "<Ana>", city: "", email: "nope" });
    expect(Object.keys(errors).sort()).toEqual(["city", "email", "name", "nickname"]);
    expect(errors.nickname).toMatch(/nome/);
  });

  it("turns control characters into spaces (no NUL, ESC or line breaks stored)", () => {
    const { value, errors } = validateRegistration({ name: "Ana\u0000Lima", nickname: "ana_lima", city: "Re\u001b[31mcife\n", email: "ana@example.com" });
    expect(errors).toEqual({});
    expect(value.name).toBe("Ana Lima");
    expect(value.city).toBe("Re [31mcife");
    expect(validateApplication({ ...VALID_APP, summary: "Apoio\u0007 escolar para crianças do bairro." }, TODAY).value.summary).toBe("Apoio escolar para crianças do bairro.");
  });

  it("accepts short, accented and spaced names while keeping the length limit", () => {
    for (const ok of ["É", "noel.2026", "a-b_c", "João d’Ávila", "X".repeat(20)]) expect(validateRegistration({ nickname: ok }).errors.nickname).toBeUndefined();
    for (const bad of ["", "X".repeat(21), ".abc", "abc@", "Ana\u200b"]) expect(validateRegistration({ nickname: bad }).errors.nickname).toBeDefined();
    expect(validateRegistration({ nickname: "  Joa\u0303o  Noel " }).value.nickname).toBe("João Noel");
  });
});

describe("NGO application (P12; DEC-015)", () => {
  it("validates CNPJ check digits", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000180")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("123")).toBe(false);
  });

  it("requires at least one year since the CNPJ opening date", () => {
    expect(isAtLeastOneYearOld("2025-11-11", TODAY)).toBe(true);
    expect(isAtLeastOneYearOld("2025-11-12", TODAY)).toBe(false);
    expect(isAtLeastOneYearOld("not-a-date", TODAY)).toBe(false);
    for (const impossible of ["2020-02-30", "2021-02-29", "2020-04-31", "2020-13-01"]) expect(isAtLeastOneYearOld(impossible, TODAY)).toBe(false);
    expect(isAtLeastOneYearOld("2020-02-29", TODAY)).toBe(true);
  });

  it("reads and writes dates in the Brazilian order", () => {
    expect(parseBrDate("14/11/2026")).toBe("2026-11-14");
    expect(parseBrDate("14112026")).toBe("2026-11-14");
    expect(parseBrDate("29/02/2024")).toBe("2024-02-29");
    expect(parseBrDate("29/02/2025")).toBeNull();
    expect(parseBrDate("31/02/2026")).toBeNull();
    expect(parseBrDate("14/11")).toBeNull();
    expect(parseBrDate("")).toBeNull();
    expect(formatBrDate("2026-11-14")).toBe("14/11/2026");
    expect(formatBrDate("14/11/2026")).toBe("");
    expect(formatBrDate("")).toBe("");
  });

  it("groups the typed digits as dd/mm/aaaa and ignores the rest", () => {
    expect(maskBrDate("14112026")).toBe("14/11/2026");
    expect(maskBrDate("14/11/2026")).toBe("14/11/2026");
    expect(maskBrDate("141")).toBe("14/1");
    expect(maskBrDate("1411")).toBe("14/11");
    expect(maskBrDate("14112")).toBe("14/11/2");
    expect(maskBrDate("123456789")).toBe("12/34/5678");
    expect(maskBrDate("abc")).toBe("");
    expect(maskBrDate("")).toBe("");
  });

  it("accepts a complete application and drops unknown tags", () => {
    const { value, errors } = validateApplication(VALID_APP, TODAY);
    expect(errors).toEqual({});
    expect(value.cnpj).toBe("11222333000181");
    expect(value.tags).toEqual(["children", "education"]);
    expect(validateApplication({ ...VALID_APP, tags: ["constructor", "toString", "__proto__", "health"] }, TODAY).value.tags).toEqual(["health"]);
  });

  it("accepts a lot of the square or of a ring, and nothing that is not a lot of the plan (IMPL-0031)", () => {
    for (const lotId of ["plaza-01", "plaza-12", "ring1-01", "ring2-18", "ring4-30"]) expect(validateApplication({ ...VALID_APP, lotId }, TODAY).errors, lotId).toEqual({});
    // Ids that look right and are not in the plan, other kinds of place, and junk.
    for (const lotId of ["plaza-13", "ring1-08", "ring5-01", "premium-01", "shop-01", "civic-01", "plaza-1", "PLAZA-01", ""])
      expect(validateApplication({ ...VALID_APP, lotId }, TODAY).errors.lotId, JSON.stringify(lotId)).toBe("Escolha um terreno disponível.");
  });

  it("requires all three DEC-015 declarations", () => {
    const { errors } = validateApplication({ ...VALID_APP, declarations: { activeCnpj: true, oneYear: true } }, TODAY);
    expect(errors.declarations).toBeDefined();
  });

  it("requires a whole impact estimate in the new form and accepts older submissions", () => {
    expect(validateApplication(VALID_APP, TODAY, true).errors.peoplePer100Brl).toBeDefined();
    expect(validateApplication(VALID_APP, TODAY).value).not.toHaveProperty("peoplePer100Brl");
    expect(validateApplication({ ...VALID_APP, peoplePer100Brl: 0 }, TODAY, true).value.peoplePer100Brl).toBe(0);
    for (const value of [-1, 1.5, Infinity, "5"]) {
      expect(validateApplication({ ...VALID_APP, peoplePer100Brl: value }, TODAY).errors.peoplePer100Brl).toBeDefined();
    }
  });

  it("keeps optional public HTTPS links for recognized social networks", () => {
    const input = { instagram: " https://instagram.example/ong-teste/ ", facebook: "", other: "https://example.com" };
    const result = validateApplication({ ...VALID_APP, socialLinks: input }, TODAY);
    expect(result.errors).toEqual({});
    expect(result.value.socialLinks).toEqual({ instagram: input.instagram.trim() });
    expect(validateApplication({ ...VALID_APP, socialLinks: { tiktok: "http://localhost/" } }, TODAY).errors.socialLinks).toMatch(/TikTok/);
    const incomplete = { instagram: "  instagram.com/ong-teste  ", facebook: "//facebook.com/ong-teste", youtube: "http://youtube.com/@ong-teste" };
    expect(validateApplication({ ...VALID_APP, socialLinks: incomplete }, TODAY).value.socialLinks).toEqual({
      instagram: "https://instagram.com/ong-teste", facebook: "https://facebook.com/ong-teste", youtube: "https://youtube.com/@ong-teste",
    });
    expect(validateApplication({ ...VALID_APP, socialLinks: { instagram: "javascript:alert(1)" } }, TODAY).errors.socialLinks).toMatch(/Instagram/);
    expect(validateApplication(VALID_APP, TODAY).value).not.toHaveProperty("socialLinks");
  });

  it("keeps the requested donation mode, validating only the external link", () => {
    const base = { ...VALID_APP, summary: "Apoio escolar às crianças da comunidade." };
    // Omitted: AbacatePay, as every application sent before IMPL-0023.
    const omitted = validateApplication(base, TODAY);
    expect(omitted.errors).toEqual({});
    expect([omitted.value.paymentMethod, omitted.value.donationUrl]).toEqual(["abacatepay", ""]);
    // AbacatePay mode with a URL keeps the URL out (it is not used there).
    expect(validateApplication({ ...base, paymentMethod: "abacatepay", donationUrl: "https://ong.org.br/doar" }, TODAY).value.donationUrl).toBe("");
    // External link: required and strictly HTTPS/public.
    expect(validateApplication({ ...base, paymentMethod: "external_link" }, TODAY).errors.donationUrl).toMatch(/link HTTPS/);
    expect(validateApplication({ ...base, paymentMethod: "external_link", donationUrl: "http://ong.org.br/doar" }, TODAY).errors.donationUrl).toMatch(/link HTTPS/);
    const valid = validateApplication({ ...base, paymentMethod: "external_link", donationUrl: "https://ong.org.br/doar" }, TODAY);
    expect(valid.errors).toEqual({});
    expect([valid.value.paymentMethod, valid.value.donationUrl]).toEqual(["external_link", "https://ong.org.br/doar"]);
    expect(validateApplication({ ...base, paymentMethod: "other" }, TODAY).errors.paymentMethod).toBeDefined();
    for (const paymentMethod of ["abacatepay", "external_link"]) {
      const missingProof = validateApplication({ ...base, paymentMethod, donationUrl: "https://ong.org.br/doar", fundsConfirmation: "" }, TODAY);
      expect(missingProof.errors.fundsConfirmation).toBeDefined();
    }
    // Both fields belong to step 2, so the wizard jumps there on an error.
    expect([APPLICATION_STEP.paymentMethod, APPLICATION_STEP.donationUrl]).toEqual([2, 2]);
  });
});
