-- German credit matching (curricular analysis).
--
-- credit_setting: how the user's own credits become ECTS. One row per user.
-- course_fact: what the user says about a course beyond the marksheet, including the topics
--   they confirmed. Entered once and used for every programme.
-- credit_rule: one programme's admission rules, typed by the user. Nothing is university-specific.

create table app.credit_setting (
  user_id uuid primary key references auth.users (id) on delete cascade,
  total_credits numeric(6, 2) check (total_credits > 0),
  target_ects int not null default 240 check (target_ects between 60 and 360),
  method text not null default 'proportional'
    check (method in ('proportional', 'contact_hours', 'course_count')),
  weeks int not null default 15 check (weeks between 1 and 30),
  multiplier numeric(4, 2) not null default 2.5 check (multiplier between 1 and 5),
  hours_per_ects numeric(4, 1) not null default 30 check (hours_per_ects between 20 and 40),
  honours text not null default 'base' check (honours in ('base', 'earned')),
  total_courses int check (total_courses between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.course_fact (
  course_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text check (kind in ('theory', 'lab', 'project', 'thesis', 'non_academic')),
  status text check (status in ('completed', 'in_progress', 'failed')),
  weekly_hours numeric(4, 1) check (weekly_hours between 0 and 60),
  ects_override numeric(5, 2) check (ects_override between 0 and 60),
  -- [{"topic": "...", "share": "0.5"}], null until the user confirms.
  topics jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references app.academic_course (id, user_id) on delete cascade
);
create index course_fact_user_idx on app.course_fact (user_id);

create table app.credit_rule (
  programme_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  rules jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (programme_id, user_id) references app.programme (id, user_id) on delete cascade
);
create index credit_rule_user_idx on app.credit_rule (user_id);

do $$
declare name text;
begin
  foreach name in array array['credit_setting', 'course_fact', 'credit_rule'] loop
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
