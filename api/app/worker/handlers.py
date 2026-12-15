"""One function per job kind. Each runs under the identity of the job's owner."""

from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

from ..db import Database
from ..services.export import build_export


@dataclass(frozen=True)
class JobContext:
    database: Database
    job_id: UUID
    user_id: UUID
    payload: dict
    progress: Callable[[int], None]


Handler = Callable[[JobContext], dict | None]


def export(context: JobContext) -> dict:
    return build_export(context.database, context.user_id, context.progress)


HANDLERS: dict[str, Handler] = {"export": export}

# Kinds whose new result replaces the stored result of earlier jobs.
SINGLE_RESULT = {"export"}
