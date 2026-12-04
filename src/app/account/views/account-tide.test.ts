import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;

describe("account screens bottom group", () => {
  const src = read("account-actions.tsx");

  it("the signed-in actions sit in one bottom group", () => {
    expect(src).toContain("lead?: ReactNode");
    expect(count(src, "<ScreenActions>")).toBe(2);
    const defaultBranch = src.slice(src.lastIndexOf("<ScreenActions>") - 400);
    const first = src.lastIndexOf("<ScreenActions>");
    const block = src.slice(first);
    expect(block.indexOf("{lead}")).toBeGreaterThan(-1);
    expect(block.indexOf("{lead}")).toBeLessThan(block.indexOf("Sign out"));
    expect(block.indexOf("<BackToStart />")).toBeGreaterThan(block.indexOf("<DangerButton onClick={openConfirm}"));
    expect(defaultBranch.indexOf("{children}")).toBeGreaterThan(-1);
    expect(src.indexOf("{children}")).toBeLessThan(first);
  });

  it("the delete confirmation stacks danger then the way out", () => {
    const start = src.indexOf("<ScreenActions>");
    const block = src.slice(start, src.indexOf("</ScreenActions>", start));
    expect(block.indexOf('<DangerButton type="submit"')).toBeGreaterThan(-1);
    expect(block.indexOf('<DangerButton type="submit"')).toBeLessThan(block.indexOf("Keep my account"));
  });

  it("My interests leads the group", () => {
    expect(read("signed-in.tsx")).toContain(
      'lead={<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>}',
    );
  });

  it("the sign-in block is at the bottom", () => {
    const s = read("signed-out.tsx");
    expect(s.indexOf("<ScreenActions>")).toBeGreaterThan(-1);
    expect(s.indexOf("<ScreenActions>")).toBeLessThan(s.indexOf("<GoogleButton"));
    expect(s.indexOf("</ScreenActions>")).toBeGreaterThan(s.indexOf("<BackToStart />"));
  });

  it("deleted, unreachable and unavailable use one bottom group each", () => {
    for (const f of ["deleted.tsx", "unreachable.tsx", "unavailable.tsx"]) {
      expect(count(read(f), "<ScreenActions>")).toBe(1);
    }
  });

  it("Back to start is a 48px tap target", () => {
    expect(read("back-link.tsx")).toContain(
      "inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4",
    );
  });
});
