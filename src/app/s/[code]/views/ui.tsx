import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Shared building blocks for the /s/[code] screens.

const primaryButton =
  "w-full rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-8 py-4 text-lg font-semibold text-white shadow-lg transition active:scale-95 disabled:opacity-50";

/** Outlined button style for secondary actions. */
export const secondaryButton =
  "w-full rounded-full border-2 border-foreground/15 px-8 py-3 font-semibold transition active:scale-95";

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
