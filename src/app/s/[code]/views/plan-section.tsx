import type { ReactNode } from "react";
import { FREE_TIME_SUBLINE } from "@/lib/core/planner";
import type { ResultsPlan } from "@/lib/core/results-plan";

export function PlanSection({ plan, rows }: { plan: ResultsPlan; rows: ReadonlyMap<string, ReactNode> }) {
  return (
    <section aria-labelledby="plan-heading" className="flex w-full flex-col gap-3 text-left">
      <h2 id="plan-heading" className="text-row-title text-ink">Your plan</h2>
      <ol className="flex w-full flex-col gap-4">
        {plan.items.map((item, i) => (
          <li key={i} className="flex flex-col gap-2">
            <p className="text-body-sm text-ink">{item.line}</p>
            {item.id === null ? <p className="text-body-sm text-ink-muted">{FREE_TIME_SUBLINE}</p> : rows.get(item.id)}
          </li>
        ))}
      </ol>
      <p className="text-body-sm text-ink-muted">{plan.note}</p>
    </section>
  );
}
