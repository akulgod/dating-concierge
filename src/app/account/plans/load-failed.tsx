import { PrimaryLink, ScreenHeader } from "@/app/s/[code]/views/ui";

export function PlansLoadFailedView() {
  return (
    <>
      <ScreenHeader title="My Plans" />
      <p role="alert" className="text-body text-ink">
        {"We couldn't load your plans. Try again."}
      </p>
      <PrimaryLink href="/account/plans" prefetch={false}>
        Try again
      </PrimaryLink>
    </>
  );
}
