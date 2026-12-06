import type { Metadata } from "next";
import { Suspense } from "react";
import { logEvent } from "@/lib/core/log-event";
import { hashToken } from "@/lib/core/token";
import { checkProfileLink } from "@/lib/db/friend-link";
import { loadFriendLink } from "@/lib/flows/friend-link";
import { SCREEN_BODY, SCREEN_MAIN } from "@/app/screen-column";
import { FriendLinkForm } from "./friend-link-form";
import { LinkGone } from "./link-gone";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// The code is read from params at request time inside Suspense; no cookie, no cache.
export default function FriendLinkPage({ params }: PageProps<"/f/[code]">) {
  return (
    <main className={SCREEN_MAIN}>
      <div className={SCREEN_BODY}>
        <Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>
          <FriendLinkScreen params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function FriendLinkScreen({ params }: { params: PageProps<"/f/[code]">["params"] }) {
  const { code } = await params;
  const v = await loadFriendLink({ hash: hashToken, check: checkProfileLink, log: logEvent }, code);
  if (v.kind === "open") return <FriendLinkForm code={code} />;
  if (v.kind === "gone") return <LinkGone />;
  return (
    <p role="alert" className="text-body text-ink">
      This page didn&apos;t load. Try again in a moment.
    </p>
  );
}
