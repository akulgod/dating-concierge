import Link from "next/link";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import { loadSessionView } from "@/lib/session-view";
import { joinSession } from "./actions";

// /s/[code]: every link state renders here. resolveView (via loadSessionView)
// decides which screen; nothing below loads data for a view it didn't grant.
//
// Caching: the cookie, params and DB reads happen at request time inside the
// Suspense boundary (Cache Components requires it). There is deliberately no
// 'use cache' / 'use cache: private' on this route: each view is per-person
// and must never be cached or shared.

export default function SessionPage({ params }: PageProps<"/s/[code]">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Suspense fallback={<p className="text-foreground/60">Loading…</p>}>
          <SessionScreen params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function SessionScreen({ params }: { params: PageProps<"/s/[code]">["params"] }) {
  const { code } = await params;
  const state = await loadSessionView(code);

  switch (state.view) {
    case "not_found":
      return (
        <DeadEnd emoji="🔍" title="We couldn't find that link.">
          Double-check it, or start a fresh session.
        </DeadEnd>
      );
    case "expired":
      return (
        <DeadEnd emoji="⌛" title="This session has expired.">
          Sessions last 7 days. Start a new one and send the new link.
        </DeadEnd>
      );
    case "full":
      return (
        <DeadEnd emoji="👯" title="This session already has two people.">
          Want to decide something with someone else? Start your own.
        </DeadEnd>
      );
    case "join":
      return (
        <>
          <Emoji>🎲</Emoji>
          <h1 className="text-3xl font-semibold tracking-tight">Someone wants to decide what to do with you.</h1>
          <p className="text-lg text-foreground/70">
            Swipe through some ideas; you&apos;ll only see what you <em>both</em> like.
          </p>
          <form action={joinSession.bind(null, code)} className="w-full">
            <PrimaryButton type="submit">Join</PrimaryButton>
          </form>
        </>
      );
    // Placeholders: T05 builds 'share', T06 'swipe', T07 'waiting' and 'results'.
    // They must not receive any per-person swipe data beyond the caller's own count.
    case "share":
      return <Placeholder task="T05" view="share" />;
    case "swipe":
      return (
        <Placeholder task="T06" view="swipe">
          Card {state.callerSwipeCount + 1} of {state.session.deck.length}
        </Placeholder>
      );
    case "waiting":
      return <Placeholder task="T07" view="waiting" />;
    case "results":
      return <Placeholder task="T07" view="results" />;
  }
}

const primaryButton =
  "w-full rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-8 py-4 text-lg font-semibold text-white shadow-lg transition active:scale-95";

function Emoji({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden className="text-7xl">
      {children}
    </div>
  );
}

function PrimaryButton(props: ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={primaryButton}
    />
  );
}

function DeadEnd({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <>
      <Emoji>{emoji}</Emoji>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="text-lg text-foreground/70">{children}</p>
      {/* The landing page hosts "Start" (createSession arrives in T05). */}
      <Link
        href="/"
        className={primaryButton}
      >
        Start a new one
      </Link>
    </>
  );
}

function Placeholder({ task, view, children }: { task: string; view: string; children?: ReactNode }) {
  return (
    <div className="w-full rounded-2xl border-2 border-dashed border-foreground/20 p-8" data-view={view}>
      <p className="font-mono text-sm text-foreground/50">placeholder · {task}</p>
      <h1 className="mt-2 text-2xl font-semibold">{view}</h1>
      {children && <p className="mt-2 text-foreground/70">{children}</p>}
    </div>
  );
}
