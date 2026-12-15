"""Database access. Every query runs under a restricted role so Row Level Security applies."""

import json
from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

Conn = Connection


class Database:
    def __init__(self, url: str, max_size: int = 10):
        self.pool = ConnectionPool(
            url,
            min_size=1,
            max_size=max_size,
            timeout=15,
            # Prepared statements break under a transaction-mode pooler.
            kwargs={"prepare_threshold": None, "row_factory": dict_row, "autocommit": True},
            open=False,
        )

    def open(self) -> None:
        self.pool.open()

    def close(self) -> None:
        self.pool.close()

    @contextmanager
    def user(self, claims: dict) -> Iterator[Conn]:
        """A transaction acting as one signed-in user."""
        with self.pool.connection() as conn, conn.transaction():
            conn.execute("set local role authenticated")
            conn.execute(
                "select set_config('request.jwt.claims', %s, true)", [json.dumps(claims)]
            )
            yield conn

    @contextmanager
    def owner(self, user_id: UUID | str) -> Iterator[Conn]:
        """A transaction acting as a job's owner, for the worker."""
        with self.user({"sub": str(user_id), "role": "authenticated"}) as conn:
            yield conn

    @contextmanager
    def worker(self) -> Iterator[Conn]:
        """A transaction that can see the job queue, and nothing else."""
        with self.pool.connection() as conn, conn.transaction():
            conn.execute("set local role portal_worker")
            yield conn

    def ping(self) -> None:
        with self.pool.connection(timeout=5) as conn:
            conn.execute("select 1")
