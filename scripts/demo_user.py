"""Create (or reset) a demo user with a fully filled-in, made-up profile.

For looking at the app with real-looking data. Everything is invented: no real person,
document or number. It goes through the running API, so the checks, calculations and
encryption are the real ones. It refuses to run against anything but a local Supabase.

    api\\.venv\\Scripts\\python scripts\\demo_user.py

Needs `.\\run` (or Supabase and the API) to be running. Running it again wipes the demo
user and builds it afresh. Sign in with the email and password printed at the end.
"""

import io
import sys
from datetime import date, timedelta
from decimal import Decimal

import httpx
from PIL import Image, ImageDraw

from backup_common import setting

EMAIL = "demo.student@example.com"
PASSWORD = "Demo-Pass-2027!"
API = setting("VITE_API_URL", "http://127.0.0.1:8000").rstrip("/") + "/api"
SUPABASE = setting("SUPABASE_URL").rstrip("/")
PUBLISHABLE = setting("VITE_SUPABASE_PUBLISHABLE_KEY")
SECRET = setting("SUPABASE_SECRET_KEY")
POLICY_VERSION = "draft-1"

# Subject, marks out of 100.
TENTH = [("English", 88), ("Hindi", 84), ("Mathematics", 96), ("Science", 93), ("Social Science", 90)]
TWELFTH = [
    ("English", 86),
    ("Physics", 91),
    ("Chemistry", 89),
    ("Mathematics", 95),
    ("Computer Science", 97),
]

SCALE = [("O", 10), ("A+", 9), ("A", 8), ("B+", 7), ("B", 6), ("C", 5), ("P", 4)]
POINTS = dict(SCALE)

# Six semesters: (code, name, grade, credits).
SEMESTERS = {
    1: [("MA101", "Calculus", "A+", 4), ("PH101", "Physics", "A", 4), ("CS101", "Programming in C", "O", 4),
        ("EE101", "Basic Electrical Engineering", "A", 3), ("HS101", "Communication Skills", "A+", 2)],
    2: [("MA102", "Linear Algebra", "A+", 4), ("CS102", "Data Structures", "O", 4),
        ("CH101", "Chemistry", "A", 3), ("ME101", "Engineering Graphics", "B+", 3), ("HS102", "Ethics", "O", 2)],
    3: [("CS201", "Algorithms", "O", 4), ("CS202", "Digital Logic", "A+", 4), ("MA201", "Discrete Mathematics", "A", 4),
        ("CS203", "Object-Oriented Programming", "O", 3), ("HS201", "Economics", "A", 2)],
    4: [("CS204", "Operating Systems", "A+", 4), ("CS205", "Computer Organisation", "A", 4),
        ("CS206", "Database Systems", "O", 4), ("MA202", "Probability and Statistics", "A+", 3), ("HS202", "Psychology", "A+", 2)],
    5: [("CS301", "Computer Networks", "A+", 4), ("CS302", "Software Engineering", "O", 4),
        ("CS303", "Machine Learning", "O", 4), ("CS304", "Compiler Design", "A", 3), ("CS305", "Elective: Data Mining", "A+", 3)],
    6: [("CS306", "Distributed Systems", "A+", 4), ("CS307", "Cloud Computing", "O", 4),
        ("CS308", "Information Security", "A", 3), ("CS309", "Elective: NLP", "O", 3), ("CS399", "Project", "O", 6)],
}
# One semester is printed wrongly on purpose, so the mismatch state can be seen.
WRONG_PRINT = {5: Decimal("0.25")}


def gpa(courses) -> Decimal:
    credits = sum(Decimal(c[3]) for c in courses)
    return sum(Decimal(POINTS[c[2]]) * c[3] for c in courses) / credits


def two(value: Decimal) -> str:
    return f"{value.quantize(Decimal('0.01'))}"


