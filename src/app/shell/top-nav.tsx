import Link from "next/link";
import { markCurrent, type NavHome, type NavItem } from "@/lib/core/nav";
import { NavIcon } from "./bottom-nav";

// Sticky as the page's first element so content scrolls under the glass. The
// transparent wrapper ignores the pointer so content beside the capsule stays
// clickable. Hidden below the desktop breakpoint, where the bottom nav shows.
export function TopNav({
  label,
  items,
  current,
  home,
}: {
  label: string;
  items: readonly NavItem[];
  current: string;
  home: NavHome;
}) {
  return (
    <nav aria-label={label} className="pointer-events-none sticky top-0 z-10 hidden w-full pt-[calc(--spacing(3)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] desktop:block">
      <div className="pointer-events-auto mx-auto flex max-w-(--size-page) items-center justify-between gap-4 rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none">
        <Link href={home.href} prefetch={false} className="flex min-h-(--size-tap) items-center rounded-pill px-4 text-button text-ink no-underline">{home.label}</Link>
        <ul className="flex flex-wrap items-center justify-end gap-1">
          {markCurrent(items, current).map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={item.current ? "page" : undefined}
                className={`flex min-h-(--size-tap) items-center gap-2 rounded-pill px-4 no-underline [-webkit-tap-highlight-color:transparent] transition-transform duration-(--dur-press) ease-spring active:scale-94 motion-reduce:active:scale-100 ${item.current ? "bg-surface-sunken text-ink" : "text-ink-muted hover:text-ink"}`}
              >
                <NavIcon name={item.icon} filled={item.current} />
                <span className="text-caption wrap-break-word hyphens-auto">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
