-- The Copilot can also suggest a programme to add, as a card like a task.
alter table app.ai_proposal drop constraint ai_proposal_kind_check;
alter table app.ai_proposal add constraint ai_proposal_kind_check
  check (kind in ('task', 'requirement', 'programme'));
