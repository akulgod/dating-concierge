"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { DangerButton, PrimaryButton, PrimaryLink, ScreenActions, ScreenHeader, SecondaryButton } from "@/app/s/[code]/views/ui";
import { ShareControls } from "@/app/s/[code]/views/share-controls";
import { guardSubmit } from "@/lib/core/account-client";
import {
  inviteFor,
  splitPlans,
  type PlanRowData,
  type PlansActionState,
} from "@/lib/core/my-plans";
import { localDate } from "@/lib/core/plan-day";
import { plansAction } from "./actions";
import { PastMatches } from "./past-matches";
import { ReloadOnRestore } from "../views/reload-on-restore";

const subscribe = () => () => {};

const COOKIE_NOTICES = {
  plan_saved: "Saved to My Plans.",
  plan_already: "Already in My Plans.",
  plan_save_failed: "That save didn't go through. Go back to the plan and tap Save again.",
} as const;

const STATUS_TEXT = {
  your_turn: "Your turn",
  waiting: "Waiting for the others",
  results: "Results are in",
} as const;

function noticeText(state: PlansActionState, cookie: keyof typeof COOKIE_NOTICES | null): string | null {
  if (state.kind === "removed" && state.live) return "Removed from My Plans. The plan itself isn't affected.";
  if (state.kind === "removed") return "Removed from My Plans.";
  if (state.kind === "failed") return "That didn't work. Try again.";
  if (state.kind === "limited") return "Too many tries. Try again in a while.";
  return cookie ? COOKIE_NOTICES[cookie] : null;
}

export function PlansList({
  rows,
  notice,
}: {
  rows: PlanRowData[];
  notice: keyof typeof COOKIE_NOTICES | null;
}) {
  const [state, action, pending] = useActionState(plansAction, { kind: "idle" });
  // One submission at a time: a ref, because two taps can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);
  const today = useSyncExternalStore(subscribe, () => localDate(new Date()), () => null);
  const text = noticeText(state, notice);
  // Navigate once per action result.
  const opened = useRef<PlansActionState | null>(null);
  useEffect(() => {
    if (state.kind === "open" && opened.current !== state) {
      opened.current = state;
      window.location.assign(state.href);
    }
  }, [state]);

  return (
    <>
      <ReloadOnRestore />
      <ScreenHeader title="My Plans" />
      <p className="text-body-sm text-ink-muted">
        Only you can see this list. Nobody in a plan can tell you saved it. After a plan ends, we keep its day, time and
        matches here until you remove it or delete your account.
      </p>
      <p role="status" aria-live="polite" className="text-body-sm text-ink">
        {text}
      </p>
      {today === null ? (
        <p className="text-body text-ink-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <>
          <p className="text-body text-ink">No saved plans yet. Tap Save to My Plans in any plan you&apos;re in.</p>
          <ScreenActions>
            <PrimaryLink href="/" prefetch={false}>
              Start a plan
            </PrimaryLink>
          </ScreenActions>
        </>
      ) : (
        <Sections rows={rows} today={today} action={action} guard={guard} pending={pending} />
      )}
    </>
  );
}

function Sections({
  rows,
  today,
  action,
  guard,
  pending,
}: {
  rows: PlanRowData[];
  today: string;
  action: (fd: FormData) => void;
  guard: (e: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  const { upcoming, past } = splitPlans(rows, today);
  return (
    <>
      {(
        [
          ["Upcoming", "upcoming", upcoming],
          ["Past", "past", past],
        ] as const
      ).map(([heading, section, list]) =>
        list.length === 0 ? null : (
          <section key={section} className="flex w-full flex-col gap-3">
            <h2 className="text-row-title text-ink">{heading}</h2>
            <ul className="flex flex-col gap-3">
              {list.map((row) => (
                <li key={row.id} className="flex flex-col gap-3 rounded-card bg-surface-raised p-6">
                  <Row row={row} section={section} action={action} guard={guard} pending={pending} />
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </>
  );
}

function RemoveFields({ id }: { id: string }) {
  return (
    <>
      <input type="hidden" name="op" value="remove" />
      <input type="hidden" name="id" value={id} />
    </>
  );
}

function Row({
  row,
  section,
  action,
  guard,
  pending,
}: {
  row: PlanRowData;
  section: "upcoming" | "past";
  action: (fd: FormData) => void;
  guard: (e: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
}) {
  const [inviting, setInviting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [opening, setOpening] = useState(false);
  const invite = inviteFor(row, section);

  if (row.live) {
    return (
      <>
        <p className="text-row-title text-ink">{row.title}</p>
        {row.live.area !== null && <p className="text-body-sm text-ink-muted">{row.live.area}</p>}
        <p className="text-body-sm text-ink-muted">{STATUS_TEXT[row.live.status]}</p>
        <div className="flex flex-col gap-3">
          {invite !== null && (
            <SecondaryButton aria-expanded={inviting} onClick={() => setInviting((v) => !v)}>
              Invite
            </SecondaryButton>
          )}
          <SecondaryButton aria-expanded={opening} onClick={() => setOpening((v) => !v)}>
            Open
          </SecondaryButton>
          <form action={action} onSubmit={guard}>
            <RemoveFields id={row.id} />
            <SecondaryButton type="submit" disabled={pending}>
              Remove
            </SecondaryButton>
          </form>
        </div>
        {opening && (
          <form action={action} onSubmit={guard} className="flex flex-col gap-3">
            <input type="hidden" name="op" value="open" />
            <input type="hidden" name="id" value={row.id} />
            <p className="text-body text-ink">
              {"Open this plan here? If it's open on another phone or browser, it moves here and stops working there."}
            </p>
            <div className="flex flex-col gap-3">
              <PrimaryButton type="submit" disabled={pending}>
                Open here
              </PrimaryButton>
              <SecondaryButton onClick={() => setOpening(false)}>Cancel</SecondaryButton>
            </div>
          </form>
        )}
        {inviting && invite !== null && <ShareControls code={invite} showStart={false} />}
      </>
    );
  }

  return (
    <>
      <p className="text-row-title text-ink">{row.title}</p>
      {row.ended === "none" && <p className="text-body-sm text-ink-muted">No matches this time.</p>}
      {row.ended === "unfinished" && (
        <p className="text-body-sm text-ink-muted">This plan ended before everyone finished.</p>
      )}
      {row.ended === "matches" && <PastMatches planId={row.id} />}
      {confirming ? (
        <form action={action} onSubmit={guard} className="flex flex-col gap-3">
          <RemoveFields id={row.id} />
          <p className="text-body-sm text-ink">{"Remove this plan? You can't get it back."}</p>
          <div className="flex flex-col gap-3">
            <DangerButton type="submit" disabled={pending}>
              Remove
            </DangerButton>
            <SecondaryButton onClick={() => setConfirming(false)}>Cancel</SecondaryButton>
          </div>
        </form>
      ) : (
        <div className="flex justify-center">
          <SecondaryButton onClick={() => setConfirming(true)}>Remove</SecondaryButton>
        </div>
      )}
    </>
  );
}
