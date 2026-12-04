import type { SignInNext } from "@/lib/core/my-plans";
import { ScreenActions, ScreenHeader } from "@/app/s/[code]/views/ui";
import { BackToStart } from "./back-link";
import { GoogleButton } from "./google-button";
import { PasswordForm } from "./password-form";

export function SignedOutView({ googleFailed, extra, next }: { googleFailed: boolean; extra?: string; next?: SignInNext }) {
  return (
    <>
      <ScreenHeader
        title="Your account"
        subtitle="Optional. Save things for next time. We keep your email and name, and a plan only when you save it."
      />
      {extra && <p className="text-body text-ink">{extra}</p>}
      {googleFailed && (
        <p role="alert" className="text-body text-danger">
          {"Sign-in didn't work. Please try again."}
        </p>
      )}
      <ScreenActions>
        <GoogleButton next={next} />
        <p className="text-body-sm text-ink-muted">or</p>
        <PasswordForm next={next} />
        <p className="text-body-sm text-ink-muted">Forgot your password? Ask the person who set up your account.</p>
        <BackToStart />
      </ScreenActions>
    </>
  );
}
