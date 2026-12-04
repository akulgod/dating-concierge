"use client";

import type { ReactNode } from "react";

// Every link that leaves for Google: no referrer, no opener, and a tap never starts a swipe drag.
export function GoogleLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      onPointerDown={(e) => e.stopPropagation()}
      className="underline"
    >
      {children}
    </a>
  );
}

// Plain logo only, never recoloured or animated. The wrapper is Google's clear space.
export function GoogleMapsLogo() {
  return (
    <span className="inline-block px-2.5 pt-2.5 pb-1.25">
      <picture>
        <source srcSet="/google-maps/GoogleMaps_Logo_White.svg" media="(prefers-color-scheme: dark)" />
        <img
          draggable={false}
          src="/google-maps/GoogleMaps_Logo_Gray.svg"
          alt="Google Maps"
          width={98}
          height={18}
          decoding="async"
          className="block h-[18px] w-auto"
        />
      </picture>
    </span>
  );
}

// Google's clear space sits inside the card padding: pull the logo 10px left so it lines up with the text.
export function CardLogoPull({ children }: { children: ReactNode }) {
  return <div className="-ms-2.5">{children}</div>;
}

export function GoogleMapsText() {
  return (
    <span translate="no" className="whitespace-nowrap text-body-sm text-attribution">Google Maps</span>
  );
}

export function PhotoCredit({
  credit,
  viewUrl,
  showAvatar,
}: {
  credit: { name: string; profileUrl: string; avatarSrc: string | null };
  viewUrl: string;
  showAvatar: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      {showAvatar && credit.avatarSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- self-hosted logo / our own gated photo route; next/image would fetch and cache server-side
        <img
          draggable={false}
          src={credit.avatarSrc}
          alt=""
          width={20}
          height={20}
          referrerPolicy="no-referrer"
          className="size-5 shrink-0 rounded-pill"
        />
      ) : null}
      <p className="text-body-sm text-ink-muted">
        Photo: <GoogleLink href={credit.profileUrl}>{credit.name}</GoogleLink> ·{" "}
        <GoogleLink href={viewUrl}>View photo</GoogleLink>
      </p>
    </div>
  );
}
