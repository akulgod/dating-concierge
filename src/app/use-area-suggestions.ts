"use client";

import { useEffect, useState } from "react";
import {
  createAreaSuggester,
  makeSuggestFetch,
  type AreaSuggester,
  type SuggestSnapshot,
} from "../lib/flows/area-suggest-client";

const EMPTY: SuggestSnapshot = { list: [], open: false, announcement: "", placeId: null };

// One suggester per setup flow, so the request and failure caps hold across steps and a
// picked place ID survives Back and forward. Each Where mount subscribes to it.
export class AreaSuggesterHost {
  suggester: AreaSuggester | null = null;
  private listener: ((s: SuggestSnapshot) => void) | null = null;
  private placeId: string | null = null;
  emit(s: SuggestSnapshot) {
    this.placeId = s.placeId;
    this.listener?.(s);
  }
  attach(l: ((s: SuggestSnapshot) => void) | null) {
    this.listener = l;
  }
  // The picked place ID, kept across mounts until the text is edited.
  pickedPlaceId() {
    return this.placeId;
  }
}

export function useAreaSuggesterHost(): AreaSuggesterHost {
  const [host] = useState(() => new AreaSuggesterHost());
  useEffect(() => {
    const s = createAreaSuggester({
      fetchSuggestions: makeSuggestFetch((...a) => fetch(...a)),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      onChange: (snap) => host.emit(snap),
    });
    host.suggester = s;
    return () => {
      s.dispose();
      host.suggester = null;
    };
  }, [host]);
  return host;
}

export function useAreaSuggestions(host: AreaSuggesterHost, disabled: boolean) {
  const [snapshot, setSnapshot] = useState<SuggestSnapshot>(() => ({ ...EMPTY, placeId: host.pickedPlaceId() }));
  useEffect(() => {
    host.attach(setSnapshot);
    return () => host.attach(null);
  }, [host]);
  useEffect(() => {
    host.suggester?.setDisabled(disabled);
  }, [host, disabled]);
  return {
    snapshot,
    input: (t: string) => host.suggester?.input(t),
    select: (i: number) => host.suggester?.select(i) ?? null,
    setOpen: (o: boolean) => host.suggester?.setOpen(o),
  };
}