def page(title: str, lines: list[str]) -> bytes:
    """A plain made-up document page, so there is something to open and view."""
    image = Image.new("L", (1000, 1400), 255)
    draw = ImageDraw.Draw(image)
    draw.rectangle((40, 40, 960, 1360), outline=0, width=3)
    draw.text((80, 90), "SAMPLE ONLY - NOT A REAL DOCUMENT", fill=0)
    draw.text((80, 150), title, fill=0)
    for i, line in enumerate(lines):
        draw.text((80, 230 + i * 36), line, fill=0)
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


# University, stage, intake deadline in days from today, yearly tuition, requirements. Invented figures:
# check the real ones on each official page before relying on them.
PROGRAMMES = [
    ("University of Illinois Urbana-Champaign", "Master of Computer Science", "preparing", 31, 24300),
    ("Georgia Institute of Technology", "MS Computer Science", "preparing", 48, 31370),
    ("Arizona State University", "MS Computer Science", "submitted", 31, 33900),
    ("University of Texas at Dallas", "MS Computer Science", "shortlisted", 76, 17600),
]
REQUIREMENTS = [
    {"kind": "cgpa", "label": "Minimum CGPA 8.0", "min_value": "8"},
    {"kind": "test", "label": "IELTS overall 6.5", "test_name": "IELTS", "min_value": "6.5"},
    {"kind": "test", "label": "GRE total 310", "test_name": "GRE", "min_value": "310"},
    {"kind": "document", "label": "Statement of purpose", "document_slot": "sop"},
    {"kind": "document", "label": "Recommendation letters", "document_slot": "lor"},
    {"kind": "document", "label": "Semester marksheets", "document_slot": "transcripts"},
    {"kind": "document", "label": "Passport copy", "document_slot": "passport"},
    {"kind": "other", "label": "Resume", "source_kind": "third_party"},
]


def planner(call) -> None:
    """Programmes with requirements and tasks, so the tracker and calendar have something to show."""
    today = date.today()
    for index, (university, name, stage, days, tuition) in enumerate(PROGRAMMES):
        programme = call("POST", "/programmes", json={
            "university_name": university, "country": "us", "name": name, "degree": "MS",
            "discipline": "Computer Science", "duration_months": 24, "language": "English",
            "intake_term": "fall", "intake_year": 2027, "tuition_amount": tuition,
            "tuition_currency": "USD", "route": "direct",
            "deadline": str(today + timedelta(days=days)), "official_url": "https://example.com/program",
        })
        count = 8 if index < 2 else 6 if index == 2 else 7
        for requirement in REQUIREMENTS[:count]:
            programme = call("POST", f"/programmes/{programme['id']}/requirements", json=requirement)
        if stage != "interested":
            call("PATCH", f"/applications/{programme['application_id']}", json={"status": stage})
        if stage == "preparing":
            call("POST", f"/applications/{programme['application_id']}/timeline", json={})
    call("POST", "/tasks", json={
        "title": "Book the IELTS retake", "due_date": str(today + timedelta(days=9)), "category": "test",
        "priority": "high", "remind_minutes": 1440, "timezone": "Asia/Kolkata",
    })


