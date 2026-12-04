import { ScreenActions, ScreenHeader } from "@/app/s/[code]/views/ui";
import { BackToStart } from "./back-link";

export function UnavailableView() {
  return (
    <>
      <ScreenHeader title="Your account" />
      <p className="text-body text-ink-muted">{"Sign-in isn't available on preview builds."}</p>
      <ScreenActions>
        <BackToStart />
      </ScreenActions>
    </>
  );
}
