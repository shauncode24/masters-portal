-- Profile, education, tests, experience, documents and extraction.
--
-- As in the foundation, everything is in `app` and reached only through the backend.
-- Child rows reference (parent id, user_id), so a row can never hang off another user's record.

-- Profile ----------------------------------------------------------------------

create table app.personal_detail (
  user_id uuid primary key references auth.users (id) on delete cascade,
  legal_name text,
  preferred_name text,
  -- Encrypted by the application (AES-GCM). The key is not in the database.
  date_of_birth_enc bytea,
  passport_number_enc bytea,
  passport_country text,
  passport_issue_date date,
  passport_expiry_date date,
  phone text,
  contact_email text,
  address text,
  residence_country text,
  nationality text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.education_record (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  level text not null check (level in ('school10', 'school12', 'bachelor')),
  institution text,
  board text,
  stream text,
  start_year int,
  end_year int,
  percentage_rule text not null default 'all'
    check (percentage_rule in ('all', 'marked', 'best_of')),
  best_n int check (best_n between 1 and 40),
  printed_percentage numeric(6, 2),
  gpa_label text not null default 'SGPA' check (gpa_label in ('SGPA', 'SGPI', 'CGPA')),
  total_semesters int check (total_semesters between 1 and 16),
  printed_cgpa numeric(5, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, level),
  unique (id, user_id)
);

create table app.subject_row (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  education_id uuid not null,
  position int not null default 0,
  code text,
  name text,
  marks numeric(9, 3),
  maximum numeric(9, 3),
  grade text,
  counts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (education_id, user_id)
    references app.education_record (id, user_id) on delete cascade
);
create index subject_row_parent_idx on app.subject_row (education_id, position);

create table app.semester (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  number int not null check (number between 1 and 16),
  printed_gpa numeric(5, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, number),
  unique (id, user_id)
);

create table app.academic_course (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  semester_id uuid not null,
  position int not null default 0,
  code text,
  name text,
  grade text,
  marks numeric(9, 3),
  maximum numeric(9, 3),
  credits numeric(6, 2),
  grade_points numeric(6, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (semester_id, user_id) references app.semester (id, user_id) on delete cascade
);
create index academic_course_parent_idx on app.academic_course (semester_id, position);

create table app.grading_scale (
  user_id uuid primary key references auth.users (id) on delete cascade,
  entries jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.test_record (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  test_date date,
  expiry_date date,
  score text,
  sections jsonb not null default '[]'::jsonb,
  use_score boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One attempt per test is the score to use.
create unique index test_record_use_idx on app.test_record (user_id, lower(name)) where use_score;

create table app.aps_record (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text check (status in ('not_started', 'applied', 'received')),
  applied_on date,
  issued_on date,
  certificate_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.experience_project (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('experience', 'project')),
  title text not null,
  organisation text,
  role text,
  start_date date,
  end_date date,
  description text,
  outcomes text,
  links jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Documents -----------------------------------------------------------------------

create table app.document (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- What it belongs to: school10, semester:3, test:<id>, sop and so on.
  slot text not null,
  title text not null,
  filename text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null,
  storage_path text not null unique,
  -- A JPEG copy for formats browsers cannot show. The original is never changed.
  view_path text,
  view_size_bytes bigint not null default 0,
  page_count int not null default 1,
  superseded_by uuid references app.document (id) on delete set null,
  extraction text not null default 'none'
    check (extraction in ('none', 'queued', 'done', 'no_template', 'failed')),
  extraction_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (starts_with(storage_path, user_id::text || '/')),
  check (view_path is null or starts_with(view_path, user_id::text || '/'))
);
create index document_slot_idx on app.document (user_id, slot, created_at desc);

-- What was read from a document, kept apart from the values the user works with.
create table app.extracted_field (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null,
  label text not null,
  value text not null,
  page int not null,
  confidence numeric(5, 2),
  status text not null check (status in ('applied', 'kept', 'invalid')),
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (document_id, user_id) references app.document (id, user_id) on delete cascade
);
create index extracted_field_document_idx on app.extracted_field (document_id);

-- Where each value came from. No row means the user typed it.
create table app.field_provenance (
  user_id uuid not null references auth.users (id) on delete cascade,
  record_type text not null,
  record_id uuid not null,
  field text not null,
  source text not null check (source in ('manual', 'extracted', 'external')),
  confirmed boolean not null default false,
  document_id uuid references app.document (id) on delete set null,
  page int,
  confidence numeric(5, 2),
  valid boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, record_type, record_id, field)
);

-- Triggers, Row Level Security and privileges ---------------------------------------

do $$
declare
  name text;
begin
  foreach name in array array[
    'personal_detail', 'education_record', 'subject_row', 'semester', 'academic_course',
    'grading_scale', 'test_record', 'aps_record', 'experience_project', 'document',
    'extracted_field', 'field_provenance'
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

-- Files --------------------------------------------------------------------------------

-- Private, and with no policies on storage.objects: a signed-in browser cannot list,
-- read or write it directly. The backend does everything with the secret key, after
-- checking ownership through the tables above.
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 52428800)
on conflict (id) do nothing;
