import Link from "next/link";
import { PLANS_PATH } from "@/lib/core/my-plans";

export function MyPlansLink() {
  return (
    <Link
      href={PLANS_PATH}
      prefetch={false}
      className="inline-flex min-h-12 items-center justify-center px-4 text-body text-ink underline underline-offset-4"
    >My Plans</Link>
  );
}
