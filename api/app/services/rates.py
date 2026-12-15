"""Exchange rates: fetched from Frankfurter (European Central Bank reference rates), stored with
their date, and looked up by date. A conversion is never presented as fixed.

Only currency codes and dates leave the server; no personal data.
"""

from bisect import bisect_right
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

import httpx

from ..db import Conn

CURRENCIES = ("INR", "USD", "EUR")
# After this long the stored rates are fetched again, when someone opens finance.
REFRESH_AFTER = timedelta(hours=12)
# A rate from further away than this is not used for a dated conversion.
MAX_GAP = timedelta(days=5)


class RateUnavailable(Exception):
    pass


class Frankfurter:
    def __init__(self, base_url: str, timeout: float = 6.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def fetch(self, base: str, day: date | None = None) -> tuple[date, dict[str, Decimal]]:
        """Rates from `base` to the other currencies, on `day` or the latest working day."""
        quotes = ",".join(c for c in CURRENCIES if c != base)
        path = day.isoformat() if day else "latest"
        try:
            response = httpx.get(
                f"{self.base_url}/{path}", params={"base": base, "symbols": quotes}, timeout=self.timeout
            )
            response.raise_for_status()
            body = response.json()
            return date.fromisoformat(body["date"]), {
                code: Decimal(str(value)) for code, value in body["rates"].items()
            }
        except (httpx.HTTPError, KeyError, ValueError) as error:
            raise RateUnavailable(str(error)) from error


@dataclass(frozen=True)
class Rate:
    rate: Decimal
    date: date | None
    source: str


class RateTable:
    """All of one user's stored rates, for looking up the one that applies on a date."""

    def __init__(self, rows: list[dict]):
        self.pairs: dict[tuple[str, str], list[tuple[date, Decimal, str]]] = {}
        for row in sorted(rows, key=lambda r: r["rate_date"]):
            self.pairs.setdefault((row["base"], row["quote"]), []).append(
                (row["rate_date"], row["rate"], row["source"])
            )

    @classmethod
    def load(cls, conn: Conn, user_id: UUID) -> "RateTable":
        return cls(
            conn.execute(
                "select rate_date, base, quote, rate, source from app.exchange_rate where user_id = %s",
                [user_id],
            ).fetchall()
        )

    def _direct(self, base: str, quote: str, on: date | None) -> Rate | None:
        rows = self.pairs.get((base, quote))
        if not rows:
            return None
        if on is None:
            day, rate, source = rows[-1]
        else:
            dates = [r[0] for r in rows]
            at = bisect_right(dates, on)
            # The last rate on or before the day; otherwise the first one after it.
            day, rate, source = rows[at - 1] if at else rows[0]
            if abs(day - on) > MAX_GAP:
                return None
        return Rate(rate, day, source)

    def get(self, base: str, quote: str, on: date | None = None) -> Rate | None:
        if base == quote:
            return Rate(Decimal(1), None, "same")
        direct = self._direct(base, quote, on)
        if direct:
            return direct
        inverse = self._direct(quote, base, on)
        if inverse:
            return Rate(Decimal(1) / inverse.rate, inverse.date, inverse.source)
        return None

    def latest_date(self) -> date | None:
        days = [rows[-1][0] for rows in self.pairs.values()]
        return max(days) if days else None


def save(conn: Conn, user_id: UUID, day: date, base: str, rates: dict[str, Decimal], source: str) -> None:
    for quote, rate in rates.items():
        # A rate the user typed is not replaced by a fetched one.
        conn.execute(
            """
            insert into app.exchange_rate (user_id, rate_date, base, quote, rate, source)
            values (%s, %s, %s, %s, %s, %s)
            on conflict (user_id, rate_date, base, quote) do update
              set rate = excluded.rate, source = excluded.source, updated_at = now()
              where app.exchange_rate.source <> 'manual' or excluded.source = 'manual'
            """,
            [user_id, day, base, quote, rate, source],
        )


def refresh(conn: Conn, user_id: UUID, fx: Frankfurter) -> date:
    """Fetch the latest rates for every currency pair. Raises RateUnavailable."""
    latest = None
    for base in CURRENCIES:
        day, rates = fx.fetch(base)
        save(conn, user_id, day, base, rates, "frankfurter")
        latest = max(latest or day, day)
    return latest


def is_stale(conn: Conn, user_id: UUID) -> bool:
    row = conn.execute(
        "select max(updated_at) as at from app.exchange_rate where user_id = %s", [user_id]
    ).fetchone()
    return row["at"] is None or datetime.now(timezone.utc) - row["at"] > REFRESH_AFTER


def fetch_on(conn: Conn, user_id: UUID, fx: Frankfurter, base: str, day: date) -> None:
    """Store the rates of a past day, so a payment keeps the rate it was made at."""
    found, rates = fx.fetch(base, day)
    save(conn, user_id, found, base, rates, "frankfurter")
