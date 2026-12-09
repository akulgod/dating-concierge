import type { ReactNode } from "react";
import { NAV_HOME, NAV_ITEMS, type NavHref } from "@/lib/core/nav";
import { BottomNav } from "./bottom-nav";
import { SHELL_COLUMN } from "./column";
import { TopNav } from "./top-nav";

export function AppNav({ current }: { current: NavHref }) {
  return <BottomNav label="Main" items={NAV_ITEMS} current={current} />;
}

export function AppTopNav({ current }: { current: NavHref }) {
  return <TopNav label="Main" items={NAV_ITEMS} current={current} home={NAV_HOME} />;
}

export function AppShell({ current, children }: { current: NavHref; children: ReactNode }) {
  return (
    <div className={SHELL_COLUMN}>
      <AppTopNav current={current} />
      {children}
      <AppNav current={current} />
    </div>
  );
}
