import { Suspense } from "react";
import { AppShell } from "@/app/shell/app-nav";
import { loadInterestsView } from "@/lib/auth/interests";
import { INTERESTS_PATH } from "@/lib/core/interests";
import { SignedOutView } from "../views/signed-out";
import { UnavailableView } from "../views/unavailable";
import { UnreachableView } from "../views/unreachable";
import { InterestsView } from "./interests-view";
import { InterestsLoadFailedView } from "./load-failed";

export const metadata = { title: "My interests · Swipe it out" };

// /account/interests: a static shell; the cookie and Supabase work happen at request time inside Suspense.
// Deliberately no cache directive: every view is per-person.
export default function InterestsPage() {
  return (
    <AppShell current="/account/interests">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
            <InterestsScreen />
          </Suspense>
        </div>
      </main>
    </AppShell>
  );
}

async function InterestsScreen() {
  const v = await loadInterestsView();
  switch (v.kind) {
    case "unavailable":
      return <UnavailableView />;
    case "unreachable":
      return <UnreachableView retryHref={INTERESTS_PATH} />;
    case "load_failed":
      return <InterestsLoadFailedView />;
    case "signed_out":
      return <SignedOutView googleFailed={false} />;
    case "signed_in":
      return <InterestsView saved={v.selected} />;
  }
}
