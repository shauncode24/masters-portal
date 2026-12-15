# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

**Phase 1 is built and tested on the local stack. It is not deployed.** Not yet committed.

Done:

- Database foundation with Row Level Security, in a private `app` schema.
- Backend: token and session checks, two-factor enforcement, rate limit, account endpoints, export, account deletion, job worker.
- Web app: sign-up, login, magic link and email code, password reset, two-factor, consent, app shell with country toggle, settings, empty screens, installable PWA.
- GitHub Actions workflow, API Dockerfile, Cloudflare config, backup and restore scripts, [deployment guide](deployment.md).

Verified locally: 76 backend tests, 24 web tests, an end-to-end browser run (sign-up to account deletion), a clean Linux web build, the API image build, and a backup, wipe and restore.

Not verified: the GitHub Actions run (first push), anything on hosted services, installing on a real phone, the Turnstile bot check with real keys, real email delivery.

## Next

1. Owner: commit and push, then check the Actions run.
2. Owner: create the accounts, then deploy with [deployment.md](deployment.md).
3. Close the phase 1 gate: install on the phone, rehearse a restore on hosted projects, schedule backups.
4. Phase 2 (profile, documents, marks) can be built locally meanwhile.

## Notes for later phases

- A new user-owned table goes in `USER_TABLES` in `api/app/services/export.py`; a test fails otherwise.
- Phase 2 must delete a user's stored files before deleting the account, and add files to the export.
- App icons are placeholders.
- The privacy policy is a draft (`draft-1`).

## Decisions

- Multi-user, open sign-up, primarily for the owner.
- University and programme records are private per user.
- Proper FastAPI backend.
- OCR only; AI only if OCR fails, with approval.
- Issuer templates only for the owner's documents.
- US / Germany toggle; each user picks intake in the app.
- Visa and pre-departure in scope; AI agents after the core tracker.
- Full feature set of the original PRD kept, including its deferred items.
- No new branches; manual commits only.
- All colours in `web/src/styles/theme.css`; variables only elsewhere.
- The user's tasks are tracked in `docs/owner-actions.md`.

## Open

- AI features for other users? (Suggested: off unless the admin enables them.)
- Backend host and Supabase plan.
- Where backups are kept.
- AI provider and spend cap (phase 7).
