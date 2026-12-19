"""What may be read for an answer. An allowlist: every field is picked by name.

Database rows and API models are never passed through, so a new column stays private until
someone adds it here. Passport, date of birth, contact details, recommenders, reference numbers,
files and IDs have no path into these views. Marks, money and free text are included only when
their switch is on.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta
from uuid import UUID

from .. import countries
from ..db import Conn
from ..schemas import Preferences
from ..services import credits, finance, planner, profile, tasks, universities, visa
from ..services.crypto import FieldCipher
from ..services.eligibility import Facts

GROUPS = ("academics", "money", "notes")


@dataclass
class Scope:
    """One question's worth of access: who is asking, what is switched on, and the references."""

    conn: Conn
    user_id: UUID
    email: str
    cipher: FieldCipher
    facts: Facts
    prefs: Preferences
    today: date
    switches: dict[str, bool]
    # Alias ("P1") -> {"label", "to"}. The model sees only the alias.
    refs: dict[str, dict] = field(default_factory=dict)
    # The switches that were actually drawn on.
    used: set[str] = field(default_factory=set)
    _programmes: list | None = None

    def allowed(self, group: str) -> bool:
        if self.switches.get(group):
            self.used.add(group)
            return True
        return False

    def ref(self, alias: str, label: str, to: str) -> str:
        self.refs.setdefault(alias, {"label": label, "to": to})
        return alias

    def task_ref(self, task_id: UUID, title: str) -> str:
        for alias, value in self.refs.items():
            if value.get("task") == task_id:
                return alias
        alias = f"T{sum(1 for a in self.refs if a.startswith('T')) + 1}"
        self.refs[alias] = {"label": title, "to": "/calendar", "task": task_id}
        return alias

    def programmes(self) -> list:
        """The country's programmes, in a fixed order so P1 means the same all through a chat."""
        if self._programmes is None:
            rows, _ = universities.list_programmes(self.conn, self.user_id, self.facts, self.today, self.facts.country)
            created = {
                r["id"]: r["created_at"] for r in self.conn.execute(
                    "select id, created_at from app.programme where user_id = %s", [self.user_id]
                ).fetchall()
            }
            self._programmes = sorted((p for p in rows if p.accepted), key=lambda p: (created[p.id], str(p.id)))
            for n, p in enumerate(self._programmes, 1):
                self.ref(f"P{n}", f"{p.university.name} · {p.name}", f"/universities/{p.id}")
        return self._programmes

    def alias_of(self, programme_id: UUID | None) -> str | None:
        for n, p in enumerate(self.programmes(), 1):
            if p.id == programme_id:
                return f"P{n}"
        return None

    def programme(self, alias: str):
        for n, p in enumerate(self.programmes(), 1):
            if f"P{n}" == str(alias).strip("[] ").upper():
                return p
        return None


def _text(value, limit: int = 300) -> str | None:
    if not value:
        return None
    value = " ".join(str(value).split())
    return value if len(value) <= limit else value[:limit] + "…"


def _day(value: date | None) -> str | None:
    return value.isoformat() if value else None


def _compact(row: dict) -> dict:
    return {k: v for k, v in row.items() if v not in (None, "", [], {})}


def programme_list(s: Scope) -> list[dict]:
    return [_compact({
        "ref": f"P{n}", "university": p.university.name, "programme": p.name, "stage": p.status,
        "deadline": _day(p.deadline), "days_left": p.days_left,
        "documents_final": f"{p.documents_done}/{p.documents_total}" if p.documents_total else None,
        "letters_in": f"{p.recommenders_done}/{p.recommenders_total}" if p.recommenders_total else None,
    }) for n, p in enumerate(s.programmes(), 1)]


def programme(s: Scope, p) -> dict:
    d = universities.get_detail(s.conn, s.user_id, p.id, s.facts, s.today, s.prefs)
    marks = s.allowed("academics")
    requirements = [_compact({
        "label": _text(r.label), "kind": r.kind, "asked": str(r.min_value) if r.min_value is not None else None,
        "test": r.test_name,
        # The explanation quotes your own marks, so it needs the academics switch.
        "result": r.verdict if marks else None, "why": _text(r.message) if marks else None,
    }) for r in d.requirements]
    out = {
        "ref": s.alias_of(p.id), "university": d.university.name, "programme": d.name, "degree": d.degree,
        "stage": d.status, "intake": f"{d.intake_term} {d.intake_year}" if d.intake_term and d.intake_year else None,
        "language": d.language, "route": d.route, "ready_to_submit": d.ready,
        "dates": [{
            "what": "Funding deadline" if k.key.startswith("funding:") else k.label,
            "date": _day(k.date), "days_left": k.days_left,
        } for k in d.key_dates if s.switches.get("money") or not k.key.startswith("funding:")],
        "requirements": requirements,
        "checklist": [{"item": _text(i.label, 120), "status": i.status, "required": i.required} for i in d.documents],
        "letters": {"received": d.recommenders_done, "expected": d.recommenders_total},
        "open_tasks": [{"title": _text(t.title, 120), "due": _day(t.due_date)} for t in d.tasks if not t.done],
        # These quote marks and amounts, so they need the academics switch.
        "next_actions": [_text(a.label, 160) for a in d.next_actions] if marks else None,
        "offers": [_compact({
            "decision": o.decision, "reply_by": _day(o.response_deadline), "reply": o.response,
            "conditions": _text(o.conditions) if s.allowed("notes") else None,
        }) for o in d.offers],
        "official_page": d.official_url,
    }
    if s.allowed("notes"):
        out["your_notes"] = _text(d.notes, 500)
        out["application_notes"] = _text(d.application_notes, 500)
    if d.cost and s.allowed("money"):
        out["cost_estimate"] = {
            "currency": d.cost.currency, "total": str(d.cost.total), "funding": str(d.cost.funding),
            "net": str(d.cost.net), "not_entered": d.cost.missing,
            "within_budget": d.cost.within_budget,
        }
    return _compact(out)


