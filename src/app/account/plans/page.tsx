import { Suspense } from "react";
import { AppShell } from "@/app/shell/app-nav";
import { loadPlansView } from "@/lib/auth/my-plans";
import { SignedOutView } from "../views/signed-out";
import { UnavailableView } from "../views/unavailable";
import { UnreachableView } from "../views/unreachable";
import { PlansLoadFailedView } from "./load-failed";
import { PlansList } from "./plans-view";

export const metadata = { title: "My Plans · Swipe it out" };

// /account/plans: a static shell; the cookie and Supabase work happen at request time inside Suspense.
// Deliberately no cache directive: every view is per-person.
export default function PlansPage() {
  return (
    <AppShell current="/">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
            <PlansScreen />
          </Suspense>
        </div>
      </main>
    </AppShell>
  );
}

async function PlansScreen() {
  const v = await loadPlansView();
  switch (v.kind) {
    case "unavailable":
      return <UnavailableView />;
    case "unreachable":
      return <UnreachableView retryHref="/account/plans" />;
    case "load_failed":
      return <PlansLoadFailedView />;
    case "signed_out":
      return (
        <SignedOutView
          googleFailed={v.googleFailed}
          next="plans"
          extra={v.pendingSave ? "Sign in to save this plan." : "Sign in to see plans you've saved."}
        />
      );
    case "signed_in":
      return <PlansList rows={v.rows} notice={v.notice} />;
  }
}
