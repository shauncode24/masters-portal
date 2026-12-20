"""Claims jobs from the Postgres queue and runs them."""

import logging
import os
import socket
import threading
from time import monotonic
from uuid import uuid4

from psycopg.types.json import Jsonb

from ..db import Database
from ..services import bin as bin_
from ..services import reminders
from ..services.activity import log
from .handlers import HANDLERS, SINGLE_RESULT, Handler, JobContext, Services

logger = logging.getLogger(__name__)

# A job whose worker dies is picked up again after this long without progress.
LEASE_SECONDS = 300
RETRY_DELAY_SECONDS = 30
REMINDER_SECONDS = 60
PURGE_SECONDS = 3600


class LeaseLost(Exception):
    """Another worker has taken the job over."""


class Worker:
    def __init__(
        self,
        database: Database,
        services: Services,
        handlers: dict[str, Handler] | None = None,
    ):
        self.database = database
        self.services = services
        self.handlers = HANDLERS if handlers is None else handlers
        self.name = f"{socket.gethostname()}:{os.getpid()}:{uuid4().hex[:6]}"

    def claim(self) -> dict | None:
        with self.database.worker() as conn:
            # Jobs abandoned on their last attempt would otherwise stay "running".
            conn.execute(
                "update app.job set status = 'failed', error = 'WorkerStopped', locked_by = null "
                "where status = 'running' and locked_until < now() and attempts >= max_attempts"
            )
            return conn.execute(
                """
                update app.job
                set status = 'running', attempts = attempts + 1, locked_by = %(worker)s,
                    locked_until = now() + make_interval(secs => %(lease)s)
                where id = (
                  select id from app.job
                  where (status = 'queued' and run_after <= now())
                     or (status = 'running' and locked_until < now())
                  order by run_after, created_at
                  for update skip locked
                  limit 1
                )
                returning id, user_id, kind, payload, attempts, max_attempts
                """,
                {"worker": self.name, "lease": LEASE_SECONDS},
            ).fetchone()

    def _update_own(self, job_id, assignments: str, params: dict) -> None:
        with self.database.worker() as conn:
            updated = conn.execute(
                f"update app.job set {assignments} "
                "where id = %(id)s and locked_by = %(worker)s and status = 'running'",
                {**params, "id": job_id, "worker": self.name},
            )
            if updated.rowcount != 1:
                raise LeaseLost(job_id)

    def _progress(self, job_id, percent: int) -> None:
        self._update_own(
            job_id,
            "progress = %(progress)s, locked_until = now() + make_interval(secs => %(lease)s)",
            {"progress": max(0, min(100, percent)), "lease": LEASE_SECONDS},
        )

    def _log_run(self, job: dict, outcome: str) -> None:
        with self.database.owner(job["user_id"]) as conn:
            log(
                conn,
                job["user_id"],
                "job.run",
                {"kind": job["kind"], "attempt": job["attempts"], "outcome": outcome},
                job["id"],
            )

    def run_once(self) -> bool:
        """Run one job if there is one waiting. Returns whether it did."""
        job = self.claim()
        if job is None:
            return False
        try:
            self._run(job)
        except LeaseLost:
            logger.warning("job %s was taken over by another worker", job["id"])
        return True

    def _run(self, job: dict) -> None:
        context = JobContext(
            services=self.services,
            database=self.database,
            job_id=job["id"],
            user_id=job["user_id"],
            payload=job["payload"],
            progress=lambda percent: self._progress(job["id"], percent),
        )
        try:
            result = self.handlers[job["kind"]](context)
        except LeaseLost:
            raise
        except Exception as error:
            logger.exception("job %s (%s) failed", job["id"], job["kind"])
            retry = job["kind"] in self.handlers and job["attempts"] < job["max_attempts"]
            # Only the error type is stored: messages can quote personal data.
            self._update_own(
                job["id"],
                "status = %(status)s, error = %(error)s, locked_by = null, locked_until = null, "
                "run_after = now() + make_interval(secs => %(delay)s)",
                {
                    "status": "queued" if retry else "failed",
                    "error": type(error).__name__,
                    "delay": RETRY_DELAY_SECONDS * job["attempts"],
                },
            )
            self._log_run(job, "retrying" if retry else "failed")
            return

        self._update_own(
            job["id"],
            "status = 'succeeded', progress = 100, result = %(result)s, error = null, "
            "locked_by = null, locked_until = null",
            {"result": None if result is None else Jsonb(result)},
        )
        if job["kind"] in SINGLE_RESULT:
            with self.database.worker() as conn:
                conn.execute(
                    "update app.job set result = null "
                    "where user_id = %s and kind = %s and id <> %s and result is not null",
                    [job["user_id"], job["kind"], job["id"]],
                )
        self._log_run(job, "succeeded")

    def run_forever(self, stop: threading.Event, idle_seconds: float = 2.0) -> None:
        logger.info("worker %s started", self.name)
        next_reminders = next_purge = 0.0
        while not stop.is_set():
            if monotonic() >= next_reminders:
                next_reminders = monotonic() + REMINDER_SECONDS
                try:
                    reminders.send_due(self.database, self.services.settings)
                except Exception:
                    logger.exception("reminder loop error")
            if monotonic() >= next_purge:
                next_purge = monotonic() + PURGE_SECONDS
                try:
                    bin_.purge_all_expired(self.database, self.services.storage)
                except Exception:
                    logger.exception("bin purge error")
            try:
                busy = self.run_once()
            except Exception:
                logger.exception("worker loop error")
                busy = False
            if not busy:
                stop.wait(idle_seconds)
        logger.info("worker %s stopped", self.name)
