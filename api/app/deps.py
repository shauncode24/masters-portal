import logging
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .auth import Claims, InvalidToken
from .db import Conn, Database
from .errors import api_error

bearer = HTTPBearer(auto_error=False)

RATE_WINDOW_SECONDS = 60


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    email: str
    claims: Claims


def current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> CurrentUser:
    """Verify the token, then check the session, rate limit and second factor."""
    unauthorised = api_error(401, "unauthorised", "Sign in again.", {"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorised
    try:
        claims = request.app.state.verifier.verify(credentials.credentials)
    except InvalidToken:
        raise unauthorised from None

    database: Database = request.app.state.database
    limit = request.app.state.settings.rate_limit_per_minute
    # A separate transaction, so the hit is counted even if the request later fails.
    with database.user(claims) as conn:
        state = conn.execute("select * from app.session_state()").fetchone()
        if not state["active"]:
            raise unauthorised
        allowed = conn.execute(
            "select app.hit_rate_limit('api', %s, %s) as allowed", [limit, RATE_WINDOW_SECONDS]
        ).fetchone()["allowed"]
    if not allowed:
        raise api_error(
            429,
            "rate_limited",
            "Too many requests. Wait a minute and try again.",
            {"Retry-After": str(RATE_WINDOW_SECONDS)},
        )
    if state["mfa_pending"]:
        raise api_error(403, "mfa_required", "Enter your two-factor code to continue.")

    return CurrentUser(id=UUID(claims["sub"]), email=claims.get("email", ""), claims=claims)


User = Annotated[CurrentUser, Depends(current_user)]


def user_connection(request: Request, user: User) -> Iterator[Conn]:
    # What to undo outside the database if the transaction does not commit.
    request.state.on_failure = []
    try:
        with request.app.state.database.user(user.claims) as conn:
            yield conn
            # A change anywhere can settle something elsewhere (a file ticks a checklist item).
            if request.method not in ("GET", "HEAD", "OPTIONS"):
                from .services import context

                context.sync_after_write(request, conn, user.id, user.email)
    except Exception:
        for undo in request.state.on_failure:
            try:
                undo()
            except Exception:
                logging.getLogger(__name__).exception("could not undo after a failed request")
        raise


# "function" scope commits before the response is sent, so a failed commit is reported
# and the next request sees the change.
UserDb = Annotated[Conn, Depends(user_connection, scope="function")]
