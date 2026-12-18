"""Load a backup into an empty project that already has the migrations applied.

    api/.venv/Scripts/python scripts/restore.py backups/backup-YYYYMMDD-HHMMSS.enc

An encrypted backup needs BACKUP_PASSWORD. A plain backup folder works too.

Uses RESTORE_DATABASE_URL, RESTORE_SUPABASE_URL and RESTORE_SUPABASE_SECRET_KEY,
kept separate from the BACKUP_ settings so a restore never lands on the source by accident.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from backup_common import Storage, decrypt_folder, postgres_command, run, setting


def account_count(database_url: str) -> int:
    command, environment = postgres_command("psql", database_url)
    result = subprocess.run(
        [*command, "-tAc", "select count(*) from auth.users"],
        env=environment,
        capture_output=True,
    )
    if result.returncode != 0:
        sys.exit(result.stderr.decode(errors="replace").strip())
    return int(result.stdout)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1])
    if source.is_file():
        # Unpacked only for as long as the restore takes.
        with tempfile.TemporaryDirectory() as unpacked:
            decrypt_folder(source, Path(unpacked), setting("BACKUP_PASSWORD"))
            restore(Path(unpacked))
    else:
        restore(source)


def restore(backup: Path) -> None:
    manifest = json.loads((backup / "manifest.json").read_text(encoding="utf-8"))
    database_url = setting("RESTORE_DATABASE_URL")
    storage = Storage(setting("RESTORE_SUPABASE_URL"), setting("RESTORE_SUPABASE_SECRET_KEY"))

    if account_count(database_url):
        sys.exit("The target already has accounts. Restore only into an empty project.")

    command, environment = postgres_command("psql", database_url)
    command += ["--set=ON_ERROR_STOP=1", "--single-transaction", "--quiet", "--output=/dev/null"]
    # Triggers are off so restoring a user does not create a second, blank profile.
    script = b"set session_replication_role = replica;\n" + (backup / "database.sql").read_bytes()
    run(command, environment, input=script)

    for file in manifest["files"]:
        storage.ensure_bucket(file["bucket"])
        content = (backup / "files" / file["bucket"] / file["name"]).read_bytes()
        content_type = file["content_type"] or "application/octet-stream"
        storage.upload(file["bucket"], file["name"], content, content_type)

    print(f"Restored {account_count(database_url)} account(s) and {len(manifest['files'])} file(s).")


if __name__ == "__main__":
    main()
