"use client";

import { useState } from "react";
import { comboKey } from "../lib/core/combobox";
import { GoogleMapsLogo } from "./s/[code]/views/google-maps-attribution";
import { TextInput } from "./s/[code]/views/text-field";
import { useAreaSuggestions, type AreaSuggesterHost } from "./use-area-suggestions";

export function AreaCombobox(props: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  help: string;
  maxLength: number;
  value: string;
  onValueChange(v: string): void;
  disabled: boolean;
  error: string | null;
  host: AreaSuggesterHost;
}) {
  const { id, onValueChange, disabled, host, ...field } = props;
  const { snapshot, input, select, setOpen } = useAreaSuggestions(host, disabled);
  const { list, open, announcement, placeId } = snapshot;
  // The controller copies the list array on every emit, so identity can't tell list changes apart.
  // Key the active option to the list's contents: a different list means no active option.
  const listKey = list.map((s) => s.placeId).join("|");
  const [act, setAct] = useState<{ key: string; index: number | null }>({ key: listKey, index: null });
  const active = act.key === listKey ? act.index : null;
  const setActive = (i: number | null) => setAct({ key: listKey, index: i });

  const choose = (i: number) => {
    const fill = select(i);
    if (fill !== null) {
      onValueChange(fill);
      setActive(null);
    }
  };

  return (
    <>
      <TextInput
        id={id}
        {...field}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-activedescendant={open && active !== null ? `${id}-option-${active}` : undefined}
        onChange={(e) => {
          onValueChange(e.target.value);
          setActive(null);
          input(e.target.value);
        }}
        onKeyDown={(e) => {
          const r = comboKey({ open, active, count: list.length }, e.key);
          if (r.preventDefault) e.preventDefault();
          setActive(r.active);
          // select() closes the list itself; calling setOpen(false) first would make it return null.
          if (r.select !== null) choose(r.select);
          else if (r.open !== open) setOpen(r.open);
        }}
        onBlur={() => setOpen(false)}
        below={
          <div
            hidden={!open}
            className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border-2 border-line-strong bg-surface-raised shadow-(--shadow-card)"
          >
            <ul id={`${id}-listbox`} role="listbox" aria-label="Suggestions">
              {open &&
                list.map((s, i) => (
                  <li
                    key={s.placeId}
                    id={`${id}-option-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(i)}
                    className={
                      "flex min-h-12 cursor-pointer flex-col justify-center border-l-4 px-4 py-2 text-left " +
                      (i === active ? "border-ink bg-surface-sunken" : "border-transparent")
                    }
                  >
                    <span className="text-body text-ink">{s.main}</span>
                    {s.secondary && <span className="text-body-sm text-ink-muted">{s.secondary}</span>}
                  </li>
                ))}
            </ul>
            {open && (
              <div className="border-t-2 border-line">
                <GoogleMapsLogo />
              </div>
            )}
          </div>
        }
      />
      {placeId && <input type="hidden" name="placeId" value={placeId} />}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
