# Master's Application Portal

A web app to track a whole Master's journey (US and Germany) from entering marks to leaving the country. Multi-user with open sign-up, but designed primarily for its owner. Installable on phone, works on desktop.

## Rules (always follow)

1. **No new branches.** Work on the current branch (`main`). Never create or switch branches, including worktrees.
2. **Commits are manual.** Never run `git commit`, `git push`, `git merge`, `git rebase`, `git reset` or `git tag`, or anything else that changes history or the remote. Read-only git commands are fine.
3. **End every response** with both of these, each in its own code block:
   - a suggested **commit message** for the changes since the last commit (say "nothing to commit" if there are none);
   - a **handover prompt** that a new chat can use to continue: what was done, the current state, the next step and any open questions.
4. Before ending a task that changed anything, update [docs/progress.md](docs/progress.md).
5. **Anything the user has to do** (accounts, keys, installs, decisions, files to provide, checks) goes in [docs/owner-actions.md](docs/owner-actions.md) as soon as it comes up. Mention new items in the response.
6. **Colours live in one file:** [web/src/styles/theme.css](web/src/styles/theme.css). No colour values (hex, rgb, hsl, named colours, Tailwind palette classes such as `bg-blue-500`) anywhere else. Use its variables or the matching classes (`bg-surface`, `text-accent`). Add a variable there if a new colour is needed.

## Read first

| File | Contents |
| --- | --- |
| [docs/progress.md](docs/progress.md) | Current phase, what is done, open decisions |
| [docs/specification.md](docs/specification.md) | What the app must do. Source of truth for features |
| [docs/implementation-plan.md](docs/implementation-plan.md) | Phases, tasks and gates |
| [docs/architecture.md](docs/architecture.md) | Stack, data model, security, backend, deployment |
| [docs/design.md](docs/design.md) | Screens, layout, visual and interaction design |
| [docs/owner-actions.md](docs/owner-actions.md) | What the user still has to do |

The user's latest instruction overrides these files. When it changes a requirement, update the affected file in the same task.

## Stack

React, Vite, TypeScript and Tailwind on Cloudflare Workers. FastAPI (Python) backend in a container. Supabase for Postgres, Auth and Storage.

## Engineering rules

- All business logic lives in the backend. The browser uses Supabase only for login and session.
- Every user-owned table and bucket has Row Level Security, and a test proving another user reads nothing.
- Secrets never enter the repository or the frontend bundle.
- Calculations, dates and status changes are deterministic, tested code. Never an LLM.
- Extraction is OCR and rules only. Do not add AI extraction without the user's approval (see the phase 2 gate).
- Never overwrite a user-confirmed value automatically.
- Schema changes are Supabase migrations in the repository.
- Never commit real documents or personal data. Test fixtures are synthetic; the owner's real samples stay in `samples/`, which is ignored.
- No feature in the specification is dropped or deferred without the user's approval.
