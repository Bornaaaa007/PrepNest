-- PrepNest backend, Day 1: tables the FastAPI service writes while an interview runs.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Needs the phase 1 migration (public.profiles) to be applied first.
--
-- Who writes what:
--   * The FastAPI service writes every row below with the service_role key (it bypasses RLS).
--   * The browser only ever READS its own rows, through the policies at the bottom.
--   * The service_role key lives only in the backend's environment variables, never in the frontend.
--
-- How this relates to the existing public.interview_reports table: that one stores the report object the
-- UI renders and drives the history page today. session_reports is the backend's own copy, linked to the
-- session and answers. Decide with Member 4 on Day 3 which one the history page reads; until then both can coexist.

-- ---------------------------------------------------------------------------
-- 1. interview_sessions: one row per interview
-- ---------------------------------------------------------------------------
create table if not exists public.interview_sessions (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references public.profiles (id) on delete cascade,
  role            text        not null check (role in ('Developer', 'IT', 'Data Analyst', 'AI/ML', 'Product Manager')),
  level           text        not null check (level in ('junior', 'mid', 'senior')),
  language        text        not null default 'en' check (language in ('en', 'bn')),
  status          text        not null default 'active' check (status in ('active', 'finished', 'abandoned')),
  skill_profile   jsonb       not null default '{}'::jsonb,  -- merged CV + GitHub profile snapshot used for this interview
  question_plan   jsonb       not null default '[]'::jsonb,  -- ranked questions with reasons (output of /questions/plan)
  current_index   integer     not null default 0 check (current_index >= 0),
  total_questions integer     not null default 5 check (total_questions > 0),
  started_at      timestamptz not null default now(),
  finished_at     timestamptz
);
create index if not exists interview_sessions_user_time on public.interview_sessions (user_id, started_at desc);

-- ---------------------------------------------------------------------------
-- 2. session_answers: one row per answered question
-- ---------------------------------------------------------------------------
-- speech_metrics = { duration_sec, word_count, wpm, filler_count, fillers, pause_count,
--                    longest_pause_sec, pauses, grammar_errors_per_100_words, grammar_score, grammar_tip }
-- posture        = { upright_pct, eye_contact_pct, fidget_count, seconds }
-- score          = { content_correctness, relevance, completeness, structure, overall, feedback, better_answer }  (criteria each 0 to 5)
create table if not exists public.session_answers (
  id              uuid        primary key default gen_random_uuid(),
  session_id      bigint      not null references public.interview_sessions (id) on delete cascade,
  user_id         uuid        not null references public.profiles (id) on delete cascade,  -- copy of the session's owner, keeps RLS cheap
  question_index  integer     not null check (question_index >= 0),
  question        jsonb       not null,                       -- the question as asked (text, type, skill, reason ...)
  transcript      text        not null default '',
  language        text        not null default 'en' check (language in ('en', 'bn')),
  speech_metrics  jsonb,
  posture         jsonb,
  score           jsonb,
  delivery_score  integer     check (delivery_score between 0 and 100),
  audio_path      text,                                       -- storage path if the clip is kept; null if discarded after transcription
  created_at      timestamptz not null default now(),
  unique (session_id, question_index)                         -- an answer is saved once; a retry updates the same row
);
create index if not exists session_answers_user on public.session_answers (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. session_reports: one row per finished session
-- ---------------------------------------------------------------------------
create table if not exists public.session_reports (
  id          uuid        primary key default gen_random_uuid(),
  session_id  bigint      not null unique references public.interview_sessions (id) on delete cascade,
  user_id     uuid        not null references public.profiles (id) on delete cascade,
  overall     integer     not null check (overall between 0 and 100),
  report      jsonb       not null,                           -- the full Report JSON returned by /session/{id}/finish
  created_at  timestamptz not null default now()
);
create index if not exists session_reports_user_time on public.session_reports (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Row level security: people only ever read their own rows; only the server writes
-- ---------------------------------------------------------------------------
alter table public.interview_sessions enable row level security;
alter table public.session_answers    enable row level security;
alter table public.session_reports    enable row level security;

-- No insert / update / delete policies on purpose: with RLS on, that means signed-in users cannot write.
-- The service_role key used by the backend bypasses RLS.
create policy "own sessions: read" on public.interview_sessions for select to authenticated using (user_id = auth.uid());
create policy "own answers: read"  on public.session_answers    for select to authenticated using (user_id = auth.uid());
create policy "own reports: read"  on public.session_reports    for select to authenticated using (user_id = auth.uid());

revoke all on public.interview_sessions, public.session_answers, public.session_reports from anon;
revoke insert, update, delete on public.interview_sessions, public.session_answers, public.session_reports from authenticated;
