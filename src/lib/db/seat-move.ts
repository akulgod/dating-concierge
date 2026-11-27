import "server-only";
import { db } from "./client";

const RESULTS = ["moved", "same", "own_seat", "invalid"] as const;
export type SeatMoveResult = (typeof RESULTS)[number];

/** Replaces a seat's token when the move code's hash is current; only hashes reach the database. */
export async function redeemSeatMove(
  sessionId: string,
  codeHash: string,
  callerHash: string | null,
  newHash: string,
): Promise<SeatMoveResult> {
  const { data, error } = await db().rpc("redeem_seat_move", {
    p_session: sessionId,
    p_code_hash: codeHash,
    // Generated types mark every argument non-null; the function accepts a null caller.
    p_caller_hash: callerHash as string,
    p_new_hash: newHash,
  });
  const result = RESULTS.find((r) => r === data);
  if (error || !result) throw new Error("seat_move");
  return result;
}
