-- Two-factor sign-in and email reminders are removed (owner's decision, 20 December 2026).

delete from auth.mfa_factors;

drop function app.claim_email_reminders();
drop function app.release_email_reminder(uuid);
update app.user_profile set preferences = preferences - 'email_reminders'
where preferences ? 'email_reminders';

-- Whether the caller's account and session are still live. An access token stays valid
-- until it expires, so sign-out, deletion and bans are checked here.
drop function app.session_state();
create function app.session_state()
returns table (active boolean)
language sql stable security definer set search_path = '' as $$
  select
    exists (
      select 1 from auth.users u
      where u.id = auth.uid()
        and u.deleted_at is null
        and (u.banned_until is null or u.banned_until < now())
    )
    and exists (
      select 1 from auth.sessions s
      where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = auth.uid()
    )
$$;

revoke execute on function app.session_state() from public;
grant execute on function app.session_state() to authenticated;
