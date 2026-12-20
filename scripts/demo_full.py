"""Create (or reset) one made-up account with everything filled in, for both the US and Germany.

Everything is invented. The university names are real so the screens look right, but every fee,
date, rule and ranking here is made up: none of it may be relied on. It goes through the running
API, so the checks, calculations and encryption are the real ones. It refuses to run against
anything but a local Supabase, and it only ever deletes its own account.

    api\\.venv\\Scripts\\python scripts\\demo_full.py

Needs `.\\run` (or Supabase and the API) to be running.
"""

import sys
import time
from datetime import date, timedelta
from decimal import Decimal

import httpx

from demo_germany import PROGRAMMES as CREDIT_EXAMPLES
from demo_germany import SEVENTH, TOPICS, UNITS
from demo_user import (
    API, POINTS, POLICY_VERSION, PUBLISHABLE, SCALE, SECRET, SEMESTERS, SUPABASE, TENTH, TWELFTH,
    gpa, page, two,
)

EMAIL = "demo.full@example.com"
PASSWORD = "Demo-Pass-2027!"
NAME = "Aarav Mehta"
TODAY = date.today()
NOTE = "Demo data. Every figure here is invented; check the official page."


def day(offset: int) -> str:
    return str(TODAY + timedelta(days=offset))


EIGHTH = [("CS491", "Major Project", "O", 10), ("CS492", "Elective: Big Data Systems", "A+", 3),
          ("HS401", "Entrepreneurship", "A", 2)]
ALL_SEMESTERS = {**SEMESTERS, 7: SEVENTH, 8: EIGHTH}
ALL_TOPICS = {**TOPICS, "CS305": ["machine_learning", "databases"], "CS491": [],
              "CS492": ["databases", "distributed_systems"], "HS401": []}

# What each course covered, as the typed syllabus.
SYLLABUS = {
    "MA101": "Limits and continuity; differential calculus; partial derivatives; integral calculus; sequences and series",
    "PH101": "Mechanics; waves and optics; electromagnetism; introduction to quantum physics",
    "CS101": "Programming in C; control structures; functions; arrays and pointers; file handling",
    "EE101": "DC and AC circuits; network theorems; transformers; electronic devices",
    "HS101": "Technical writing; presentations; group discussion",
    "MA102": "Matrices; vector spaces; linear transformations; eigenvalues and eigenvectors",
    "CS102": "Arrays and linked lists; stacks and queues; binary trees; sorting and searching",
    "CH101": "Electrochemistry; polymers; water treatment; spectroscopy",
    "ME101": "Orthographic projection; isometric views; computer aided drafting",
    "HS102": "Professional ethics; case studies; values in engineering",
    "CS201": "Algorithm analysis; divide and conquer; greedy methods; dynamic programming; graph algorithms",
    "CS202": "Boolean algebra; logic gates; combinational circuits; sequential circuits and flip-flops",
    "MA201": "Set theory; combinatorics; recurrence relations; graph theory; propositional logic",
    "CS203": "Object-oriented programming in Java; inheritance; polymorphism; exception handling",
    "HS201": "Microeconomics; macroeconomics; engineering economy",
    "CS204": "Operating system structure; process scheduling; deadlocks; memory management; file systems",
    "CS205": "Computer organisation; instruction set; pipelining; cache memory; input and output",
    "CS206": "Relational model and SQL; normalization; transactions and recovery; query optimisation",
    "MA202": "Probability; random variables; distributions; hypothesis testing; regression",
    "HS202": "Perception; learning; motivation; organisational behaviour",
    "CS301": "OSI model; TCP and IP; routing; congestion control; application protocols",
    "CS302": "Software process models; requirements engineering; software design; UML; software testing; agile",
    "CS303": "Supervised and unsupervised machine learning; regression; neural networks; model evaluation",
    "CS304": "Lexical analysis and finite automata; parsing and context-free grammars; code generation",
    "CS305": "Data mining; association rules; clustering; data warehousing",
    "CS306": "Distributed systems; clocks and ordering; consensus; replication; fault tolerance",
    "CS307": "Cloud computing; virtualisation; containers; distributed storage",
    "CS308": "Cryptography; network security; authentication; information security management",
    "CS309": "Natural language processing; language models; text classification; deep learning",
    "CS399": "Minor project: design, implementation, report and viva",
    "CS401": "Theory of computation; automata; Turing machines; decidability; computational complexity",
    "CS402": "Artificial intelligence; search; knowledge representation; planning; neural networks",
    "CS403": "Computer graphics; transformations; rasterisation; rendering",
    "CS491": "Major project: literature review, system design, implementation and evaluation",
    "CS492": "Big data; distributed computing with Spark; NoSQL databases; stream processing",
    "HS401": "Business models; funding; marketing; case studies",
}

