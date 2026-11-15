import { describe, expect, it } from "vitest";
import { LLM_CALL_OUTCOMES, isLlmCallLogOn, sessionIdHash } from "./llm-call-log";

const V1 = "eeeeeeee-0000-0000-0000-000000000001";
const V2 = "eeeeeeee-0000-0000-0000-000000000002";
const H1 = "cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e";
const H2 = "e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155";

describe("sessionIdHash", () => {
  it("AT24: known vectors", () => {
    expect(sessionIdHash(V1)).toBe(H1);
    expect(sessionIdHash(V2)).toBe(H2);
  });
  it("AT24: 64 lowercase hex chars", () => {
    for (const v of [V1, V2]) expect(sessionIdHash(v)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("R16: canonical form: uppercase input hashes like lowercase", () => {
    expect(sessionIdHash(V1.toUpperCase())).toBe(H1);
  });
  it("R16: different sessions → different hashes", () => {
    expect(sessionIdHash(V1)).not.toBe(sessionIdHash(V2));
  });
  it("R16: never returns the input", () => {
    expect(sessionIdHash(V1)).not.toContain("eeeeeeee");
  });
});

describe("isLlmCallLogOn", () => {
  it("AT11: on only for exactly 'on'", () => {
    expect(isLlmCallLogOn("on")).toBe(true);
  });
  it.each([undefined, "", "off", "ON", "On", "true", "1", "yes", " on", "on ", "on\n"])(
    "AT11: off for %j",
    (v) => expect(isLlmCallLogOn(v)).toBe(false),
  );
});

describe("LLM_CALL_OUTCOMES", () => {
  it("R2: outcome list is exactly the spec's", () => {
    expect([...LLM_CALL_OUTCOMES]).toEqual(["ok", "timeout", "network", "rate_limit", "quota", "auth",
      "server_error", "http_error", "invalid_response", "refusal", "truncated", "empty"]);
    expect(LLM_CALL_OUTCOMES).not.toContain("no_key");
  });
});
