import Link from "next/link";
import { SetupLauncher } from "./setup/setup-flow";
import { ScreenHeader } from "./s/[code]/views/ui";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <SetupLauncher label="Start" variant="primary">
          <ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />
        </SetupLauncher>
        <Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center text-body-sm text-ink-muted underline underline-offset-4">Account</Link>
      </div>
    </main>
  );
}
