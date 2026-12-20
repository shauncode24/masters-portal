"""Syllabus splitting, matching, linking and prerequisite areas. All text here is invented."""

from decimal import Decimal

import pytest

from app.pipeline import layout
from app.pipeline import areas
from app.pipeline import syllabus as rules
from app.pipeline import typed
from app.pipeline.read import Line
from app.services import eligibility
from tests.test_planner import add_programme
from tests.test_profile import get_profile, ok, pdf, put, upload


@pytest.fixture(autouse=True)
def empty_queue(admin_db):
    admin_db.execute(
        "update app.job set status = 'failed', error = 'ParkedByTests' "
        "where status in ('queued', 'running')"
    )


def text(raw: str) -> list[Line]:
    return [Line(1, line, 100.0) for line in raw.strip().splitlines()]


SYLLABUS = """
CONTENTS
CS101 Data Structures ........ 3
MA102 Engineering Mathematics II ........ 5
CS101 Data Structures
Module 1: arrays, linked lists, stacks and queues covered in detail.
Module 2: trees, graphs and sorting algorithms with complexity analysis.
Course Code: MA102
Course Title: Engineering Mathematics II
Linear algebra, matrices and vector calculus. Differential equations of first order.
18CS51 - Operating Systems
Processes, scheduling, deadlocks and memory management. Prerequisites: CS101.
"""


# Splitting ----------------------------------------------------------------------------------


def test_sections_are_cut_at_course_code_headings():
    sections = rules.split(text(SYLLABUS))
    assert [(s.code, s.title) for s in sections] == [
        ("CS101", "Data Structures"),
        ("MA102", "Engineering Mathematics II"),
        ("18CS51", "Operating Systems"),
    ]
    # The original wording is kept, and a mention of CS101 in running text is not a heading.
    assert "Prerequisites: CS101." in sections[2].body
    assert sections[0].body.startswith("Module 1: arrays")


def test_a_contents_entry_does_not_become_a_section():
    sections = rules.split(text("CS101 Data Structures ..... 3\nCS102 Algorithms ..... 4"))
    assert sections == []


def test_text_without_headings_gives_nothing():
    assert rules.split(text("Welcome to the department.\nThis booklet describes the courses.")) == []


# Each course under a header row, after scheme tables that also start lines with codes.
BOOKLET = """
PO1 Engineering Knowledge: apply mathematics to complex problems
Course Code Name of the Course Teaching Total Credit
999U01C101 Applied Widgets - I 3 0 1
Course Code Name of the Course
999U01C101 Applied Widgets - I
Matrices, rank and differential equations, taught over forty five hours.
Booklet v2 Page 4 of 9
Course Code Name of the Course
999U01C201
Applied Widgets - II
Laplace transforms and Fourier series, taught over forty five hours.
"""


def test_header_rows_mark_the_courses_when_a_booklet_has_them():
    sections = rules.split(text(BOOKLET))
    assert [(s.code, s.title) for s in sections] == [
        ("999U01C101", "Applied Widgets - I"),
        ("999U01C201", "Applied Widgets - II"),
    ]
    assert "Page 4" not in sections[0].body and "Course Code" not in sections[0].body


def test_a_subject_and_its_tutorial_share_one_code():
    courses = [
        rules.Course("tutorial", "999U01C101", "Applied Widgets - I Tutorial"),
        rules.Course("theory", "999U01C101", "Applied Widgets - I"),
    ]
    links = rules.match(rules.split(text(BOOKLET)), courses)
    # The theory row is linked, and the second year's section does not take the tutorial.
    assert {i: link.course_id for i, link in links.items()} == {0: "theory"}


# Matching -----------------------------------------------------------------------------------


COURSES = [
    rules.Course("a", "CS101", "Data Structures"),
    rules.Course("b", "MA101", "Engineering Mathematics I"),
    rules.Course("c", None, "Operating Systems"),
    rules.Course("d", "MA102", "Advanced Calculus"),
]


