import Link from "next/link";
import { PrimaryLink, ScreenHeader } from "@/app/s/[code]/views/ui";

export function InterestsLoadFailedView() {
  return (
    <>
      <ScreenHeader title="My interests" />
      <p role="alert" className="text-body text-ink">
        {"Couldn't load your interests right now. Please try again."}
      </p>
      <PrimaryLink href="/account/interests" prefetch={false}>
        Try again
      </PrimaryLink>
      <Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
