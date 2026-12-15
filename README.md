# Master's Application Portal

Track a Master's journey to the US or Germany in one place: profile and documents, universities and applications, deadlines, finances and visa steps.

**Status:** foundation and profile built, not yet deployed. See [progress](docs/progress.md).

- [Specification](docs/specification.md)
- [Implementation plan](docs/implementation-plan.md)
- [Architecture](docs/architecture.md)
- [Design](docs/design.md)
- [Deployment and backups](docs/deployment.md)
- [Your to-do list](docs/owner-actions.md)

To change the colour theme, edit [theme.css](web/src/styles/theme.css).

## Run it on your computer

Needs Node 22.12 or later, Python 3.14, Docker Desktop and Tesseract (on the `PATH`, or set `TESSERACT_CMD`).

First time:

```
npx supabase@3.6.0 start
cd api && py -m venv .venv && .venv\Scripts\pip install -r requirements-dev.txt
cd ..\web && npm ci
```

Copy `.env.example` to `.env` (one file for the backend, web app and backup scripts) and fill in the keys printed by `npx supabase@3.6.0 status -o env`. `FIELD_ENCRYPTION_KEY` is one you generate; the command is in the example file.

After pulling new migrations, apply them with `npx supabase@3.6.0 migration up`.

Then, each in its own terminal:

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m uvicorn app.asgi:app --reload --port 8000` |
| `api` | `.venv\Scripts\python -m app.worker` |
| `web` | `npm run dev` |

The app is at http://localhost:5173. Emails it sends locally appear at http://127.0.0.1:54324.

## Checks

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m pytest` (needs local Supabase running) |
| `web` | `npm test`, `npm run typecheck`, `npm run check:colors` |

After changing the API, regenerate the typed client: in `api` run `.venv\Scripts\python -m app.openapi > ..\web\openapi.json` (in Command Prompt, so the file stays UTF-8), then in `web` run `npm run gen:api`.
