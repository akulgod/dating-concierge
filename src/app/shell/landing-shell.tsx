"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { SHELL_COLUMN } from "./column";

const SetupOpenedContext = createContext<(() => void) | null>(null);
const noop = () => {};

// Called when the setup opens. Outside the landing shell (results, dead ends) it does nothing.
export function useSetupOpened(): () => void {
  return useContext(SetupOpenedContext) ?? noop;
}

// Next keeps a navigated-away page mounted (hidden by <Activity>) with its state. Re-key the shell
// when it is hidden, so coming back shows the hero with the nav, never a half-filled setup.
export function LandingShell({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return (
    <Shell key={generation} nav={nav}>
      {children}
    </Shell>
  );
}

function Shell({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  const [setupOpen, setSetupOpen] = useState(false);
  const opened = useCallback(() => setSetupOpen(true), []);
  return (
    <SetupOpenedContext value={opened}>
      <div className={SHELL_COLUMN}>
        {children}
        {setupOpen ? null : nav}
      </div>
    </SetupOpenedContext>
  );
}
