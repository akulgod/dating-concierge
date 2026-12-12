// Which key presses swipe the deck, and which repeated Enter keydowns are
// ignored. Pure and client-safe: no imports, no DOM globals (a KeyboardEvent
// and an HTMLElement satisfy these types structurally).

export const PASS_KEY = "ArrowLeft";
export const LIKE_KEY = "ArrowRight";

export type KeyPress = {
  key: string;
  repeat: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
};

export type KeyTarget =
  | { tagName?: string; isContentEditable?: boolean }
  | null
  | undefined;

// Arrow keys belong to the field while someone is typing in it.
export function isTypingTarget(target: KeyTarget): boolean {
  if (target?.isContentEditable === true) return true;
  const tag = target?.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

// A swipe can't be undone, so a held key (auto-repeat) or a chord such as
// Alt+Left (browser Back) must never record one. Input-method composition and
// typing fields keep their arrow keys too.
export function swipeForKey(
  e: KeyPress,
  target: KeyTarget,
): "like" | "pass" | null {
  if (e.repeat) return null;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  if (e.isComposing === true) return null;
  if (isTypingTarget(target)) return null;
  if (e.key === LIKE_KEY) return "like";
  if (e.key === PASS_KEY) return "pass";
  return null;
}

// A held Enter on a focused button would click it again and again. Space is
// left alone: browsers click a button on Space's keyup, so a held Space clicks
// once anyway, and preventing its repeats could cancel that click.
export function isHeldEnter(e: { key: string; repeat: boolean }): boolean {
  return e.repeat && e.key === "Enter";
}
