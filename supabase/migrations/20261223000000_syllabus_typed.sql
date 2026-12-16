-- A syllabus section a person typed or pasted belongs to no file.
alter table app.syllabus_section alter column document_id drop not null;
