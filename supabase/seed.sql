-- Local development only. `supabase db push` does not run seeds.
-- On the hosted project, set this password by hand (see docs/deployment.md).
alter role portal_api with password 'local-dev-only';
