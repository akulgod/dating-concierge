-- Async swipe (.claude/features/async-swipe/spec.md).
-- picks.deck: this participant's own deck, activity ids in swipe order (R3, R5, R6).
-- null = not built yet. Set once by `update ... where deck is null`. Not a FK (same reason as sessions.deck:
-- the deck must not change when the catalogue does).
alter table public.picks add column deck uuid[];
alter table public.picks add constraint picks_deck_size
  check (deck is null or cardinality(deck) between 1 and 5);

-- participants.round2_finished_at: set when the participant swiped their last round-2 card (R10).
-- finished_at keeps meaning "finished round 1" (or the whole shared deck in legacy sessions).
alter table public.participants add column round2_finished_at timestamptz;
alter table public.participants add constraint participants_round2_after_round1
  check (round2_finished_at is null or finished_at is not null);
