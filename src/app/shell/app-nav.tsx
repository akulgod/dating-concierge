import type { ReactNode } from "react";
import { NAV_ITEMS, type NavHref } from "@/lib/core/nav";
import { BottomNav } from "./bottom-nav";
import { SHELL_COLUMN } from "./column";

export function AppNav({ current }: { current: NavHref }) {
  return <BottomNav label="Main" items={NAV_ITEMS} current={current} />;
}

export function AppShell({ current, children }: { current: NavHref; children: ReactNode }) {
  return (
    <div className={SHELL_COLUMN}>
      {children}
      <AppNav current={current} />
    </div>
  );
}
