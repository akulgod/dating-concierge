import Link from "next/link";
import { ScreenHeader } from "@/app/s/[code]/views/ui";
import type { InterestId } from "@/lib/core/interests";
import { ReloadOnRestore } from "../views/reload-on-restore";
import { InterestsForm } from "./interests-form";

export function InterestsView({ saved }: { saved: InterestId[] }) {
  return (
    <>
      <ReloadOnRestore />
      <ScreenHeader title="My interests" subtitle="Tap what you're into. We'll use it for quick plans later." />
      <InterestsForm saved={saved} />
      <Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
