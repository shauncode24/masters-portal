# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

- Documentation and the theme file written. No application code yet. No commits yet.
- Next: phase 0 (owner's accounts and tools), then phase 1.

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
- Backend host and Supabase plan (needed for phase 0).
- AI provider and spend cap (phase 7).
