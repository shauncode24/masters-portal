"""Read the hosted app's uploads on this computer (see docs/deployment.md).

    run-worker           work through the hosted queue until Ctrl+C
    run-worker --check   only test the connection to the hosted database

The hosted settings come from .env.production at the repository root, which Git ignores.
"""

import os
import sys
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).parents[1]
NEEDED = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "FIELD_ENCRYPTION_KEY", "ALLOWED_ORIGINS")


def main() -> None:
    values = dotenv_values(ROOT / ".env.production")
    # A missing value would otherwise be taken silently from the local .env.
    missing = [name for name in NEEDED if not values.get(name)]
    if missing:
        sys.exit(f".env.production is missing: {', '.join(missing)}")
    os.environ.update({name: values[name] for name in NEEDED})
    os.environ["SUPABASE_INTERNAL_URL"] = ""

    sys.path.insert(0, str(ROOT / "api"))
    from app.config import Settings
    from app.db import Database
    from app.worker.__main__ import main as run_worker

    if "--check" in sys.argv:
        database = Database(Settings().database_url, max_size=1)
        database.open()
        try:
            database.ping()
        finally:
            database.close()
        print("Connected to the hosted database.")
        return
    print("Reading the hosted app's uploads. Press Ctrl+C to stop.")
    run_worker()


if __name__ == "__main__":
    main()
