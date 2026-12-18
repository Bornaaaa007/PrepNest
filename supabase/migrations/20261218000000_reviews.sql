-- PrepNest: public reviews, written after a person finishes their first mock interview.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to run twice.
--
-- Rules enforced HERE (not in the browser):
--   * only someone with a finished interview report can post
--   * one review per person
--   * the display name is built on the server from the profile, never taken from the browser
--   * the public (anon) can only read reviews that are not hidden

create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references public.profiles (id) on delete cascade,
  interview_id text,                                   -- the interview the review is about
  rating       integer not null check (rating between 1 and 5),
  body         text not null check (char_length(body) between 10 and 500),
  display_name text not null default 'PrepNest learner',
  role_label   text,                                   -- e.g. "Software Engineer" (from the profile, optional)
  hidden       boolean not null default false,         -- moderation: set true to take a review off the home page
  created_at   timestamptz not null default now()
);
create index if not exists reviews_public_time on public.reviews (created_at desc) where not hidden;

alter table public.reviews enable row level security;

-- Everyone (even logged out) can read visible reviews; an author can also read their own.
drop policy if exists "reviews: public read" on public.reviews;
create policy "reviews: public read" on public.reviews for select
  to anon, authenticated using (not hidden or user_id = auth.uid());

-- No direct insert / update / delete from the browser: everything goes through submit_review().
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

-- "Rahim Khan" -> "Rahim K."   (or "Anonymous learner" when the person opts out)
create or replace function public.submit_review(
  p_interview text, p_rating int, p_body text, p_show_name boolean default true
) returns public.reviews language plpgsql security definer set search_path = public as $$
declare
  me profiles; r reviews; nm text; parts text[]; shown text; body text := btrim(coalesce(p_body, ''));
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.suspended then raise exception 'not allowed'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad rating'; end if;
  if char_length(body) < 10 or char_length(body) > 500 then raise exception 'bad review length'; end if;
  if not exists (select 1 from interview_reports where user_id = me.id and (p_interview is null or id = p_interview)) then
    raise exception 'finish an interview first';
  end if;
  if exists (select 1 from reviews where user_id = me.id) then raise exception 'already reviewed'; end if;

  nm := btrim(coalesce(me.data->>'name', ''));
  parts := regexp_split_to_array(nm, '\s+');
  shown := case
    when not p_show_name or nm = '' then 'Anonymous learner'
    when cardinality(parts) > 1 then parts[1] || ' ' || upper(left(parts[cardinality(parts)], 1)) || '.'
    else parts[1] end;

  insert into reviews (user_id, interview_id, rating, body, display_name, role_label)
  values (me.id, p_interview, p_rating, body, left(shown, 40), nullif(left(coalesce(me.data->'prep'->>'designation', ''), 60), ''))
  returning * into r;

  -- keep the private 1-5 rating on the interview report (used by analytics) in step
  if p_interview is not null then
    update interview_reports set rating = p_rating where user_id = me.id and id = p_interview;
  end if;
  return r;
end $$;

-- Average and count for the home page header (visible reviews only).
create or replace function public.review_summary() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('count', count(*), 'avg', coalesce(round(avg(rating)::numeric, 1), 0),
    'stars', json_build_object('1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2),
      '3', count(*) filter (where rating = 3), '4', count(*) filter (where rating = 4), '5', count(*) filter (where rating = 5)))
  from reviews where not hidden $$;

revoke all on function public.submit_review(text, int, text, boolean), public.review_summary() from public, anon, authenticated;
grant execute on function public.submit_review(text, int, text, boolean) to authenticated;
grant execute on function public.review_summary() to anon, authenticated;

-- To hide a review:  update public.reviews set hidden = true where id = '<review id>';
