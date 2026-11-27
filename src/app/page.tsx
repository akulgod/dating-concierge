import { SetupLauncher } from "./setup/setup-flow";
import { ScreenHeader } from "./s/[code]/views/ui";
import { AppNav } from "./shell/app-nav";
import { LandingShell } from "./shell/landing-shell";
import { MyPlansLink } from "./shell/my-plans-link";

export default function Home() {
  return (
    <LandingShell nav={<AppNav current="/" />}>
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>
            <ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />
          </SetupLauncher>
        </div>
      </main>
    </LandingShell>
  );
}
