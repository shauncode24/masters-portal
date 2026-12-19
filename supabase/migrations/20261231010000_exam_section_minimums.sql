-- The minimum a programme asks in each part of an exam, for example {"Listening": 6.0}.
alter table app.programme_requirement add column section_mins jsonb;
