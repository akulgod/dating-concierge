"use server";

import { logEvent } from "@/lib/core/log-event";
import { FRIEND_LINK_FIELDS, type FriendLinkState } from "@/lib/core/profile-links";
import { hashToken } from "@/lib/core/token";
import { removeProfileLink, saveProfileLink } from "@/lib/db/friend-link";
import { handleFriendLink } from "@/lib/flows/friend-link";

export async function friendLinkAction(_prev: FriendLinkState, formData: FormData): Promise<FriendLinkState> {
  return handleFriendLink(
    { hash: hashToken, save: saveProfileLink, remove: removeProfileLink, log: logEvent },
    {
      op: formData.get(FRIEND_LINK_FIELDS.op),
      code: formData.get(FRIEND_LINK_FIELDS.code),
      interests: formData.getAll(FRIEND_LINK_FIELDS.interest),
    },
  );
}
