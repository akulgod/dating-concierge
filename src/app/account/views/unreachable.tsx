import { PrimaryLink, ScreenActions, ScreenHeader } from "@/app/s/[code]/views/ui";
import { BackToStart } from "./back-link";

export function UnreachableView({ retryHref = "/account" }: { retryHref?: "/account" | "/account/interests" | "/account/plans" | "/account/profiles" }) {
  return (
    <>
      <ScreenHeader title="Your account" />
      <p role="alert" className="text-body text-ink">
        {"Couldn't load your account right now. Please try again."}
      </p>
      <ScreenActions>
        <PrimaryLink href={retryHref} prefetch={false}>
          Try again
        </PrimaryLink>
        <BackToStart />
      </ScreenActions>
    </>
  );
}
