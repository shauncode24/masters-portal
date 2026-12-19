"""What the model may call. Reads go through views.py; the only "write" is a suggestion card."""

import json
from dataclasses import dataclass, field
from typing import get_args

from ..schemas_planner import Category, Priority
from . import dates, views

# How the app is used, for "where do I ...?" questions.
HELP = {
    "profile": "My Profile has tabs for personal details, 10th, 12th, B.Tech semesters, syllabus, tests, APS "
    "(Germany), SOP, LOR, experience, projects and preferences. Each tab has its upload at the top.",
    "tests": "IELTS, TOEFL, GRE and dMAT reports are uploaded on My Profile > Tests.",
    "programmes": "Universities > Add programme. A programme page has tabs Overview, Admission, Application, "
    "Money, Fit and Tasks & decision; German ones also have Credit match.",
    "applications": "The checklist, files and recommenders are on a programme's Application tab. The stage is "
    "chosen at the top of the programme page.",
    "calendar": "Calendar holds tasks and deadlines, with month, week and agenda views.",
    "finance": "Finance has the overview, expenses, budgets, programme costs and exchange rates.",
    "visa": "Visa and relocation is in the sidebar, or the account menu on a phone.",
    "settings": "Settings has your account, preferences, appearance, data export, the bin and security.",
    "country": "The US / Germany switch at the top decides which country every screen shows.",
    "files": "Uploaded files wait in the Review queue until you confirm what was read.",
}


def _tool(name: str, description: str, properties: dict | None = None, required: list[str] | None = None) -> dict:
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {
            "type": "object", "properties": properties or {}, "required": required or [],
            "additionalProperties": False,
        },
    }}


_REF = {"ref": {"type": "string", "description": "Programme ref such as P1"}}

DEFINITIONS = [
    _tool("get_upcoming", "Deadlines, tasks and dates coming up, and overdue tasks.",
          {"days": {"type": "integer", "description": "How far ahead, default 60"}}),
    _tool("get_programme", "Requirements, checklist, dates and tasks of one programme.", _REF, ["ref"]),
    _tool("get_money", "Planned and paid costs and the budget."),
    _tool("get_visa", "Visa and relocation steps."),
    _tool("get_profile", "Marks, CGPA, test scores."),
    _tool("get_credit_match", "German credit match of one programme.", _REF, ["ref"]),
    _tool("get_help", "Where things are in the app."),
    _tool("propose_task", "Show the user a task to add. Nothing is saved until they press Add.", {
        "title": {"type": "string"},
        "date_words": {"type": "string", "description": "The user's own words for the date, copied exactly, e.g. 'next Friday'. Empty if they gave none."},
        "priority": {"type": "string", "enum": list(get_args(Priority))},
        "category": {"type": "string", "enum": list(get_args(Category))},
        "ref": {"type": "string", "description": "Programme ref it belongs to, if any"},
    }, ["title"]),
]


@dataclass
class Turn:
    """One question: what the user typed, and the suggestions made while answering it."""

    scope: views.Scope
    question: str
    suggestions: list[dict] = field(default_factory=list)


def _propose_task(turn: Turn, args: dict) -> dict:
    title = " ".join(str(args.get("title") or "").split())[:200]
    if not title or len(turn.suggestions) >= 3:
        return {"error": "No card was made."}
    words = " ".join(str(args.get("date_words") or "").split())
    # Only words the user really typed are turned into a date, so the model cannot choose one.
    said = words and words.lower() in " ".join(turn.question.split()).lower()
    found = turn.scope.programme(args.get("ref") or "") if args.get("ref") else None
    priority, category = args.get("priority"), args.get("category")
    turn.suggestions.append({
        "title": title,
        "due_date": dates.parse(words, turn.scope.today) if said else None,
        "priority": priority if priority in get_args(Priority) else "normal",
        "category": category if category in get_args(Category) else "other",
        "programme_id": found.id if found else None,
    })
    due = turn.suggestions[-1]["due_date"]
    return {"card_shown": True, "date": due.isoformat() if due else "left for the user to pick"}


def run(turn: Turn, name: str, arguments: str) -> dict:
    try:
        args = json.loads(arguments or "{}")
        if not isinstance(args, dict):
            raise ValueError
    except ValueError:
        return {"error": "The arguments were not valid."}
    s = turn.scope
    if name == "get_upcoming":
        days = args.get("days")
        return views.upcoming(s, days if isinstance(days, int) else 60)
    if name in ("get_programme", "get_credit_match"):
        found = s.programme(args.get("ref") or "")
        if not found:
            return {"error": "No programme has that ref.", "programmes": views.programme_list(s)}
        return views.programme(s, found) if name == "get_programme" else views.credit_match(s, found)
    if name == "get_money":
        return views.money(s)
    if name == "get_visa":
        return views.visa_steps(s)
    if name == "get_profile":
        return views.academics(s)
    if name == "get_help":
        return HELP
    if name == "propose_task":
        return _propose_task(turn, args)
    return {"error": "There is no such function."}