def test_exact_code_is_matched_and_a_similar_name_is_only_suggested():
    links = rules.match(rules.split(text(SYLLABUS)), COURSES)
    assert (links[0].course_id, links[0].status, links[0].method) == ("a", "auto", "code")
    # MA102 carries a different name in the marksheet, so a person decides.
    assert links[1].course_id == "d" and links[1].status == "suggested"
    assert (links[2].course_id, links[2].status, links[2].method) == ("c", "suggested", "name")


def test_numbered_courses_are_not_confused():
    assert rules.similarity("Engineering Mathematics II", "Engineering Mathematics I") <= 0.5
    sections = [rules.Section("", "Engineering Mathematics II", "", 1, 1)]
    assert rules.match(sections, [COURSES[1]]) == {}


def test_a_course_goes_to_only_one_section():
    sections = [
        rules.Section("CS101", "Data Structures", "", 1, 1),
        rules.Section("", "Data Structures", "", 2, 2),
    ]
    links = rules.match(sections, [COURSES[0]])
    assert list(links) == [0]


# Areas --------------------------------------------------------------------------------------


def test_areas_show_where_they_came_from():
    courses = [
        areas.CourseText("1", "MA102", "Engineering Mathematics II", 2, 4,
                         "Linear algebra, matrices and vector calculus. Calculus."),
        areas.CourseText("2", "CS1", "C++ Programming", 1, 3),
        areas.CourseText("3", "CH1", "Chemistry", 1, None, "mentions probability once"),
    ]
    found = areas.suggest(courses)
    maths = found["mathematics"][0]
    assert (maths.source, maths.strength) == ("syllabus", "strong")
    assert ("calculus", 2) in maths.keywords
    programming = found["programming"][0]
    assert (programming.source, programming.strength) == ("name", "strong")
    assert found["probability_statistics"][0].strength == "weak"
    assert "databases" not in found


# Requirement check --------------------------------------------------------------------------


def area_requirement(**values):
    return {"kind": "subject_area", "subject_area": "mathematics", "min_value": None, **values}


def test_a_subject_area_requirement_is_never_decided_by_keywords():
    facts = eligibility.Facts(has_courses=True)
    facts.areas["mathematics"] = eligibility.AreaFact(
        "Mathematics", ["MA102 Engineering Mathematics II (4 credits, syllabus)"], Decimal(4), 0
    )
    verdict, message = eligibility._compare(area_requirement(min_value=Decimal(12)), facts)
    assert verdict == "verify"
    assert "MA102" in message and "4 credits; 12 asked" in message
    assert eligibility._compare(area_requirement(), eligibility.Facts())[0] == "verify"
    none = eligibility.Facts(has_courses=True)
    assert "No subject in your profile mentions mathematics" in eligibility._compare(
        area_requirement(), none
    )[1]


# Through the API ----------------------------------------------------------------------------


def semester(client, account):
    put(client, account, "semesters/1", {"courses": [
        {"code": "CS101", "name": "Data Structures", "credits": "4"},
        {"code": "MA102", "name": "Advanced Calculus", "credits": "4"},
        {"code": "PH100", "name": "Physics Lab", "credits": "2"},
    ]})
    return {c["code"]: c["id"] for c in get_profile(client, account)["semesters"][0]["courses"]}


def syllabus(client, account):
    return ok(client.get("/api/syllabus", headers=account.headers))


def test_upload_splits_matches_and_flags(client, worker, alice):
    ids = semester(client, alice)
    lines = [row for row in SYLLABUS.strip().splitlines() if "....." not in row][1:]
    ok(upload(client, alice, "syllabus", pdf(lines), "booklet.pdf"), 201)
    assert worker.run_once()

    overview = syllabus(client, alice)
    assert overview["files"][0]["extraction"] == "done"
    assert overview["files"][0]["sections"] == 3
    by_code = {s["code"]: s for s in overview["sections"]}
    assert by_code["CS101"]["status"] == "auto" and by_code["CS101"]["course_id"] == ids["CS101"]
    assert by_code["MA102"]["status"] == "suggested"
    assert by_code["MA102"]["suggested_course_id"] == ids["MA102"]
    assert by_code["18CS51"]["status"] == "unmatched"
    # The suggestion is not a link yet, so the subject still has no syllabus.
    status = {c["code"]: c["status"] for c in overview["courses"]}
    assert status == {"CS101": "covered", "MA102": "to_confirm", "PH100": "missing"}
    assert overview["counts"]["to_confirm"] == 1

    detail = ok(client.get(f"/api/syllabus/sections/{by_code['CS101']['id']}", headers=alice.headers))
    assert "arrays, linked lists" in detail["body"]

    confirmed = ok(client.post(
        f"/api/syllabus/sections/{by_code['MA102']['id']}/confirm", headers=alice.headers
    ))
    got = next(s for s in confirmed["sections"] if s["code"] == "MA102")
    assert (got["status"], got["course_id"], got["decided"]) == ("confirmed", ids["MA102"], True)
    maths = next(a for a in confirmed["areas"] if a["key"] == "mathematics")
    assert maths["evidence"][0]["source"] == "syllabus"
    assert maths["credits"] == "4"


