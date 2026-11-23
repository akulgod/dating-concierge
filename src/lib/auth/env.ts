import { signInAvailable } from "@/lib/core/account";

// The only reader of SUPABASE_PUBLISHABLE_KEY and VERCEL_ENV. Read on every call so tests can stub env.
export function accountEnv(): { available: boolean; url: string | undefined; key: string | undefined; siteUrl: string | undefined; secure: boolean } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return {
    available: signInAvailable({ vercelEnv: process.env.VERCEL_ENV, url, key }),
    url,
    key,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    secure: process.env.NODE_ENV === "production",
  };
}
