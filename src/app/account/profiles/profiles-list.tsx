"use client";

import { useActionState, useEffect, useLayoutEffect, useReducer, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { useSetupClosed, useSetupOpened } from "@/app/shell/landing-shell";
import { DangerButton, PrimaryButton, ScreenActions, SecondaryButton } from "@/app/s/[code]/views/ui";
import { guardSubmit } from "@/lib/core/account-client";
import { PLAN_LIST, planReducer, showPlanButton } from "@/lib/core/friends-plan";
import { PROFILE_IDLE, profileLine, splitProfiles, type ProfileActionState, type ProfileKind, type ProfileRow } from "@/lib/core/profiles";
import { deleteProfile } from "./actions";
import { FriendsPlanner } from "./friends-planner";
import { ProfileEditor } from "./profile-editor";

// A hidden page re-keys the list so it comes back fresh.
export function ProfilesList({ profiles }: { profiles: ProfileRow[] }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return <List key={generation} profiles={profiles} />;
}

type Editing = { kind: ProfileKind; id: string | null };
type Notice = "saved" | "deleted" | "failed" | null;

const remove = async (prev: ProfileActionState, fd: FormData): Promise<ProfileActionState> => {
  try {
    return await deleteProfile(prev, fd);
  } catch (err) {
    // A redirect (signed out) must still happen; a failed request shows the failure.
    unstable_rethrow(err);
    return { kind: "failed" };
  }
};

function List({ profiles }: { profiles: ProfileRow[] }) {
  const { friends, groups } = splitProfiles(profiles);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [plan, dispatch] = useReducer(planReducer, PLAN_LIST);
  const opened = useSetupOpened();
  const closed = useSetupClosed();

  const [state, deleteAction, pending] = useActionState(remove, PROFILE_IDLE);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);

  // React to each delete result once, while rendering (an effect would set state after the fact).
  const [seen, setSeen] = useState<ProfileActionState>(PROFILE_IDLE);
  if (seen !== state) {
    setSeen(state);
    if (state.kind === "deleted") {
      setConfirming(null);
      setNotice("deleted");
    } else if (state.kind === "not_found" || state.kind === "failed") {
      setNotice("failed");
    }
  }

  const edit = (kind: ProfileKind, id: string | null) => {
    setEditing({ kind, id });
    setConfirming(null);
    setNotice(null);
  };
  const confirm = (id: string) => {
    setConfirming(id);
    setEditing(null);
    setNotice(null);
  };
  const onDone = () => {
    setEditing(null);
    setNotice("saved");
  };
  const onCancel = () => setEditing(null);

  const props = { editing, confirming, edit, confirm, onDone, onCancel, deleteAction, guard, pending, cancelConfirm: () => setConfirming(null) };
  if (plan.mode !== "list") {
    return (
      <FriendsPlanner
        profiles={profiles}
        state={plan}
        dispatch={dispatch}
        onCancel={() => {
          dispatch({ type: "cancel" });
          closed();
        }}
      />
    );
  }
  return (
    <>
      <Section id="friends-heading" title="Friends" kind="friend" rows={friends} empty="No friends saved yet." add="Add a friend" {...props} />
      <Section id="groups-heading" title="Groups" kind="group" rows={groups} empty="No groups saved yet." add="Add a group" {...props} />
      <p role="status" aria-live="polite" className="text-body-sm text-ink-muted">
        {notice === "saved" ? "Saved." : notice === "deleted" ? "Deleted." : ""}
      </p>
      {notice === "failed" && (
        <p role="alert" className="text-body-sm text-danger">
          That didn&apos;t save. Try again.
        </p>
      )}
      {showPlanButton(profiles) && (
        <ScreenActions>
          <PrimaryButton
            type="button"
            onClick={() => {
              setEditing(null);
              setConfirming(null);
              setNotice(null);
              opened();
              dispatch({ type: "start" });
            }}
          >
            Plan for friends
          </PrimaryButton>
        </ScreenActions>
      )}
    </>
  );
}

type SectionProps = {
  id: string;
  title: string;
  kind: ProfileKind;
  rows: ProfileRow[];
  empty: string;
  add: string;
  editing: Editing | null;
  confirming: string | null;
  edit(kind: ProfileKind, id: string | null): void;
  confirm(id: string): void;
  onDone(state: "saved"): void;
  onCancel(): void;
  deleteAction: (formData: FormData) => void;
  guard(e: FormEvent<HTMLFormElement>): void;
  pending: boolean;
  cancelConfirm(): void;
};

const textButton = "min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4";

function Section(p: SectionProps) {
  const adding = p.editing?.kind === p.kind && p.editing.id === null;
  return (
    <section aria-labelledby={p.id} className="flex w-full flex-col gap-3 text-left">
      <h2 id={p.id} className="text-row-title text-ink">
        {p.title}
      </h2>
      {p.rows.length === 0 ? (
        <p className="text-body-sm text-ink-muted">{p.empty}</p>
      ) : (
        <ul className="flex w-full flex-col gap-3 text-left">
          {p.rows.map((row) => (
            <li key={row.id}>
              {p.editing?.id === row.id ? (
                <ProfileEditor kind={row.kind} profile={row} onDone={p.onDone} onCancel={p.onCancel} />
              ) : p.confirming === row.id ? (
                <div className="flex flex-col gap-3">
                  <p className="text-body text-ink">{`Delete ${row.name}? This can't be undone.`}</p>
                  <form action={p.deleteAction} onSubmit={p.guard} className="flex flex-col gap-3">
                    <input type="hidden" name="id" value={row.id} />
                    <DangerButton type="submit">{p.pending ? "Deleting…" : "Delete"}</DangerButton>
                    <SecondaryButton type="button" onClick={p.cancelConfirm}>
                      Cancel
                    </SecondaryButton>
                  </form>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-body text-ink">{profileLine(row)}</p>
                  <div className="flex shrink-0">
                    <button type="button" className={textButton} onClick={() => p.edit(row.kind, row.id)}>
                      Edit
                    </button>
                    <button type="button" className={textButton} onClick={() => p.confirm(row.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <ProfileEditor kind={p.kind} profile={null} onDone={p.onDone} onCancel={p.onCancel} />
      ) : (
        <SecondaryButton type="button" onClick={() => p.edit(p.kind, null)}>
          {p.add}
        </SecondaryButton>
      )}
    </section>
  );
}
