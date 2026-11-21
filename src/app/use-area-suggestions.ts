"use client";

import { useEffect, useRef, useState } from "react";
import {
  createAreaSuggester,
  makeSuggestFetch,
  type AreaSuggester,
  type SuggestSnapshot,
} from "../lib/flows/area-suggest-client";

export function useAreaSuggestions(disabled: boolean) {
  const [snapshot, setSnapshot] = useState<SuggestSnapshot>({
    list: [],
    open: false,
    announcement: "",
    placeId: null,
  });
  const ref = useRef<AreaSuggester | null>(null);
  useEffect(() => {
    const s = createAreaSuggester({
      fetchSuggestions: makeSuggestFetch((...a) => fetch(...a)),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      onChange: setSnapshot,
    });
    ref.current = s;
    return () => {
      s.dispose();
      ref.current = null;
    };
  }, []);
  useEffect(() => {
    ref.current?.setDisabled(disabled);
  }, [disabled]);
  return {
    snapshot,
    input: (t: string) => ref.current?.input(t),
    select: (i: number) => ref.current?.select(i) ?? null,
    setOpen: (o: boolean) => ref.current?.setOpen(o),
  };
}
