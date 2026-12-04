import type { ComponentProps, ReactNode } from "react";

export function TextField({
  id,
  label,
  help,
  ...rest
}: { id: string; label: ReactNode; help?: ReactNode } & Omit<
  ComponentProps<"textarea">,
  "className" | "id" | "aria-describedby"
>) {
  return (
    <div className="flex w-full flex-col gap-2 text-left text-ink">
      <label htmlFor={id} className="text-row-title">
        {label}
      </label>
      <textarea
        id={id}
        aria-describedby={help ? `${id}-help` : undefined}
        {...rest}
        className="min-h-26 w-full resize-y rounded-md border-[1.5px] border-line-strong bg-surface-raised p-4 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60"
      />
      {help && (
        <p id={`${id}-help`} className="text-body-sm text-ink-muted">
          {help}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  id,
  label,
  help,
  error,
  below,
  ...rest
}: { id: string; label: ReactNode; help?: ReactNode; error?: string | null; below?: ReactNode } & Omit<
  ComponentProps<"input">,
  "className" | "id" | "aria-describedby" | "type"
>) {
  const describedBy = [help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="flex w-full flex-col gap-2 text-left text-ink">
      <label htmlFor={id} className="text-row-title">
        {label}
      </label>
      <div className="relative w-full">
        <input
          id={id}
          type="text"
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          {...rest}
          className="min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60"
        />
        {below}
      </div>
      {help && (
        <p id={`${id}-help`} className="text-body-sm text-ink-muted">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordInput({
  id,
  label,
  help,
  error,
  ...rest
}: { id: string; label: ReactNode; help?: ReactNode; error?: string | null } & Omit<
  ComponentProps<"input">,
  "className" | "id" | "aria-describedby" | "type"
>) {
  const describedBy = [help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="flex w-full flex-col gap-2 text-left text-ink">
      <label htmlFor={id} className="text-row-title">
        {label}
      </label>
      <div className="relative w-full">
        <input
          id={id}
          type="password"
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          {...rest}
          className="min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60"
        />
      </div>
      {help && (
        <p id={`${id}-help`} className="text-body-sm text-ink-muted">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
