"use server";

import { redirect } from "next/navigation";
import { generateCode } from "@/lib/core/code";
import { buildDeck } from "@/lib/core/deck";
import {
  deleteSession,
  insertCreator,
  insertSession,
  listActivitiesForDeck,
} from "@/lib/db/create-session";
import { newParticipantToken, setParticipantCookie } from "@/lib/participant";

export type CreateState = { error: string | null };

const FAILED: CreateState = { error: "Something went wrong. Try again?" };

/**
 * Start a session (R1, R2, R7): snapshot the deck, create the session and its
 * creator, set the creator's cookie and go to the share screen. Takes no user
 * input (arguments are ignored), so there is nothing to validate with Zod.
 */
export async function createSession(_prev: CreateState, _formData: FormData): Promise<CreateState> {
  void _prev;
  void _formData;
  let code: string;
  let token: string;
  let sessionId: string;
  try {
    const deck = buildDeck(await listActivitiesForDeck());
    if (deck.length === 0) {
      console.error("createSession: no active activities");
      return FAILED;
    }

    let created: { id: string; code: string } | null = null;
    for (let attempt = 0; attempt < 3 && !created; attempt++) {
      const candidate = generateCode();
      const result = await insertSession(candidate, deck);
      if (result !== "code_taken") created = { id: result.id, code: candidate };
    }
    if (!created) {
      console.error("createSession: code collided 3 times");
      return FAILED;
    }

    const participant = newParticipantToken();
    try {
      await insertCreator(created.id, participant.tokenHash);
    } catch (err) {
      await deleteSession(created.id);
      throw err;
    }
    sessionId = created.id;
    code = created.code;
    token = participant.token;
    await setParticipantCookie({ id: sessionId, code }, token);
  } catch (err) {
    console.error("createSession failed", err);
    return FAILED;
  }
  redirect(`/s/${code}`);
}
