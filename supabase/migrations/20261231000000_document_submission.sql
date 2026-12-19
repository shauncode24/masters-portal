-- How far a document is written and whether it has been sent are two different facts.
alter table app.application_document
  add column submission text not null default 'not_submitted'
  check (submission in ('not_submitted', 'submitted', 'accepted'));

alter table app.application_document drop constraint application_document_status_check;

-- What was "submitted" was both final and sent.
update app.application_document set status = 'final', submission = 'submitted' where status = 'submitted';

alter table app.application_document
  add constraint application_document_status_check check (status in ('not_started', 'drafted', 'final')),
  add constraint application_document_sent_is_final check (submission = 'not_submitted' or status = 'final');
