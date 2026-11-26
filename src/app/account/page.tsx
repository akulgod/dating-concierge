import { Suspense } from "react";
import { AppShell } from "@/app/shell/app-nav";
import { loadAccountView } from "@/lib/auth/server";
import { DeletedView } from "./views/deleted";
import { SignedInView } from "./views/signed-in";
import { SignedOutView } from "./views/signed-out";
import { UnavailableView } from "./views/unavailable";
import { UnreachableView } from "./views/unreachable";

export const metadata = { title: "Your account · Swipe it out" };

// /account: a static shell; the cookie and Supabase Auth work happen at request time inside Suspense.
// Deliberately no 'use cache': every view is per-person.
export default function AccountPage() {
  return (
    <AppShell current="/account">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
            <AccountScreen />
          </Suspense>
        </div>
      </main>
    </AppShell>
  );
}

async function AccountScreen() {
  const v = await loadAccountView();
  switch (v.kind) {
    case "unavailable":
      return <UnavailableView />;
    case "unreachable":
      return <UnreachableView />;
    case "signed_out":
      return <SignedOutView googleFailed={v.googleFailed} />;
    case "signed_in":
      return <SignedInView account={v.account} />;
    case "deleted":
      return <DeletedView google={v.google} />;
  }
}
