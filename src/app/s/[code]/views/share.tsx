import { Emoji } from "./ui";
import { ShareControls } from "./share-controls";

export function ShareView({ code }: { code: string }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="share">
      <Emoji>💌</Emoji>
      <h1 className="text-2xl font-semibold">Send this to the person you&apos;re deciding with.</h1>
      <ShareControls code={code} startLabel="Pick what you're into" />
    </div>
  );
}
