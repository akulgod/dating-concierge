# T14: Schema: moved markers and move codes

Feature: my-plans
Status: done
Model: sonnet
Depends on: T02
Covers: AT7 (DB), AT8 (DB), AT19 (DB), AT20 (DB), AT24, AT25 (DB), AT27 (move after expiry), AT28 (markers), AT40, AT45

## Goal
A migration adds `moved_tokens`, `begin_seat_move` (owner-checked, 5 per seat per hour) and `redeem_seat_move` (atomic: use the code once, refuse ended sessions, keep a browser's own seat, replace the token and keep the old hash).

## Context to read first
- `CLAUDE.md` (Conventions; participant token = SHA-256 hex in `participants.token_hash`)
- T01's and T02's migrations (`plan_handoffs`, `plan_handoff_taps`, `saved_plans`, the validation and grant style)
- `supabase/migrations/20261122090000_plan_setup_groups.sql` (participants; the capacity trigger fires only on insert or `session_id` update, so changing `token_hash` doesn't touch it)
- `supabase/tests/my_plans_saved.test.sql` (fixture style)

## Design (copied from plan.md)
Create with `npx supabase migration new my_plans_move`.
```sql
moved_tokens (
  session_id uuid not null references sessions(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  primary key (session_id, token_hash)
)  -- RLS on, no policies, revoke all from anon, authenticated; no time, seat or account column
```
Comment: hashes of replaced seat tokens; a browser still holding one sees the moved screen; deleted only with the session.

- `begin_seat_move(p_user uuid, p_plan uuid, p_code_hash text) returns table(result text, session_id uuid, code text)`; `result` ∈ `'ok' | 'limited' | 'invalid'`:
  1. Validate (non-null ids, hash regex) else raise 22023.
  2. `select sp.participant_id, s.id, s.code, s.expires_at from saved_plans sp join participants p on p.id = sp.participant_id join sessions s on s.id = p.session_id where sp.id = p_plan and sp.user_id = p_user`; no row (including `participant_id` null) or `s.expires_at <= now()` → `('invalid', null, null)`.
  3. `perform 1 from participants where id = v_pid for update`.
  4. `count(*)` of `plan_handoff_taps` for `v_pid`, kind `'move'`, `created_at > now() - interval '1 hour'` `>= 5` → `('limited', null, null)`.
  5. Insert the tap `(v_pid, 'move')` and `(p_code_hash, 'move', v_pid)` into `plan_handoffs`; return `('ok', s.id, s.code)`.
- `redeem_seat_move(p_session uuid, p_code_hash text, p_caller_hash text, p_new_hash text) returns text`; `'moved' | 'same' | 'own_seat' | 'invalid'`; `p_caller_hash` may be null:
  1. Validate (`p_session` not null; `p_code_hash`, `p_new_hash`, and a non-null `p_caller_hash` match the hash regex) else raise 22023.
  2. `delete from plan_handoffs h using participants p where h.code_hash = p_code_hash and h.kind = 'move' and h.participant_id = p.id and p.session_id = p_session and h.created_at > now() - interval '60 seconds' returning h.participant_id` → none → `'invalid'`.
  3. `p_session` missing or `expires_at <= now()` → `'invalid'`.
  4. `select token_hash into v_old from participants where id = v_pid for update`.
  5. `p_caller_hash = v_old` → `'same'`.
  6. `p_caller_hash` is the `token_hash` of another participant of `p_session` → `'own_seat'`.
  7. `insert into moved_tokens (session_id, token_hash) values (p_session, v_old) on conflict do nothing`; `update participants set token_hash = p_new_hash where id = v_pid`; return `'moved'`. Nothing else on the participant changes.
- Both: `security invoker set search_path = ''`, `revoke execute from public, anon, authenticated`, `grant execute to service_role`.

## Files
- Create: `supabase/migrations/<timestamp>_my_plans_move.sql`, `supabase/tests/my_plans_move.test.sql`
- Modify: `src/lib/database.types.ts` (regenerated)

## Steps
1. Write the pgTAP file; see it fail.
2. Write the migration; `npx supabase migration up`; `npm run db:test`; `npm run db:types`; `npm run check`.

## Tests
`supabase/tests/my_plans_move.test.sql` (own ids; auth users A and B; a live group-of-4 session G with seats S1 (creator), S2, S3 joined (one open seat), S1 with `finished_at` set; token hashes `repeat('1',64)`, `repeat('2',64)`, `repeat('3',64)`; A's saved plan for S2 inserted directly into `saved_plans`; helper: a code hash per call, e.g. `encode(sha256(convert_to('code-n','UTF8')),'hex')`):
- `moved_tokens` exists, RLS on, no policies; `anon`/`authenticated` get `42501` on it and on both functions; columns are exactly `session_id, token_hash`.
- "only the holder can start a move": `begin_seat_move(B, A's plan, h)` → `invalid` and no `plan_handoffs` row; `begin_seat_move(A, A's plan, h)` → `('ok', G, G's code)` and one `move` row for S2.
- "five moves an hour": four more → `ok`; the 6th → `limited`, no code row added; a tap older than an hour stops counting.
- "an ended session can't start a move": A's plan for a seat of an expired session → `invalid`; a plan whose `participant_id` is null → `invalid`.
- "a move replaces the token and keeps the old hash": `redeem_seat_move(G, h, null, repeat('9',64))` → `moved`; S2's `token_hash` = `repeat('9',64)`; `moved_tokens` has `(G, repeat('2',64))`; the code row is gone.
- "nothing else changes": after the move, participants of G are still 3, same ids, roles, `created_at`, `finished_at`, `round2_finished_at`; S2's swipes count unchanged; G still has one open seat (`group_size - count = 1`).
- "replay moves nothing": the same `h` again → `invalid`; token unchanged.
- "sixty-second boundary": a code with `created_at = now() - interval '59 seconds'` → `moved`; one at `now() - interval '61 seconds'` → `invalid` and the token unchanged.
- "the code is for this session only": a code for S2 redeemed with another session's id → `invalid`, the code still exists.
- "the browser that holds the seat: nothing changes": a code for S2, caller hash = S2's current hash → `same`; token unchanged; code row gone.
- "a browser with its own seat keeps it": a code for S2, caller hash = S3's hash → `own_seat`; S2 and S3 tokens unchanged; code row gone.
- "a browser holding only a replaced secret can take the seat": move S3 away first (S3 → `repeat('8',64)`, so `repeat('3',64)` is a marker), then a code for S2 with caller `repeat('3',64)` → `moved`; S3's current token still `repeat('8',64)`.
- "every replaced secret is kept": move S2 three times, to `repeat('9',64)`, then `repeat('a',64)`, then `repeat('b',64)` (a move back to the first browser also gets a fresh hash) → `moved_tokens` for G holds `'2…'`, `'9…'` and `'a…'`; S2's current token is `'b…'`, which is not a marker.
- "an expired session moves nothing": set G's `expires_at` to the past (respecting `created_at < expires_at`), a fresh code (inserted directly, recent `created_at`) → `invalid`, token unchanged.
- "markers survive the purge and go with the session": `purge_plan_handoffs()` leaves `moved_tokens`; deleting G removes its markers and its codes.
- "bad input": null session, `'x'` hashes → `22023`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm run db:test` passes
- [ ] `src/lib/database.types.ts` regenerated and committed
- [ ] One commit on the feature branch: `T14: Schema: moved markers and move codes`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- TypeScript callers (T16, T17, T18).

## Notes / blocked reason

Migration `20261127180000_my_plans_move.sql`; pgTAP 58 tests pass; types regenerated. No deviations.
