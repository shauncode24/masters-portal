"""Run the worker: `python -m app.worker`."""

import logging
import signal
import threading

from ..config import Settings
from ..db import Database
from .runner import Worker


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    database = Database(Settings().database_url, max_size=2)
    database.open()
    stop = threading.Event()
    for name in ("SIGINT", "SIGTERM"):
        signal.signal(getattr(signal, name), lambda *_: stop.set())
    try:
        Worker(database).run_forever(stop)
    finally:
        database.close()


if __name__ == "__main__":
    main()
