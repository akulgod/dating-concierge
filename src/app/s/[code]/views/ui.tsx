import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Shared building blocks for the /s/[code] screens.

const primaryButton =
  "flex w-full min-h-12 items-center justify-center rounded-pill bg-linear-to-r from-brand to-brand-end px-8 py-4 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100";

/** Outlined button style for secondary actions. */
const secondaryButton =
  "flex w-full min-h-12 items-center justify-center rounded-pill border-2 border-line-strong bg-transparent px-8 py-3 text-center text-button text-ink transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100";

/** Outlined like secondary, in the danger colour: only for an irreversible action. */
const dangerButton =
  "flex w-full min-h-12 items-center justify-center rounded-pill border-2 border-danger bg-transparent px-8 py-3 text-center text-button text-danger transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100";

/** Styling is fixed on purpose, so there's no className to pass (it would be dropped). */
export function PrimaryButton(props: Omit<ComponentProps<"button">, "className">) {
  return <button {...props} className={primaryButton} />;
}

export function PrimaryLink(props: Omit<ComponentProps<typeof Link>, "className">) {
  return <Link {...props} className={primaryButton} />;
}

export function SecondaryButton(props: Omit<ComponentProps<"button">, "className">) {
  return <button type="button" {...props} className={secondaryButton} />;
}

export function DangerButton(props: Omit<ComponentProps<"button">, "className">) {
  return <button type="button" {...props} className={dangerButton} />;
}

export function ScreenHeader({
  title,
  emoji,
  subtitle,
  size = "screen",
  level = 1,
}: {
  title: ReactNode;
  emoji?: string;
  subtitle?: ReactNode;
  size?: "screen" | "hero";
  level?: 1 | 2;
}) {
  const Heading = level === 2 ? "h2" : "h1";
  return (
    <div className="flex flex-col items-center gap-3 text-center text-ink">
      {emoji && (
        <div aria-hidden className="text-7xl leading-none">
          {emoji}
        </div>
      )}
      <Heading className={size === "hero" ? "text-display" : "text-title"}>{title}</Heading>
      {subtitle && <p className="text-body text-ink-muted">{subtitle}</p>}
    </div>
  );
}