def upcoming(s: Scope, days: int = 60) -> dict:
    days = max(1, min(days, 365))
    s.programmes()
    items = []
    end = s.today + timedelta(days=days)
    for i in planner.calendar_items(s.conn, s.user_id, s.today, end, country=s.facts.country):
        # Passport dates are never passed on.
        if i.done or i.kind == "passport":
            continue
        funding = i.key.startswith("funding:")
        if (funding or i.kind == "expense") and not s.allowed("money"):
            continue
        title = i.title
        if i.kind == "letter":
            # The recommender's name is in the title.
            title = "Recommendation letter due" if i.key.startswith("letter:") else "Follow up on a recommendation letter"
        ref = s.alias_of(i.programme_id)
        # A task of a programme points at the programme.
        if i.task_id and not ref:
            ref = s.task_ref(i.task_id, title)
        elif i.kind == "visa":
            ref = s.ref("V1", "Visa and relocation", "/visa")
        elif i.kind == "expense" and not ref:
            ref = s.ref("F1", "Finance", "/finance")
        items.append(_compact({
            "ref": ref, "date": _day(i.date), "days_left": (i.date - s.today).days,
            "title": _text(title, 140), "about": _text(i.subtitle, 140),
        }))
    late = []
    for t in tasks.list_tasks(s.conn, s.user_id):
        if t.done or t.due_date >= s.today or (t.country and t.country != s.facts.country):
            continue
        late.append({"ref": s.alias_of(t.programme_id) or s.task_ref(t.id, t.title), "due": _day(t.due_date), "title": _text(t.title, 140)})
    return {"next_days": days, "items": items, "overdue_tasks": late}


def money(s: Scope) -> dict:
    if not s.allowed("money"):
        return {"not_shared": "The Money switch is off, so costs and budget are not shared."}
    currency = s.prefs.display_currency or s.prefs.budget_currency
    # The same period the Finance page opens on.
    f = finance.summary(s.conn, s.user_id, s.prefs, currency, "sem1", s.facts.country, s.today)
    s.ref("F1", "Finance", "/finance")
    return _compact({
        "ref": "F1", "currency": f.currency, "planned_total": str(f.total), "paid": str(f.paid),
        "covers": f"costs up to {f.horizon_end.isoformat()}" if f.horizon_end else "all planned costs",
        "committed": str(f.committed), "budget": str(f.budget) if f.budget is not None else None,
        "budget_left": str(f.budget - f.total) if f.budget is not None else None,
        "by_stage": [{"stage": r.stage, "planned": str(r.estimate), "paid": str(r.paid)} for r in f.stages if r.count],
        "by_category": [{"category": c.category, "total": str(c.total)} for c in f.categories[:8]],
        "coming_payments": [_compact({
            "title": _text(p.title, 100), "date": _day(p.date),
            "amount": f"{p.amount} {p.currency}" if p.amount is not None else None, "overdue": p.overdue or None,
        }) for p in f.upcoming],
        "amounts_not_entered": [_text(u.title, 100) for u in f.unknown[:8]],
    })


def visa_steps(s: Scope) -> dict:
    found = visa.list_items(s.conn, s.user_id, s.facts)
    s.ref("V1", "Visa and relocation", "/visa")
    return {"ref": "V1", "country": countries.NAMES[found.country], "steps": [_compact({
        "title": _text(i.title, 140), "phase": i.phase, "status": i.status, "due": _day(i.due_date),
        "official_page": i.source_url, "note": _text(i.notes, 200) if s.allowed("notes") else None,
    }) for i in found.items]}


def academics(s: Scope) -> dict:
    if not s.allowed("academics"):
        return {"not_shared": "The Academics switch is off, so marks and scores are not shared."}
    full = profile.read_profile(s.conn, s.user_id, s.cipher, s.prefs)
    s.ref("A1", "Your profile", "/profile")
    out = {
        "ref": "A1", "cgpa": f"{s.facts.cgpa:.2f}" if s.facts.cgpa is not None else None,
        "cgpa_scale_top": str(s.facts.cgpa_top) if s.facts.cgpa_top is not None else None,
        "school": [_compact({
            "level": e.level,
            "percentage": str(e.percentage.value) if e.percentage and e.percentage.value is not None else None,
        }) for e in full.educations if e.level != "bachelor"],
        "tests": [_compact({
            "name": t.name, "score": t.score, "date": _day(t.test_date), "expires": _day(t.expiry_date),
        }) for t in full.tests if countries.test_visible(t.name, s.facts.country)],
        "work_experience_months": s.facts.experience_months,
    }
    if s.allowed("notes"):
        out["experience_and_projects"] = [_compact({
            "kind": e.kind, "title": _text(e.title, 100), "description": _text(e.description, 200),
        }) for e in full.experiences[:6]]
    return _compact(out)


def credit_match(s: Scope, p) -> dict:
    if s.facts.country != "de":
        return {"not_available": "Credit matching is for German programmes only."}
    if not s.allowed("academics"):
        return {"not_shared": "The Academics switch is off, so your credits are not shared."}
    m = credits.match(s.conn, s.user_id, p.id, s.facts, s.today)
    return _compact({
        "ref": s.alias_of(p.id), "outcome": m.outcome, "message": m.message,
        "total_missing_ects": str(m.total_missing),
        "areas": [{
            "area": a.name, "needed": str(a.min_ects), "completed": str(a.completed),
            "running": str(a.in_progress), "missing": str(a.missing),
        } for a in m.areas],
        "courses_not_yet_reviewed": len(m.unreviewed) or None,
    })
