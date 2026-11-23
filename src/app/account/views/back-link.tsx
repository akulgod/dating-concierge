import Link from "next/link";

export function BackToStart() {
  return (
    <Link href="/" className="text-body-sm text-ink-muted underline underline-offset-4">
      Back to start
    </Link>
  );
}
