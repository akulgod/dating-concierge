"use client";

import { useEffect, useReducer, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import type { GroupKind } from "@/lib/core/group";
import { FREE_TIME, FREE_TIME_SUBLINE } from "@/lib/core/planner";
import {
  alsoMatches,
  anySwappable,
  initialSwap,
  KEEP_THIS,
  planExplanation,
  SWAP_HINT,
  SWAP_IN,
  swapOptions,
  swapReducer,
  tileLine,
  type SwapAction,
  type SwapState,
} from "@/lib/core/plan-swap";
import type { ResultsPlan } from "@/lib/core/results-plan";
import { SecondaryButton } from "./ui";

const subscribeNever = () => () => {};

type Props = {
  plan: ResultsPlan;
  kind: GroupKind;
  rows: Readonly<Record<string, ReactNode>>;
  titles: Readonly<Record<string, string>>;
};

export function SwappablePlan({ plan, kind, rows, titles }: Props) {
  // False on the server and before hydration, so without JavaScript the plan is plain text.
  const ready = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [state, dispatch] = useReducer(
    (s: SwapState, a: SwapAction) => swapReducer(plan, titles, s, a),
    plan,
    initialSwap,
  );
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfter = useRef<number | null>(null);

  useEffect(() => {
    const b = focusAfter.current;
    if (b === null) return;
    focusAfter.current = null;
    (tileRefs.current[b] ?? headingRef.current)?.focus();
  }, [state]);

  // Focus follows only a real transition: a no-op dispatch would leave a stale target behind.
  const close = () => {
    if (state.open === null) return;
    focusAfter.current = state.open;
    dispatch({ type: "close" });
  };
  const onEscape = (e: KeyboardEvent) => {
    if (e.key === "Escape" && state.open !== null) {
      e.stopPropagation();
      close();
    }
  };

  const also = alsoMatches(plan, state.placed);

  return (
    <>
      <section aria-labelledby="plan-heading" className="flex w-full flex-col gap-3 text-left">
        <h2 id="plan-heading" ref={headingRef} tabIndex={-1} className="text-row-title text-ink">Your plan</h2>
        <p className="text-body-sm text-ink-muted">{planExplanation(kind, ready && anySwappable(plan, state.placed))}</p>
        <ol className="flex w-full flex-col gap-4">
          {plan.blocks.map((_, b) => {
            const id = state.placed[b];
            const line = tileLine(plan, state.placed, b);
            const opts = ready ? swapOptions(plan, state.placed, b) : [];
            return (
              <li key={b} className="flex flex-col gap-2">
                {opts.length > 0 ? (
                  <button
                    type="button"
                    ref={(el) => {
                      tileRefs.current[b] = el;
                    }}
                    aria-expanded={state.open === b}
                    aria-controls={state.open === b ? `swap-${b}` : undefined}
                    onClick={() => dispatch({ type: "toggle", block: b })}
                    onKeyDown={onEscape}
                    className="flex min-h-12 w-full items-center justify-between gap-3 text-left text-body-sm text-ink"
                  >
                    <span>{line}</span>
                    {id !== null && <span className="sr-only">, {titles[id]}.</span>}
                    <span className="text-ink-muted">{SWAP_HINT}</span>
                  </button>
                ) : (
                  <p className="text-body-sm text-ink">{line}</p>
                )}
                {id === null ? <p className="text-body-sm text-ink-muted">{FREE_TIME_SUBLINE}</p> : rows[id]}
                {state.open === b && (
                  <div id={`swap-${b}`} className="flex flex-col gap-2" onKeyDown={onEscape}>
                    <p id={`swap-${b}-label`} className="text-body-sm text-ink-muted">{SWAP_IN}</p>
                    <ul aria-labelledby={`swap-${b}-label`} className="flex flex-col gap-2">
                      {opts.map((pick) => (
                        <li key={pick ?? "free"}>
                          <SecondaryButton
                            type="button"
                            onClick={() => {
                              focusAfter.current = b;
                              dispatch({ type: "choose", block: b, pick });
                            }}
                          >
                            {pick === null ? FREE_TIME : titles[pick]}
                          </SecondaryButton>
                        </li>
                      ))}
                      <li>
                        <SecondaryButton type="button" onClick={close}>
                          {KEEP_THIS}
                        </SecondaryButton>
                      </li>
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <p className="text-body-sm text-ink-muted">{plan.note}</p>
        <p role="status" aria-live="polite" className="sr-only">{state.said}</p>
      </section>
      {also.length > 0 && (
        <>
          <h2 className="w-full text-left text-row-title text-ink">Also a match</h2>
          <ul className="flex w-full flex-col gap-3">
            {also.map((id) => (
              <li key={id}>{rows[id]}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
