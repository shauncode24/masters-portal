-- Work experience is a job or an internship; a project can keep its README text.
alter table app.experience_project
  add column employment_type text check (employment_type in ('job', 'internship')),
  add column readme text;
