-- Preferences feature (.claude/features/preferences/spec.md): sessions can exist
-- without a deck, and each participant submits one row of category picks.
-- No free-text column, ever (R8): only chips and activity ids are stored.
-- Server-only access: RLS on, no policies, no grants for anon/authenticated.

-- sessions.deck: null = not built yet (new sessions until both submit picks).
-- The existing check (cardinality(deck) > 0) stays: null passes it, '{}' still fails.
alter table public.sessions alter column deck drop not null;

create function public.is_distinct_text_array(a text[]) returns boolean
  language sql immutable set search_path = ''
  as $$ select count(distinct x) = count(x) from pg_catalog.unnest(a) as x $$;
revoke execute on function public.is_distinct_text_array(text[]) from public, anon, authenticated;

create table public.picks (
  participant_id uuid primary key references public.participants (id) on delete cascade,
  categories text[] not null check (
    cardinality(categories) between 3 and 6
    and categories <@ array['food-drink','entertainment','active','outdoors','culture','chill']::text[]
    and public.is_distinct_text_array(categories)
  ),
  -- null = free-text step still running ("pending"); '{}' = no matches / no text.
  -- Activity ids, not a FK (same reasoning as sessions.deck).
  matched_ids uuid[] check (matched_ids is null or cardinality(matched_ids) <= 5),
  created_at timestamptz not null default now()
);
alter table public.picks enable row level security;
revoke all on public.picks from anon, authenticated;
