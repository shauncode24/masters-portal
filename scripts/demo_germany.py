"""Create (or reset) a made-up German-mode account for trying the credit match.

Everything is invented: the student, the universities and their rules. It goes through the
running API, and it refuses to run against anything but a local Supabase. It only ever
deletes its own account.

    api\\.venv\\Scripts\\python scripts\\demo_germany.py

Needs `.\\run` (or Supabase and the API) to be running.
"""

import sys
from datetime import date

import httpx

from demo_user import (
    API, POINTS, POLICY_VERSION, PUBLISHABLE, SCALE, SECRET, SEMESTERS, SUPABASE, gpa, two,
)

EMAIL = "demo.germany@example.com"
PASSWORD = "Demo-Pass-2027!"

# A seventh semester. It is graded on purpose: with an ungraded semester the app gives no CGPA,
# and so no German grade.
SEVENTH = [("CS401", "Theory of Computation", "A", 4), ("CS402", "Artificial Intelligence", "A+", 4),
           ("CS403", "Computer Graphics", "A", 3)]

# Confirmed topics per course code. CS305 is left out on purpose, to practise confirming.
TOPICS = {
    "MA101": ["calculus"], "PH101": ["physics"], "CS101": ["programming"], "EE101": ["electronics_signals"],
    "HS101": [], "MA102": ["linear_algebra"], "CS102": ["algorithms_data_structures"], "CH101": ["chemistry"],
    "ME101": ["mechanical_drawing"], "HS102": [], "CS201": ["algorithms_data_structures"],
    "CS202": ["digital_logic"], "MA201": ["discrete_mathematics"], "CS203": ["programming"], "HS201": [],
    "CS204": ["operating_systems"], "CS205": ["computer_architecture"], "MA202": ["probability_statistics"],
    "HS202": [], "CS301": ["computer_networks"], "CS302": ["software_engineering"],
    "CS303": ["machine_learning"], "CS306": ["distributed_systems"], "CS307": ["distributed_systems"],
    "CS308": ["security"], "CS309": ["machine_learning"], "CS399": [], "CS401": ["automata_languages", "computability_complexity"],
    "CS402": ["machine_learning"], "CS403": ["graphics"],
}

# Syllabus units (title, hours, topics); their hours set the topic shares.
UNITS = {
    "CS206": [("Relational model and SQL", 14, ["databases"]), ("Normalization", 10, ["databases"]),
              ("Transactions and recovery", 12, ["databases"]), ("Query optimisation", 9, ["databases"])],
    "CS304": [("Lexical analysis and finite automata", 15, ["compilers", "automata_languages"]),
              ("Parsing and context-free grammars", 15, ["compilers", "automata_languages"]),
              ("Code generation", 15, ["compilers"])],
}

PRACTICAL = ["programming", "algorithms_data_structures", "databases", "software_engineering"]
SYSTEMS = ["operating_systems", "computer_networks", "computer_architecture", "digital_logic"]
MATHS = ["linear_algebra", "calculus", "discrete_mathematics", "probability_statistics"]
THEORY = ["automata_languages", "computability_complexity", "logic"]


def area(name: str, minimum: int, topics: list[str], **more) -> dict:
    return {"name": name, "min_ects": str(minimum), "topics": topics, **more}


# University, programme, rules. All invented.
PROGRAMMES = [
    ("Demo Technical University North", "MSc Computer Science", {
        "areas": [area("Mathematics", 24, MATHS), area("Theoretical computer science", 9, THEORY),
                  area("Practical computer science", 30, PRACTICAL), area("Computer systems", 15, SYSTEMS)],
        "conditional": "none",
    }),
    ("Demo Technical University South", "MSc Informatics", {
        "areas": [
            area("Theoretical computer science", 20, THEORY, core=True),
            area("Practical computer science", 24, PRACTICAL, modules=[{
                "name": "Database systems", "ects": "6",
                "keywords": ["SQL", "normalization", "transaction*", "indexing"],
            }]),
            area("Mathematics", 20, MATHS),
            area("Distributed computing", 12, ["distributed_systems"]),
        ],
        "conditional": "allowed", "conditional_max": "15", "overlap": "discount", "min_transcript_ects": "225",
    }),
    ("Demo University East", "MSc Data Science", {
        "areas": [area("Mathematics", 35, MATHS, points="30"), area("Computing", 30, PRACTICAL, points="30"),
                  area("Data and machine learning", 20, ["machine_learning", "databases"], points="20",
                       takes_surplus=True)],
        "conditional": "none",
        "points": {"grade_max": "20", "grade_better_than": "2.5", "grade_step": "0.1", "pass_at": "90",
                   "fail_below": "40", "other_max": "30", "final_pass_at": "85"},
    }),
    # No rules: for trying "copy from another programme".
    ("Demo University West", "MSc Software Engineering", None),
]


