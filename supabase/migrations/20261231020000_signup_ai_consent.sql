-- Sign-up now asks for AI processing separately. It is optional, so a row is
-- written only when the box was ticked.
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  policy_version text := new.raw_user_meta_data ->> 'privacy_policy_version';
  ai_version text := new.raw_user_meta_data ->> 'ai_consent_version';
begin
  insert into app.user_profile (user_id) values (new.id);
  insert into app.role (user_id) values (new.id);
  if char_length(policy_version) between 1 and 40 then
    insert into app.consent (user_id, kind, version)
    values (new.id, 'privacy_policy', policy_version);
  end if;
  if char_length(ai_version) between 1 and 40 then
    insert into app.consent (user_id, kind, version)
    values (new.id, 'ai_processing', ai_version);
  end if;
  return new;
end $$;
