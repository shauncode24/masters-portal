# Deployment

First-time setup of the live app, then backups. Passwords and keys go in your password manager and the hosts' settings, never in the repository.

## 1. Supabase

1. Create the project in a region near you where the backend host also has one (from India: Singapore for both), as each request makes several database calls. The Free plan pauses after a week unused and has no backups of its own; keep it awake (section 3) and take your own backups (section 5).
2. Apply the schema from the repository folder:

   ```
   npx supabase@3.6.0 login
   npx supabase@3.6.0 link --project-ref <ref>
   npx supabase@3.6.0 db push --remote
   ```

   Do **not** run `config push`: `supabase/config.jsonc` holds local settings such as `localhost` addresses.
3. In the SQL editor, give the backend's login role a long random password:

   ```sql
   alter role portal_api with password '...';
   ```

4. Authentication settings:

   | Setting | Value |
   | --- | --- |
   | Allow new users to sign up | On |
   | Confirm email | **Off** |
   | Minimum password length | 10, with letters and numbers |
   | Multi-factor (TOTP) | Off |
   | Site URL | The app's address |
   | Bot protection | Turnstile, with its secret key |

   The app sends no email, so no SMTP provider is needed.

5. JWT signing keys: the backend accepts only asymmetric keys (ES256 or RS256). Check the project uses one.
6. Data API: the exposed schemas must **not** include `app`.

## 2. Your account

Create it with "Create an account" in the app, once it is deployed. Administrators can only be made in the SQL editor:

```sql
update app.role set role = 'admin'
where user_id = (select id from auth.users where email = '...');
```

An administrator switches AI on or off for each account on the Admin screen, or here:

```sql
update app.role set ai_enabled = true
where user_id = (select id from auth.users where email = '...');
```

There is no emailed password reset. To set a forgotten password:

```sql
update auth.users
set encrypted_password = extensions.crypt('new password', extensions.gen_salt('bf'))
where email = '...';
```

## 3. Backend

A host with no second process (the free ones) runs the worker inside the API: set `RUN_WORKER=true`. Otherwise use any host that runs a container and an always-on worker. The image includes Tesseract; give each process at least 512 MB (an estimate; reading one poor-quality scan adds roughly 100 MB for a moment and up to three Tesseract passes (plus at most three more calls for grey score boxes) of CPU time, which a free 0.1 CPU host will make slow, so measure it). Build from the `api` folder with its `Dockerfile`, deploying from `main`. Two processes from the same image:

| Process | Command | Notes |
| --- | --- | --- |
| API | the image default | Health check path `/api/health` |
| Worker | `python -m app.worker` | No public address |

Both need these variables (described in [.env.example](../.env.example)):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Session pooler connection string, with user `portal_api.<ref>` and the password above |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | Secret key |
| `FIELD_ENCRYPTION_KEY` | A new random key (command in [.env.example](../.env.example)). **Save it in your password manager**: without it passport numbers and dates of birth cannot be read, including from backups |
| `ALLOWED_ORIGINS` | The app's address |
| `ENVIRONMENT` | `production` |
| `RUN_WORKER` | `true` when there is no separate worker |

A free host that sleeps when idle runs no background jobs while asleep. A free uptime monitor calling `/api/health` keeps it awake; check the host's terms first.

### Faster reading on your own computer (optional)

The free host reads scans slowly. `.\run-worker` runs the worker on your computer against the hosted app, using the hosted values in `.env.production` (the backend variables above; Git ignores the file). It needs Tesseract and `api\.venv`, not Docker. `.\run-worker --check` only tests the connection.

While using it, set `RUN_WORKER=false` on the host, or the host takes some jobs too. Set it back to `true` afterwards: with it off, uploads and other background jobs wait until your computer's worker is running.

## 4. Frontend (Cloudflare Workers)

Connect the repository with Workers Builds.

| Setting | Value |
| --- | --- |
| Root directory | `web` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Production branch | `main`, with builds for other branches off |
| Build variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL` (the backend's address), `VITE_TURNSTILE_SITE_KEY` |

## 5. Backups

`scripts/backup.py` copies accounts, app data and stored files to a folder you choose. It keeps the newest 30.

Set `BACKUP_PASSWORD` in `.env` and each backup is one encrypted file (`backup-<time>.enc`). Save the password in your password manager: without it the backup cannot be opened. Without a password the copy is a plain folder of personal data.

1. In `.env` at the repository root, fill in the `BACKUP_` values. Use the `postgres` connection string here, not `portal_api`.
2. Run it once. It needs Docker running, or the PostgreSQL 17 client tools installed.

   ```
   api\.venv\Scripts\python scripts\backup.py
   ```

3. Schedule it daily on Windows, from the repository root in PowerShell:

   ```
   .\scripts\schedule-backup.ps1
   ```

   A run missed while the computer was off happens at the next start. Check the folder now and then.

## 6. Restore

1. Create an empty Supabase project and apply the schema (step 1.2).
2. Fill in the `RESTORE_` values in `.env`.
3. Run:

   ```
   api\.venv\Scripts\python scripts\restore.py <backup file or folder>
   ```

4. Set the `portal_api` password and the Auth settings again, then point the hosts at the new project. Keep the same `FIELD_ENCRYPTION_KEY`.

Users sign in again after a restore; passwords keep working. The restore has been rehearsed on the local stack only. Rehearse it once against a second hosted project before real documents are uploaded.
