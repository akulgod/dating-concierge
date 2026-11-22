import { describe, expect, it, vi } from "vitest";
import type { AccountActionState } from "./account";
import { deleteFailureVisible, guardSubmit } from "./account-client";

const ev = () => ({ preventDefault: vi.fn() });

describe("guardSubmit", () => {
  it("lets the first submit through and cancels a second one before release", () => {
    const busy = { current: false };
    const guard = (e: { preventDefault(): void }) => guardSubmit(busy, e);
    const a = ev();
    const b = ev();
    guard(a);
    guard(b);
    expect(a.preventDefault).not.toHaveBeenCalled();
    expect(b.preventDefault).toHaveBeenCalledTimes(1);
    expect(busy.current).toBe(true);
  });
  it("one ref guards several forms", () => {
    const busy = { current: false };
    const signOut = (e: { preventDefault(): void }) => guardSubmit(busy, e);
    const del = (e: { preventDefault(): void }) => guardSubmit(busy, e);
    signOut(ev());
    const d = ev();
    del(d);
    expect(d.preventDefault).toHaveBeenCalled();
  });
  it("submits again once released", () => {
    const busy = { current: false };
    const guard = (e: { preventDefault(): void }) => guardSubmit(busy, e);
    guard(ev());
    busy.current = false;
    const c = ev();
    guard(c);
    expect(c.preventDefault).not.toHaveBeenCalled();
  });
});

describe("deleteFailureVisible", () => {
  const idle: AccountActionState = { kind: "idle" };
  it("a fresh failure shows", () => {
    expect(deleteFailureVisible({ kind: "failed" }, idle)).toBe(true);
  });
  it("the failure seen before Keep my account doesn't show on reopening", () => {
    const old: AccountActionState = { kind: "failed" };
    expect(deleteFailureVisible(old, old)).toBe(false);
  });
  it("a newer failure after reopening shows", () => {
    expect(deleteFailureVisible({ kind: "failed" }, { kind: "failed" })).toBe(true);
  });
  it("idle never shows", () => {
    expect(deleteFailureVisible(idle, idle)).toBe(false);
  });
});
