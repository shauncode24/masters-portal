-- Syllabus: course sections split from an uploaded syllabus, and their links to marksheet courses.
--
-- The text is kept exactly as read. A link to a course is either 'auto' (exact course code, shown
-- for review and undoable), 'suggested' (waiting for the user) or 'confirmed' (the user decided).
-- Rows the user has decided on are kept when the same file is split again.

-- So a section can only point at a course of the same user.
alter table app.academic_course add constraint academic_course_id_user_key unique (id, user_id);

create table app.syllabus_section (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null,
  position int not null default 0,
  code text,
  title text not null default '',
  body text not null default '',
  page_start int not null default 1,
  page_end int not null default 1,
  status text not null default 'unmatched'
    check (status in ('auto', 'suggested', 'confirmed', 'unmatched')),
  -- How the suggestion was found, and how close it is (0 to 1).
  method text check (method in ('code', 'name')),
  score numeric(4, 3) check (score between 0 and 1),
  course_id uuid,
  suggested_course_id uuid,
  -- The user has acted on this section; splitting the file again never changes it.
  decided boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (document_id, user_id) references app.document (id, user_id) on delete cascade,
  foreign key (course_id, user_id) references app.academic_course (id, user_id)
    on delete set null (course_id),
  foreign key (suggested_course_id, user_id) references app.academic_course (id, user_id)
    on delete set null (suggested_course_id)
);
create index syllabus_section_document_idx on app.syllabus_section (document_id, position);
create index syllabus_section_course_idx on app.syllabus_section (user_id, course_id);

create trigger touch before update on app.syllabus_section
  for each row execute function app.touch_updated_at();
alter table app.syllabus_section enable row level security;
create policy own_rows on app.syllabus_section for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on app.syllabus_section to authenticated;

-- A programme can ask for a subject area (for example mathematics), optionally with a minimum
-- number of credits. It is compared with the courses and syllabus sections in the profile.
alter table app.programme_requirement drop constraint programme_requirement_kind_check;
alter table app.programme_requirement add constraint programme_requirement_kind_check
  check (kind in ('cgpa', 'test', 'document', 'subject_area', 'other'));
alter table app.programme_requirement add column subject_area text;
