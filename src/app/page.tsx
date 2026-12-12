import { SetupLauncher } from "./setup/setup-flow";
import { ScreenHeader } from "./s/[code]/views/ui";
import { AppNav, AppTopNav } from "./shell/app-nav";
import { LandingShell } from "./shell/landing-shell";
import { MyPlansLink } from "./shell/my-plans-link";
import { SCREEN_BODY, SCREEN_MAIN } from "@/app/screen-column";

export default function Home() {
  return (
    <LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>
      <main className={SCREEN_MAIN}>
        <div className={SCREEN_BODY}>
          <SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>
            <div className="w-full tall:pt-4">
              <ScreenHeader size="hero" mark="landing" title="Can't decide what to do?" subtitle="Swipe it out." />
            </div>
          </SetupLauncher>
        </div>
      </main>
    </LandingShell>
  );
}
