create table if not exists public.plans (id text primary key, aud text not null, price int not null, mcq int not null default 0,
  interview int not null default 0, coding int not null default 0, courses int not null default 0, days int);
insert into public.plans (id,aud,price,mcq,interview,coding,courses,days) values
 ('st-1','student',40,0,0,0,1,null), ('st-5','student',150,0,0,0,5,null), ('st-8','student',250,0,0,0,8,null),
 ('iv-single','candidate',50,4,1,3,0,null), ('iv-week','candidate',220,0,5,5,0,7), ('iv-month','candidate',520,0,12,10,0,30),
 ('viva-1','org',3000,0,1,0,0,90), ('viva-5','org',12000,0,5,0,0,90), ('viva-10','org',22000,0,10,0,0,90)
on conflict (id) do nothing;

create table if not exists public.wallets (user_id uuid primary key references public.profiles(id) on delete cascade,
  quota jsonb not null default '{"mcq":2,"interview":1,"coding":0}', bought jsonb not null default '{}', used jsonb not null default '{}',
  course_credits int not null default 0, courses text[] not null default '{}', coding_opened text[] not null default '{}', unlimited_until timestamptz);
create table if not exists public.orders (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.plans(id), method text not null, amount int not null, status text not null, created_at timestamptz not null default now());
create table if not exists public.usage_log (id bigint generated always as identity primary key, user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, ref text, created_at timestamptz not null default now());

-- users may read their own rows; only the functions below can write
alter table public.plans enable row level security;
alter table public.wallets enable row level security;
alter table public.orders enable row level security;
alter table public.usage_log enable row level security;
drop policy if exists read_plans on public.plans;
create policy read_plans on public.plans for select using (true);
drop policy if exists own_wallet on public.wallets;
create policy own_wallet on public.wallets for select using (user_id = auth.uid());
drop policy if exists own_orders on public.orders;
create policy own_orders on public.orders for select using (user_id = auth.uid());
drop policy if exists own_usage on public.usage_log;
create policy own_usage on public.usage_log for select using (user_id = auth.uid());

create or replace function public.my_wallet() returns public.wallets language plpgsql security definer set search_path = public as $$
declare w wallets;
begin
  insert into wallets (user_id) values (auth.uid()) on conflict do nothing;
  select * into w from wallets where user_id = auth.uid();
  return w;
end $$;

create or replace function public.consume(p_kind text, p_ref text default null) returns void language plpgsql security definer set search_path = public as $$
declare w wallets; k text := p_kind; n int;
begin
  if k not in ('mcq','interview','coding','viva') or (k in ('coding','viva') and p_ref is null) then raise exception 'bad request'; end if;
  if exists (select 1 from profiles where id = auth.uid() and suspended) then raise exception 'suspended'; end if;
  perform my_wallet();
  select * into w from wallets where user_id = auth.uid() for update;  -- two tabs cannot spend the same credit
  if (k = 'coding' and p_ref = any(w.coding_opened)) then return; end if;
  if (k = 'viva' and p_ref = any(w.courses)) then
    insert into usage_log (user_id,kind,ref) values (auth.uid(),'viva',p_ref); return;
  end if;
  if k = 'viva' and w.course_credits > cardinality(w.courses) then
    update wallets set courses = courses || p_ref where user_id = auth.uid();
  else
    if k = 'viva' then k := 'interview'; end if;
    if not (k = 'mcq' and coalesce(w.unlimited_until > now(), false)) then
      n := coalesce((w.quota->>k)::int, 0);
      if n <= 0 then raise exception 'quota'; end if;
      w.quota := jsonb_set(w.quota, array[k], to_jsonb(n - 1));
    end if;
    update wallets set quota = w.quota, used = jsonb_set(used, array[k], to_jsonb(coalesce((used->>k)::int,0) + 1)),
      coding_opened = case when k = 'coding' then coding_opened || p_ref else coding_opened end where user_id = auth.uid();
  end if;
  insert into usage_log (user_id,kind,ref) values (auth.uid(), p_kind, p_ref);
end $$;

-- SANDBOX payment: no money moves. Price and contents come from the plans table, never from the browser.
create or replace function public.purchase(p_plan text, p_method text, p_account text default '') returns public.orders language plpgsql security definer set search_path = public as $$
declare p plans; o orders; me profiles; k text; add int;
begin
  select * into me from profiles where id = auth.uid();
  select * into p from plans where id = p_plan;
  if me.id is null or p.id is null or me.suspended then raise exception 'not allowed'; end if;
  if p.aud <> (case when me.role = 'org' then 'org' when me.data->>'kind' = 'student' then 'student' else 'candidate' end) then raise exception 'not allowed'; end if;
  if p_method not in ('bkash','nagad','rocket','card','bank') then raise exception 'bad method'; end if;
  insert into orders (user_id,plan_id,method,amount,status) values (me.id, p.id, p_method, p.price,
    case when p_account like '%0000' then 'failed' when p_method = 'bank' then 'pending' else 'paid' end) returning * into o;
  if o.status = 'paid' and p.aud <> 'org' then
    perform my_wallet();
    foreach k in array array['mcq','interview','coding'] loop
      add := case k when 'mcq' then p.mcq when 'interview' then p.interview else p.coding end;
      update wallets set quota = jsonb_set(quota, array[k], to_jsonb(coalesce((quota->>k)::int,0) + add)),
        bought = jsonb_set(bought, array[k], to_jsonb(coalesce((bought->>k)::int,0) + add)) where user_id = me.id;
    end loop;
    update wallets set course_credits = course_credits + p.courses,
      unlimited_until = case when p.id in ('iv-week','iv-month') then greatest(coalesce(unlimited_until, now()), now()) + make_interval(days => p.days) else unlimited_until end
      where user_id = me.id;
  end if;
  return o;
end $$;

-- used by the Python backend: did this user pay for an interview or viva recently?
create or replace function public.has_pass(p_user uuid) returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from usage_log where user_id = p_user and kind in ('interview','viva') and created_at > now() - interval '3 hours') $$;

revoke all on function public.my_wallet(), public.consume(text,text), public.purchase(text,text,text), public.has_pass(uuid) from public, anon, authenticated;
grant execute on function public.my_wallet(), public.consume(text,text), public.purchase(text,text,text) to authenticated;
grant execute on function public.has_pass(uuid) to service_role;
