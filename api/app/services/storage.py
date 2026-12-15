"""The private documents bucket, reached with the secret key.

Row Level Security does not apply to these calls. Callers must take paths from
document rows read under the user's own identity.
"""

from collections.abc import Iterator
from urllib.parse import quote

import httpx

from ..config import Settings

BUCKET = "documents"
LINK_SECONDS = 60


class Storage:
    def __init__(self, settings: Settings):
        key = settings.supabase_secret_key.get_secret_value()
        self.base = f"{settings.server_url}/storage/v1"
        # Links are opened by the browser, so they carry the public address.
        self.public = f"{settings.supabase_url.rstrip('/')}/storage/v1"
        self.http = httpx.Client(
            base_url=self.base,
            headers={"apikey": key, "Authorization": f"Bearer {key}"},
            timeout=60,
        )

    def close(self) -> None:
        self.http.close()

    def upload(self, path: str, data: bytes, content_type: str) -> None:
        self.http.post(
            f"/object/{BUCKET}/{quote(path)}",
            content=data,
            headers={"Content-Type": content_type},
        ).raise_for_status()

    def download(self, path: str) -> bytes:
        response = self.http.get(f"/object/{BUCKET}/{quote(path)}")
        response.raise_for_status()
        return response.content

    def remove(self, paths: list[str]) -> None:
        for start in range(0, len(paths), 100):
            self.http.request(
                "DELETE", f"/object/{BUCKET}", json={"prefixes": paths[start : start + 100]}
            ).raise_for_status()

    def signed_link(self, path: str, download_name: str) -> str:
        response = self.http.post(
            f"/object/sign/{BUCKET}/{quote(path)}", json={"expiresIn": LINK_SECONDS}
        )
        response.raise_for_status()
        return f"{self.public}{response.json()['signedURL']}&download={quote(download_name)}"

    def paths(self, prefix: str) -> Iterator[str]:
        """Every object under a folder."""
        offset = 0
        while True:
            response = self.http.post(
                f"/object/list/{BUCKET}", json={"prefix": prefix, "limit": 100, "offset": offset}
            )
            response.raise_for_status()
            page = response.json()
            for item in page:
                name = f"{prefix}/{item['name']}"
                # Folders are listed without an id.
                if item.get("id") is None:
                    yield from self.paths(name)
                else:
                    yield name
            if len(page) < 100:
                return
            offset += len(page)
