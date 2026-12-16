-- Connectivity: one document list per application, recommenders as people, automatic status,
-- links from fit items to the profile, and the visa and relocation checklist.

-- 1. The checklist knows the profile -------------------------------------------------------

alter table app.application_document drop constraint if exists application_document_kind_check;
alter table app.application_document add constraint application_document_kind_check
  check (kind in (
    'sop', 'cv', 'transcripts', 'degree_certificate', 'lor', 'passport', 'aps', 'language_scores',
    'motivation_letter', 'portfolio', 'writing_sample', 'school10', 'school12', 'syllabus', 'other'));

alter table app.application_document
  -- The profile upload this item is satisfied by (school10, transcripts, sop, aps and so on).
  add column profile_slot text,
  -- Whether the status was set by the owner or by the app from the uploads.
  add column status_source text not null default 'manual' check (status_source in ('manual', 'auto')),
  -- The file chosen for this application (a statement of purpose can serve several).
  add column document_id uuid,
  add foreign key (document_id, user_id) references app.document (id, user_id)
    on delete set null (document_id);

update app.application_document set profile_slot = case kind
  when 'sop' then 'sop' when 'lor' then 'lor' when 'transcripts' then 'transcripts'
  when 'passport' then 'passport' when 'aps' then 'aps' when 'school10' then 'school10'
  when 'school12' then 'school12' when 'syllabus' then 'syllabus'
  else null end;

-- Document requirements are now items of the checklist.
insert into app.application_document
  (user_id, application_id, position, kind, label, required, profile_slot)
select r.user_id, a.id, 100 + r.position, r.document_slot, r.label, not r.waived, r.document_slot
from app.programme_requirement r
join app.application a on a.programme_id = r.programme_id and a.user_id = r.user_id
where r.kind = 'document'
  and r.document_slot in ('school10', 'school12', 'transcripts', 'syllabus', 'aps', 'sop', 'lor', 'passport')
on conflict (application_id, kind) where kind <> 'other' do nothing;
delete from app.programme_requirement where kind = 'document';

-- What the app has already set up for an application, so deleting something by hand sticks.
alter table app.application add column automations jsonb not null default '{}'::jsonb;

-- 2. Recommenders are people attached to applications ---------------------------------------

create table app.referee (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  role text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index referee_idx on app.referee (user_id, lower(name));

-- The same person asked twice for one application becomes one row.
delete from app.recommender a using app.recommender b
where a.application_id = b.application_id and a.user_id = b.user_id and a.id > b.id
  and lower(a.name) = lower(b.name) and lower(coalesce(a.email, '')) = lower(coalesce(b.email, ''));

insert into app.referee (user_id, name, role, email)
select distinct on (user_id, lower(name), lower(coalesce(email, '')))
  user_id, name, role, email
from app.recommender order by user_id, lower(name), lower(coalesce(email, '')), created_at;

alter table app.recommender add column referee_id uuid;
update app.recommender r set referee_id = (
  select f.id from app.referee f
  where f.user_id = r.user_id and lower(f.name) = lower(r.name)
    and lower(coalesce(f.email, '')) = lower(coalesce(r.email, ''))
  limit 1);
alter table app.recommender alter column referee_id set not null;
alter table app.recommender
  add foreign key (referee_id, user_id) references app.referee (id, user_id) on delete cascade,
  add column document_id uuid,
  add foreign key (document_id, user_id) references app.document (id, user_id)
    on delete set null (document_id),
  add column follow_up_sent boolean not null default false,
  drop column name, drop column role, drop column email;
create unique index recommender_person_idx on app.recommender (application_id, referee_id);

-- 3. Automatic tasks ------------------------------------------------------------------------

alter table app.task
  -- Ticked by the app because the real work was done.
  add column auto_done boolean not null default false,
  -- The owner reopened an automatic task; the app leaves it until its condition changes.
  add column auto_hold boolean not null default false;

-- 4. Fit items point at the courses and syllabus sections they relate to --------------------

alter table app.syllabus_section add unique (id, user_id);

alter table app.fit_item
  add column course_id uuid,
  add foreign key (course_id, user_id) references app.academic_course (id, user_id)
    on delete set null (course_id),
  add column section_id uuid,
  add foreign key (section_id, user_id) references app.syllabus_section (id, user_id)
    on delete set null (section_id);

-- 5. Visa, pre-departure and arrival -------------------------------------------------------

create table app.visa_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  country text not null check (country in ('us', 'de')),
  position int not null default 0,
  -- Set on items made from the country's standard list; custom items have none.
  template_key text,
  title text not null check (length(title) between 1 and 200),
  phase text not null default 'before' check (phase in ('before', 'visa', 'arrival')),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done', 'not_needed')),
  due_date date,
  notes text,
  source_url text,
  -- Ticked by the app from other records (a paid deposit, a received offer).
  status_source text not null default 'manual' check (status_source in ('manual', 'auto')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index visa_item_template_idx on app.visa_item (user_id, country, template_key)
  where template_key is not null;
create index visa_item_idx on app.visa_item (user_id, country, position);

do $$
declare
  name text;
begin
  foreach name in array array['referee', 'visa_item'] loop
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
