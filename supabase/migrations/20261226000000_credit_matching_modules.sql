-- Credit matching: what the user says about a course's depth, repeated content and units.

alter table app.course_fact
  add column level text check (level in ('introductory', 'standard')),
  -- How much of the course repeats another one; null leaves it to the app, 0 says none.
  add column repeat_percent numeric(5, 2) check (repeat_percent between 0 and 100),
  -- [{"title": "...", "hours": "12", "topics": ["..."]}], null until the user edits the units.
  add column units jsonb;