def finance(call) -> None:
    """Expenses in every status, budgets and today's rates, so the finance pages have something to show."""
    today = date.today()
    day = lambda n: str(today + timedelta(days=n))  # noqa: E731
    call("POST", "/finance/rates/refresh")
    call("POST", "/finance/import-application-fees")
    items = [
        ("IELTS Academic exam fee", "test", "INR", 17000, "paid", -40, "us"),
        ("Official transcripts (6 copies)", "documents", "INR", 4200, "paid", -25, None),
        ("GRE score reports", "test", "USD", 120, "due", -2, "us"),
        ("Education credential evaluation", "documents", "USD", 205, "planned", 12, "us"),
        ("Tuition deposit", "deposit", "USD", 1500, "planned", 95, "us"),
        ("Visa application fee", "visa_fee", "USD", 185, "estimated", 150, "us"),
        ("Blocked account", "blocked_account", "EUR", 11904, "estimated", 160, "de"),
        ("Health insurance", "insurance", "EUR", 120, "estimated", 170, "de"),
        ("Flight to the US", "flight", None, None, "estimated", 200, "us"),
    ]
    for title, category, currency, amount, status, offset, country in items:
        body = {"title": title, "category": category, "currency": currency or "INR", "amount": amount,
                "status": status, "expense_date": day(offset)}
        if country:
            body["country"] = country
        call("POST", "/finance/expenses", json=body)
    call("POST", "/finance/expenses", json={
        "title": "Rent", "category": "housing", "currency": "USD", "amount": 900, "status": "estimated",
        "expense_date": day(200), "recurrence": "monthly", "recurrence_until": day(380), "country": "us",
    })
    for scope, key, amount in (("overall", "", 4200000), ("stage", "application", 120000),
                               ("stage", "relocation", 150000)):
        call("PUT", "/finance/budgets", json={"scope": scope, "scope_key": key, "amount": amount, "currency": "INR"})


def main() -> None:
    if not SUPABASE.startswith(("http://127.0.0.1", "http://localhost")):
        sys.exit("Refusing to run: SUPABASE_URL is not a local Supabase.")

    admin = {"apikey": SECRET, "Authorization": f"Bearer {SECRET}"}
    with httpx.Client(timeout=60) as http:
        token = sign_in(http)
        if token:
            # Start clean: delete the old demo account and its files.
            reply = http.request(
                "DELETE", f"{API}/settings/account",
                headers={"Authorization": f"Bearer {token}"}, json={"confirm_email": EMAIL},
            )
            reply.raise_for_status()
        made = http.post(
            f"{SUPABASE}/auth/v1/admin/users", headers=admin,
            json={"email": EMAIL, "password": PASSWORD, "email_confirm": True,
                  "user_metadata": {"name": "Aarav Mehta"}},
        )
        made.raise_for_status()
        token = sign_in(http)
        if not token:
            sys.exit("Could not sign in as the demo user.")
        fill(httpx.Client(base_url=API, headers={"Authorization": f"Bearer {token}"}, timeout=120))
    print(f"\nDemo user ready.\n  Email:    {EMAIL}\n  Password: {PASSWORD}")


def sign_in(http: httpx.Client) -> str | None:
    reply = http.post(
        f"{SUPABASE}/auth/v1/token?grant_type=password",
        headers={"apikey": PUBLISHABLE},
        json={"email": EMAIL, "password": PASSWORD},
    )
    return reply.json().get("access_token") if reply.status_code == 200 else None