# A programme: university, city, ranking, name, degree, department, months, tuition per year,
# application fee, stage, deadline in days from today, what the decision was.
US = [
    ("University of Illinois Urbana-Champaign", "Urbana", 64, "Master of Computer Science", "MCS",
     "Siebel School of Computing", 18, 24300, 90, "preparing", 26, None),
    ("Georgia Institute of Technology", "Atlanta", 38, "MS Computer Science", "MS",
     "College of Computing", 24, 31370, 85, "preparing", 57, None),
    ("Arizona State University", "Tempe", 179, "MS Computer Science", "MS",
     "School of Computing and AI", 24, 33900, 70, "submitted", -12, None),
    ("University of Texas at Dallas", "Richardson", 295, "MS Computer Science", "MS",
     "Erik Jonsson School", 24, 17600, 50, "under_review", -34, None),
    ("University of Southern California", "Los Angeles", 116, "MS Computer Science", "MS",
     "Viterbi School of Engineering", 24, 39000, 90, "decision", -51, "admitted"),
    ("Carnegie Mellon University", "Pittsburgh", 52, "MS in Computer Science", "MS",
     "School of Computer Science", 16, 52000, 100, "decision", -68, "rejected"),
    ("University of Colorado Boulder", "Boulder", 270, "MS Data Science", "MS",
     "College of Engineering", 24, 27500, 60, "shortlisted", 88, None),
]
DE = [
    ("Technical University of Munich", "Munich", 28, "MSc Informatics", "MSc",
     "School of Computation", 24, 12000, 0, "preparing", 40, None),
    ("RWTH Aachen University", "Aachen", 105, "MSc Computer Science", "MSc",
     "Department of Computer Science", 24, 0, 0, "preparing", 71, None),
    ("University of Stuttgart", "Stuttgart", 310, "MSc Computer Science", "MSc",
     "Faculty 5", 24, 3000, 75, "submitted", -9, None),
    ("University of Freiburg", "Freiburg", 192, "MSc Computer Science", "MSc",
     "Faculty of Engineering", 24, 3000, 0, "decision", -47, "admitted"),
    ("Saarland University", "Saarbruecken", 465, "MSc Data Science and AI", "MSc",
     "Department of Computer Science", 24, 0, 0, "under_review", -25, None),
    ("TU Darmstadt", "Darmstadt", 269, "MSc Distributed Software Systems", "MSc",
     "Department of Computer Science", 24, 0, 0, "shortlisted", 95, None),
]

REFEREES = [
    ("Prof. Neha Kulkarni", "Project supervisor", "neha.kulkarni@example.com"),
    ("Prof. Sameer Joshi", "Head of department", "sameer.joshi@example.com"),
    ("Ms. Priya Nair", "Internship manager", "priya.nair@example.com"),
]

SENT = ("submitted", "under_review", "decision")

