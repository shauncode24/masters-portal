-- Fixes from the audit of 20 December 2026.

-- The worker empties expired bin entries across accounts, and can do nothing else with them.
create function app.claim_expired_bin()
returns table (kind text, data jsonb)
language sql volatile security definer set search_path = '' as $$
  delete from app.bin where created_at < now() - interval '30 days' returning kind, data
$$;
revoke all on function app.claim_expired_bin() from public;
grant execute on function app.claim_expired_bin() to portal_worker;

-- Proof of funds that accepting an offer wrote into the monthly living cost is a one-off amount.
update app.expense set category = 'blocked_account', recurrence = 'none', recurrence_until = null
where category = 'living' and title like 'Proof of funds: %' and application_id is not null;
