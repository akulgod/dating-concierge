import Link from "next/link";
import { PrimaryLink, ScreenHeader } from "@/app/s/[code]/views/ui";

export function ProfilesLoadFailedView() {
  return (
    <>
      <ScreenHeader title="Friends & groups" />
      <p role="alert" className="text-body text-ink">
        {"Couldn't load your friends and groups right now. Please try again."}
      </p>
      <PrimaryLink href="/account/profiles" prefetch={false}>
        Try again
      </PrimaryLink>
      <Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
