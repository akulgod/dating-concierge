import type { AccountSummary } from "@/lib/core/account";
import { INTERESTS_PATH } from "@/lib/core/interests";
import { PrimaryLink, ScreenHeader } from "@/app/s/[code]/views/ui";
import { AccountActions } from "./account-actions";
import { ReloadOnRestore } from "./reload-on-restore";

export function SignedInView({ account }: { account: AccountSummary }) {
  return (
    <>
      <ReloadOnRestore />
      <AccountActions
        google={account.google}
        lead={<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>}
      >
        <ScreenHeader title="Your account" />
        <dl className="flex w-full flex-col gap-3 text-left">
          <div>
            <dt className="text-body-sm text-ink-muted">Email</dt>
            <dd className="text-body text-ink break-words">{account.email}</dd>
          </div>
          <div>
            <dt className="text-body-sm text-ink-muted">Name</dt>
            <dd className="text-body text-ink break-words">{account.name ?? "No name"}</dd>
          </div>
          <div>
            <dt className="text-body-sm text-ink-muted">Account created</dt>
            <dd className="text-body text-ink break-words">{account.created}</dd>
          </div>
        </dl>
        {account.google && (
          <p className="text-body-sm text-ink-muted">
            {"Your email and name come from Google. Change them there, and we'll update them next time you sign in with Google."}
          </p>
        )}
        {account.password && (
          <p className="text-body-sm text-ink-muted">
            Your password was set by the person who set up your account. Ask them if you need it reset.
          </p>
        )}
      </AccountActions>
    </>
  );
}
