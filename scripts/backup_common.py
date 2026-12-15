"""Shared by backup.py and restore.py."""

import os
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit, urlunsplit

import httpx

# Matches the database version of the Supabase project.
POSTGRES_IMAGE = "postgres:17-alpine"
ENV_FILE = Path(__file__).parents[1] / ".env"


def setting(name: str, default: str | None = None) -> str:
    """Read from the environment, then from the .env at the repository root."""
    if name in os.environ:
        return os.environ[name]
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() == name and value.strip():
                return value.strip()
    if default is None:
        sys.exit(f"Set {name} in the environment or in {ENV_FILE}.")
    return default


def postgres_command(tool: str, database_url: str) -> tuple[list[str], dict[str, str]]:
    """A psql or pg_dump command, from the local install or else from Docker.

    The password goes through the environment so it never shows in the process list.
    """
    parts = urlsplit(database_url)
    password = unquote(parts.password or "")
    host = parts.hostname or "127.0.0.1"
    local = shutil.which(tool)
    if not local and host in ("127.0.0.1", "localhost"):
        host = "host.docker.internal"
    netloc = f"{quote(unquote(parts.username or 'postgres'), safe='')}@{host}:{parts.port or 5432}"
    url = urlunsplit((parts.scheme, netloc, parts.path, parts.query, ""))
    environment = {**os.environ, "PGPASSWORD": password}

    if local:
        return [local, f"--dbname={url}"], environment
    if not shutil.which("docker"):
        sys.exit(f"Install {tool} (PostgreSQL 17) or Docker.")
    command = [
        "docker", "run", "--rm", "-i", "-e", "PGPASSWORD",
        "--add-host=host.docker.internal:host-gateway",
        POSTGRES_IMAGE, tool, f"--dbname={url}",
    ]
    return command, environment


def run(command: list[str], environment: dict[str, str], **options) -> None:
    result = subprocess.run(command, env=environment, stderr=subprocess.PIPE, **options)
    if result.returncode != 0:
        sys.exit(result.stderr.decode(errors="replace").strip() or "the database tool failed")


class Storage:
    """Supabase Storage, over its HTTP API with the secret key."""

    def __init__(self, url: str, key: str):
        self.http = httpx.Client(
            base_url=f"{url.rstrip('/')}/storage/v1",
            headers={"apikey": key, "Authorization": f"Bearer {key}"},
            timeout=120,
        )

    def buckets(self) -> list[str]:
        response = self.http.get("/bucket")
        response.raise_for_status()
        return [bucket["id"] for bucket in response.json()]

    def objects(self, bucket: str, prefix: str = ""):
        offset = 0
        while True:
            response = self.http.post(
                f"/object/list/{bucket}", json={"prefix": prefix, "limit": 100, "offset": offset}
            )
            response.raise_for_status()
            page = response.json()
            for item in page:
                name = f"{prefix}/{item['name']}" if prefix else item["name"]
                # Folders are listed without an id.
                if item.get("id") is None:
                    yield from self.objects(bucket, name)
                else:
                    yield name, (item.get("metadata") or {}).get("mimetype")
            if len(page) < 100:
                return
            offset += len(page)

    def download(self, bucket: str, name: str) -> bytes:
        response = self.http.get(f"/object/{bucket}/{quote(name)}")
        response.raise_for_status()
        return response.content

    def ensure_bucket(self, bucket: str) -> None:
        if bucket not in self.buckets():
            self.http.post(
                "/bucket", json={"id": bucket, "name": bucket, "public": False}
            ).raise_for_status()

    def upload(self, bucket: str, name: str, content: bytes, content_type: str) -> None:
        self.http.post(
            f"/object/{bucket}/{quote(name)}",
            content=content,
            headers={"Content-Type": content_type, "x-upsert": "true"},
        ).raise_for_status()
