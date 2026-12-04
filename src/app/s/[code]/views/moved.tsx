import { PrimaryLink, ScreenActions, ScreenHeader } from "./ui";

// A browser whose seat was moved elsewhere: the occasion and a way out, nothing about the plan.
export function MovedView({ occasion }: { occasion: { emoji: string; label: string } | null }) {
  return (
    <>
      {occasion && (
        <p className="text-row-title text-ink">
          {occasion.emoji} {occasion.label}
        </p>
      )}
      <ScreenHeader title="This plan is now open on another phone or browser." />
      <ScreenActions>
        <PrimaryLink href="/" prefetch={false}>
          Start a plan
        </PrimaryLink>
      </ScreenActions>
    </>
  );
}

export function OwnSeatNotice() {
  return (
    <p role="status" className="text-body text-ink-muted">
      This browser already has its own place in this plan.
    </p>
  );
}
