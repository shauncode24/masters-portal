-- A syllabus section the user deleted. The row stays, hidden, so that splitting the same file
-- again does not bring it back.
alter table app.syllabus_section add column removed boolean not null default false;
