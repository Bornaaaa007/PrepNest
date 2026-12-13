-- PrepNest backend, phase 1: profiles + interview reports (with camera feedback).
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per account (created automatically at sign-up)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text    not null default 'personal',  -- only the server can change this
  suspended   boolean not null default false,       -- only the server can change this
  data        jsonb   not null default '{}'::jsonb, -- name, contact, lang, prep, org, quota, coins ...
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. interview_reports: one row per finished mock interview
-- ---------------------------------------------------------------------------
-- camera = summary from the browser monitor (null when the camera was off):
-- {
--   "version": 1, "seconds": 540,
--   "postureGoodPct": 72, "postureNormalPct": 18, "postureBadPct": 10,
--   "alerts": [{ "at": 130, "type": "bad_posture", "q": 2 }],
--   "topIssues": [{ "issue": "slouching", "sec": 31 }],
--   "eyeContactPct": 64, "eyesClosedPct": 4, "smilePct": 12,
--   "lookedAway": [{ "at": 200, "len": 7 }]
-- }
create table public.interview_reports (
  user_id      uuid        not null references public.profiles (id) on delete cascade,
  id           text        not null,            -- the app's own id, e.g. i_ab12cd3
  created_at   timestamptz not null,            -- interview start
  finished_at  timestamptz not null,
  overall      integer     not null check (overall between 0 and 100),
  camera       jsonb,
  report       jsonb       not null,            -- the full report object the UI renders
  rating       integer     check (rating between 1 and 5),
  flag         jsonb,
  primary key (user_id, id)
);
create index interview_reports_user_time on public.interview_reports (user_id, finished_at desc);

-- ---------------------------------------------------------------------------
-- 3. Row level security: people only ever see their own rows
-- ---------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.interview_reports enable row level security;

create policy "own profile: read"   on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile: update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "own reports: read"   on public.interview_reports for select to authenticated using (user_id = auth.uid());
create policy "own reports: add"    on public.interview_reports for insert to authenticated with check (user_id = auth.uid());
create policy "own reports: update" on public.interview_reports for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own reports: delete" on public.interview_reports for delete to authenticated using (user_id = auth.uid());

revoke all on public.profiles, public.interview_reports from anon;

-- ---------------------------------------------------------------------------
-- 4. Create the profile when someone signs up
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- role is never taken from user-supplied data: every new account starts as 'personal'
  insert into public.profiles (id, data)
  values (new.id, coalesce(new.raw_user_meta_data -> 'profile', '{}'::jsonb) - 'id' - 'role' - 'suspended');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 5. Protect role / suspended from being changed through the public API
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then   -- request came from a logged-in user, not the dashboard / service role
    new.id        := old.id;
    new.role      := old.role;
    new.suspended := old.suspended;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_protect
  before update on public.profiles for each row execute function public.protect_profile();

-- ---------------------------------------------------------------------------
-- 6. Functions the app calls
-- ---------------------------------------------------------------------------
-- Merge changes into the caller's profile data (the app's updateUser).
create or replace function public.update_my_profile(patch jsonb) returns jsonb
language sql security invoker as $$
  update public.profiles
     set data = data || (patch - 'id' - 'role' - 'suspended')
   where id = auth.uid()
  returning to_jsonb(profiles.*);
$$;

-- Delete my own account and everything attached to it.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();   -- cascades to profiles and interview_reports
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.update_my_profile(jsonb) from public, anon;
grant execute on function public.update_my_profile(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Trend across a person's interviews (for the analytics page)
-- ---------------------------------------------------------------------------
create or replace view public.camera_trend with (security_invoker = true) as
select user_id, id, finished_at,
       row_number() over (partition by user_id order by finished_at) as interview_no,
       overall,
       (camera ->> 'postureGoodPct')::numeric as posture_good_pct,
       (camera ->> 'postureBadPct')::numeric  as posture_bad_pct,
       (camera ->> 'eyeContactPct')::numeric  as eye_contact_pct,
       (camera ->> 'eyesClosedPct')::numeric  as eyes_closed_pct,
       (camera ->> 'smilePct')::numeric       as smile_pct,
       jsonb_array_length(coalesce(camera -> 'alerts', '[]'::jsonb)) as posture_alerts
  from public.interview_reports
 where camera is not null;

grant select on public.camera_trend to authenticated;
