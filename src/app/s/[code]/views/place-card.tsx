"use client";

import type { PlaceCardBase, PlaceView } from "@/lib/core/place-view";
import { GoogleLink, GoogleMapsLogo, PhotoCredit } from "./google-maps-attribution";
import { PlacePhoto } from "./place-photo";
import { SecondaryButton } from "./ui";

const FRAME =
  "flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card) ring-1 ring-line";

export function PlaceCard({
  base,
  view,
  onRetry,
  retrying,
}: {
  base: PlaceCardBase;
  view: PlaceView | null;
  onRetry?: () => void;
  retrying: boolean;
}) {
  if (view === null) return <PlaceCardLoading base={base} />;
  if (view.status === "unavailable") return <PlaceCardUnavailable base={base} onRetry={onRetry} retrying={retrying} />;
  return <PlaceCardOk view={view} />;
}

function PlaceCardLoading({ base }: { base: PlaceCardBase }) {
  return (
    <div className={FRAME}>
      <PlacePhoto src={null} emoji={base.emoji} art={base.art} size="card" />
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-card-title">{base.label}</h2>
        <p role="status" className="text-body-sm text-ink-muted">
          Loading…
        </p>
      </div>
    </div>
  );
}

function PlaceCardUnavailable({
  base,
  onRetry,
  retrying,
}: {
  base: PlaceCardBase;
  onRetry?: () => void;
  retrying: boolean;
}) {
  return (
    <div className={FRAME}>
      <PlacePhoto src={null} emoji={base.emoji} art={base.art} size="card" />
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-card-title">{base.label}</h2>
        <p className="text-body-sm text-ink-muted">Couldn&apos;t load this place right now.</p>
        {onRetry && (
          <div onPointerDown={(e) => e.stopPropagation()}>
            <SecondaryButton onClick={onRetry} disabled={retrying}>
              Try again
            </SecondaryButton>
          </div>
        )}
        <p className="text-body-sm text-ink">
          <GoogleLink href={base.mapsUrl}>Open in Google Maps</GoogleLink>
        </p>
      </div>
    </div>
  );
}

function PlaceCardOk({ view }: { view: Extract<PlaceView, { status: "ok" }> }) {
  const price = view.price;
  const parts = [
    view.shortArea,
    view.rating,
    price ? <span key="price" aria-label={price.label}>{price.text}</span> : null,
  ].filter((p) => p !== null && p !== "");
  return (
    <div className={FRAME}>
      <PlacePhoto src={view.photo?.src ?? null} emoji={view.emoji} art={view.art} size="card" />
      <div className="flex flex-col gap-2 p-5">
        <h2 className="text-card-title text-ink">{view.name}</h2>
        {parts.length > 0 && (
          <p className="text-body text-ink-muted">
            {parts.map((p, i) => (
              <span key={i}>
                {i > 0 && " · "}
                {p}
              </span>
            ))}
          </p>
        )}
        <p className="text-body-sm text-ink">
          <GoogleLink href={view.mapsUrl}>Open in Google Maps</GoogleLink>
        </p>
        {view.photo && <PhotoCredit credit={view.photo.credit} viewUrl={view.photo.viewUrl} showAvatar />}
        <div className="-ms-2.5">
          <GoogleMapsLogo />
        </div>
      </div>
    </div>
  );
}
