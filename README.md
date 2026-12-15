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

```
.\run
```

This starts Supabase, applies new migrations, runs the API in Docker and the web app on your computer. The app is at http://localhost:5173 and reloads by itself when you save a file in `web/src`; changes to the API need `.\run` again. The emails it sends appear at http://127.0.0.1:54324. Press Ctrl+C to stop. Supabase keeps running until `npx supabase@3.6.0 stop`.

`.\run built` builds the web app too and runs everything in Docker, as it is when deployed (it does not reload; an installed or visited copy may show a saved older version until you clear site data).

It needs Docker Desktop and Node 22.12 or later.

**First time only:** copy `.env.example` to `.env` (one file for the backend, web app and backup scripts), run `npx supabase@3.6.0 start`, and fill in the keys printed by `npx supabase@3.6.0 status -o env`. `FIELD_ENCRYPTION_KEY` is one you generate; the command is in the example file.

### Developing

To have code changes reload by themselves, run the parts outside Docker instead. This also needs Python 3.14 and Tesseract (on the `PATH`, or set `TESSERACT_CMD`).

First time:

```
cd api && py -m venv .venv && .venv\Scripts\pip install -r requirements-dev.txt
cd ..\web && npm ci
```

Then `npx supabase@3.6.0 start` (and `npx supabase@3.6.0 migration up` after pulling new migrations), and each of these in its own terminal:

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m uvicorn app.asgi:app --reload --port 8000` |
| `api` | `.venv\Scripts\python -m app.worker` |
| `web` | `npm run dev` |

## Checks

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m pytest` (needs local Supabase running) |
| `web` | `npm test`, `npm run typecheck`, `npm run check:colors` |

After changing the API, regenerate the typed client: in `api` run `.venv\Scripts\python -m app.openapi > ..\web\openapi.json` (in Command Prompt, so the file stays UTF-8), then in `web` run `npm run gen:api`.
