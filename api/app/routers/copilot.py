"""The AI Copilot: chats, instant answers, the weekly summary and suggestion cards."""

import json
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from ..agents import chat, instant, requirements, store
from ..db import Conn
from ..deps import User, UserDb
from ..errors import api_error
from ..schemas_copilot import (
    Conversation, ConversationDetail, CopilotStatus, InstantIn, PasteIn, Proposal, ProposalEdit, SendIn,
    SentToAi, SettingsIn, SummaryIn, Switches,
)
from ..schemas_planner import ProgrammeIn, RequirementIn, TaskIn
from ..services import account, tasks, universities
from ..services.activity import log

router = APIRouter(prefix="/copilot", tags=["copilot"])

_STREAM = {200: {"content": {"text/event-stream": {}}}}


def _env(request: Request, user: User) -> chat.Env:
    state = request.app.state
    return chat.Env(state.database, state.settings, state.cipher, state.groq, user)


def _status(request: Request, db: Conn, user_id: UUID) -> CopilotStatus:
    limit = request.app.state.settings.ai_daily_limit
    return CopilotStatus(
        allowed=store.allowed(db, user_id), consented=store.consented(db, user_id),
        configured=request.app.state.groq.configured, switches=store.switches(db, user_id),
        remaining=max(0, limit - store.used_today(db, user_id)), daily_limit=limit,
    )


@router.get("/status")
def copilot_status(request: Request, user: User, db: UserDb) -> CopilotStatus:
    return _status(request, db, user.id)


@router.put("/settings")
def copilot_settings(data: SettingsIn, request: Request, user: User, db: UserDb) -> CopilotStatus:
    if data.enabled is True and not store.allowed(db, user.id):
        raise api_error(403, "ai_not_allowed", "The AI is not switched on for this account.")
    current = store.switches(db, user.id)
    changed = {k: v for k, v in data.model_dump().items() if k != "enabled" and v is not None}
    if changed:
        store.save_switches(db, user.id, Switches(**{**current.model_dump(), **changed}))
    if data.enabled is not None:
        store.set_consent(db, user.id, data.enabled)
    return _status(request, db, user.id)


@router.get("/conversations")
def list_conversations(user: User, db: UserDb) -> list[Conversation]:
    return store.list_conversations(db, user.id, account.active_country(db, user.id))


@router.get("/conversations/{conversation_id}")
def read_conversation(conversation_id: UUID, user: User, db: UserDb) -> ConversationDetail:
    return store.conversation(db, user.id, conversation_id, account.active_country(db, user.id))


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(conversation_id: UUID, user: User, db: UserDb) -> None:
    store.delete_conversations(db, user.id, conversation_id)


@router.delete("/conversations", status_code=204)
def delete_all_conversations(user: User, db: UserDb) -> None:
    store.delete_conversations(db, user.id)


@router.get("/messages/{message_id}/sent")
def what_the_ai_saw(message_id: UUID, user: User, db: UserDb) -> SentToAi:
    row = db.execute(
        "select sent from app.ai_message where id = %s and user_id = %s", [message_id, user.id]
    ).fetchone()
    if not row or row["sent"] is None:
        raise api_error(404, "nothing_sent", "Nothing was sent to the AI for this.")
    return SentToAi(messages=row["sent"])


@router.post("/instant", status_code=201)
def instant_answer(data: InstantIn, request: Request, user: User, db: UserDb) -> ConversationDetail:
    country = account.active_country(db, user.id)
    title = instant.TITLES[data.kind]
    chat_id = store.open_conversation(db, user.id, data.conversation_id, country, title)
    refs: dict = {}
    # Nothing leaves the server, so every switch counts as on.
    every = {"academics": True, "money": True, "notes": True}
    scope = chat.scope(_env(request, user), db, data.timezone, refs, set(), every)
    text = instant.answer(scope, data.kind)
    store.add_message(db, user.id, chat_id, "user", title, kind="instant")
    store.add_message(
        db, user.id, chat_id, "assistant", text, kind="instant", sources=chat.sources(text, refs)
    )
    return store.conversation(db, user.id, chat_id, country)


def _events(env: chat.Env, plan: chat.Plan) -> StreamingResponse:
    def lines():
        for event in chat.run(env, plan):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        lines(), media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.post("/messages", response_class=StreamingResponse, responses=_STREAM)
def send_message(data: SendIn, request: Request, user: User) -> StreamingResponse:
    env = _env(request, user)
    # Committed before the answer starts, so no connection is held while waiting.
    with env.transaction() as conn:
        plan = chat.prepare(env, conn, data.conversation_id, data.text or "", data.page, data.timezone)
    return _events(env, plan)


@router.post("/summary", response_class=StreamingResponse, responses=_STREAM)
def weekly_summary(data: SummaryIn, request: Request, user: User) -> StreamingResponse:
    env = _env(request, user)
    with env.transaction() as conn:
        plan = chat.prepare_summary(env, conn, data.conversation_id, data.timezone)
    return _events(env, plan)


