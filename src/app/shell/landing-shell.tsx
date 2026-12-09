"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { SHELL_COLUMN } from "./column";

const SetupOpenedContext = createContext<(() => void) | null>(null);
const SetupClosedContext = createContext<(() => void) | null>(null);
const noop = () => {};

// Called when the setup opens. Outside the landing shell (results, dead ends) it does nothing.
export function useSetupOpened(): () => void {
  return useContext(SetupOpenedContext) ?? noop;
}

// Called by a host to show the nav again after it closes the setup. Outside a shell it does nothing.
export function useSetupClosed(): () => void {
  return useContext(SetupClosedContext) ?? noop;
}

// Next keeps a navigated-away page mounted (hidden by <Activity>) with its state. Re-key the shell
// when it is hidden, so coming back shows the hero with the nav, never a half-filled setup.
export function LandingShell({ top, nav, children }: { top: ReactNode; nav: ReactNode; children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return (
    <Shell key={generation} top={top} nav={nav}>
      {children}
    </Shell>
  );
}

function Shell({ top, nav, children }: { top: ReactNode; nav: ReactNode; children: ReactNode }) {
  const [setupOpen, setSetupOpen] = useState(false);
  const opened = useCallback(() => setSetupOpen(true), []);
  const closed = useCallback(() => setSetupOpen(false), []);
  return (
    <SetupOpenedContext value={opened}>
      <SetupClosedContext value={closed}>
        <div className={SHELL_COLUMN}>
          {setupOpen ? null : top}
          {children}
          {setupOpen ? null : nav}
        </div>
      </SetupClosedContext>
    </SetupOpenedContext>
  );
}

// The same shell for another screen that hosts the setup: the nav hides while it's open and the screen resets when hidden.
export const SetupShell = LandingShell;