# Extra expenses: title, category, currency, amount, status, days from today.
EXPENSES = {
    "us": [
        ("IELTS Academic exam fee", "test", "INR", 17000, "paid", -110),
        ("GRE exam fee", "test", "USD", 220, "paid", -85),
        ("GRE score reports", "test", "USD", 120, "due", -2),
        ("Credential evaluation", "documents", "USD", 205, "planned", 12),
        ("Official transcripts", "documents", "INR", 4200, "paid", -40),
        ("Enrollment deposit", "deposit", "USD", 1500, "paid", -5),
        ("SEVIS I-901 fee", "visa_fee", "USD", 350, "planned", 45),
        ("Visa application fee", "visa_fee", "USD", 185, "estimated", 60),
        ("Health insurance", "insurance", "USD", 2400, "estimated", 210),
        ("Flight to the US", "flight", "INR", 85000, "estimated", 220),
        ("Housing deposit", "housing", "USD", 600, "planned", 120),
        ("Laptop and books", "books", "INR", 90000, "estimated", 200),
    ],
    "de": [
        ("APS certificate fee", "documents", "INR", 18000, "paid", -150),
        ("TestDaF exam fee", "test", "EUR", 195, "paid", -70),
        ("uni-assist processing fee", "application_fee", "EUR", 75, "paid", -30),
        ("Document translations", "documents", "INR", 3500, "paid", -28),
        ("Blocked account", "blocked_account", "EUR", 11904, "planned", 75),
        ("Health insurance", "insurance", "EUR", 120, "estimated", 190),
        ("National visa fee", "visa_fee", "EUR", 75, "estimated", 110),
        ("Semester contribution", "tuition", "EUR", 320, "estimated", 230),
        ("Flight to Germany", "flight", "INR", 55000, "estimated", 240),
        ("Room deposit", "housing", "EUR", 900, "estimated", 180),
    ],
}


def sign_in(http: httpx.Client) -> str | None:
    reply = http.post(f"{SUPABASE}/auth/v1/token?grant_type=password", headers={"apikey": PUBLISHABLE},
                      json={"email": EMAIL, "password": PASSWORD})
    return reply.json().get("access_token") if reply.status_code == 200 else None


