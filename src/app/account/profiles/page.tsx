import { Suspense } from "react";
import { AppNav, AppTopNav } from "@/app/shell/app-nav";
import { SetupShell } from "@/app/shell/landing-shell";
import { loadProfilesView } from "@/lib/auth/profiles";
import { PROFILES_PATH } from "@/lib/core/profiles";
import { SignedOutView } from "../views/signed-out";
import { UnavailableView } from "../views/unavailable";
import { UnreachableView } from "../views/unreachable";
import { ProfilesLoadFailedView } from "./load-failed";
import { ProfilesView } from "./profiles-view";
import { SCREEN_BODY, SCREEN_MAIN } from "@/app/screen-column";

export const metadata = { title: "Friends & groups · Swipe it out" };

// /account/profiles: a static shell; the cookie and Supabase work happen at request time inside Suspense.
// Deliberately no cache directive: every view is per-person.
export default function ProfilesPage() {
  return (
    <SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>
      <main className={SCREEN_MAIN}>
        <div className={SCREEN_BODY}>
          <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
            <ProfilesScreen />
          </Suspense>
        </div>
      </main>
    </SetupShell>
  );
}

async function ProfilesScreen() {
  const v = await loadProfilesView();
  switch (v.kind) {
    case "unavailable":
      return <UnavailableView />;
    case "unreachable":
      return <UnreachableView retryHref={PROFILES_PATH} />;
    case "load_failed":
      return <ProfilesLoadFailedView />;
    case "signed_out":
      return <SignedOutView googleFailed={v.googleFailed} next="profiles" extra="Sign in to save friends and groups." />;
    case "signed_in":
      return <ProfilesView profiles={v.profiles} asks={v.asks} />;
  }
}
