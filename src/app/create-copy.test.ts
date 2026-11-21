import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const form = read("./create-form.tsx");

describe("landing area field", () => {
  it("AT1: label, placeholder, helper", () => {
    expect(form).toContain('label="Where?"');
    expect(form).toContain('placeholder="e.g. Koregaon Park, Pune"');
    expect(form).toContain('help="A city or neighbourhood, not your address."');
  });

  it("AT2: maxLength 60", () => {
    expect(form).toContain("maxLength={60}");
  });

  it("AT1: no required attribute", () => {
    expect(form).not.toMatch(/\brequired\b/);
  });

  it("R7: no location API", () => {
    expect(form).not.toContain("geolocation");
  });

  it("AT24/AT19: the field is still the named area input", () => {
    expect(form).toContain("<AreaCombobox");
    expect(form).toContain('id="area"');
    expect(form).toContain('name="area"');
  });

  it("landing opens the setup", () => {
    const page = read("./page.tsx");
    expect(page).toContain('<SetupLauncher label="Start"');
    expect(page).not.toContain("<CreateForm");
    expect(page).not.toContain("<StartButton");
  });

  it("Where step posts the answers", () => {
    for (const t of ['type="hidden"', 'name="fromCode"', "Object.entries(fields)", "onBack"]) expect(form).toContain(t);
  });

  it("fromCode is a hidden input", () => {
    const btn = read("./start-button.tsx");
    expect(btn).toContain('name="fromCode"');
    expect(btn).toContain('type="hidden"');
  });
});
