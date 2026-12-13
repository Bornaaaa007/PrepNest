-- PrepNest backend, Day 1 (part 2): align the interview tables with the project ERD.
-- Run once in Supabase SQL editor, AFTER 20261212000000_day1_sessions_answers_reports.sql.
-- Safe to re-run (add column if not exists).
--
-- Not added on purpose: foreign keys to bank_question / project_question / cv / session_credit,
-- because those tables do not exist yet. Add the keys when each table is created.

-- ---------------------------------------------------------------------------
-- interview_sessions: setup options and headline numbers (ERD INTERVIEW_SESSION)
-- ---------------------------------------------------------------------------
alter table public.interview_sessions
  add column if not exists mode                 text    not null default 'video' check (mode in ('video', 'audio')),
  add column if not exists subtitles            boolean not null default true,
  add column if not exists use_github_questions boolean not null default false,
  add column if not exists consented_at         timestamptz,                 -- when the user agreed to camera / mic use
  add column if not exists cv_id                uuid,                        -- will reference the CV table once it exists
  -- headline numbers copied here when the session finishes, so history and progress charts need no JSON digging
  add column if not exists overall_score        integer check (overall_score between 0 and 100),
  add column if not exists posture_score        integer check (posture_score between 0 and 100),
  add column if not exists fluency_score        integer check (fluency_score between 0 and 100),
  add column if not exists wpm                  numeric(6, 1) check (wpm >= 0),
  add column if not exists filler_count         integer check (filler_count >= 0);

create index if not exists interview_sessions_user_overall
  on public.interview_sessions (user_id, finished_at desc) where status = 'finished';

-- ---------------------------------------------------------------------------
-- session_answers: where the question came from, and the model answer shown on the results page
-- ---------------------------------------------------------------------------
alter table public.session_answers
  add column if not exists question_source text check (question_source in ('bank', 'cv', 'github', 'ai')),
  add column if not exists better_answer   text;
