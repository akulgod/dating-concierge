// One line of the session's setup ("🎂 Birthday · 2 people · 7 PM – 1 AM"), shown to participants only.
export function SummaryLine({ text }: { text: string }) {
  return (
    <p className="rounded-pill bg-surface-sunken px-3 py-1 text-body-sm text-ink" data-summary>
      {text}
    </p>
  );
}
