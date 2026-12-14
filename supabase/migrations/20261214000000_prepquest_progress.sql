-- supabase/migrations/20261214000000_prepquest_progress.sql
create table if not exists public.prepquest_progress (
  user_id     uuid        not null references public.profiles (id) on delete cascade,
  problem_id  text        not null check (char_length(problem_id) between 1 and 80),
  solved_at   timestamptz not null default now(),
  primary key (user_id, problem_id)
);

alter table public.prepquest_progress enable row level security;

-- Safe to run again: the table was first created by hand in the SQL editor, so the policies may already exist.
drop policy if exists "own prepquest: read"   on public.prepquest_progress;
drop policy if exists "own prepquest: add"    on public.prepquest_progress;
drop policy if exists "own prepquest: delete" on public.prepquest_progress;

create policy "own prepquest: read"   on public.prepquest_progress
  for select to authenticated using (user_id = auth.uid());
create policy "own prepquest: add"    on public.prepquest_progress
  for insert to authenticated with check (user_id = auth.uid());
create policy "own prepquest: delete" on public.prepquest_progress
  for delete to authenticated using (user_id = auth.uid());
