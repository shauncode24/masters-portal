"""Copy the database and stored files to a folder you control.

    api/.venv/Scripts/python scripts/backup.py

Settings are read from .env at the repository root (see .env.example). With BACKUP_PASSWORD
set, the result is one encrypted file. Without it, it is a plain folder of personal data, so
keep it somewhere only you can reach.
"""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from backup_common import Storage, encrypt_folder, postgres_command, run, setting

# Accounts and app data. The schema itself comes from the migrations in the repository.
TABLES = ["app.*", "auth.users", "auth.identities", "auth.mfa_factors"]
PREFIX = "backup-"


def dump_database(database_url: str, target: Path) -> None:
    command, environment = postgres_command("pg_dump", database_url)
    command += ["--data-only", "--no-owner", "--no-privileges"]
    command += [f"--table={table}" for table in TABLES]
    with target.open("wb") as output:
        run(command, environment, stdout=output)


def copy_files(storage: Storage, target: Path) -> list[dict]:
    copied = []
    for bucket in storage.buckets():
        for name, content_type in storage.objects(bucket):
            path = (target / bucket / name).resolve()
            if not path.is_relative_to(target.resolve()):
                raise SystemExit(f"refusing unsafe object name in bucket {bucket}")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(storage.download(bucket, name))
            copied.append({"bucket": bucket, "name": name, "content_type": content_type})
    return copied


def prune(directory: Path, keep: int) -> None:
    complete = sorted(
        p for p in directory.glob(f"{PREFIX}*") if p.suffix == ".enc" or (p / "manifest.json").exists()
    )
    for old in complete[:-keep] if keep > 0 else []:
        if old.is_dir():
            shutil.rmtree(old)
        else:
            old.unlink()


def source() -> tuple[str, str, str]:
    """What to copy. With the app running on this computer, nothing needs to be set."""
    app_url = setting("SUPABASE_URL", "")
    if urlsplit(app_url).hostname in ("127.0.0.1", "localhost") and not setting("BACKUP_DATABASE_URL", ""):
        return "postgresql://postgres:postgres@127.0.0.1:54322/postgres", app_url, setting("SUPABASE_SECRET_KEY")
    return setting("BACKUP_DATABASE_URL"), setting("BACKUP_SUPABASE_URL"), setting("BACKUP_SUPABASE_SECRET_KEY")


def main() -> None:
    directory = Path(setting("BACKUP_DIR", str(Path(__file__).parents[1] / "backups")))
    database_url, url, key = source()
    storage = Storage(url, key)

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    final = directory / f"{PREFIX}{stamp}"
    # Renamed only when everything is in it, so a half-made copy is never mistaken for a backup.
    partial = directory / f".partial-{stamp}"
    partial.mkdir(parents=True)

    dump_database(database_url, partial / "database.sql")
    files = copy_files(storage, partial / "files")
    (partial / "manifest.json").write_text(
        json.dumps({"made_at": stamp, "files": files}, indent=2), encoding="utf-8"
    )
    password = setting("BACKUP_PASSWORD", "")
    if password:
        final = final.with_suffix(".enc")
        encrypt_folder(partial, directory / f".partial-{stamp}.enc", password)
        (directory / f".partial-{stamp}.enc").rename(final)
        shutil.rmtree(partial)
    else:
        partial.rename(final)
        print("Not encrypted: set BACKUP_PASSWORD in .env to encrypt backups.")
    prune(directory, int(setting("BACKUP_KEEP", "30")))
    print(f"Backup written to {final} ({len(files)} file(s)).")


if __name__ == "__main__":
    main()
