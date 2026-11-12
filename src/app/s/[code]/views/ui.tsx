import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Shared building blocks for the /s/[code] screens.

const primaryButton =
  "w-full rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-8 py-4 text-lg font-semibold text-white shadow-lg transition active:scale-95";

export function Emoji({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden className="text-7xl">
      {children}
    </div>
  );
}

/** Styling is fixed on purpose, so there's no className to pass (it would be dropped). */
export function PrimaryButton(props: Omit<ComponentProps<"button">, "className">) {
  return <button {...props} className={primaryButton} />;
}

export function PrimaryLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return <Link {...props} className={primaryButton} />;
}

export function Placeholder({ task, view, children }: { task: string; view: string; children?: ReactNode }) {
  return (
    <div className="w-full rounded-2xl border-2 border-dashed border-foreground/20 p-8" data-view={view}>
      <p className="font-mono text-sm text-foreground/50">placeholder · {task}</p>
      <h1 className="mt-2 text-2xl font-semibold">{view}</h1>
      {children && <p className="mt-2 text-foreground/70">{children}</p>}
    </div>
  );
}
