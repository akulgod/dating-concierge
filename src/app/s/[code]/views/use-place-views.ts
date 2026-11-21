"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PlaceViewSchema, wantedPlaceIds, type PlaceCardBase, type PlaceView } from "@/lib/core/place-view";

export type PlaceDeck = { bases: readonly PlaceCardBase[]; initial: readonly PlaceView[] };

// Fresh place details for the current and next card. The server sends the first two; after each swipe
// only the card after next is fetched. Views live in this component's memory only (R29, P16) and
// nothing here logs: the responses are place data.
export function usePlaceViews(code: string, deck: PlaceDeck | undefined, cardIds: readonly string[], index: number) {
  const [views, setViews] = useState<Record<string, PlaceView>>(() =>
    Object.fromEntries((deck?.initial ?? []).map((v) => [v.id, v])),
  );
  const viewsRef = useRef(views);
  const inFlight = useRef(new Set<string>());
  const [loading, setLoading] = useState<ReadonlySet<string>>(new Set());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(
    (id: string) => {
      if (!deck || inFlight.current.has(id)) return;
      const base = deck.bases.find((b) => b.id === id);
      if (!base) return;
      inFlight.current.add(id);
      setLoading((s) => new Set(s).add(id));
      void (async () => {
        let view: PlaceView = { ...base, status: "unavailable" };
        try {
          const res = await fetch(`/s/${encodeURIComponent(code)}/card/${encodeURIComponent(id)}`, {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (res.ok) {
            const parsed = PlaceViewSchema.safeParse(await res.json());
            if (parsed.success && parsed.data.id === id) view = parsed.data;
          }
        } catch {
          // network or JSON failure: the card shows couldn't-load
        }
        inFlight.current.delete(id);
        if (!alive.current) return;
        viewsRef.current = { ...viewsRef.current, [id]: view };
        setViews(viewsRef.current);
        setLoading((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
      })();
    },
    [code, deck],
  );

  useEffect(() => {
    const have = new Set([...Object.keys(viewsRef.current), ...inFlight.current]);
    for (const id of wantedPlaceIds(cardIds, index, have)) load(id);
  }, [cardIds, index, load]);

  return {
    viewOf: (id: string): PlaceView | null => views[id] ?? null,
    isLoading: (id: string): boolean => loading.has(id),
    retry: (id: string): void => load(id),
  };
}
