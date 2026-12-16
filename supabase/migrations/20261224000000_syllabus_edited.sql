-- A section as the user corrected it (its paragraphs and tables). `body` keeps what was read, so
-- the original can be restored.
alter table app.syllabus_section add column edited jsonb;
