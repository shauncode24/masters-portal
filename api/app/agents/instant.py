"""Answers built straight from the database: no AI, no quota, nothing leaves the server."""

from datetime import date, timedelta

from ..services import universities
from . import views

TITLES = {"due": "Due this month", "missing": "Missing for my applications",
          "budget": "Spend against budget", "visa": "Visa steps left", "week": "Summarise my week"}


def _day(value: str) -> str:
    d = date.fromisoformat(value)
    return f"{d.day} {d:%b %Y}"


def _when(days: int) -> str:
    return "today" if days == 0 else "tomorrow" if days == 1 else f"in {days} days"


def _cite(ref: str | None) -> str:
    return f" [{ref}]" if ref else ""


def _due(s: views.Scope) -> str:
    found = views.upcoming(s, 31)
    lines = []
    if found["overdue_tasks"]:
        lines.append("**Overdue**")
        lines += [f"- {t['title']}, was due {_day(t['due'])}{_cite(t['ref'])}" for t in found["overdue_tasks"]]
    if found["items"]:
        lines.append("**Next 31 days**")
        lines += [
            f"- {_day(i['date'])} ({_when(i['days_left'])}): {i['title']}{_cite(i.get('ref'))}"
            for i in found["items"][:20]
        ]
    return "\n".join(lines) or "Nothing is due in the next 31 days and nothing is overdue."


def open_items(s: views.Scope) -> list[dict]:
    """What each unsent application still lacks."""
    out = []
    for p in s.programmes():
        if p.status in universities.SETTLED:
            continue
        d = universities.get_detail(s.conn, s.user_id, p.id, s.facts, s.today, s.prefs)
        missing = [f"{i.label} ({i.status.replace('_', ' ')})" for i in d.documents
                   if i.required and i.status not in ("final", "submitted")]
        letters = d.recommenders_total - d.recommenders_done
        if letters:
            missing.append(f"{letters} recommendation letter{'s' if letters != 1 else ''}")
        missing += [line.label for line in d.fit.need if not line.key.startswith("adm:doc:")]
        out.append({
            "ref": s.alias_of(p.id), "programme": f"{p.university.name} · {p.name}",
            "missing": list(dict.fromkeys(missing))[:10], "checklist_empty": not d.documents,
        })
    return out


def _missing(s: views.Scope) -> str:
    rows = open_items(s)
    if not rows:
        return "There are no applications waiting to be sent."
    lines = []
    for r in rows:
        lines.append(f"**{r['programme']}**{_cite(r['ref'])}")
        if r["missing"]:
            lines += [f"- {m}" for m in r["missing"]]
        else:
            lines.append("- The checklist is empty." if r["checklist_empty"] else "- Nothing is missing.")
    return "\n".join(lines)


def _budget(s: views.Scope) -> str:
    m = views.money(s)
    c = m["currency"]

    def amount(value: str) -> str:
        return f"{c} {float(value):,.0f}"

    covers = m["covers"]
    if covers.startswith("costs up to "):
        covers = f"costs up to {_day(covers.removeprefix('costs up to '))}"
    lines = [
        f"Planned in total ({covers}): **{amount(m['planned_total'])}**, of which paid {amount(m['paid'])}. [F1]"
    ]
    if "budget" not in m:
        lines.append("No budget is set. Add one under Profile > Preferences or in Finance.")
    elif float(m["budget_left"]) >= 0:
        lines.append(f"Budget {amount(m['budget'])}: **{amount(m['budget_left'])} left**.")
    else:
        lines.append(f"Budget {amount(m['budget'])}: **over by {amount(m['budget_left'].lstrip('-'))}**.")
    if m.get("by_stage"):
        lines.append("**By stage**")
        lines += [f"- {r['stage'].replace('_', ' ').capitalize()}: {amount(r['planned'])}" for r in m["by_stage"]]
    if m.get("amounts_not_entered"):
        lines.append("**Not counted yet, no amount entered**")
        lines += [f"- {t}" for t in m["amounts_not_entered"]]
    return "\n".join(lines)


def _visa(s: views.Scope) -> str:
    left = [i for i in views.visa_steps(s)["steps"] if i["status"] not in ("done", "not_needed")]
    if not left:
        return "No visa steps are left. [V1]"
    lines = [f"**{len(left)} step{'s' if len(left) != 1 else ''} left** [V1]"]
    lines += [f"- {i['title']}" + (f", around {_day(i['due'])}" if i.get("due") else "") for i in left]
    return "\n".join(lines)


def answer(s: views.Scope, kind: str) -> str:
    return {"due": _due, "missing": _missing, "budget": _budget, "visa": _visa}[kind](s)


# The weekly summary ------------------------------------------------------------------------


def week_facts(s: views.Scope) -> dict:
    """Every figure in a weekly summary, worked out here. Money only with its switch on."""
    s.programmes()
    since = s.today - timedelta(days=7)
    country = s.facts.country
    done = [
        r["title"] for r in s.conn.execute(
            "select t.title from app.task t left join app.application a on a.id = t.application_id "
            "left join app.programme p on p.id = a.programme_id left join app.university u on u.id = p.university_id "
            "where t.user_id = %s and t.done and t.updated_at >= %s and (u.country is null or u.country = %s) "
            "order by t.updated_at desc limit 15", [s.user_id, since, country],
        ).fetchall()
    ]
    coming = views.upcoming(s, 14)
    out = {
        "from": since.isoformat(), "to": s.today.isoformat(), "done_in_last_7_days": done,
        "due_in_next_14_days": coming["items"][:15], "overdue": coming["overdue_tasks"],
        "still_open_per_application": [
            {"ref": r["ref"], "programme": r["programme"], "count": len(r["missing"]), "first": r["missing"][:3]}
            for r in open_items(s) if r["missing"]
        ],
    }
    if s.allowed("money"):
        out["paid_in_last_7_days"] = [
            f"{r['title']}: {r['amount']} {r['currency']}" for r in s.conn.execute(
                "select title, amount, currency from app.expense where user_id = %s and status = 'paid' "
                "and expense_date between %s and %s and amount is not null and (country is null or country = %s) "
                "order by expense_date", [s.user_id, since, s.today, country],
            ).fetchall()
        ]
    return out


def week_text(facts: dict) -> str:
    """The same facts as a plain list, for when the AI is not used."""
    lines = ["**Done in the last 7 days**"]
    lines += [f"- {t}" for t in facts["done_in_last_7_days"]] or ["- No tasks were ticked off."]
    if facts["overdue"]:
        lines.append("**Overdue**")
        lines += [f"- {t['title']}, was due {_day(t['due'])}{_cite(t['ref'])}" for t in facts["overdue"]]
    lines.append("**Next 14 days**")
    lines += [
        f"- {_day(i['date'])}: {i['title']}{_cite(i.get('ref'))}" for i in facts["due_in_next_14_days"]
    ] or ["- Nothing is due."]
    if facts["still_open_per_application"]:
        lines.append("**Still open**")
        lines += [
            f"- {r['programme']}: {r['count']} item{'s' if r['count'] != 1 else ''}{_cite(r['ref'])}"
            for r in facts["still_open_per_application"]
        ]
    if facts.get("paid_in_last_7_days"):
        lines.append("**Paid**")
        lines += [f"- {p}" for p in facts["paid_in_last_7_days"]]
    return "\n".join(lines)
