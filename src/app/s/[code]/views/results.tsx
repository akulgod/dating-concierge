import type { ReactNode } from "react";
import { SetupLauncher } from "@/app/setup/setup-flow";
import type { GroupKind } from "@/lib/core/group";
import { SummaryLine } from "./summary-line";
import type { SetupPrefill } from "@/lib/core/setup";
import type { DeckActivity } from "@/lib/db/swipes";
import { NUDGE_RESULTS_MESSAGE } from "@/lib/core/nudge";
import type { PlaceView } from "@/lib/core/place-view";
import { categoryArt } from "./activity-card";
import { GoogleLink, GoogleMapsText, PhotoCredit } from "./google-maps-attribution";
import { NudgeButton } from "./nudge-button";
import { PlacePhoto } from "./place-photo";
import { uniqueTitles } from "@/lib/core/plan-swap";
import type { ResultsPlan } from "@/lib/core/results-plan";
import { SwappablePlan } from "./swappable-plan";
import { SaveButton } from "./save-button";
import { ScreenHeader } from "./ui";

export function ActivityRow({ a, as: Tag = "li" }: { a: DeckActivity; as?: "li" | "div" }) {
  return (
    <Tag className="flex items-start gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink">
      <span
        aria-hidden
        className={`flex size-14 shrink-0 items-center justify-center rounded-tile text-3xl leading-none ${categoryArt(a.category)}`}
      >
        {a.emoji}
      </span>
      <div className="min-w-0">
        <p className="text-row-title">{a.title}</p>
        <p className="text-body-sm text-ink-muted">{a.blurb}</p>
      </div>
    </Tag>
  );
}

function ActivityRows({ items }: { items: DeckActivity[] }) {
  return (
    <ul className="flex w-full flex-col gap-3">
      {items.map((a) => (
        <ActivityRow key={a.id} a={a} />
      ))}
    </ul>
  );
}

export function PlaceRow({ view, photos, as: Tag = "li" }: { view: PlaceView; photos: boolean; as?: "li" | "div" }) {
  const frame = "flex items-start gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink";
  if (view.status === "unavailable") {
    return (
      <Tag className={frame}>
        <PlacePhoto src={null} emoji={view.emoji} art={view.art} size="row" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-row-title text-ink">{view.label}</p>
          <p className="text-body-sm text-ink-muted">Couldn&apos;t load details.</p>
          <p className="text-body-sm text-ink">
            <GoogleLink href={view.mapsUrl}>Open in Google Maps</GoogleLink>
          </p>
        </div>
      </Tag>
    );
  }
  const price = view.price;
  const parts = [
    view.shortArea,
    view.rating,
    price ? <span key="price" aria-label={price.label}>{price.text}</span> : null,
  ].filter((p) => p !== null && p !== "");
  return (
    <Tag className={frame}>
      {photos ? (
        <PlacePhoto src={view.photo?.src ?? null} emoji={view.emoji} art={view.art} size="row" />
      ) : (
        <PlacePhoto src={null} emoji={view.emoji} art={view.art} size="row" />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-row-title text-ink">{view.name}</p>
        {parts.length > 0 && (
          <p className="text-body-sm text-ink-muted">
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
        {photos && view.photo && (
          <PhotoCredit credit={view.photo.credit} viewUrl={view.photo.viewUrl} showAvatar={false} />
        )}
        <GoogleMapsText />
      </div>
    </Tag>
  );
}

function PlaceRows({ items, photos }: { items: PlaceView[]; photos: boolean }) {
  return (
    <ul className="flex w-full flex-col gap-3">
      {items.map((v) => (
        <PlaceRow key={v.id} view={v} photos={photos} />
      ))}
    </ul>
  );
}

export function ResultsView({
  code,
  kind,
  matches,
  nearMisses,
  places,
  nudge,
  area,
  prefill,
  summary,
  plan,
}: {
  code: string;
  kind: GroupKind;
  matches: DeckActivity[];
  nearMisses: DeckActivity[];
  places: { matches: PlaceView[]; nearMisses: PlaceView[] } | null;
  nudge: boolean;
  area: string | null;
  prefill: SetupPrefill;
  summary: string | null;
  plan: ResultsPlan | null;
}) {
  const summaryEl = summary ? <SummaryLine text={summary} /> : null;
  const hasMatches = places ? places.matches.length > 0 : matches.length > 0;
  const hasNearMisses = places ? places.nearMisses.length > 0 : nearMisses.length > 0;
  const areaLine = area ? <p className="text-body text-ink-muted">Ideas around {area}</p> : null;
  if (hasMatches) {
  const matchActions = (
    <>
      <SaveButton code={code} />
      {nudge && (
        <NudgeButton
          code={code}
          label={kind === "group" ? "Tell everyone the results are in" : "Tell them the results are in"}
          message={NUDGE_RESULTS_MESSAGE}
          variant="secondary"
        />
      )}
    </>
  );
    const rows: Record<string, ReactNode> = plan
      ? places
        // eslint-disable-next-line react/jsx-key -- tuple values, not array children
        ? Object.fromEntries(places.matches.map((v) => [v.id, <PlaceRow view={v} photos={true} as="div" />]))
        // eslint-disable-next-line react/jsx-key -- tuple values, not array children
        : Object.fromEntries(matches.map((a) => [a.id, <ActivityRow a={a} as="div" />]))
      : {};
    const titles: Record<string, string> = plan
      ? places
        ? uniqueTitles(places.matches.map((v) => ({ id: v.id, title: v.status === "ok" ? v.name : v.label })))
        : Object.fromEntries(matches.map((a) => [a.id, a.title]))
      : {};
    return (
      <SetupLauncher label="Start a new one" variant="secondary" fromCode={code} prefill={prefill} before={matchActions}>
        {summaryEl}
        <ScreenHeader mark="match" title={kind === "solo" ? "Your picks" : kind === "group" ? "Your group said yes to:" : "You both said yes to:"} />
        {areaLine}
        {plan ? (
          <SwappablePlan plan={plan} kind={kind} rows={rows} titles={titles} />
        ) : places ? <PlaceRows items={places.matches} photos={true} /> : <ActivityRows items={matches} />}
      </SetupLauncher>
    );
  }
  const noMatchActions = (
    <>
      <SaveButton code={code} />
      {nudge && (
        <NudgeButton
          code={code}
          label={kind === "group" ? "Tell everyone the results are in" : "Tell them the results are in"}
          message={NUDGE_RESULTS_MESSAGE}
          variant="secondary"
        />
      )}
    </>
  );
  return (
    <SetupLauncher label="Swipe again" variant="primary" fromCode={code} prefill={prefill} before={noMatchActions}>
      {summaryEl}
      <ScreenHeader
        emoji="🤏"
        title={kind === "solo" ? "Nothing grabbed you this time." : "No perfect match this time."}
        subtitle={
          kind === "solo"
            ? undefined
            : hasNearMisses
              ? "You were close on these:"
              : "You didn't overlap on anything this time. Fresh deck?"
        }
      />
      {areaLine}
      {hasNearMisses && (
        <>
          {places ? <PlaceRows items={places.nearMisses} photos={false} /> : <ActivityRows items={nearMisses} />}
          <p className="text-body-sm text-ink-muted">
            {kind === "group" ? "Some of you liked each of these." : "One of you liked each of these."}
          </p>
        </>
      )}
    </SetupLauncher>
  );
}
