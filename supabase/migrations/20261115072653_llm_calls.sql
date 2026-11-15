-- llm-call-log (.claude/features/llm-call-log/spec.md). PROTOTYPE: stores the
-- preferences free text and OpenAI's raw response for 30 days when
-- LLM_CALL_LOG=on. Knowingly overrides principles 1 and 5 and preferences R8
-- for these rows only. Remove with the feature (see plan.md "Removal").
-- No foreign keys on purpose: rows must outlive their session (R11).
create table public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  model text not null check (char_length(model) between 1 and 100),
  outcome text not null check (outcome in ('ok', 'timeout', 'network', 'rate_limit', 'quota', 'auth',
    'server_error', 'http_error', 'invalid_response', 'refusal', 'truncated', 'empty')),
  latency_ms integer not null check (latency_ms >= 0),
  -- SHA-256 hex of the session id's canonical text (R16). Never the id, code or a participant.
  session_hash text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  request jsonb not null,           -- the request body as sent (holds the free text)
  response text,                    -- raw body as received; null = no response (timeout, network)
  chosen_slugs text[],              -- ok rows only, as the model returned them
  check ((outcome = 'ok') = (chosen_slugs is not null))
);
create index llm_calls_created_at_idx on public.llm_calls (created_at);
create index llm_calls_session_hash_idx on public.llm_calls (session_hash);
alter table public.llm_calls enable row level security;
revoke all on public.llm_calls from anon, authenticated;

-- 30-day retention (R11), called by scripts/db-cleanup.mjs. Returns rows deleted.
create function public.purge_old_llm_calls() returns integer
  language sql volatile security invoker set search_path = ''
  as $$
    with deleted as (
      delete from public.llm_calls
      where created_at < pg_catalog.now() - interval '30 days'
      returning 1
    )
    select count(*)::integer from deleted
  $$;
revoke execute on function public.purge_old_llm_calls() from public, anon, authenticated;
grant execute on function public.purge_old_llm_calls() to service_role;
