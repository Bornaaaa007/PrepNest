-- MCQ practice results and the Mistake Notebook, so the analytics page keeps working on a new device or after the browser is cleared.
-- Safe to run more than once.
create table if not exists public.mcq_results (
  user_id      uuid        not null references public.profiles (id) on delete cascade,
  id           text        not null,            -- the app's own session id
  finished_at  timestamptz not null,
  result       jsonb       not null,            -- the full result object the UI renders
  primary key (user_id, id)
);
create index if not exists mcq_results_user_time on public.mcq_results (user_id, finished_at desc);

create table if not exists public.mcq_mistakes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  qid     text not null,
  primary key (user_id, qid)
);

alter table public.mcq_results  enable row level security;
alter table public.mcq_mistakes enable row level security;

drop policy if exists "own mcq results: read"   on public.mcq_results;
drop policy if exists "own mcq results: add"    on public.mcq_results;
drop policy if exists "own mcq results: update" on public.mcq_results;
drop policy if exists "own mcq results: delete" on public.mcq_results;
create policy "own mcq results: read"   on public.mcq_results for select to authenticated using (user_id = auth.uid());
create policy "own mcq results: add"    on public.mcq_results for insert to authenticated with check (user_id = auth.uid());
create policy "own mcq results: update" on public.mcq_results for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own mcq results: delete" on public.mcq_results for delete to authenticated using (user_id = auth.uid());

drop policy if exists "own mistakes: read"   on public.mcq_mistakes;
drop policy if exists "own mistakes: add"    on public.mcq_mistakes;
drop policy if exists "own mistakes: delete" on public.mcq_mistakes;
create policy "own mistakes: read"   on public.mcq_mistakes for select to authenticated using (user_id = auth.uid());
create policy "own mistakes: add"    on public.mcq_mistakes for insert to authenticated with check (user_id = auth.uid());
create policy "own mistakes: delete" on public.mcq_mistakes for delete to authenticated using (user_id = auth.uid());

revoke all on public.mcq_results, public.mcq_mistakes from anon;
grant select, insert, update, delete on public.mcq_results, public.mcq_mistakes to authenticated;
