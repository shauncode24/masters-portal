"""Search across what the owner entered, for the country the toggle is on."""

from uuid import UUID

from .. import countries
from ..db import Conn
from ..schemas_planner import SearchGroup, SearchHit

LIMIT = 8


def _like(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def _snippet(body: str, text: str) -> str:
    at = body.lower().find(text.lower())
    if at < 0:
        return body[:100]
    start = max(0, at - 40)
    return ("…" if start else "") + body[start : at + 90].replace("\n", " ") + "…"


def search(conn: Conn, user_id: UUID, text: str, country: str) -> list[SearchGroup]:
    text = text.strip()
    if len(text) < 2:
        return []
    like = _like(text)
    q = lambda sql, extra=(): conn.execute(sql, [user_id, country, *extra]).fetchall()  # noqa: E731
    groups: list[SearchGroup] = []

    def group(title: str, hits: list[SearchHit]) -> None:
        if hits:
            groups.append(SearchGroup(title=title, hits=hits[:LIMIT]))

    base = ("from app.programme p join app.university u on u.id = p.university_id "
            "join app.application a on a.programme_id = p.id where p.user_id = %s and u.country = %s")
    group("Universities and programmes", [
        SearchHit(key=str(r["id"]), text=f"{r['name']} · {r['university']}", detail=r["discipline"], to=f"/universities/{r['id']}")
        for r in q(
            "select p.id, p.name, u.name as university, p.discipline " + base +
            " and (p.name ilike %s or u.name ilike %s or p.discipline ilike %s or p.specialization ilike %s "
            "or p.department ilike %s or p.notes ilike %s or u.city ilike %s) order by p.name limit 20",
            [like] * 7)
    ])
    group("Requirements and rules", [
        SearchHit(key=str(r["id"]), text=r["label"], detail=f"{r['university']} · {r['programme']}", to=f"/universities/{r['programme_id']}?tab=admission&sub=yours")
        for r in q(
            "select r.id, r.label, r.programme_id, p.name as programme, u.name as university "
            "from app.programme_requirement r join app.programme p on p.id = r.programme_id "
            "join app.university u on u.id = p.university_id where r.user_id = %s and u.country = %s "
            "and (r.label ilike %s or r.evidence ilike %s or r.test_name ilike %s) limit 20", [like] * 3)
    ])
    group("Application", [
        SearchHit(key=f"{kind}:{r['id']}", text=r["text"], detail=f"{kind_label} · {r['university']} · {r['programme']}",
                  to=f"/universities/{r['programme_id']}?tab={tab}")
        for kind, kind_label, tab, sql in (
            ("doc", "Checklist", "apply",
             "select d.id, d.label as text, p.id as programme_id, p.name as programme, u.name as university "
             "from app.application_document d join app.application a on a.id = d.application_id "
             "join app.programme p on p.id = a.programme_id join app.university u on u.id = p.university_id "
             "where d.user_id = %s and u.country = %s and (d.label ilike %s or d.note ilike %s) limit 10"),
            ("lor", "Recommender", "apply&sub=letters",
             "select r.id, f.name as text, p.id as programme_id, p.name as programme, u.name as university "
             "from app.recommender r join app.referee f on f.id = r.referee_id "
             "join app.application a on a.id = r.application_id join app.programme p on p.id = a.programme_id "
             "join app.university u on u.id = p.university_id where r.user_id = %s and u.country = %s "
             "and (f.name ilike %s or f.email ilike %s or r.note ilike %s) limit 10"),
            ("fund", "Funding", "money",
             "select f.id, f.name as text, p.id as programme_id, p.name as programme, u.name as university "
             "from app.funding f join app.programme p on p.id = f.programme_id join app.university u on u.id = p.university_id "
             "where f.user_id = %s and u.country = %s and (f.name ilike %s or f.eligibility ilike %s or f.note ilike %s) limit 10"),
            ("fit", "Fit", "fit",
             "select i.id, i.name as text, p.id as programme_id, p.name as programme, u.name as university "
             "from app.fit_item i join app.programme p on p.id = i.programme_id join app.university u on u.id = p.university_id "
             "where i.user_id = %s and u.country = %s and (i.name ilike %s or i.detail ilike %s) limit 10"),
            ("offer", "Decision", "decision",
             "select o.id, coalesce(o.scholarship, o.conditions, o.decision) as text, p.id as programme_id, p.name as programme, "
             "u.name as university from app.offer o join app.application a on a.id = o.application_id "
             "join app.programme p on p.id = a.programme_id join app.university u on u.id = p.university_id "
             "where o.user_id = %s and u.country = %s and (o.conditions ilike %s or o.scholarship ilike %s) limit 10"),
            ("app", "Notes", "apply&sub=portal",
             "select a.id, coalesce(a.notes, a.reference, a.portal_name) as text, p.id as programme_id, p.name as programme, "
             "u.name as university from app.application a join app.programme p on p.id = a.programme_id "
             "join app.university u on u.id = p.university_id where a.user_id = %s and u.country = %s "
             "and (a.notes ilike %s or a.reference ilike %s or a.portal_name ilike %s) limit 10"),
        )
        for r in q(sql, [like] * (3 if kind in ("lor", "fund", "app") else 2))
    ])
    group("Tasks", [
        SearchHit(key=str(r["id"]), text=r["title"], detail=f"Due {r['due_date']:%d %b %Y}", to="/calendar")
        for r in q(
            "select t.id, t.title, t.due_date from app.task t left join app.application a on a.id = t.application_id "
            "left join app.programme p on p.id = a.programme_id left join app.university u on u.id = p.university_id "
            "where t.user_id = %s and (u.country is null or u.country = %s) and (t.title ilike %s or t.notes ilike %s) "
            "order by t.due_date limit 20", [like] * 2)
    ])
    group("Expenses", [
        SearchHit(key=str(r["id"]), text=r["title"], detail=f"{r['status']}", to="/finance/expenses")
        for r in q(
            "select id, title, status from app.expense where user_id = %s and (country is null or country = %s) "
            "and (title ilike %s or notes ilike %s) limit 20", [like] * 2)
    ])
    def mine(sql: str, count: int) -> list[dict]:
        return conn.execute(sql, [user_id, *[like] * count]).fetchall()

    profile_hits = [
        SearchHit(key=str(r["id"]), text=r["name"], detail=f"Test · {r['score']}" if r["score"] else "Test", to="/profile/tests")
        for r in mine("select id, name, score from app.test_record where user_id = %s and name ilike %s limit 20", 1)
        if countries.test_visible(r["name"], country)
    ]
    group("Profile", profile_hits)
    group("Experience and projects", [
        SearchHit(key=str(r["id"]), text=r["title"], detail=r["organisation"],
                  to="/profile/projects" if r["kind"] == "project" else "/profile/experience")
        for r in mine(
            "select id, kind, title, organisation from app.experience_project where user_id = %s "
            "and (title ilike %s or organisation ilike %s or role ilike %s or description ilike %s) limit 20", 4)
    ])
    group("Subjects and courses", [
        SearchHit(key=str(r["id"]), text=r["name"], detail=r["code"], to=f"/profile/{r['place']}")
        for r in mine(
            "select s.id, s.name, null::text as code, e.level as place from app.subject_row s "
            "join app.education_record e on e.id = s.education_id where s.user_id = %s and s.name ilike %s limit 20", 1)
        + mine(
            "select id, name, code, 'bachelor' as place from app.academic_course where user_id = %s "
            "and (name ilike %s or code ilike %s) limit 20", 2)
    ])
    group("Syllabus", [
        SearchHit(key=str(r["id"]), text=" ".join(x for x in (r["code"], r["title"]) if x) or "Section",
                  detail=_snippet(r["body"], text), to="/profile/syllabus")
        for r in conn.execute(
            "select id, code, title, body from app.syllabus_section where user_id = %s "
            "and (title ilike %s or code ilike %s or body ilike %s) limit 20", [user_id, like, like, like]).fetchall()
    ])
    group("Visa and relocation", [
        SearchHit(key=str(r["id"]), text=r["title"], detail=r["status"], to="/visa")
        for r in q("select id, title, status from app.visa_item where user_id = %s and country = %s "
                   "and (title ilike %s or notes ilike %s) limit 20", [like] * 2)
    ])
    docs = []
    for r in conn.execute(
        "select id, filename, title, slot from app.document where user_id = %s and superseded_by is null "
        "and (filename ilike %s or title ilike %s) limit 20", [user_id, like, like]).fetchall():
        if countries.slot_visible(r["slot"], country):
            docs.append(SearchHit(key=str(r["id"]), text=r["filename"], detail=r["title"], to=_section(r["slot"])))
    group("Documents", docs)
    return groups


def _section(slot: str) -> str:
    kind = slot.split(":")[0]
    mapped = {"semester": "bachelor", "test": "tests", "passport": "personal", "receipt": "uploads", "visa": "uploads",
              "experience": "experience"}.get(kind, kind)
    return "/profile/uploads" if mapped == "uploads" else f"/profile/{mapped}"
