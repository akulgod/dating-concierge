import {
  AREA_SUGGEST_PATH,
  AREA_TEXT_HEADER,
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_LIMIT,
  SUGGEST_MAX_FAILURES,
  SUGGEST_MAX_REQUESTS,
  SuggestReplySchema,
  announceCount,
  fillTextFor,
  suggestableText,
  type AreaSuggestion,
} from "../core/area-suggest";

export type SuggestFetchResult = { kind: "ok"; suggestions: AreaSuggestion[] } | { kind: "failed" };
export type SuggestFetch = (text: string, signal: AbortSignal) => Promise<SuggestFetchResult>;
export type SuggestSnapshot = { list: AreaSuggestion[]; open: boolean; announcement: string; placeId: string | null };
export type AreaSuggester = {
  input(text: string): void;
  select(index: number): string | null;
  setOpen(open: boolean): void;
  setDisabled(disabled: boolean): void;
  snapshot(): SuggestSnapshot;
  dispose(): void;
};

export function createAreaSuggester(deps: {
  fetchSuggestions: SuggestFetch;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  onChange(s: SuggestSnapshot): void;
}): AreaSuggester {
  let list: AreaSuggestion[] = [];
  let open = false;
  let announcement = "";
  let placeId: string | null = null;
  let shownFor: string | null = null;
  let sent = 0;
  let failures = 0;
  let stopped = false;
  let disabled = false;
  let disposed = false;
  let timer: unknown = null;
  let inflight: { id: number; controller: AbortController } | null = null;
  let seq = 0;

  const snapshot = (): SuggestSnapshot => ({ list: [...list], open, announcement, placeId });
  const emit = () => {
    if (!disposed) deps.onChange(snapshot());
  };
  const cancel = () => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    if (inflight) inflight.controller.abort();
    inflight = null;
    seq++;
  };
  const reset = () => {
    list = [];
    open = false;
    shownFor = null;
    announcement = "";
  };

  async function send(t: string) {
    timer = null;
    if (sent >= SUGGEST_MAX_REQUESTS) {
      stopped = true;
      reset();
      emit();
      return;
    }
    sent++;
    const id = seq;
    const controller = new AbortController();
    inflight = { id, controller };
    let result: SuggestFetchResult;
    try {
      result = await deps.fetchSuggestions(t, controller.signal);
    } catch {
      result = { kind: "failed" };
    }
    if (id !== seq || controller.signal.aborted) return;
    inflight = null;
    if (result.kind === "ok") {
      failures = 0;
      list = result.suggestions.slice(0, SUGGEST_LIMIT);
      shownFor = t;
      open = list.length > 0;
      announcement = announceCount(list.length);
    } else {
      failures++;
      reset();
      if (failures >= SUGGEST_MAX_FAILURES) stopped = true;
    }
    emit();
  }

  return {
    input(text) {
      placeId = null;
      cancel();
      const t = suggestableText(text);
      if (t === null || stopped || disabled) {
        reset();
        emit();
        return;
      }
      if (t === shownFor) {
        emit();
        return;
      }
      emit();
      timer = deps.setTimer(() => void send(t), SUGGEST_DEBOUNCE_MS);
    },
    select(index) {
      if (!open || !Number.isInteger(index) || index < 0 || index >= list.length) return null;
      const fill = fillTextFor(list[index]);
      if (fill === null) return null;
      placeId = list[index].placeId;
      cancel();
      list = [];
      open = false;
      shownFor = fill;
      announcement = "";
      emit();
      return fill;
    },
    setOpen(o) {
      if (o) {
        if (list.length === 0) return;
        open = true;
        announcement = announceCount(list.length);
      } else {
        open = false;
        announcement = "";
      }
      emit();
    },
    setDisabled(d) {
      disabled = d;
      if (d) {
        cancel();
        reset();
        emit();
      }
    },
    snapshot,
    dispose() {
      disposed = true;
      cancel();
    },
  };
}

export function makeSuggestFetch(f: typeof fetch): SuggestFetch {
  return async (text, signal) => {
    const res = await f(AREA_SUGGEST_PATH, {
      method: "GET",
      headers: { [AREA_TEXT_HEADER]: encodeURIComponent(text) },
      signal,
      cache: "no-store",
      credentials: "omit",
    });
    if (res.status !== 200) return { kind: "failed" };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { kind: "failed" };
    }
    const parsed = SuggestReplySchema.safeParse(body);
    if (!parsed.success || parsed.data.unavailable === true) return { kind: "failed" };
    return { kind: "ok", suggestions: parsed.data.suggestions };
  };
}