def fill(api: httpx.Client) -> None:
    def call(method: str, path: str, **kwargs):
        reply = api.request(method, path, **kwargs)
        if reply.status_code >= 400:
            sys.exit(f"{method} {path} failed: {reply.status_code} {reply.text[:400]}")
        return reply.json()

    def upload(slot: str, title: str, lines: list[str], filename: str) -> None:
        call("POST", "/documents", data={"slot": slot},
             files={"file": (filename, page(title, lines), "image/png")})

    call("POST", "/me/consent", json={"version": POLICY_VERSION})
    call("PATCH", "/me", json={
        "display_name": "Aarav Mehta",
        "country": "de",
        "countries": ["us", "de"],
        "intake": {"us": {"term": "fall", "year": 2027}, "de": {"term": "winter", "year": 2027}},
        "study_field": "Computer Science (Data and AI)",
        "budget_amount": 3500000,
        "budget_currency": "INR",
        "onboarding_step": None,
    })

    call("PUT", "/profile/personal", json={
        "legal_name": "Aarav Rajesh Mehta",
        "preferred_name": "Aarav",
        "date_of_birth": "2004-03-18",
        "phone": "+91 98765 43210",
        "contact_email": EMAIL,
        "address": "Flat 12, Example Apartments, Sample Road, Pune, Maharashtra 411001",
        "residence_country": "India",
        "nationality": "Indian",
        "passport_number": "Z1234567",
        "passport_country": "India",
        "passport_issue_date": "2022-06-10",
        "passport_expiry_date": "2032-06-09",
    })

    for level, subjects, institution, board, stream, start, end in [
        ("school10", TENTH, "Example Public School, Pune", "CBSE", None, 2018, 2020),
        ("school12", TWELFTH, "Example Junior College, Pune", "CBSE", "Science (PCM and CS)", 2020, 2022),
    ]:
        printed = Decimal(sum(m for _, m in subjects)) / len(subjects)
        call("PUT", f"/profile/education/{level}", json={
            "institution": institution, "board": board, "stream": stream,
            "start_year": start, "end_year": end, "percentage_rule": "all",
            "printed_percentage": two(printed),
            "subjects": [{"code": f"{i + 1:03d}", "name": n, "marks": m, "maximum": 100, "counts": True}
                         for i, (n, m) in enumerate(subjects)],
        })

    call("PUT", "/profile/education/bachelor", json={
        "institution": "Example Institute of Technology", "board": "Example University",
        "stream": "B.Tech Computer Science and Engineering", "start_year": 2022, "end_year": 2026,
        "gpa_label": "SGPA", "total_semesters": 8,
    })
    call("PUT", "/profile/grading-scale", json={"entries": [{"grade": g, "points": p} for g, p in SCALE]})

    for number, courses in SEMESTERS.items():
        printed = gpa(courses) - WRONG_PRINT.get(number, Decimal(0))
        call("PUT", f"/profile/semesters/{number}", json={
            "printed_gpa": two(printed),
            "courses": [
                {"code": c, "name": n, "grade": g, "credits": cr, "grade_points": POINTS[g]}
                for c, n, g, cr in courses
            ],
        })
    every = [c for courses in SEMESTERS.values() for c in courses]
    call("PUT", "/profile/education/bachelor", json={
        "institution": "Example Institute of Technology", "board": "Example University",
        "stream": "B.Tech Computer Science and Engineering", "start_year": 2022, "end_year": 2026,
        "gpa_label": "SGPA", "total_semesters": 6, "printed_cgpa": two(gpa(every)),
    })

    tests = [
        {"name": "IELTS", "test_date": "2026-09-12", "expiry_date": "2028-09-12", "score": "7.5",
         "use_score": True,
         "sections": [{"name": "Listening", "score": "8.0"}, {"name": "Reading", "score": "7.5"},
                      {"name": "Writing", "score": "7.0"}, {"name": "Speaking", "score": "7.5"}]},
        {"name": "IELTS", "test_date": "2024-11-02", "expiry_date": "2026-11-02", "score": "6.5",
         "use_score": False,
         "sections": [{"name": "Listening", "score": "7.0"}, {"name": "Reading", "score": "6.5"},
                      {"name": "Writing", "score": "6.0"}, {"name": "Speaking", "score": "6.5"}]},
        {"name": "GRE", "test_date": "2026-10-05", "expiry_date": "2031-10-05", "score": "323",
         "use_score": True,
         "sections": [{"name": "Verbal", "score": "157"}, {"name": "Quant", "score": "166"},
                      {"name": "Writing", "score": "4.0"}]},
        {"name": "TestDaF", "test_date": "2026-11-14", "expiry_date": None, "score": "TDN 4",
         "use_score": True,
         "sections": [{"name": "Reading", "score": "4"}, {"name": "Listening", "score": "4"},
                      {"name": "Writing", "score": "4"}, {"name": "Speaking", "score": "3"}]},
    ]
    for test in tests:
        profile = call("POST", "/profile/tests", json=test)

    call("PUT", "/profile/aps", json={
        "status": "received", "applied_on": "2026-06-20", "issued_on": "2026-08-14",
        "certificate_number": "APS-DEMO-000123",
    })

    items = [
        {"kind": "experience", "title": "Software Engineering Intern", "organisation": "Example Systems Pvt Ltd",
         "role": "Backend intern", "start_date": "2025-05-19", "end_date": "2025-07-25",
         "description": "Built internal reporting APIs and cut report generation time by moving it to a queue.",
         "outcomes": "Report time went from 40 s to 6 s. Two features shipped to production.",
         "links": ["https://example.com/internship-letter"]},
        {"kind": "experience", "title": "Teaching Assistant, Data Structures", "organisation": "Example Institute of Technology",
         "role": "Teaching assistant", "start_date": "2025-01-10", "end_date": "2025-05-10",
         "description": "Ran weekly lab sessions and marked assignments for 90 students.", "outcomes": None, "links": []},
        {"kind": "project", "title": "Campus Bus Tracker", "organisation": "Example Institute of Technology",
         "role": "Team lead", "start_date": "2024-08-01", "end_date": "2025-01-15",
         "description": "Live bus tracking app used by about 1,200 students.",
         "outcomes": "Won the college innovation prize.",
         "links": ["https://github.com/example/bus-tracker", "https://example.com/bus-tracker-demo"]},
        {"kind": "project", "title": "Sentiment Analysis of Product Reviews", "organisation": None,
         "role": "Solo", "start_date": "2025-09-01", "end_date": "2025-12-01",
         "description": "Fine-tuned a small transformer on public review data and compared it with a baseline.",
         "outcomes": "F1 of 0.91 against 0.84 for the baseline.",
         "links": ["https://github.com/example/review-sentiment"]},
        {"kind": "project", "title": "Final Year Project: Fraud Detection", "organisation": "Example Institute of Technology",
         "role": "Lead developer", "start_date": "2025-12-15", "end_date": None,
         "description": "Graph-based fraud detection on a synthetic transactions dataset.", "outcomes": None,
         "links": ["https://github.com/example/fraud-graph"]},
    ]
    for item in items:
        profile = call("POST", "/profile/experience", json=item)

    # Documents. Slots for tests and experience need the saved record's id.
    profile = call("GET", "/profile")
    upload("school10", "Class 10 marksheet", ["Aarav Rajesh Mehta (sample)", "CBSE 2020"], "10th-marksheet.png")
    upload("school12", "Class 12 marksheet", ["Aarav Rajesh Mehta (sample)", "CBSE 2022"], "12th-marksheet.png")
    for number in SEMESTERS:
        upload(f"semester:{number}", f"Semester {number} marksheet",
               [f"SGPA {two(gpa(SEMESTERS[number]))} (sample)"], f"semester-{number}.png")
    for test in profile["tests"]:
        upload(f"test:{test['id']}", f"{test['name']} score report", [f"Score {test['score']} (sample)"],
               f"{test['name'].lower()}-report.png")
    for item in profile["experiences"]:
        if item["kind"] == "experience":
            upload(f"experience:{item['id']}", item["title"], ["Letter (sample)"], "experience-letter.png")
    for slot, title in [("syllabus", "B.Tech syllabus"), ("aps", "APS certificate"),
                        ("sop", "Statement of purpose"), ("lor", "Recommendation letter"),
                        ("passport", "Passport"), ("other", "Birth certificate")]:
        upload(slot, title, ["Sample only"], f"{slot}.png")
    upload("lor", "Recommendation letter 2", ["Sample only"], "lor-2.png")

    planner(call)
    finance(call)

    done = call("GET", "/profile")
    print("Sections:", ", ".join(f"{s['key']}={s['status']}" for s in done["sections"]))
    print("CGPA:", done["cgpa"]["value"], "| uploads missing:",
          [u["slot"] for u in done["uploads"] if not u["uploaded"]])


if __name__ == "__main__":
    main()
