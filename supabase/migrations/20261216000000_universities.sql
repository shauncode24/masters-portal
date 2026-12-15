-- Universities, programmes, requirements, applications, offers, tasks.
--
-- As before, everything is in `app` and reached only through the backend. Children reference
-- (parent id, user_id), so a row can never hang off another user's record.

create table app.university (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  country text not null check (country in ('us', 'de')),
  city text,
  website text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index university_name_idx on app.university (user_id, country, lower(name));

create table app.programme (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  university_id uuid not null,
  name text not null check (length(name) between 1 and 200),
  degree text,
  discipline text,
  specialization text,
  duration_months int check (duration_months between 1 and 120),
  language text,
  intake_term text check (intake_term in ('spring', 'summer', 'fall', 'winter')),
  intake_year int check (intake_year between 2024 and 2040),
  tuition_amount numeric(12, 2) check (tuition_amount >= 0),
  tuition_currency text not null default 'USD' check (tuition_currency in ('INR', 'USD', 'EUR')),
  tuition_period text not null default 'year' check (tuition_period in ('year', 'semester', 'total')),
  fees_note text,
  route text not null default 'direct' check (route in ('direct', 'uni_assist')),
  opens_on date,
  deadline date,
  official_url text,
  notes text,
  -- Flagged by the user: the source may have changed.
  recheck boolean not null default false,
  -- Added by the research agent and waiting for the user to accept it.
  origin text not null default 'manual' check (origin in ('manual', 'research')),
  accepted boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (university_id, user_id) references app.university (id, user_id) on delete cascade
);
create index programme_university_idx on app.programme (university_id);

create table app.programme_requirement (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid not null,
  position int not null default 0,
  -- cgpa: compared with the profile's CGPA. test: compared with the score to use.
  -- document: checked against uploads. other: always needs a human check.
  kind text not null check (kind in ('cgpa', 'test', 'document', 'other')),
  label text not null check (length(label) between 1 and 200),
  test_name text,
  min_value numeric(8, 2),
  document_slot text,
  -- A programme-specific exception: this document is not needed here.
  waived boolean not null default false,
  source_url text,
  source_kind text not null default 'official' check (source_kind in ('official', 'third_party', 'ai')),
  verified_on date,
  evidence text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (programme_id, user_id) references app.programme (id, user_id) on delete cascade
);
create index requirement_programme_idx on app.programme_requirement (programme_id, position);

-- One application per programme; the row is made with the programme.
create table app.application (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid not null,
  status text not null default 'interested'
    check (status in ('interested', 'shortlisted', 'researching', 'preparing', 'submitted',
                      'under_review', 'decision', 'archived')),
  portal_url text,
  fee_amount numeric(10, 2) check (fee_amount >= 0),
  fee_currency text not null default 'USD' check (fee_currency in ('INR', 'USD', 'EUR')),
  submitted_on date,
  reference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (programme_id),
  foreign key (programme_id, user_id) references app.programme (id, user_id) on delete cascade
);

create table app.status_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  from_status text,
  to_status text not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (application_id, user_id) references app.application (id, user_id) on delete cascade
);
create index status_history_idx on app.status_history (application_id, created_at);

create table app.offer (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  decision text not null check (decision in ('admitted', 'waitlisted', 'rejected')),
  received_on date,
  conditions text,
  response_deadline date,
  scholarship text,
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (application_id, user_id) references app.application (id, user_id) on delete cascade
);

-- Tasks and calendar items ---------------------------------------------------------------

create table app.task (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid,
  title text not null check (length(title) between 1 and 200),
  notes text,
  due_date date not null,
  due_time time,
  -- The zone the date and time are in, so a reminder fires at the right moment.
  timezone text not null default 'UTC',
  remind_minutes int check (remind_minutes between 0 and 100000),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  category text not null default 'other'
    check (category in ('application', 'document', 'test', 'lor', 'fee', 'visa',
                        'accommodation', 'travel', 'other')),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  recurrence_until date,
  done boolean not null default false,
  done_at timestamptz,
  -- Set on tasks made from a backward timeline, so making it twice adds nothing.
  template_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (application_id, user_id) references app.application (id, user_id) on delete cascade
);
create index task_due_idx on app.task (user_id, due_date);
create unique index task_template_idx on app.task (application_id, template_key)
  where template_key is not null;

create table app.task_dependency (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  depends_on_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id),
  foreign key (task_id, user_id) references app.task (id, user_id) on delete cascade,
  foreign key (depends_on_id, user_id) references app.task (id, user_id) on delete cascade
);

do $$
declare
  name text;
begin
  foreach name in array array[
    'university', 'programme', 'programme_requirement', 'application', 'status_history',
    'offer', 'task', 'task_dependency'
  ] loop
    execute format(
      'create trigger touch before update on app.%I for each row execute function app.touch_updated_at()',
      name);
    execute format('alter table app.%I enable row level security', name);
    execute format(
      'create policy own_rows on app.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      name);
    execute format('grant select, insert, update, delete on app.%I to authenticated', name);
  end loop;
end $$;
