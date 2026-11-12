import { StartButton } from "./start-button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div aria-hidden className="text-7xl">
          🎲
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Can&apos;t decide what to do?</h1>
        <p className="text-lg text-foreground/70">Swipe it out.</p>
        <StartButton />
      </div>
    </main>
  );
}