def test_a_tutorial_row_takes_the_syllabus_of_its_code(client, worker, alice):
    put(client, alice, "semesters/1", {"courses": [
        {"code": "999U01C101", "name": "Applied Widgets - I", "credits": "3"},
        {"code": "999U01C101", "name": "Applied Widgets - I Tutorial", "credits": "1"},
    ]})
    ok(upload(client, alice, "syllabus", pdf(BOOKLET.strip().splitlines())), 201)
    worker.run_once()
    overview = syllabus(client, alice)
    assert [c["status"] for c in overview["courses"]] == ["covered", "covered"]
    assert overview["courses"][0]["section_ids"] == overview["courses"][1]["section_ids"]
    maths = next(a for a in overview["areas"] if a["key"] == "mathematics")
    assert maths["credits"] == "4"


def test_a_marksheet_added_later_finds_its_syllabus(client, worker, alice):
    ok(upload(client, alice, "syllabus", pdf(BOOKLET.strip().splitlines())), 201)
    worker.run_once()
    assert {s["status"] for s in syllabus(client, alice)["sections"]} == {"unmatched"}

    put(client, alice, "semesters/2", {"courses": [
        {"code": "999U01C201", "name": "Applied Widgets - II", "credits": "3"},
    ]})
    by_code = {s["code"]: s for s in syllabus(client, alice)["sections"]}
    assert by_code["999U01C201"]["status"] == "auto"
    assert by_code["999U01C101"]["status"] == "unmatched"


def test_a_deleted_section_stays_deleted(client, worker, alice, bob):
    profile = ok(upload(client, alice, "syllabus", pdf(BOOKLET.strip().splitlines())), 201)
    worker.run_once()
    gone = syllabus(client, alice)["sections"][0]
    url = f"/api/syllabus/sections/{gone['id']}"
    assert client.delete(url, headers=bob.headers).status_code == 404
    after = ok(client.delete(url, headers=alice.headers))
    assert [s["code"] for s in after["sections"]] == ["999U01C201"]
    assert after["files"][0]["sections"] == 1

    client.post(f"/api/syllabus/documents/{profile['documents'][0]['id']}/split", headers=alice.headers)
    worker.run_once()
    put(client, alice, "semesters/1", {"courses": [
        {"code": "999U01C101", "name": "Applied Widgets - I", "credits": "3"},
    ]})
    assert [s["code"] for s in syllabus(client, alice)["sections"]] == ["999U01C201"]
    assert client.get(url, headers=alice.headers).status_code == 404


def test_a_decision_survives_splitting_again(client, worker, alice):
    ids = semester(client, alice)
    lines = [row for row in SYLLABUS.strip().splitlines() if "....." not in row][1:]
    profile = ok(upload(client, alice, "syllabus", pdf(lines)), 201)
    document = profile["documents"][0]["id"]
    worker.run_once()
    sections = {s["code"]: s for s in syllabus(client, alice)["sections"]}

    # The user links the operating systems section to a different subject, and refuses CS101.
    ok(client.put(f"/api/syllabus/sections/{sections['18CS51']['id']}/link",
                  headers=alice.headers, json={"course_id": ids["PH100"]}))
    ok(client.put(f"/api/syllabus/sections/{sections['CS101']['id']}/link",
                  headers=alice.headers, json={"course_id": None}))

    assert client.post(f"/api/syllabus/documents/{document}/split", headers=alice.headers).status_code == 202
    worker.run_once()

    again = syllabus(client, alice)
    assert len(again["sections"]) == 3
    by_code = {s["code"]: s for s in again["sections"]}
    assert (by_code["18CS51"]["status"], by_code["18CS51"]["course_id"]) == ("confirmed", ids["PH100"])
    assert (by_code["CS101"]["status"], by_code["CS101"]["course_id"]) == ("unmatched", None)


