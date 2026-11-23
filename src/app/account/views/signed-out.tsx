import { ScreenHeader } from "@/app/s/[code]/views/ui";
import { BackToStart } from "./back-link";
import { GoogleButton } from "./google-button";
import { PasswordForm } from "./password-form";

export function SignedOutView({ googleFailed }: { googleFailed: boolean }) {
  return (
    <>
      <ScreenHeader
        title="Your account"
        subtitle="Optional. Save things for next time. We keep your email and name, nothing else, and never link them to your sessions."
      />
      {googleFailed && (
        <p role="alert" className="text-body text-danger">
          {"Sign-in didn't work. Please try again."}
        </p>
      )}
      <GoogleButton />
      <p className="text-body-sm text-ink-muted">or</p>
      <PasswordForm />
      <p className="text-body-sm text-ink-muted">Forgot your password? Ask the person who set up your account.</p>
      <BackToStart />
    </>
  );
}
