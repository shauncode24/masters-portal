-- Foundation: accounts, consent, usage counters, jobs and the activity log.
--
-- Everything lives in the `app` schema, which is not exposed by Supabase's Data API,
-- so the browser cannot reach these tables even with a valid access token. The backend
-- connects as `portal_api`, then switches role and identity per transaction so that
-- Row Level Security applies.

create schema app;
revoke all on schema app from public;

-- Login role for the backend. It has no rights of its own; it must switch role.
-- The password is set outside migrations.
create role portal_api login noinherit;
create role portal_worker nologin noinherit;
grant authenticated to portal_api;
grant portal_worker to portal_api;

grant usage on schema app to authenticated, portal_worker;

create function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Tables ---------------------------------------------------------------------

create table app.user_profile (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.role (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.consent (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('privacy_policy', 'ai_processing')),
  version text not null check (char_length(version) between 1 and 40),
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, version)
);

create table app.usage_counter (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  used bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, bucket, window_start)
);

create table app.job (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  progress int not null default 0 check (progress between 0 and 100),
  attempts int not null default 0,
  max_attempts int not null default 3 check (max_attempts > 0),
  run_after timestamptz not null default now(),
  locked_by text,
  locked_until timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index job_claim_idx on app.job (run_after) where status in ('queued', 'running');
create index job_user_idx on app.job (user_id, created_at desc);

create table app.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  job_id uuid references app.job (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index activity_log_user_idx on app.activity_log (user_id, created_at desc);

create trigger touch before update on app.user_profile
  for each row execute function app.touch_updated_at();
create trigger touch before update on app.role
  for each row execute function app.touch_updated_at();
create trigger touch before update on app.consent
  for each row execute function app.touch_updated_at();
create trigger touch before update on app.usage_counter
  for each row execute function app.touch_updated_at();
create trigger touch before update on app.job
  for each row execute function app.touch_updated_at();

-- Row Level Security ----------------------------------------------------------

alter table app.user_profile enable row level security;
alter table app.role enable row level security;
alter table app.consent enable row level security;
alter table app.usage_counter enable row level security;
alter table app.job enable row level security;
alter table app.activity_log enable row level security;

create policy own_select on app.user_profile for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_update on app.user_profile for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy own_select on app.role for select to authenticated
  using (user_id = (select auth.uid()));

create policy own_select on app.consent for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_insert on app.consent for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy own_update on app.consent for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy own_select on app.usage_counter for select to authenticated
  using (user_id = (select auth.uid()));

create policy own_select on app.job for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_insert on app.job for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy worker_select on app.job for select to portal_worker using (true);
create policy worker_update on app.job for update to portal_worker
  using (true) with check (true);

create policy own_select on app.activity_log for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_insert on app.activity_log for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Privileges: only what the backend needs ------------------------------------

grant select, update (display_name, preferences) on app.user_profile to authenticated;
grant select on app.role to authenticated;
grant select, insert (user_id, kind, version), update (withdrawn_at, granted_at)
  on app.consent to authenticated;
grant select on app.usage_counter to authenticated;
grant select, insert (user_id, kind, payload) on app.job to authenticated;
grant select, insert (user_id, action, detail, job_id) on app.activity_log to authenticated;
grant select, update on app.job to portal_worker;

-- New accounts ----------------------------------------------------------------

create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  policy_version text := new.raw_user_meta_data ->> 'privacy_policy_version';
begin
  insert into app.user_profile (user_id) values (new.id);
  insert into app.role (user_id) values (new.id);
  if char_length(policy_version) between 1 and 40 then
    insert into app.consent (user_id, kind, version)
    values (new.id, 'privacy_policy', policy_version);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

insert into app.user_profile (user_id) select id from auth.users;
insert into app.role (user_id) select id from auth.users;

-- Request checks --------------------------------------------------------------

-- Whether the caller's account and session are still live, and whether they still
-- owe a second factor. An access token stays valid until it expires, so sign-out,
-- deletion and bans are checked here.
create function app.session_state()
returns table (active boolean, mfa_pending boolean)
language sql stable security definer set search_path = '' as $$
  select
    exists (
      select 1 from auth.users u
      where u.id = auth.uid()
        and u.deleted_at is null
        and (u.banned_until is null or u.banned_until < now())
    )
    and exists (
      select 1 from auth.sessions s
      where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = auth.uid()
    ),
    exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    )
    and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
$$;

-- Fixed-window rate limit for the caller. Users cannot write counters directly.
create function app.hit_rate_limit(p_bucket text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  current_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  hits bigint;
begin
  if caller is null then
    raise exception 'no identity';
  end if;

  delete from app.usage_counter
  where user_id = caller and bucket = p_bucket and window_start < current_window;

  insert into app.usage_counter as c (user_id, bucket, window_start, used)
  values (caller, p_bucket, current_window, 1)
  on conflict (user_id, bucket, window_start) do update set used = c.used + 1
  returning used into hits;

  return hits <= p_limit;
end $$;

revoke execute on all functions in schema app from public;
grant execute on function app.session_state() to authenticated;
grant execute on function app.hit_rate_limit(text, int, int) to authenticated;
