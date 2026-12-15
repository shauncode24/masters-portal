# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

**Phase 1 is built and pushed (`a21043e`), not deployed. Phase 2 is built, tested on the local stack and committed and pushed (`c9df645`). Its templates and accuracy gate wait for the owner's samples.**

Phase 1 (done): database with Row Level Security, sign-in and account features, job worker, app shell, installable PWA, CI, deployment and backup scripts.

Phase 2 (done):

- Profile with all eleven sections, guided setup that resumes, completeness and missing-upload overview.
- Uploads (camera or file; PDF, JPEG, PNG, WebP, HEIC), replace, older versions, delete, download, 20 MB per file and 500 MB per user.
- Passport number and date of birth encrypted.
- Percentage rules, SGPA, CGPA, grading scale and mismatch flags.
- Extraction: text layer or OCR, YAML templates, validation, provenance chips, confirm, never overwrites settled values. Box-to-read for everything else.
- Export is now a zip with the files; account deletion removes them.

Verified locally: 203 backend tests, 28 web tests, colour check, typecheck, build, the API image with OCR on Linux, and a browser run in Edge (desktop and 360 px, light and dark) from sign-in through upload, reading, editing, export and account deletion.

Not verified: anything with a real document, the CI workflow changes (run on the next push), the GitHub Actions run for `a21043e`, a real phone camera, and anything hosted.

**No templates exist yet** (`api/templates/`), so no real document is read automatically.

Settings live in one `.env` at the repository root (template: `.env.example`), read by the backend, web app, backup scripts and CI. Only `VITE_` names reach the browser.

## Next

1. Owner: check the Actions run for the latest push.
2. Owner: put sample documents in `samples/`; then write templates and measure accuracy (phase 2 gate).
3. Phase 3 (universities, applications, calendar) can be built meanwhile.
4. Deployment is postponed by the owner; phase 1's gate stays open until then.

## Notes for later phases

- A new user-owned table goes in `USER_TABLES` in `api/app/services/export.py`; a test fails otherwise.
- Phase 3: link SOP and LOR files to applications (many-to-many).
- Phase 5: syllabus files are already uploaded to the `syllabus` slot; only storage so far.
- The web bundle is about 610 kB (177 kB compressed); split it if first load feels slow.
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
- Backend host and Supabase plan. Suggested: Supabase Free to start and Render (API and worker, about $14 a month), both in Singapore.
- Sign-up email sender. Suggested: Gmail with an app password while sign-up is off; a domain before opening it.
- Where backups are kept.
- AI provider and spend cap (phase 7).
