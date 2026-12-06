import Link from "next/link";

export function BackToStart() {
  return (
    <Link href="/" className="inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4">
      Back to start
    </Link>
  );
}
