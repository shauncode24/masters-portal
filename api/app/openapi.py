"""Print the OpenAPI spec, from which the typed frontend client is generated.

Run from api/: python -m app.openapi > ../web/openapi.json
"""

import json
import sys

from .config import Settings
from .main import create_app


def main() -> None:
    placeholder = Settings(
        _env_file=None,
        database_url="postgresql://unused",
        supabase_url="http://unused",
        supabase_secret_key="unused",
        allowed_origins="http://unused",
        field_encryption_key="A" * 43 + "=",
    )
    spec = create_app(placeholder).openapi()
    sys.stdout.buffer.write((json.dumps(spec, indent=2) + "\n").encode())


if __name__ == "__main__":
    main()