def sign_in(http: httpx.Client) -> str | None:
    reply = http.post(f"{SUPABASE}/auth/v1/token?grant_type=password", headers={"apikey": PUBLISHABLE},
                      json={"email": EMAIL, "password": PASSWORD})
    return reply.json().get("access_token") if reply.status_code == 200 else None


def fill(api: httpx.Client) -> None:
    def call(method: str, path: str, **kwargs):
        reply = api.request(method, path, **kwargs)
        if reply.status_code >= 400:
            sys.exit(f"{method} {path} failed: {reply.status_code} {reply.text[:400]}")
        return reply.json() if reply.content else None

    call("POST", "/me/consent", json={"version": POLICY_VERSION})
    call("PATCH", "/me", json={
        "display_name": "Demo Germany", "country": "de",
        "intake": {"de": {"term": "winter", "year": 2027}},
        "study_field": "Computer Science", "onboarding_step": None,
    })
    call("PUT", "/profile/education/bachelor", json={
        "institution": "Example Institute of Technology", "board": "Example University",
        "stream": "B.Tech Computer Science and Engineering", "start_year": 2023, "end_year": 2027,
        "gpa_label": "SGPA", "total_semesters": 8,
    })
    call("PUT", "/profile/grading-scale", json={"entries": [{"grade": g, "points": p} for g, p in SCALE]})
    for number, courses in {**SEMESTERS, 7: SEVENTH}.items():
        call("PUT", f"/profile/semesters/{number}", json={
            "printed_gpa": two(gpa(courses)),
            "courses": [{"code": c, "name": n, "grade": g, "credits": cr, "grade_points": POINTS[g]}
                        for c, n, g, cr in courses],
        })

    call("PUT", "/credits/settings", json={"total_credits": "128"})
    for course in call("GET", "/credits")["courses"]:
        code, body = course["code"], {}
        if code in UNITS:
            body["units"] = [{"title": t, "hours": h, "topics": k} for t, h, k in UNITS[code]]
        elif code in TOPICS:
            keys = TOPICS[code]
            body["topics"] = [{"topic": k, "share": str(1 / len(keys))} for k in keys]
        if code == "CS307":
            body["repeat_percent"] = "40"
        if body:
            call("PATCH", f"/credits/courses/{course['course_id']}", json=body)

    saved = []
    for university, name, rules in PROGRAMMES:
        programme = call("POST", "/programmes", json={
            "university_name": university, "country": "de", "name": name, "degree": "MSc",
            "intake_term": "winter", "intake_year": 2027, "language": "English", "pass_grade": "4",
        })
        if rules:
            call("PUT", f"/programmes/{programme['id']}/credit-rules", json={
                **rules, "checked_on": str(date.today()), "source_url": "https://example.com/regulations",
                "notes": "Invented demo rules. Not from any real university.",
            })
        saved.append((university, programme["id"]))

    for university, programme_id in saved:
        result = call("GET", f"/programmes/{programme_id}/credit-match")
        points = result["points"]
        print(f"{university}: {result['outcome']}. {result['message']}"
              + (f" Points: {points['verdict']}, {points['total']}." if points else ""))


def main() -> None:
    if not SUPABASE.startswith(("http://127.0.0.1", "http://localhost")):
        sys.exit("Refusing to run: SUPABASE_URL is not a local Supabase.")
    admin = {"apikey": SECRET, "Authorization": f"Bearer {SECRET}"}
    with httpx.Client(timeout=60) as http:
        token = sign_in(http)
        if token:
            http.request("DELETE", f"{API}/settings/account", headers={"Authorization": f"Bearer {token}"},
                         json={"confirm_email": EMAIL}).raise_for_status()
        http.post(f"{SUPABASE}/auth/v1/admin/users", headers=admin, json={
            "email": EMAIL, "password": PASSWORD, "email_confirm": True,
            "user_metadata": {"name": "Demo Germany"},
        }).raise_for_status()
        token = sign_in(http)
        if not token:
            sys.exit("Could not sign in as the demo user.")
        fill(httpx.Client(base_url=API, headers={"Authorization": f"Bearer {token}"}, timeout=120))
    print(f"\nReady.\n  Email:    {EMAIL}\n  Password: {PASSWORD}")


if __name__ == "__main__":
    main()
