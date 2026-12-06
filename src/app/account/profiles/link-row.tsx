"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { TextInput } from "@/app/s/[code]/views/text-field";
import { PrimaryButton, SecondaryButton } from "@/app/s/[code]/views/ui";
import { guardSubmit } from "@/lib/core/account-client";
import { LINK_ROW_FIELDS, LINK_ROW_IDLE, type LinkRowState } from "@/lib/core/profile-links";
import { linkRowAction } from "./link-actions";
import { LinkSharePanel } from "./link-share";

const run = async (prev: LinkRowState, fd: FormData): Promise<LinkRowState> => {
  try {
    return await linkRowAction(prev, fd);
  } catch (err) {
    // A redirect (signed out) must still happen; a failed request shows the failure.
    unstable_rethrow(err);
    return { kind: "failed" };
  }
};

type Panel = "none" | "rename" | { code: string };

const textButton = "min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4";

export function LinkRow({
  id,
  name,
  line,
  filled,
  linkValid,
  onDelete,
}: {
  id: string;
  name: string;
  line: string;
  filled: boolean;
  linkValid: boolean;
  onDelete(): void;
}) {
  const [state, formAction, pending] = useActionState(run, LINK_ROW_IDLE);
  const [panel, setPanelRaw] = useState<Panel>("none");
  // A result already on screen when a panel opens or closes is old news: don't show its error again.
  const [cleared, setCleared] = useState<LinkRowState | null>(null);
  const fresh = state !== cleared;
  const setPanel = (p: Panel) => {
    setCleared(state);
    setPanelRaw(p);
  };
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);

  // React to each result once, while rendering.
  const [seen, setSeen] = useState<LinkRowState>(LINK_ROW_IDLE);
  if (seen !== state) {
    setSeen(state);
    if (state.kind === "linked") setPanelRaw({ code: state.code });
    else if (state.kind === "renamed") setPanelRaw("none");
  }

  const opForm = (op: string, label: string) => (
    <form action={formAction} onSubmit={guard}>
      <input type="hidden" name={LINK_ROW_FIELDS.op} value={op} />
      <input type="hidden" name={LINK_ROW_FIELDS.id} value={id} />
      <button type="submit" className={textButton} disabled={pending}>
        {label}
      </button>
    </form>
  );

  const failed =
    fresh &&
    (state.kind === "not_found" || state.kind === "failed") && (
      <p role="alert" className="text-body-sm text-danger">
        That didn&apos;t save. Try again.
      </p>
    );

  if (panel === "rename") {
    const nameError = !fresh
      ? null
      : state.kind === "name_invalid"
        ? "Use 1 to 30 letters. No emails, links or phone numbers."
        : state.kind === "name_taken"
          ? "You already have a friend called that."
          : null;
    return (
      <form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4 text-left">
        <input type="hidden" name={LINK_ROW_FIELDS.op} value="rename" />
        <input type="hidden" name={LINK_ROW_FIELDS.id} value={id} />
        <TextInput
          id={"rename-" + id}
          name={LINK_ROW_FIELDS.name}
          label="Name"
          defaultValue={name}
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          error={nameError}
        />
        {failed}
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={() => setPanel("none")}>
          Cancel
        </SecondaryButton>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-body text-ink">{line}</p>
        <div className="flex shrink-0 flex-wrap justify-end">
          {filled ? (
            <>
              <button type="button" className={textButton} onClick={() => setPanel("rename")}>
                Rename
              </button>
              {linkValid ? opForm("stop_link", "Stop link") : opForm("new_link", "New link")}
            </>
          ) : (
            opForm("new_link", "New link")
          )}
          <button type="button" className={textButton} onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>
      {typeof panel === "object" && <LinkSharePanel name={name} code={panel.code} onDone={() => setPanel("none")} />}
      {failed}
    </div>
  );
}
