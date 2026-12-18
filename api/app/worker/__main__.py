"""Run the worker: `python -m app.worker`."""

import logging
import signal
import threading

from ..config import Settings
from ..db import Database
from ..services.crypto import FieldCipher
from ..services.rates import Frankfurter
from ..pipeline.templates import load_templates
from ..services.storage import Storage
from .handlers import Services
from .runner import Worker


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    settings = Settings()
    database = Database(settings.database_url, max_size=2)
    storage = Storage(settings)
    services = Services(
        settings, storage, load_templates(settings.templates_dir),
        FieldCipher(settings.field_encryption_key.get_secret_value()),
        Frankfurter(settings.frankfurter_url),
    )
    database.open()
    stop = threading.Event()
    for name in ("SIGINT", "SIGTERM"):
        signal.signal(getattr(signal, name), lambda *_: stop.set())
    try:
        Worker(database, services).run_forever(stop)
    finally:
        database.close()
        storage.close()


if __name__ == "__main__":
    main()
