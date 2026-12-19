"""Consent, switches, the daily limit, chats and suggestions."""

from datetime import date
from uuid import UUID

from psycopg.types.json import Jsonb

from ..config import AI_CONSENT_VERSION
from ..db import Conn
from ..errors import api_error
from ..schemas_copilot import (
    Conversation, ConversationDetail, Message, ProgrammeProposal, Proposal, RequirementProposal, Switches,
    TaskProposal,
)
from ..services.activity import log

DAY = 86400
BUCKET = "ai"


def allowed(conn: Conn, user_id: UUID) -> bool:
    """Administrators, and accounts an administrator has switched on."""
    row = conn.execute("select role, ai_enabled from app.role where user_id = %s", [user_id]).fetchone()
    return bool(row and (row["role"] == "admin" or row["ai_enabled"]))


def consented(conn: Conn, user_id: UUID) -> bool:
    return bool(conn.execute(
        "select 1 from app.consent where user_id = %s and kind = 'ai_processing' and version = %s "
        "and withdrawn_at is null", [user_id, AI_CONSENT_VERSION],
    ).fetchone())


def set_consent(conn: Conn, user_id: UUID, on: bool) -> None:
    if on:
        conn.execute(
            "insert into app.consent (user_id, kind, version) values (%s, 'ai_processing', %s) "
            "on conflict (user_id, kind, version) do update set withdrawn_at = null, granted_at = now()",
            [user_id, AI_CONSENT_VERSION],
        )
        log(conn, user_id, "consent.granted", {"kind": "ai_processing", "version": AI_CONSENT_VERSION})
    else:
        conn.execute(
            "update app.consent set withdrawn_at = now() where user_id = %s and kind = 'ai_processing' "
            "and withdrawn_at is null", [user_id],
        )
        log(conn, user_id, "consent.withdrawn", {"kind": "ai_processing"})


def switches(conn: Conn, user_id: UUID) -> Switches:
    row = conn.execute("select preferences->'ai' as ai from app.user_profile where user_id = %s", [user_id]).fetchone()
    return Switches(**((row and row["ai"]) or {}))


def save_switches(conn: Conn, user_id: UUID, value: Switches) -> None:
    conn.execute(
        "update app.user_profile set preferences = preferences || jsonb_build_object('ai', %s::jsonb) "
        "where user_id = %s", [Jsonb(value.model_dump()), user_id],
    )


def used_today(conn: Conn, user_id: UUID) -> int:
    row = conn.execute(
        "select used from app.usage_counter where user_id = %s and bucket = %s "
        "and window_start = to_timestamp(floor(extract(epoch from now()) / %s) * %s)",
        [user_id, BUCKET, DAY, DAY],
    ).fetchone()
    return row["used"] if row else 0


def charge(conn: Conn, limit: int) -> bool:
    """Count one request to the AI; false once the day's allowance is used."""
    return conn.execute("select app.hit_rate_limit(%s, %s, %s) as ok", [BUCKET, limit, DAY]).fetchone()["ok"]


# Chats ------------------------------------------------------------------------------------


def _missing():
    return api_error(404, "chat_not_found", "That chat no longer exists.")


def list_conversations(conn: Conn, user_id: UUID, country: str) -> list[Conversation]:
    rows = conn.execute(
        "select id, title, updated_at from app.ai_conversation where user_id = %s and country = %s "
        "order by updated_at desc limit 100", [user_id, country],
    ).fetchall()
    return [Conversation(**r) for r in rows]


def open_conversation(conn: Conn, user_id: UUID, conversation_id: UUID | None, country: str, title: str) -> UUID:
    """The chat to write into: the one given, or a new one named after its first question."""
    if conversation_id:
        row = conn.execute(
            "update app.ai_conversation set updated_at = now() where id = %s and user_id = %s "
            "and country = %s returning id", [conversation_id, user_id, country],
        ).fetchone()
        if not row:
            raise _missing()
        return row["id"]
    name = " ".join(title.split())
    return conn.execute(
        "insert into app.ai_conversation (user_id, title, country) values (%s, %s, %s) returning id",
        [user_id, (name[:60] + "…" if len(name) > 60 else name) or "New chat", country],
    ).fetchone()["id"]


def add_message(
    conn: Conn, user_id: UUID, conversation_id: UUID, role: str, content: str, *, kind: str = "chat",
    sources: list[dict] | None = None, sent: list[dict] | None = None, groups: set[str] | None = None,
) -> UUID:
    return conn.execute(
        "insert into app.ai_message (user_id, conversation_id, role, kind, content, sources, sent, data_groups) "
        "values (%s, %s, %s, %s, %s, %s, %s, %s) returning id",
        [user_id, conversation_id, role, kind, content, Jsonb(sources or []),
         Jsonb(sent) if sent else None, sorted(groups or [])],
    ).fetchone()["id"]


def proposal(row: dict) -> Proposal:
    data = row["data"]
    model = {"task": TaskProposal, "requirement": RequirementProposal, "programme": ProgrammeProposal}
    extra = {row["kind"]: model[row["kind"]](**data)}
    return Proposal(id=row["id"], kind=row["kind"], status=row["status"], programme_id=row["programme_id"], **extra)


def add_proposal(
    conn: Conn, user_id: UUID, kind: str, data: dict, *, message_id: UUID | None = None,
    programme_id: UUID | None = None,
) -> Proposal:
    safe = {k: (v.isoformat() if isinstance(v, date) else str(v) if isinstance(v, UUID) else v) for k, v in data.items()}
    return proposal(conn.execute(
        "insert into app.ai_proposal (user_id, kind, message_id, programme_id, data) "
        "values (%s, %s, %s, %s, %s) returning *", [user_id, kind, message_id, programme_id, Jsonb(safe)],
    ).fetchone())


def messages(conn: Conn, user_id: UUID, conversation_id: UUID, only: UUID | None = None) -> list[Message]:
    rows = conn.execute(
        "select id, role, kind, content, sources, sent is not null as was_sent, created_at from app.ai_message "
        "where user_id = %s and conversation_id = %s and (%s::uuid is null or id = %s) order by created_at, id",
        [user_id, conversation_id, only, only],
    ).fetchall()
    found: dict[UUID, list[Proposal]] = {r["id"]: [] for r in rows}
    for r in conn.execute(
        "select * from app.ai_proposal where user_id = %s and message_id = any(%s) order by created_at",
        [user_id, list(found)],
    ).fetchall():
        found[r["message_id"]].append(proposal(r))
    return [Message(**r, proposals=found[r["id"]]) for r in rows]


def conversation(conn: Conn, user_id: UUID, conversation_id: UUID, country: str) -> ConversationDetail:
    row = conn.execute(
        "select id, title, updated_at from app.ai_conversation where id = %s and user_id = %s and country = %s",
        [conversation_id, user_id, country],
    ).fetchone()
    if not row:
        raise _missing()
    return ConversationDetail(**row, messages=messages(conn, user_id, conversation_id))


def delete_conversations(conn: Conn, user_id: UUID, conversation_id: UUID | None = None) -> None:
    done = conn.execute(
        "delete from app.ai_conversation where user_id = %s and (%s::uuid is null or id = %s)",
        [user_id, conversation_id, conversation_id],
    )
    if conversation_id and not done.rowcount:
        raise _missing()
