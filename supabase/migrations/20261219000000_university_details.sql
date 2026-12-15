-- A fuller university record: identity, admission policy, deadlines, application mechanics,
-- money, programme fit, a document checklist, recommenders and funding.
--
-- Same rules as before: everything is in `app`, reached only through the backend, and every
-- child references (parent id, user_id) so a row can never hang off another user's record.

alter table app.university add column logo_url text;

alter table app.programme
  -- Identity
  add column department text,
  add column credits numeric(6, 1) check (credits >= 0),
  add column credit_unit text not null default 'ects' check (credit_unit in ('ects', 'credit_hours')),
  -- Admission policy. `min_gpa` is read on `gpa_scale`; "de" is the German 1.0-5.0 scale, where lower is better.
  add column min_gpa numeric(5, 2) check (min_gpa >= 0),
  add column gpa_scale text check (gpa_scale in ('4', '10', '100', 'de')),
  -- The lowest passing grade on the user's own scale, needed to convert a grade to the German one.
  add column pass_grade numeric(5, 2) check (pass_grade >= 0),
  add column grade_note text,
  add column background_note text,
  add column gre_policy text check (gre_policy in ('required', 'optional', 'not_accepted')),
  add column gmat_policy text check (gmat_policy in ('required', 'optional', 'not_accepted')),
  add column test_note text,
  add column aps_required boolean,
  add column work_experience_months int check (work_experience_months between 0 and 240),
  add column work_experience_note text,
  -- More deadlines than the main one.
  add column document_deadline date,
  add column lor_deadline date,
  add column test_score_deadline date,
  add column scholarship_deadline date,
  add column decision_date date,
  -- Money; all in the programme's currency.
  add column semester_contribution numeric(12, 2) check (semester_contribution >= 0),
  add column living_cost_monthly numeric(12, 2) check (living_cost_monthly >= 0),
  add column funds_proof_amount numeric(12, 2) check (funds_proof_amount >= 0),
  add column funds_note text,
  -- Fit
  add column thesis_requirement text check (thesis_requirement in ('thesis', 'project', 'either', 'none')),
  add column thesis_note text,
  add column internship_option text check (internship_option in ('required', 'optional', 'none')),
  add column internship_note text,
  add column fit_note text;

alter table app.programme_requirement
  -- A test's minimum for each section, and how long a result stays valid for this programme.
  add column section_min numeric(8, 2) check (section_min >= 0),
  add column validity_months int check (validity_months between 1 and 120);

alter table app.application
  add column portal_name text,
  -- Which account was made on the portal. Never a password.
  add column portal_username text,
  add column fee_status text not null default 'unpaid' check (fee_status in ('unpaid', 'paid', 'waived')),
  add column fee_paid_on date;

-- "enrolled" comes after the decision.
alter table app.application drop constraint if exists application_status_check;
alter table app.application add constraint application_status_check
  check (status in ('interested', 'shortlisted', 'researching', 'preparing', 'submitted',
                    'under_review', 'decision', 'enrolled', 'archived'));

-- One line per document an application needs, with how far along it is.
create table app.application_document (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  position int not null default 0,
  kind text not null check (kind in (
    'sop', 'cv', 'transcripts', 'degree_certificate', 'lor', 'passport', 'aps', 'language_scores',
    'motivation_letter', 'portfolio', 'writing_sample', 'other')),
  label text not null check (length(label) between 1 and 200),
  required boolean not null default true,
  status text not null default 'not_started' check (status in ('not_started', 'drafted', 'final', 'submitted')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (application_id, user_id) references app.application (id, user_id) on delete cascade
);
create index application_document_idx on app.application_document (application_id, position);
create unique index application_document_kind_idx on app.application_document (application_id, kind)
  where kind <> 'other';

create table app.recommender (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  name text not null check (length(name) between 1 and 200),
  role text,
  email text,
  status text not null default 'to_ask' check (status in ('to_ask', 'requested', 'submitted', 'declined')),
  requested_on date,
  due_on date,
  submitted_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (application_id, user_id) references app.application (id, user_id) on delete cascade
);
create index recommender_idx on app.recommender (application_id, created_at);

-- Scholarships and assistantships a programme offers.
create table app.funding (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid not null,
  name text not null check (length(name) between 1 and 200),
  kind text not null default 'scholarship' check (kind in ('scholarship', 'assistantship', 'fellowship', 'other')),
  amount numeric(12, 2) check (amount >= 0),
  currency text not null default 'USD' check (currency in ('INR', 'USD', 'EUR')),
  period text not null default 'year' check (period in ('month', 'semester', 'year', 'total')),
  deadline date,
  eligibility text,
  url text,
  status text not null default 'considering'
    check (status in ('considering', 'applying', 'applied', 'awarded', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (programme_id, user_id) references app.programme (id, user_id) on delete cascade
);
create index funding_idx on app.funding (programme_id, created_at);

-- Courses, groups, labs and professors that make a programme fit.
create table app.fit_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  programme_id uuid not null,
  kind text not null check (kind in ('core_course', 'elective', 'research_group', 'lab', 'professor')),
  name text not null check (length(name) between 1 and 200),
  detail text,
  url text,
  interest text check (interest in ('low', 'medium', 'high')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (programme_id, user_id) references app.programme (id, user_id) on delete cascade
);
create index fit_item_idx on app.fit_item (programme_id, kind, created_at);

do $$
declare
  name text;
begin
  foreach name in array array['application_document', 'recommender', 'funding', 'fit_item'] loop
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
