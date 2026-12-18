-- Follow-ups from the audit of 18 December 2026: a bin for deletions, recurring tasks that are
-- made once, email reminders, hand-checked requirements, one budget, and the admin screen.

-- Recurring tasks ----------------------------------------------------------------------------
-- recur_day keeps "monthly on the 31st" on the 31st after a short month; next_task_id stops a
-- reopened task from making its next occurrence twice.
alter table app.task add column recur_day int check (recur_day between 1 and 31);
alter table app.task add column next_task_id uuid;
alter table app.task add column reminded_for timestamptz;

-- A requirement only a person can judge.
alter table app.programme_requirement add column confirmed_on date;

-- The bin: what was deleted, kept for 30 days so it can be put back.
create table app.bin (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('programme', 'document', 'expense')),
  label text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bin_user_idx on app.bin (user_id, created_at desc);
create trigger touch before update on app.bin for each row execute function app.touch_updated_at();
alter table app.bin enable row level security;
create policy own_rows on app.bin for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on app.bin to authenticated;

-- One budget: the overall figure lives in the preferences only.
update app.user_profile p
set preferences = p.preferences
  || jsonb_build_object('budget_amount', round(b.amount)::bigint, 'budget_currency', b.currency)
from app.budget b
where b.user_id = p.user_id and b.scope = 'overall' and b.amount is not null;
delete from app.budget where scope = 'overall';

-- Email reminders ------------------------------------------------------------------------------
-- The worker may only do these two things across accounts: take the reminders that are due, and
-- give one back if the mail could not be sent.
create function app.claim_email_reminders()
returns table (task_id uuid, email text, title text, due_date date, due_time time, zone text)
language sql volatile security definer set search_path = '' as $$
  with due as (
    select t.id,
           ((t.due_date + coalesce(t.due_time, time '09:00')) at time zone t.timezone)
             - make_interval(mins => t.remind_minutes) as remind_at
    from app.task t
    join app.user_profile p on p.user_id = t.user_id
    where not t.done and t.remind_minutes is not null
      and coalesce((p.preferences ->> 'email_reminders')::boolean, false)
      and t.due_date between current_date - 2 and current_date + 70
  )
  update app.task t set reminded_for = due.remind_at
  from due, auth.users u
  where t.id = due.id and u.id = t.user_id
    and due.remind_at <= now() and due.remind_at > now() - interval '2 days'
    and t.reminded_for is distinct from due.remind_at
  returning t.id, u.email::text, t.title, t.due_date, t.due_time, t.timezone
$$;

create function app.release_email_reminder(p_task uuid)
returns void
language sql volatile security definer set search_path = '' as $$
  update app.task set reminded_for = null where id = p_task
$$;

revoke all on function app.claim_email_reminders() from public;
revoke all on function app.release_email_reminder(uuid) from public;
grant execute on function app.claim_email_reminders() to portal_worker;
grant execute on function app.release_email_reminder(uuid) to portal_worker;

-- Admin ----------------------------------------------------------------------------------------
-- Accounts and job failures only. There is no way here to read anyone's records or files.
create function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.role r where r.user_id = auth.uid() and r.role = 'admin')
$$;

create function app.admin_accounts()
returns table (user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
               role text, storage_bytes bigint)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, u.created_at, u.last_sign_in_at, r.role,
         coalesce((select sum(d.size_bytes + d.view_size_bytes) from app.document d
                   where d.user_id = u.id), 0)::bigint
  from auth.users u join app.role r on r.user_id = u.id
  where app.is_admin()
  order by u.created_at
$$;

create function app.admin_job_failures()
returns table (kind text, error text, attempts int, updated_at timestamptz, email text)
language sql stable security definer set search_path = '' as $$
  select j.kind, j.error, j.attempts, j.updated_at, u.email::text
  from app.job j join auth.users u on u.id = j.user_id
  where app.is_admin() and j.status = 'failed'
  order by j.updated_at desc
  limit 50
$$;

revoke all on function app.is_admin() from public;
revoke all on function app.admin_accounts() from public;
revoke all on function app.admin_job_failures() from public;
grant execute on function app.is_admin() to authenticated;
grant execute on function app.admin_accounts() to authenticated;
grant execute on function app.admin_job_failures() to authenticated;
