import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { company, companyDescription, whatsappLink } from "@/config/company";

it("keeps each approved contact value traceable to the Owner directive", () => {
  const directive = readFileSync("docs/OWNER_DIRECTIVE.md", "utf8").replaceAll("\\:", ":");
  for (const value of [company.name, company.product, company.tagline, company.phone, company.tel, company.whatsapp, company.email, company.website]) {
    expect(directive).toContain(value);
  }
  expect(company.mailto).toBe("mailto:" + company.email);
  expect(companyDescription).toContain(company.brandName);
});

it("encodes WhatsApp message text as one parameter", () => {
  const message = "Venue & time? +94";
  expect(whatsappLink()).toBe(company.whatsapp);
  expect(whatsappLink(message)).toBe(company.whatsapp + "?text=" + encodeURIComponent(message));
});
