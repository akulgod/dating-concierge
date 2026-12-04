import type { SignInNext } from "@/lib/core/my-plans";

// Google's "Sign in with Google" button, drawn to GoogleSignInButton.md. Google's own fixed values:
// 12px edge padding, a 10px gap after the G, the G at 20px. Colours come from the google-* tokens only.
export function GoogleButton({ next }: { next?: SignInNext }) {
  return (
    <form action="/account/google" method="post" className="w-full">
      {next && <input type="hidden" name="next" value={next} />}
      <button
        type="submit"
        className="flex min-h-(--size-button) w-full items-center justify-center gap-[10px] rounded-pill border border-google-stroke bg-google-fill px-3 text-button text-google-text transition-transform duration-(--dur-press) ease-spring active:scale-96 motion-reduce:scale-100 motion-reduce:active:scale-100"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- self-hosted unmodified logo, never via next/image */}
        <img src="/google/g-logo.png" alt="" width={20} height={20.4} />
        Continue with Google
      </button>
    </form>
  );
}
