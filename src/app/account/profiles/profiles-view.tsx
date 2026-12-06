import Link from "next/link";
import { ScreenHeader } from "@/app/s/[code]/views/ui";
import type { AskRow, ProfileRow } from "@/lib/core/profiles";
import { ReloadOnRestore } from "../views/reload-on-restore";
import { ProfilesList } from "./profiles-list";

export function ProfilesView({ profiles, asks }: { profiles: ProfileRow[]; asks: AskRow[] }) {
  return (
    <>
      <ReloadOnRestore />
      <ScreenHeader title="Friends & groups" />
      <ProfilesList profiles={profiles} asks={asks} />
      <Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4">
        Back to your account
      </Link>
    </>
  );
}
