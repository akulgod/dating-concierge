import { joinSession } from "../actions";
import { PrimaryButton, ScreenHeader } from "./ui";

// R4: one tap to become the guest.
export function JoinView({
  code,
  occasion,
  group,
}: {
  code: string;
  occasion: { emoji: string; label: string } | null;
  group: boolean;
}) {
  return (
    <>
      {occasion && (
        <p className="text-row-title text-ink">
          {occasion.emoji} {occasion.label}
        </p>
      )}
      <ScreenHeader
        emoji="🎲"
        title="Someone wants to decide what to do with you."
        subtitle={
          <>
            Pick what you&apos;re into, swipe a few ideas;{" "}
            {group ? (
              <>you&apos;ll only see what most of you like.</>
            ) : (
              <>you&apos;ll only see what you <em>both</em> like.</>
            )}
          </>
        }
      />
      <form action={joinSession.bind(null, code)} className="w-full">
        <PrimaryButton type="submit">Join</PrimaryButton>
      </form>
    </>
  );
}