class Demo:
    def __init__(self, api: httpx.Client):
        self.api = api
        self.files: dict[str, str] = {}

    def call(self, method: str, path: str, **kwargs):
        reply = self.api.request(method, path, **kwargs)
        # The API limits requests per minute, and this script makes several hundred.
        while reply.status_code == 429:
            print("  waiting for the rate limit...", flush=True)
            time.sleep(20)
            reply = self.api.request(method, path, **kwargs)
        if reply.status_code >= 400:
            sys.exit(f"{method} {path} failed: {reply.status_code} {reply.text[:400]}")
        return reply.json() if reply.content else None

    def country(self, code: str) -> None:
        self.call("PATCH", "/me", json={"country": code})

    def upload(self, slot: str, title: str, lines: list[str], filename: str) -> str:
        profile = self.call("POST", "/documents", data={"slot": slot},
                            files={"file": (filename, page(title, lines), "image/png")})
        newest = max((d for d in profile["documents"] if d["slot"] == slot), key=lambda d: d["created_at"])
        self.call("PATCH", f"/documents/{newest['id']}", json={"title": title})
        return newest["id"]

    # Profile ------------------------------------------------------------------------------

    def account(self) -> None:
        self.call("POST", "/me/consent", json={"version": POLICY_VERSION})
        self.call("PATCH", "/me", json={
            "display_name": NAME, "country": "de", "countries": ["us", "de"],
            "intake": {"us": {"term": "fall", "year": 2027}, "de": {"term": "winter", "year": 2027}},
            "study_field": "Computer Science", "budget_amount": 4500000, "budget_currency": "INR",
            "display_currency": "INR", "timezone": "Asia/Kolkata", "onboarding_step": None,
        })

    def profile(self) -> None:
        call = self.call
        call("PUT", "/profile/personal", json={
            "legal_name": "Aarav Rajesh Mehta", "preferred_name": "Aarav", "date_of_birth": "2004-03-18",
            "phone": "+91 98765 43210", "contact_email": EMAIL,
            "address": "Flat 12, Example Apartments, Sample Road, Pune, Maharashtra 411001",
            "residence_country": "India", "nationality": "Indian", "passport_number": "Z1234567",
            "passport_country": "India", "passport_issue_date": "2022-06-10",
            "passport_expiry_date": "2032-06-09",
        })
        for level, subjects, institution, stream, start, end in [
            ("school10", TENTH, "Example Public School, Pune", None, 2018, 2020),
            ("school12", TWELFTH, "Example Junior College, Pune", "Science (PCM and CS)", 2020, 2022),
        ]:
            call("PUT", f"/profile/education/{level}", json={
                "institution": institution, "board": "CBSE", "stream": stream, "start_year": start,
                "end_year": end, "percentage_rule": "all",
                "printed_percentage": two(Decimal(sum(m for _, m in subjects)) / len(subjects)),
                "subjects": [{"code": f"{i + 1:03d}", "name": n, "marks": m, "maximum": 100, "counts": True}
                             for i, (n, m) in enumerate(subjects)],
            })
        every = [c for courses in ALL_SEMESTERS.values() for c in courses]
        bachelor = {
            "institution": "Example Institute of Technology", "board": "Example University",
            "stream": "B.Tech Computer Science and Engineering", "start_year": 2022, "end_year": 2026,
            "gpa_label": "SGPA", "total_semesters": 8,
        }
        call("PUT", "/profile/education/bachelor", json=bachelor)
        call("PUT", "/profile/grading-scale", json={"entries": [{"grade": g, "points": p} for g, p in SCALE]})
        for number, courses in ALL_SEMESTERS.items():
            call("PUT", f"/profile/semesters/{number}", json={
                "printed_gpa": two(gpa(courses)),
                "courses": [{"code": c, "name": n, "grade": g, "credits": cr, "grade_points": POINTS[g]}
                            for c, n, g, cr in courses],
            })
        call("PUT", "/profile/education/bachelor", json={**bachelor, "printed_cgpa": two(gpa(every))})

        def sections(*pairs):
            return [{"name": n, "score": s} for n, s in pairs]

        for test in [
            {"name": "IELTS", "test_date": "2026-09-12", "expiry_date": "2028-09-12", "score": "7.5",
             "use_score": True, "sections": sections(("Listening", "8.0"), ("Reading", "7.5"),
                                                     ("Writing", "7.0"), ("Speaking", "7.5"))},
            {"name": "TOEFL iBT", "test_date": "2026-08-02", "expiry_date": "2028-08-02", "score": "106",
             "use_score": False, "sections": sections(("Reading", "28"), ("Listening", "27"),
                                                      ("Speaking", "25"), ("Writing", "26"))},
            {"name": "GRE", "test_date": "2026-10-05", "expiry_date": "2031-10-05", "score": "323",
             "use_score": True, "sections": sections(("Verbal", "157"), ("Quant", "166"), ("Writing", "4.0"))},
            {"name": "TestDaF", "test_date": "2026-11-14", "score": "TDN 4", "use_score": True,
             "sections": sections(("Reading", "4"), ("Listening", "4"), ("Writing", "4"), ("Speaking", "3"))},
            {"name": "dMAT", "test_date": "2026-11-28", "score": "112", "use_score": True,
             "sections": sections(("Core", "110"), ("Computer Science", "114"))},
        ]:
            call("POST", "/profile/tests", json=test)
        call("PUT", "/profile/aps", json={
            "status": "received", "applied_on": "2026-06-20", "issued_on": "2026-08-14",
            "certificate_number": "APS-DEMO-000123",
        })
        for item in [
            {"kind": "experience", "employment_type": "internship", "title": "Software Engineering Intern",
             "organisation": "Example Systems Pvt Ltd", "role": "Backend intern", "start_date": "2025-05-19",
             "end_date": "2025-07-25", "description": "Built internal reporting APIs and moved report generation to a queue.",
             "outcomes": "Report time went from 40 s to 6 s.", "links": ["https://example.com/internship-letter"]},
            {"kind": "experience", "employment_type": "job", "title": "Associate Software Engineer",
             "organisation": "Example Cloud Labs", "role": "Backend developer", "start_date": "2026-07-06",
             "description": "Works on a payment reconciliation service.",
             "outcomes": "Cut failed reconciliations by 30 percent.", "links": []},
            {"kind": "project", "title": "Campus Bus Tracker", "organisation": "Example Institute of Technology",
             "role": "Team lead", "start_date": "2024-08-01", "end_date": "2025-01-15",
             "description": "Live bus tracking app used by about 1,200 students.",
             "outcomes": "Won the college innovation prize.",
             "readme": "# Campus Bus Tracker\nLive positions, arrival estimates and alerts.",
             "links": ["https://github.com/example/bus-tracker"]},
            {"kind": "project", "title": "Sentiment Analysis of Product Reviews", "role": "Solo",
             "start_date": "2025-09-01", "end_date": "2025-12-01",
             "description": "Fine-tuned a small transformer and compared it with a baseline.",
             "outcomes": "F1 of 0.91 against 0.84 for the baseline.",
             "links": ["https://github.com/example/review-sentiment"]},
            {"kind": "project", "title": "Final Year Project: Fraud Detection",
             "organisation": "Example Institute of Technology", "role": "Lead developer",
             "start_date": "2025-12-15", "end_date": "2026-05-20",
             "description": "Graph-based fraud detection on a synthetic transactions dataset.",
             "outcomes": "Recall of 0.88 at 0.95 precision.", "links": ["https://github.com/example/fraud-graph"]},
        ]:
            call("POST", "/profile/experience", json=item)

    def documents(self) -> None:
        profile = self.call("GET", "/profile")
        who = "Aarav Rajesh Mehta (sample)"
        self.upload("school10", "Class 10 marksheet", [who, "CBSE 2020"], "10th-marksheet.png")
        self.upload("school12", "Class 12 marksheet", [who, "CBSE 2022"], "12th-marksheet.png")
        for number, courses in ALL_SEMESTERS.items():
            self.upload(f"semester:{number}", f"Semester {number} marksheet",
                        [who, f"SGPA {two(gpa(courses))}"], f"semester-{number}.png")
        for test in profile["tests"]:
            self.upload(f"test:{test['id']}", f"{test['name']} score report", [who, f"Score {test['score']}"],
                        "score-report.png")
        for item in profile["experiences"]:
            if item["kind"] == "experience":
                self.upload(f"experience:{item['id']}", f"{item['title']} letter", [who], "letter.png")
        for slot, title in [("syllabus", "B.Tech syllabus"), ("aps", "APS certificate"),
                            ("passport", "Passport"), ("sop", "Statement of purpose"),
                            ("lor", "Recommendation letter")]:
            self.files[slot] = self.upload(slot, title, [who], f"{slot}.png")
        for key, title in [("cv", "CV"), ("degree_certificate", "Degree certificate"),
                           ("motivation_letter", "Motivation letter"), ("transcripts", "Consolidated transcript")]:
            self.files[key] = self.upload("other", title, [who], f"{key}.png")

    def syllabus_and_credits(self) -> None:
        courses = [c for semester in self.call("GET", "/profile")["semesters"] for c in semester["courses"]]
        for course in courses:
            units = [u.strip() for u in SYLLABUS[course["code"]].split(";")]
            text = "\n".join(f"Unit {i}: {unit[0].upper()}{unit[1:]} (9 hours)" for i, unit in enumerate(units, 1))
            self.call("POST", f"/syllabus/courses/{course['id']}/typed", json={"text": text})

        total = sum(c[3] for courses in ALL_SEMESTERS.values() for c in courses)
        self.call("PUT", "/credits/settings", json={"total_credits": str(total)})
        for course in self.call("GET", "/credits")["courses"]:
            code = course["code"]
            body = {"weekly_hours": "6" if code in ("CS399", "CS491") else "4", "status": "completed"}
            if code in ("CS399", "CS491"):
                body["kind"] = "project"
            if code in UNITS:
                body["units"] = [{"title": t, "hours": h, "topics": k} for t, h, k in UNITS[code]]
            else:
                keys = ALL_TOPICS[code]
                body["topics"] = [{"topic": k, "share": str(round(1 / len(keys), 2))} for k in keys]
            self.call("PATCH", f"/credits/courses/{course['course_id']}", json=body)

    # One country ---------------------------------------------------------------------------

    def programmes(self, code: str, rows: list) -> None:
        call = self.call
        self.country(code)
        currency = "USD" if code == "us" else "EUR"
        courses = [c for s in call("GET", "/profile")["semesters"] for c in s["courses"]]
        by_code = {c["code"]: c["id"] for c in courses}
        sections = {s["course_id"]: s["id"] for s in call("GET", "/syllabus")["sections"]}
        credit_rules = [rules for _, _, rules in CREDIT_EXAMPLES if rules]

        for index, row in enumerate(rows):
            (university, city, ranking, name, degree, department, months, tuition, fee, stage,
             deadline, decision) = row
            sent = stage in SENT
            body = {
                "university_name": university, "country": code, "city": city, "ranking": ranking,
                "website": "https://example.com/university", "logo_url": "https://example.com/logo.png",
                "name": name, "degree": degree, "discipline": "Computer Science",
                "specialization": "Artificial Intelligence and Data", "department": department,
                "duration_months": months, "language": "English",
                "intake_term": "fall" if code == "us" else "winter", "intake_year": 2027,
                "tuition_amount": tuition, "tuition_currency": currency, "tuition_period": "year",
                "fees_note": NOTE, "route": "uni_assist" if code == "de" and index % 3 == 2 else "direct",
                "opens_on": day(deadline - 120), "deadline": day(deadline),
                "official_url": "https://example.com/program", "notes": NOTE,
                "credits": 32 if code == "us" else 120, "credit_unit": "credit_hours" if code == "us" else "ects",
                "min_gpa": "3" if code == "us" else "2.5", "gpa_scale": "4" if code == "us" else "de",
                "pass_grade": "4", "grade_note": "Invented minimum.",
                "background_note": "A bachelor's degree in computer science or close to it.",
                "gre_policy": "required" if code == "us" and index % 2 == 0 else "optional",
                "gmat_policy": "not_accepted", "test_note": "IELTS or TOEFL accepted.",
                "aps_required": code == "de", "work_experience_months": 0,
                "work_experience_note": "Not required; internships help.",
                "document_deadline": day(deadline + 5), "lor_deadline": day(deadline + 7),
                "test_score_deadline": day(deadline), "scholarship_deadline": day(deadline - 10),
                "decision_date": day(deadline + 90),
                "semester_contribution": 1800 if code == "us" else 320,
                "living_cost_monthly": 1600 if code == "us" else 1000,
                "funds_proof_amount": 45000 if code == "us" else 11904,
                "funds_note": "Proof of funds for the first year.",
                "thesis_requirement": "either" if code == "us" else "thesis", "thesis_note": "One semester.",
                "internship_option": "optional", "internship_note": "Summer internship possible.",
                "fit_note": "Good match for machine learning and systems interests.",
                "portal_name": f"{university} admissions", "portal_url": "https://example.com/portal",
                "portal_username": EMAIL,
                "exams": [
                    {"test_name": "IELTS", "min_value": "6.5", "section_mins": {"Writing": "6", "Speaking": "6"}},
                    *([{"test_name": "GRE", "min_value": "310", "section_mins": {"Quant": "160"}}]
                      if code == "us" else []),
                ],
            }
            if fee:
                body |= {"fee_amount": fee, "fee_currency": currency, "fee_status": "paid" if sent else "unpaid",
                         "fee_paid_on": day(deadline - 3) if sent else None}
            programme = call("POST", "/programmes", json=body)
            pid, aid = programme["id"], programme["application_id"]

            for requirement in [
                {"kind": "subject_area", "label": "Mathematics background", "subject_area": "mathematics"},
                {"kind": "subject_area", "label": "Programming background", "subject_area": "programming"},
                {"kind": "other", "label": "Resume of two pages or less", "confirmed_on": day(-3),
                 "source_kind": "official", "source_url": "https://example.com/program"},
            ]:
                call("POST", f"/programmes/{pid}/requirements", json=requirement)
            if code == "de":
                rules = credit_rules[index % len(credit_rules)]
                call("PUT", f"/programmes/{pid}/credit-rules", json={
                    **rules, "checked_on": day(0), "source_url": "https://example.com/regulations",
                    "notes": "Invented demo rules.",
                })

            detail = call("GET", f"/programmes/{pid}")
            for number, item in enumerate(detail["documents"]):
                # Sent applications have everything final; the others are part way.
                status = "final" if sent or number % 3 == 0 else "drafted"
                change = {"status": status, "note": "Latest version checked."}
                if item["kind"] in self.files:
                    change["document_id"] = self.files[item["kind"]]
                if sent:
                    change["submission"] = "accepted" if stage == "decision" else "submitted"
                call("PATCH", f"/checklist/{item['id']}", json=change)

            for number, (person, role, email) in enumerate(REFEREES):
                done = sent or number == 0
                call("POST", f"/applications/{aid}/recommenders", json={
                    "name": person, "role": role, "email": email,
                    "status": "submitted" if done else "requested" if number == 1 else "to_ask",
                    "requested_on": day(-30) if done or number == 1 else None,
                    "due_on": day(deadline + 7), "submitted_on": day(min(deadline, -3)) if done else None,
                    "document_id": self.files["lor"] if done else None, "note": "Shared the CV and draft SOP.",
                })

            for funding in [
                {"name": "Merit scholarship", "kind": "scholarship", "amount": 5000, "period": "year",
                 "status": "awarded" if decision == "admitted" else "applying"},
                {"name": "Teaching assistantship", "kind": "assistantship", "amount": 1200 if code == "us" else 538,
                 "period": "month", "status": "considering"},
            ]:
                call("POST", f"/programmes/{pid}/funding", json={
                    **funding, "currency": currency, "deadline": day(deadline - 10),
                    "eligibility": "Invented: CGPA of 8.5 or more.", "url": "https://example.com/funding",
                    "note": NOTE,
                })
            for kind, title, course, interest in [
                ("core_course", "Machine Learning", "CS303", "high"),
                ("elective", "Distributed Systems", "CS306", "medium"),
                ("research_group", "Data Intelligence Group", "CS206", "high"),
                ("lab", "Systems Security Lab", "CS308", "low"),
                ("professor", "Prof. A. Example", "CS309", "high"),
            ]:
                call("POST", f"/programmes/{pid}/fit", json={
                    "kind": kind, "name": title, "detail": "Builds on work done in the bachelor's degree.",
                    "url": "https://example.com/research", "interest": interest,
                    "course_id": by_code[course], "section_id": sections.get(by_code[course]),
                })

            if stage != "shortlisted":
                call("PATCH", f"/applications/{aid}", json={
                    "status": "submitted" if stage in SENT else stage, "confirm_submit": True,
                    "submitted_on": day(min(deadline, -2)) if sent else None,
                    "reference": f"APP-{code.upper()}-{2027000 + index}" if sent else None,
                    "notes": "Demo application.",
                })
            else:
                call("PATCH", f"/applications/{aid}", json={"status": "shortlisted"})
            if stage == "under_review":
                call("PATCH", f"/applications/{aid}", json={"status": "under_review"})
            if stage == "preparing":
                call("POST", f"/applications/{aid}/timeline", json={})
            if decision:
                admitted = decision == "admitted"
                call("POST", f"/applications/{aid}/offers", json={
                    "decision": decision, "received_on": day(-8),
                    "conditions": "Send the final degree certificate." if admitted else None,
                    "response_deadline": day(34) if admitted else None,
                    "scholarship": "5,000 per year" if admitted else None,
                    # The US offer is accepted; the German one is still waiting for an answer.
                    "response": "accepted" if admitted and code == "us" else "pending",
                })
                if admitted and code == "us":
                    call("POST", f"/programmes/{pid}/accept")

            call("POST", "/tasks", json={
                "title": f"Check the {university} portal", "due_date": day(5 + index * 4), "category": "application",
                "priority": "normal", "application_id": aid, "timezone": "Asia/Kolkata", "remind_minutes": 1440,
            })

    def money_tasks_visa(self, code: str) -> None:
        call = self.call
        self.country(code)
        for title, category, currency, amount, status, offset in EXPENSES[code]:
            expense = call("POST", "/finance/expenses", json={
                "title": title, "category": category, "currency": currency, "amount": amount,
                "status": status, "expense_date": day(offset), "country": code, "notes": "Demo expense.",
            })
            if status == "paid":
                self.upload(f"receipt:{expense['id']}", f"Receipt: {title}", [f"{currency} {amount}"], "receipt.png")
        call("POST", "/finance/expenses", json={
            "title": "Rent", "category": "housing", "currency": "USD" if code == "us" else "EUR",
            "amount": 900 if code == "us" else 450, "status": "estimated", "expense_date": day(260),
            "recurrence": "monthly", "recurrence_until": day(620), "country": code,
        })
        for scope, key, amount in [
            ("country", code, 4500000 if code == "us" else 2500000), ("stage", "application", 150000),
            ("stage", "admission", 200000), ("stage", "visa", 1300000), ("stage", "relocation", 250000),
            ("stage", "study", 3000000),
        ]:
            call("PUT", "/finance/budgets", json={"scope": scope, "scope_key": key, "amount": amount, "currency": "INR"})

        items = call("GET", "/visa")["items"]
        for index, item in enumerate(items):
            if item["status"] == "todo" and index % 3 != 2:
                call("PATCH", f"/visa/{item['id']}", json={
                    "status": "done" if index < 4 else "in_progress", "notes": "Demo note.",
                })
        extra = call("POST", "/visa", json={
            "title": "Get passport photos taken", "phase": "visa", "status": "done", "due_date": day(20),
            "notes": "Six copies.", "source_url": "https://example.com/photos",
        })["items"]
        photo = next(i for i in extra if i["title"] == "Get passport photos taken")
        self.upload(f"visa:{photo['id']}", "Passport photos", ["Sample only"], "photos.png")

        for kind in ("due", "missing", "budget", "visa"):
            call("POST", "/copilot/instant", json={"kind": kind, "timezone": "Asia/Kolkata"})

    def tasks(self) -> None:
        def add(title, offset, category, **more):
            return self.call("POST", "/tasks", json={
                "title": title, "due_date": day(offset), "category": category,
                "timezone": "Asia/Kolkata", **more,
            })

        done = add("Order official transcripts", -20, "document", priority="normal")
        self.call("POST", f"/tasks/{done['id']}/complete")
        draft = add("Finish the SOP draft", 6, "document", priority="high", notes="Keep it under two pages.")
        add("Get the SOP reviewed", 12, "document", depends_on=[draft["id"]])
        add("Practise speaking for TestDaF", 2, "test", recurrence="weekly", recurrence_until=day(90))
        add("Review the monthly budget", 11, "fee", recurrence="monthly", recurrence_until=day(300))
        add("Research student housing", -3, "accommodation", priority="low")

    def fill(self) -> None:
        print("Profile and documents...")
        self.account()
        self.profile()
        self.documents()
        print("Syllabus and German credits...")
        self.syllabus_and_credits()
        self.call("POST", "/finance/rates/refresh")
        for code, rows in (("us", US), ("de", DE)):
            print(f"Programmes, money and visa: {code.upper()}...")
            self.programmes(code, rows)
            self.money_tasks_visa(code)
        self.tasks()

        for code in ("de", "us"):
            self.country(code)
            summary = self.call("GET", "/finance/summary")
            print(f"{code.upper()}: {len(self.call('GET', '/programmes')['programmes'])} programmes, "
                  f"{len(self.call('GET', '/finance/expenses')['expenses'])} expenses, "
                  f"{len(self.call('GET', '/visa')['items'])} visa steps, total INR {summary['total']}, "
                  f"unconverted {summary['unconverted']}")
        profile = self.call("GET", "/profile")
        print("Sections:", ", ".join(f"{s['key']}={s['status']}" for s in profile["sections"]))
        print("CGPA:", profile["cgpa"]["value"], "| uploads missing:",
              [u["slot"] for u in profile["uploads"] if not u["uploaded"]])


def main() -> None:
    if not SUPABASE.startswith(("http://127.0.0.1", "http://localhost")):
        sys.exit("Refusing to run: SUPABASE_URL is not a local Supabase.")
    admin = {"apikey": SECRET, "Authorization": f"Bearer {SECRET}"}
    with httpx.Client(timeout=60) as http:
        token = sign_in(http)
        if token:
            url, auth = f"{API}/settings/account", {"Authorization": f"Bearer {token}"}
            while (reply := http.request("DELETE", url, headers=auth, json={"confirm_email": EMAIL})).status_code == 429:
                print("  waiting for the rate limit...", flush=True)
                time.sleep(20)
            reply.raise_for_status()
        http.post(f"{SUPABASE}/auth/v1/admin/users", headers=admin, json={
            "email": EMAIL, "password": PASSWORD, "email_confirm": True, "user_metadata": {"name": NAME},
        }).raise_for_status()
        token = sign_in(http)
        if not token:
            sys.exit("Could not sign in as the demo user.")
        Demo(httpx.Client(base_url=API, headers={"Authorization": f"Bearer {token}"}, timeout=120)).fill()
    print(f"\nReady.\n  Email:    {EMAIL}\n  Password: {PASSWORD}")


if __name__ == "__main__":
    main()
