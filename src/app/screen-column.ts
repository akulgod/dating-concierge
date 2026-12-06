// The column every screen uses, as plain strings so server pages and client code can share it.
// It lives outside the shell so pages without the nav (the friend link page) can use it too.
export const SCREEN_MAIN =
  "mx-auto flex w-full max-w-(--size-column) flex-1 flex-col items-center pt-[calc(--spacing(12)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pb-[calc(--spacing(12)+env(safe-area-inset-bottom,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] text-center";
export const SCREEN_BODY = "flex w-full flex-1 flex-col items-center gap-6";
