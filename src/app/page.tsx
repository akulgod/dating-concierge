import { StartButton } from "./start-button";
import { ScreenHeader } from "./s/[code]/views/ui";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />
        <StartButton />
      </div>
    </main>
  );
}
