import { failurePadMs, parsePasswordSignIn, type PasswordCheck } from "@/lib/core/account";
import type { LogEvent } from "@/lib/core/log-event";

export type PasswordSignInDeps = {
  available: boolean;
  signIn(email: string, password: string): Promise<PasswordCheck>;
  beginAttempt(key: string): Promise<number | null>; // throws on storage error
  forgetAttempt(id: number): Promise<void>;
  keyFor(normalisedEmail: string): string;
  now(): number;
  sleep(ms: number): Promise<void>;
  log(e: LogEvent): void;
};

/**
 * Password sign-in (accounts R16-R19, R39). Every failure returns a fresh `{ ok: false }`
 * after at least PASSWORD_FAIL_MIN_MS. Logs only fixed event names; never the email, the
 * password or a dependency's error. When Supabase can't be asked (`unreachable`), the reserved
 * attempt is forgotten so an outage never counts toward the lock; the reply is still the same.
 */
export async function handlePasswordSignIn(
  deps: PasswordSignInDeps,
  input: { email: unknown; password: unknown },
): Promise<{ ok: boolean }> {
  const started = deps.now();
  const fail = async (): Promise<{ ok: boolean }> => {
    await deps.sleep(failurePadMs(started, deps.now()));
    return { ok: false };
  };

  if (!deps.available) return fail();
  const p = parsePasswordSignIn(input);
  if (!p) return fail();

  let id: number | null;
  try {
    id = await deps.beginAttempt(deps.keyFor(p.email));
  } catch {
    deps.log("account_attempts_failed");
    return fail();
  }
  if (id === null) {
    deps.log("account_password_limited");
    return fail();
  }

  let r: PasswordCheck;
  try {
    r = await deps.signIn(p.email, p.password);
  } catch {
    r = "unreachable";
  }

  if (r === "ok" || r === "unreachable") {
    try {
      await deps.forgetAttempt(id);
    } catch {
      deps.log("account_attempts_failed");
    }
  }
  if (r === "ok") return { ok: true };
  deps.log(r === "unreachable" ? "account_password_unreachable" : "account_password_failed");
  return fail();
}
