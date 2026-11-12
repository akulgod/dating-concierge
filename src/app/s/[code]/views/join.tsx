import { joinSession } from "../actions";
import { Emoji, PrimaryButton } from "./ui";

// R4: one tap to become the guest.
export function JoinView({ code }: { code: string }) {
  return (
    <>
      <Emoji>🎲</Emoji>
      <h1 className="text-3xl font-semibold tracking-tight">Someone wants to decide what to do with you.</h1>
      <p className="text-lg text-foreground/70">
        Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what you <em>both</em> like.
      </p>
      <form action={joinSession.bind(null, code)} className="w-full">
        <PrimaryButton type="submit">Join</PrimaryButton>
      </form>
    </>
  );
}
