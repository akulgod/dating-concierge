export const NUDGE_DONE_MESSAGE = "I'm done, your turn:";
export const NUDGE_PICKED_MESSAGE = "I've picked, your turn:";
export const NUDGE_RESULTS_MESSAGE = "Our results are in:";

/** Clipboard text: message, one space, link. */
export function nudgeText(message: string, url: string): string {
  return `${message} ${url}`;
}