# Pasted requirements ---------------------------------------------------------------------


@router.get("/programmes/{programme_id}/suggestions")
def open_suggestions(programme_id: UUID, user: User, db: UserDb) -> list[Proposal]:
    return requirements.open_for(db, user.id, programme_id)


@router.post("/programmes/{programme_id}/suggestions", status_code=201)
def read_pasted(programme_id: UUID, data: PasteIn, request: Request, user: User) -> list[Proposal]:
    return requirements.read(_env(request, user), programme_id, data.text or "", data.source_url)


# Cards ------------------------------------------------------------------------------------


def _claim(db: Conn, user_id: UUID, proposal_id: UUID, status: str) -> dict:
    """Take an open card, once. A failure later rolls this back with everything else."""
    row = db.execute(
        "update app.ai_proposal set status = %s where id = %s and user_id = %s and status = 'open' returning *",
        [status, proposal_id, user_id],
    ).fetchone()
    if not row:
        raise api_error(409, "card_closed", "That card was already added or dismissed.")
    return row


@router.post("/proposals/{proposal_id}/dismiss")
def dismiss_proposal(proposal_id: UUID, user: User, db: UserDb) -> Proposal:
    return store.proposal(_claim(db, user.id, proposal_id, "dismissed"))


@router.post("/proposals/{proposal_id}/add")
def add_proposal(proposal_id: UUID, data: ProposalEdit, user: User, db: UserDb) -> Proposal:
    row = _claim(db, user.id, proposal_id, "added")
    card = store.proposal(row)
    country = account.active_country(db, user.id)
    sent = data.model_fields_set
    if card.kind == "task":
        draft = card.task
        programme_id = data.programme_id if "programme_id" in sent else draft.programme_id
        application_id = None
        if programme_id:
            found = db.execute(
                "select a.id, u.country from app.application a join app.programme p on p.id = a.programme_id "
                "join app.university u on u.id = p.university_id where p.id = %s and p.user_id = %s",
                [programme_id, user.id],
            ).fetchone()
            if not found:
                raise api_error(404, "programme_not_found", "That programme no longer exists.")
            if found["country"] != country:
                raise api_error(409, "wrong_country", "This belongs to the other country.", country=found["country"])
            application_id = found["id"]
        task = tasks.create_task(db, user.id, TaskIn(
            title=data.title or draft.title, due_date=data.due_date or draft.due_date,
            priority=data.priority or draft.priority, category=data.category or draft.category,
            timezone=data.timezone, application_id=application_id,
        ))
        log(db, user.id, "copilot.added", {"message": f"Added the task “{task.title}” from the Copilot."})
    elif card.kind == "programme":
        draft = card.programme

        def pick(key: str):
            # What the user left on the card, which may be emptied; else what was suggested.
            return getattr(data, key) if key in sent else getattr(draft, key)

        currency = "EUR" if draft.country == "de" else "USD"
        tuition, fee = pick("tuition_amount"), pick("fee_amount")
        programme_id = universities.create_programme(db, user.id, ProgrammeIn(
            university_name=pick("university_name"), country=draft.country, city=pick("city"), name=pick("name"),
            degree=pick("degree"), intake_term=pick("intake_term"), intake_year=pick("intake_year"),
            deadline=pick("deadline"), official_url=pick("official_url"),
            tuition_amount=tuition, tuition_currency=currency if tuition is not None else None,
            tuition_period=pick("tuition_period") if tuition is not None else None,
            fee_amount=fee, fee_currency=currency if fee is not None else None,
        ))
        # The closed card links to what it made.
        row = db.execute(
            "update app.ai_proposal set programme_id = %s where id = %s and user_id = %s returning *",
            [programme_id, proposal_id, user.id],
        ).fetchone()
        log(db, user.id, "programme.created", {"programme": str(programme_id)})
    else:
        draft = card.requirement
        found = db.execute(
            "select u.country from app.programme p join app.university u on u.id = p.university_id "
            "where p.id = %s and p.user_id = %s", [row["programme_id"], user.id],
        ).fetchone()
        if not found or found["country"] != country:
            raise api_error(409, "wrong_country", "This belongs to the other country.")
        kind = data.kind or draft.kind
        universities.add_requirement(db, user.id, row["programme_id"], RequirementIn(
            kind=kind, label=data.label or draft.label,
            min_value=data.min_value if "min_value" in sent else draft.min_value,
            test_name=(data.test_name if "test_name" in sent else draft.test_name) if kind == "test" else None,
            source_url=draft.source_url, source_kind="ai", evidence=draft.quote,
            # Not checked by anyone yet, so it can never read as met on its own.
            verified_on=None,
        ))
        log(db, user.id, "copilot.added", {
            "message": "Added a requirement suggested from pasted text.", "programme_id": str(row["programme_id"]),
        })
    return store.proposal(row)
