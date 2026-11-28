"use client";

import { useLayoutEffect, useState } from "react";
import { profileLine, splitProfiles, type ProfileRow } from "@/lib/core/profiles";

// A hidden page re-keys the list so it comes back fresh.
export function ProfilesList({ profiles }: { profiles: ProfileRow[] }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return <List key={generation} profiles={profiles} />;
}

function List({ profiles }: { profiles: ProfileRow[] }) {
  const { friends, groups } = splitProfiles(profiles);
  return (
    <>
      <Section id="friends-heading" title="Friends" rows={friends} empty="No friends saved yet." />
      <Section id="groups-heading" title="Groups" rows={groups} empty="No groups saved yet." />
    </>
  );
}

function Section({ id, title, rows, empty }: { id: string; title: string; rows: ProfileRow[]; empty: string }) {
  return (
    <section aria-labelledby={id} className="flex w-full flex-col gap-3 text-left">
      <h2 id={id} className="text-row-title text-ink">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="text-body-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="flex w-full flex-col gap-2 text-left">
          {rows.map((p) => (
            <li key={p.id}>
              <p className="text-body text-ink">{profileLine(p)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
