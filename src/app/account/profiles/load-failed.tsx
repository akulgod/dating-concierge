import Link from "next/link";
import { PrimaryLink, ScreenActions, ScreenHeader } from "@/app/s/[code]/views/ui";

export function ProfilesLoadFailedView() {
  return (
    <>
      <ScreenHeader title="Friends & groups" />
      <p role="alert" className="text-body text-ink">
        {"Couldn't load your friends and groups right now. Please try again."}
      </p>
      <ScreenActions>
        <PrimaryLink href="/account/profiles" prefetch={false}>
          Try again
        </PrimaryLink>
        <Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4">
          Back to your account
        </Link>
      </ScreenActions>
    </>
  );
}
