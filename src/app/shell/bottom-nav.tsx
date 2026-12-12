import Link from "next/link";
import { markCurrent, type NavIcon as NavIconName, type NavItem } from "@/lib/core/nav";

export function NavIcon({ name, filled }: { name: NavIconName; filled: boolean }) {
  const fill = filled ? "currentColor" : "none";
  const pip = filled ? "fill-surface-sunken" : "fill-current";
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="block size-6"
    >
      {name === "plans" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="4" fill={fill} />
          <circle cx="9" cy="9" r="1.5" stroke="none" className={pip} />
          <circle cx="12" cy="12" r="1.5" stroke="none" className={pip} />
          <circle cx="15" cy="15" r="1.5" stroke="none" className={pip} />
        </>
      ) : name === "friends" ? (
        <>
          <circle cx="8.5" cy="8.5" r="3.5" fill={fill} />
          <path d="M2 20.5c.5-3.4 3-5.5 6.5-5.5s6 2.1 6.5 5.5z" fill={fill} />
          <circle cx="17.5" cy="7.5" r="2.5" fill={fill} />
          <path
            d="M16 13.2c.5-.1 1-.2 1.5-.2 2.5 0 4.2 1.9 4.5 5h-3.6c-.4-1.9-1.2-3.5-2.4-4.8z"
            fill={fill}
          />
        </>
      ) : name === "interests" ? (
        <path
          d="M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z"
          fill={fill}
        />
      ) : (
        <>
          <circle cx="12" cy="8" r="4" fill={fill} />
          <path d="M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z" fill={fill} />
        </>
      )}
    </svg>
  );
}

export function BottomNav({
  label,
  items,
  current,
}: {
  label: string;
  items: readonly NavItem[];
  current: string;
}) {
  return (
    // Sticky, not pinned to the viewport: as the last child of a full-height column it never covers the last item, whatever its height.
    <nav aria-label={label}
      className="sticky bottom-0 z-10 w-full px-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))] desktop:hidden"
    >
      <div className="mx-auto max-w-(--size-column) rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none">
        <ul className="grid grid-cols-4">
          {markCurrent(items, current).map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={item.current ? "page" : undefined}
                className={`group flex min-h-[54px] min-w-12 flex-col items-center justify-center gap-1 rounded-md text-center no-underline [-webkit-tap-highlight-color:transparent] ${
                  item.current ? "text-ink" : "text-ink-muted hover:text-ink"
                }`}
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-pill transition-transform duration-(--dur-press) ease-spring group-active:scale-94 motion-reduce:group-active:scale-100 ${
                    item.current ? "bg-surface-sunken" : ""
                  }`}
                >
                  <NavIcon name={item.icon} filled={item.current} />
                </span>
                <span className="text-caption wrap-break-word hyphens-auto">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
