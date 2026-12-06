"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { accountEnv } from "@/lib/auth/env";
import { authPort } from "@/lib/auth/server";
import { generateCode } from "@/lib/core/code";
import { logEvent } from "@/lib/core/log-event";
import { ASK_NAME_FIELD, LINK_ROW_FIELDS, type AskState, type LinkRowState } from "@/lib/core/profile-links";
import { PROFILES_PATH } from "@/lib/core/profiles";
import { hashToken } from "@/lib/core/token";
import { askFriend, renameLinkProfile, renewLink, stopLink } from "@/lib/db/profile-links";
import { handleAskFriend, handleLinkRow } from "@/lib/flows/profile-links";

// The flows catch their own errors, so there is no try here and the redirect can throw freely.
// The code is returned only in the action state: never in a URL, title, cookie or log.

const newCode = () => {
  const code = generateCode();
  return { code, hash: hashToken(code) };
};

export async function askFriendAction(_prev: AskState, formData: FormData): Promise<AskState> {
  const r = await handleAskFriend(
    { available: accountEnv().available, auth: await authPort(), newCode, ask: askFriend, log: logEvent },
    { name: formData.get(ASK_NAME_FIELD) },
  );
  if (r.kind === "signed_out") redirect(PROFILES_PATH);
  if (r.kind === "asked") refresh();
  return r;
}

export async function linkRowAction(_prev: LinkRowState, formData: FormData): Promise<LinkRowState> {
  const r = await handleLinkRow(
    {
      available: accountEnv().available,
      auth: await authPort(),
      newCode,
      renew: renewLink,
      stop: stopLink,
      rename: renameLinkProfile,
      log: logEvent,
    },
    {
      op: formData.get(LINK_ROW_FIELDS.op),
      id: formData.get(LINK_ROW_FIELDS.id),
      name: formData.get(LINK_ROW_FIELDS.name),
    },
  );
  if (r.kind === "signed_out") redirect(PROFILES_PATH);
  if (r.kind === "linked" || r.kind === "stopped" || r.kind === "renamed" || r.kind === "not_found") refresh();
  return r;
}
