import { ScreenHeader } from "./ui";
import { ShareControls } from "./share-controls";

export function ShareView({ code }: { code: string }) {
  return (
    <div className="flex w-full flex-col items-center gap-6" data-view="share">
      <ScreenHeader emoji="💌" title="Send this to the person you're deciding with." />
      <ShareControls code={code} startLabel="Pick what you're into" />
    </div>
  );
}