def test_deleting_a_subject_leaves_its_section_unmatched(client, worker, alice):
    semester(client, alice)
    ok(upload(client, alice, "syllabus", pdf(["CS101 Data Structures", "Arrays and lists in detail, with stacks and queues."])), 201)
    worker.run_once()
    assert syllabus(client, alice)["sections"][0]["status"] == "auto"
    ok(client.delete("/api/profile/semesters/1", headers=alice.headers))
    assert syllabus(client, alice)["sections"][0]["status"] == "unmatched"


def test_a_file_with_no_headings_says_so(client, worker, alice):
    ok(upload(client, alice, "syllabus", pdf(["Welcome.", "A booklet without course headings."])), 201)
    worker.run_once()
    file = syllabus(client, alice)["files"][0]
    assert file["extraction"] == "done" and "No course-code headings" in file["note"]


def test_nobody_else_can_read_or_change_it(client, worker, alice, bob):
    ids = semester(client, alice)
    ok(upload(client, alice, "syllabus", pdf(["CS101 Data Structures", "Arrays and lists in detail, with stacks and queues."])), 201)
    worker.run_once()
    section = syllabus(client, alice)["sections"][0]["id"]

    assert syllabus(client, bob)["sections"] == []
    assert client.get(f"/api/syllabus/sections/{section}", headers=bob.headers).status_code == 404
    assert client.put(f"/api/syllabus/sections/{section}/link", headers=bob.headers,
                      json={"course_id": None}).status_code == 404
    assert client.post(f"/api/syllabus/sections/{section}/confirm", headers=bob.headers).status_code == 404
    # Bob cannot point a section of his own at Alice's subject either.
    semester(client, bob)
    ok(upload(client, bob, "syllabus", pdf(["ZZ999 Other", "Text of another course in some detail here."])), 201)
    worker.run_once()
    mine = syllabus(client, bob)["sections"][0]["id"]
    assert client.put(f"/api/syllabus/sections/{mine}/link", headers=bob.headers,
                      json={"course_id": ids["CS101"]}).status_code == 404


def test_a_programme_can_ask_for_a_subject_area(client, worker, alice):
    semester(client, alice)
    ok(upload(client, alice, "syllabus", pdf(["MA102 Engineering Mathematics II", "Linear algebra, matrices and calculus in detail."])), 201)
    worker.run_once()
    pid = add_programme(client, alice)["id"]
    added = client.post(f"/api/programmes/{pid}/requirements", headers=alice.headers,
                        json={"kind": "subject_area", "label": "Mathematics, 12 credits",
                              "subject_area": "mathematics", "min_value": "12"})
    assert added.status_code in (200, 201), added.text
    requirement = ok(client.get(f"/api/programmes/{pid}", headers=alice.headers))["requirements"][0]
    assert requirement["verdict"] == "verify" and "MA102" in requirement["message"]
    bad = client.post(f"/api/programmes/{pid}/requirements", headers=alice.headers,
                      json={"kind": "subject_area", "label": "x", "subject_area": "cooking"})
    assert bad.status_code == 422


# Added by hand -------------------------------------------------------------------------------

PASTED = """
SVU- KJSCE 2023_1.0 T Y B Tech COMP BoS
Course Objectives: To introduce widgets.
Module Unit Contents No of CO
No. No. Hrs.
1 Widgets 06 CO1
1.1 Kinds of widgets
and their uses
SVU- KJSCE 2023_1.0 T Y B Tech COMP BoS
1.2 Testing widgets
2 Gadgets 08 CO2
2.1 Gadget design
Total 14 --
Reference Books
Sr. Name/s of Author/s Title of Book Publisher Edition/
1 A. Person All About Widgets Press 2020
"""


