import type { Progress } from "@/lib/core/session-state";

// Counts only (R13): no names, no roles.
export function GroupProgress({ progress }: { progress: Progress }) {
  return (
    <div className="flex flex-col items-center gap-1 text-body text-ink-muted" data-progress>
      {progress.here < progress.size && (
        <p>{progress.here} of {progress.size} here</p>
      )}
      <p>{progress.count} of {progress.size} {progress.kind}</p>
    </div>
  );
}
