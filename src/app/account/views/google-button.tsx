// Google's "Sign in with Google" button, drawn to GoogleSignInButton.md. Google's own fixed values:
// 12px edge padding, a 10px gap after the G, the G at 20px. Colours come from the google-* tokens only.
export function GoogleButton({ next }: { next?: "plans" }) {
  return (
    <form action="/account/google" method="post" className="w-full">
      {next === "plans" && <input type="hidden" name="next" value="plans" />}
      <button
        type="submit"
        className="flex w-full min-h-12 items-center justify-center gap-[10px] rounded-pill border border-google-stroke bg-google-fill px-3 text-button text-google-text transition-transform duration-120 ease-out active:scale-95"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- self-hosted unmodified logo, never via next/image */}
        <img src="/google/g-logo.png" alt="" width={20} height={20.4} />
        Continue with Google
      </button>
    </form>
  );
}
