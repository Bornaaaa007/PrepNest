-- PrepNest backend, Day 2: delivery_feedback per answer, and allow question source 'local'.
-- Run once in the Supabase SQL editor, BEFORE deploying the backend that writes these. Safe to re-run.

-- Member 3's plain-language delivery tip for each answer.
alter table public.session_answers
  add column if not exists delivery_feedback text;

-- The frontend sends source 'local' for intro and outro questions; the old check allowed only bank, cv, github, ai.
-- Drop whatever check constraint covers question_source (its name can differ), then add the wider one.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.session_answers'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%question_source%'
  loop
    execute format('alter table public.session_answers drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.session_answers
  add constraint session_answers_question_source_check
  check (question_source in ('bank', 'cv', 'github', 'ai', 'local'));