def test_pasted_text_is_laid_out_without_headers_or_books():
    found = typed.blocks(PASTED)
    table = next(b for b in found if b["kind"] == "table")
    rows = [[c["text"] for c in r] for r in table["rows"]]
    assert rows[1] == ["1", "Widgets", "06", "CO1"]
    assert rows[2] == ["", "1.1", "Kinds of widgets and their uses", "", ""]
    assert rows[4] == ["2", "Gadgets", "08", "CO2"]
    assert rows[-1] == ["Total", "14", ""]
    flat = str(found)
    assert "SVU" not in flat and "Books" not in flat and "Press" not in flat
    # The same text with its line breaks lost.
    one_line = typed.blocks(" ".join(PASTED.split("SVU")[1].split("\n")[1:]))
    squashed = next(b for b in one_line if b["kind"] == "table")
    assert [c["text"] for c in squashed["rows"][1]] == ["1", "Widgets", "06", "CO1"]


def test_a_syllabus_added_by_hand_is_linked_and_private(client, worker, alice, bob):
    semester(client, alice)
    course = ok(client.get("/api/syllabus", headers=alice.headers))["courses"][0]
    path = f"/api/syllabus/courses/{course['id']}/typed"
    assert client.post(path, headers=bob.headers, json={"text": PASTED}).status_code == 404
    client.post(path, headers=alice.headers, json={"text": "An older one."})
    data = ok(client.post(path, headers=alice.headers, json={"text": PASTED}))
    row = next(c for c in data["courses"] if c["id"] == course["id"])
    assert row["status"] == "covered" and len(row["section_ids"]) == 1
    detail = ok(client.get(f"/api/syllabus/sections/{row['section_ids'][0]}", headers=alice.headers))
    assert detail["document_id"] is None and "SVU" not in detail["body"]
    assert any(b["kind"] == "table" for b in detail["blocks"])
    assert ok(client.get("/api/syllabus", headers=bob.headers))["sections"] == []


def test_a_picture_is_read_for_checking(client, alice):
    files = {"file": ("notes.txt", b"not a picture", "text/plain")}
    assert client.post("/api/syllabus/typed/read", headers=alice.headers, files=files).status_code == 415


def test_a_section_can_be_corrected_and_restored(client, worker, alice, bob):
    semester(client, alice)
    course = ok(client.get("/api/syllabus", headers=alice.headers))["courses"][0]
    data = ok(client.post(
        f"/api/syllabus/courses/{course['id']}/typed", headers=alice.headers, json={"text": PASTED}
    ))
    section = next(c for c in data["courses"] if c["id"] == course["id"])["section_ids"][0]
    path = f"/api/syllabus/sections/{section}/text"
    blocks = [{"kind": "text", "heading": "Fixed", "lines": ["My own words."], "rows": []}]
    assert client.put(path, headers=bob.headers, json={"blocks": blocks}).status_code == 404
    assert client.delete(path, headers=bob.headers).status_code == 404
    detail = ok(client.put(path, headers=alice.headers, json={"blocks": blocks}))
    assert detail["edited"] and detail["blocks"] == blocks
    assert detail["body"] == "Fixed\nMy own words."
    restored = ok(client.delete(path, headers=alice.headers))
    assert not restored["edited"] and "Widgets" in restored["body"]


def test_a_heading_set_inside_its_column_adds_no_columns():
    head = [(70, 107, "Module"), (118, 143, "Unit"), (153, 447, "Contents"), (458, 490, "Hrs"), (501, 525, "CO")]
    module = [(65, 113, "1"), (113, 453, "Numbers"), (453, 495, "12"), (495, 531, "CO1")]
    unit = [(113, 148, "1.1"), (148, 453, "Theorem")]
    total = [(66, 453, "Total"), (453, 495, "45"), (495, 530, "--")]
    grid = layout._grid([head, module, unit, total])
    assert [sum(cell["span"] for cell in row) for row in grid] == [5, 5, 5, 5]
    assert [cell["text"] for cell in grid[0]] == ["Module", "Unit", "Contents", "Hrs", "CO"]
    assert [(cell["text"], cell["span"]) for cell in grid[3]] == [("Total", 3), ("45", 1), ("--", 1)]

