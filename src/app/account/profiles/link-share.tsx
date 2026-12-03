"use client";

import { useEffect, useRef } from "react";
import { ShareControls } from "@/app/s/[code]/views/share-controls";
import { PrimaryButton } from "@/app/s/[code]/views/ui";
import { FRIEND_SHARE_TEXT, friendLinkPath } from "@/lib/core/profile-links";

export function LinkSharePanel({ name, code, onDone }: { name: string; code: string; onDone(): void }) {
  const lead = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    lead.current?.focus();
  }, []);

  return (
    <div className="flex w-full flex-col gap-3 text-left">
      <p ref={lead} tabIndex={-1} className="text-body text-ink">
        {`Send this link to ${name}. It works for 30 days.`}
      </p>
      <ShareControls code={code} path={friendLinkPath(code)} shareText={FRIEND_SHARE_TEXT} showStart={false} />
      <PrimaryButton type="button" onClick={onDone}>Done</PrimaryButton>
    </div>
  );
}
