import { PrimaryLink, ScreenHeader } from "@/app/s/[code]/views/ui";

// The confirmation after deletion (R32). Rendered by the page from the one-shot notice cookie, so it
// survives the re-render that clearing the sign-in cookies causes.
export function DeletedView({ google }: { google: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <ScreenHeader title="Your account is deleted." subtitle="We no longer have your email or name." />
      {google && (
        <p className="text-body text-ink-muted">
          The app may still be listed under third-party connections in your Google Account; you can remove it there.
        </p>
      )}
      <PrimaryLink href="/">Back to start</PrimaryLink>
    </div>
  );
}
