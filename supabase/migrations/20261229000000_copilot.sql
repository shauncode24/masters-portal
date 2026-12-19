-- AI Copilot: chats, suggestions waiting for a click, and who may use the AI.
-- See docs/copilot-plan.md. Consent lives in app.consent (kind 'ai_processing'), the data
-- switches in user_profile.preferences -> 'ai', and the daily limit in app.usage_counter.

create table app.ai_conversation (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  country text not null check (country in ('us', 'de')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversation_user_idx on app.ai_conversation (user_id, country, updated_at desc);

create table app.ai_message (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  -- 'instant' and 'facts' are written by the app itself and are never sent to the AI.
  kind text not null default 'chat' check (kind in ('chat', 'instant', 'facts', 'summary')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  -- Exactly what left the server for this answer, shown as "What the AI saw".
  sent jsonb,
  -- The data switches this message drew on. Not sent again once one of them is off.
  data_groups text[] not null default '{}',
  -- clock_timestamp, so a question and its answer saved together still have an order.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (conversation_id, user_id) references app.ai_conversation (id, user_id) on delete cascade
);
create index ai_message_conversation_idx on app.ai_message (conversation_id, created_at);

create table app.ai_proposal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('task', 'requirement')),
  message_id uuid,
  programme_id uuid references app.programme (id) on delete cascade,
  data jsonb not null,
  status text not null default 'open' check (status in ('open', 'added', 'dismissed')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  foreign key (message_id, user_id) references app.ai_message (id, user_id) on delete cascade
);
create index ai_proposal_message_idx on app.ai_proposal (message_id);
create index ai_proposal_programme_idx on app.ai_proposal (programme_id) where status = 'open';

create trigger touch before update on app.ai_conversation for each row execute function app.touch_updated_at();
create trigger touch before update on app.ai_message for each row execute function app.touch_updated_at();
create trigger touch before update on app.ai_proposal for each row execute function app.touch_updated_at();

alter table app.ai_conversation enable row level security;
alter table app.ai_message enable row level security;
alter table app.ai_proposal enable row level security;
create policy own_rows on app.ai_conversation for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on app.ai_message for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on app.ai_proposal for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on app.ai_conversation, app.ai_message, app.ai_proposal to authenticated;

-- Who may use the AI: administrators, and the accounts an administrator switches on -------------
alter table app.role add column ai_enabled boolean not null default false;

create function app.admin_ai_accounts()
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.user_id from app.role r where app.is_admin() and r.ai_enabled
$$;

create function app.admin_set_ai(p_user uuid, p_on boolean)
returns boolean
language sql volatile security definer set search_path = '' as $$
  with changed as (
    update app.role set ai_enabled = p_on where app.is_admin() and user_id = p_user returning 1
  )
  select exists (select 1 from changed)
$$;

revoke all on function app.admin_ai_accounts() from public;
revoke all on function app.admin_set_ai(uuid, boolean) from public;
grant execute on function app.admin_ai_accounts() to authenticated;
grant execute on function app.admin_set_ai(uuid, boolean) to authenticated;
