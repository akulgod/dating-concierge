"use client";

// The match modal. Shown only to the person whose own like
// completed the match; says nothing about the other person's progress.
import { useEffect, useRef } from "react";
import { isHeldEnter } from "@/lib/core/deck-keys";
import type { DeckActivity } from "@/lib/db/swipes";
import { categoryArt } from "./activity-card";
import { PrimaryButton, ScreenHeader } from "./ui";

const HEADING = "It's a match!";
const FOOTNOTE = "They'll see it when you're both done.";
const KEEP_SWIPING = "Keep swiping";
const KEEP_GOING = "Keep going";

export function MatchPopup({
  activity,
  isLast,
  onDismiss,
}: {
  activity: DeckActivity;
  isLast: boolean;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const announcement = `It's a match! You both said yes to ${activity.title}.`;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={announcement}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
      onKeyDown={(e) => {
        if (isHeldEnter(e)) e.preventDefault();
      }}
      className="m-auto w-[calc(100%-3rem)] max-w-(--size-column) rounded-card bg-surface-raised p-6 text-center text-ink shadow-(--shadow-card) backdrop:bg-surface motion-safe:transition-[opacity,scale] motion-safe:duration-(--dur-instant) motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0"
    >
      <div className="flex flex-col items-center gap-6">
        <ScreenHeader mark="still" title={HEADING} size="hero" level={2} />
        <span
          aria-hidden
          className={`flex size-24 items-center justify-center rounded-tile text-6xl leading-none ${categoryArt(activity.category)}`}
        >
          {activity.emoji}
        </span>
        <p className="text-body text-ink">
          You both said yes to <span className="font-bold">{activity.title}</span>.
        </p>
        <p className="text-body-sm text-ink-muted">{FOOTNOTE}</p>
        <PrimaryButton type="button" autoFocus onClick={onDismiss}>
          {isLast ? KEEP_GOING : KEEP_SWIPING}
        </PrimaryButton>
      </div>
    </dialog>
  );
}
