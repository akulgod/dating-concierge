import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { TideMark, type MarkKind } from "./tide-mark";

// Shared building blocks for the /s/[code] screens.

const primaryButton =
  "flex min-h-(--size-button) w-full items-center justify-center rounded-pill bg-brand px-6 py-3 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100";

/** Outlined button style for secondary actions. */
const secondaryButton =
  "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-[1.5px] border-line-strong bg-transparent px-6 py-3 text-center text-button text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100";

/** Outlined like secondary, in the danger colour: only for an irreversible action. */
const dangerButton =
  "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-2 border-danger bg-transparent px-6 py-3 text-center text-button text-danger transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100";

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

// The group of a screen's buttons. On phones mt-auto pushes it to the bottom of the full-height column (thumb-first); on desktop it follows the content. Either way pt-2 plus the column's 24px gap puts 32px above it.
export function ScreenActions({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex w-full flex-col gap-3 pt-2 desktop:mt-0">{children}</div>;
}

export function ScreenHeader({
  title,
  emoji,
  mark,
  subtitle,
  size = "screen",
  level = 1,
}: {
  title: ReactNode;
  emoji?: string;
  mark?: MarkKind;
  subtitle?: ReactNode;
  size?: "screen" | "hero";
  level?: 1 | 2;
}) {
  const Heading = level === 2 ? "h2" : "h1";
  return (
    <div className={`flex flex-col items-center ${size === "hero" ? "gap-4" : "gap-3"} text-center text-ink`}>
      {mark ? (
        <TideMark kind={mark} />
      ) : (
        emoji && (
          <div aria-hidden className="text-5xl leading-none">
            {emoji}
          </div>
        )
      )}
      <Heading className={`${size === "hero" ? "type-hero" : "text-title"}${mark === "match" ? " motion-safe:animate-rise" : ""}`}>
        {title}
      </Heading>
      {subtitle && <p className="text-body text-ink-muted">{subtitle}</p>}
    </div>
  );
}
