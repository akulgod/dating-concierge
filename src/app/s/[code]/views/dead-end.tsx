import type { ReactNode } from "react";
import { PrimaryLink, ScreenHeader } from "./ui";

// not_found, expired and full: a message plus "Start a new one" (R5, R16, R17).

function DeadEnd({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <>
      <ScreenHeader emoji={emoji} title={title} subtitle={children} />
      {/* The landing page hosts "Start" (createSession). */}
      <PrimaryLink href="/">Start a new one</PrimaryLink>
    </>
  );
}

export function NotFoundView() {
  return (
    <DeadEnd emoji="🔍" title="We couldn't find that link.">
      Double-check it, or start a fresh session.
    </DeadEnd>
  );
}

export function ExpiredView() {
  return (
    <DeadEnd emoji="⌛" title="This session has expired.">
      Sessions last 7 days. Start a new one and send the new link.
    </DeadEnd>
  );
}

export function FullView() {
  return (
    <DeadEnd emoji="👯" title="This session already has two people.">
      Want to decide something with someone else? Start your own.
    </DeadEnd>
  );
}
