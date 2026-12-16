-- The degree's ECTS total now follows from the length of the degree. A value here is the user's override.
alter table app.credit_setting
  alter column target_ects drop not null,
  alter column target_ects drop default;
