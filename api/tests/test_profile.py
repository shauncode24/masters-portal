"""Profile sections, documents and reading them. All documents here are synthetic."""

from datetime import date, timedelta
import json
import zipfile
from io import BytesIO

import httpx
import pytest
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from app.pipeline import files


@pytest.fixture(autouse=True)
def empty_queue(admin_db):
    admin_db.execute(
        "update app.job set status = 'failed', error = 'ParkedByTests' "
        "where status in ('queued', 'running')"
    )


MARKSHEET = [
    "SYNTHETIC BOARD OF EXAMINATIONS",
    "Secondary School Certificate",
    "Year of passing: 2019",
    "Code   Subject          Obtained   Maximum",
    "101 English 80 100",
    "102 Mathematics 95 100",
    "103 Science 90 100",
    "Total: 265",
    "Percentage: 88.33",
]


def pdf(lines, tables=None) -> bytes:
    output = BytesIO()
    page = canvas.Canvas(output, pagesize=A4)
    height = A4[1]
    for index, line in enumerate(lines):
        page.drawString(60, height - 60 - index * 22, line)
    if tables:
        columns = [60, 140, 300, 370, 430]
        rows = [420 - index * 22 for index in range(len(tables) + 1)]
        page.grid(columns, rows)
        for y, cells in zip(rows[1:], tables):
            for x, cell in zip(columns, cells):
                page.drawString(x + 4, y + 7, cell)
    page.save()
    return output.getvalue()


def picture(lines, fmt="PNG") -> bytes:
    # Greyscale levels: 255 is paper, 0 is ink.
    image = Image.new("L", (1400, 100 + 70 * len(lines)), 255)
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=40)
    for index, line in enumerate(lines):
        draw.text((60, 50 + index * 70), line, fill=0, font=font)
    output = BytesIO()
    image.save(output, fmt)
    return output.getvalue()


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json()


def upload(client, account, slot, data, name="scan.pdf", **form):
    return client.post(
        "/api/documents",
        headers=account.headers,
        data={"slot": slot, **form},
        files={"file": (name, data, "application/octet-stream")},
    )


def get_profile(client, account):
    return ok(client.get("/api/profile", headers=account.headers))


def put(client, account, path, body):
    return ok(client.put(f"/api/profile/{path}", headers=account.headers, json=body))


def level(profile, name):
    return next(e for e in profile["educations"] if e["level"] == name)


def origin(profile, record_id, field):
    return next(
        (
            p
            for p in profile["provenance"]
            if p["record_id"] == record_id and p["field"] == field
        ),
        None,
    )


# Sections ----------------------------------------------------------------------


def test_an_empty_profile_lists_every_section_and_upload(client, alice):
    profile = get_profile(client, alice)
    # The default is the US, so nothing that only Germany uses (the APS certificate) is listed.
    assert [s["key"] for s in profile["sections"]] == [
        "personal", "school10", "school12", "bachelor", "syllabus", "tests", "letters",
        "experience", "projects", "preferences",
    ]
    assert {s["status"] for s in profile["sections"]} == {"empty"}
    assert {u["slot"] for u in profile["uploads"]} >= {"school10", "school12", "sop"}
    assert "aps" not in {u["slot"] for u in profile["uploads"]}
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    german = get_profile(client, alice)
    assert "aps" in [s["key"] for s in german["sections"]]
    assert "aps" in {u["slot"] for u in german["uploads"]}
    assert not any(u["uploaded"] for u in profile["uploads"])


def test_passport_and_birth_date_are_stored_encrypted(client, admin_db, alice):
    profile = put(
        client, alice, "personal",
        {"legal_name": "Sam Test", "date_of_birth": "2001-02-03", "passport_number": "X1234567"},
    )
    assert profile["personal"]["date_of_birth"] == "2001-02-03"
    assert profile["personal"]["passport_number"] == "X1234567"

    stored = admin_db.execute(
        "select * from app.personal_detail where user_id = %s", [alice.id]
    ).fetchone()
    raw = bytes(stored["passport_number_enc"]) + bytes(stored["date_of_birth_enc"])
    assert b"X1234567" not in raw and b"2001" not in raw

    cleared = put(client, alice, "personal", {"legal_name": "Sam Test", "passport_number": ""})
    assert cleared["personal"]["passport_number"] is None
    assert cleared["personal"]["date_of_birth"] is None


def test_school_marks_are_calculated_and_mismatches_flagged(client, alice):
    body = {
        "board": "Some Board",
        "percentage_rule": "best_of",
        "best_n": 2,
        "printed_percentage": "90",
        "subjects": [
            {"name": "English", "marks": "80", "maximum": "100"},
            {"name": "Maths", "marks": "95", "maximum": "100"},
            {"name": "Science", "marks": "90", "maximum": "100"},
        ],
    }
    record = level(put(client, alice, "education/school10", body), "school10")
    assert record["percentage"]["value"] == "92.5"
    assert record["percentage"]["flags"][0]["code"] == "percentage_mismatch"
    assert [s["marks"] for s in record["subjects"]] == ["80", "95", "90"]

    # Editing one row keeps the ids of the others and drops the removed one.
    first, second = record["subjects"][:2]
    body["subjects"] = [{**first, "marks": "81"}, second]
    edited = level(put(client, alice, "education/school10", body), "school10")
    assert [s["id"] for s in edited["subjects"]] == [first["id"], second["id"]]
    assert edited["subjects"][0]["marks"] == "81"


def test_semesters_give_sgpa_and_cgpa(client, alice):
    put(client, alice, "grading-scale", {"entries": [{"grade": "o", "points": 10},
                                                      {"grade": "B", "points": 6}]})
    put(client, alice, "education/bachelor", {"total_semesters": 2, "gpa_label": "SGPI"})
    put(client, alice, "semesters/1", {
        "printed_gpa": "10",
        "courses": [{"name": "A", "grade": "O", "credits": 4}],
    })
    profile = put(client, alice, "semesters/2", {
        "courses": [{"name": "B", "grade": "B", "credits": None}],
    })
    assert profile["cgpa"]["value"] is None
    assert profile["semesters"][1]["gpa"]["flags"][0]["code"] == "credits_missing"

    course = profile["semesters"][1]["courses"][0]
    profile = put(client, alice, "semesters/2", {"courses": [{**course, "credits": 2}]})
    assert profile["cgpa"]["value"] == "8.667"
    assert level(profile, "bachelor")["gpa_label"] == "SGPI"
    assert [u["slot"] for u in profile["uploads"] if u["slot"].startswith("semester")] == [
        "semester:1", "semester:2",
    ]

    deleted = ok(client.delete("/api/profile/semesters/2", headers=alice.headers))
    assert [s["number"] for s in deleted["semesters"]] == [1]


def test_only_one_attempt_is_the_score_to_use(client, alice):
    first = ok(client.post("/api/profile/tests", headers=alice.headers,
                           json={"name": "IELTS", "score": "7", "use_score": True}), 201)
    second = ok(client.post("/api/profile/tests", headers=alice.headers,
                            json={"name": "ielts", "score": "7.5", "use_score": True,
                                  "expiry_date": "2000-01-01"}), 201)
    assert len(first["tests"]) == 1
    used = {t["score"]: (t["use_score"], t["expired"]) for t in second["tests"]}
    assert used == {"7": (False, False), "7.5": (True, True)}


def test_links_must_be_web_addresses(client, alice):
    body = {"kind": "project", "title": "Thing", "links": ["javascript:alert(1)"]}
    assert client.post("/api/profile/experience", headers=alice.headers,
                       json=body).status_code == 422
    body["links"] = ["https://example.test/thing"]
    saved = ok(client.post("/api/profile/experience", headers=alice.headers, json=body), 201)
    assert saved["experiences"][0]["links"] == body["links"]


def test_another_user_cannot_touch_my_entries(client, alice, bob):
    test = ok(client.post("/api/profile/tests", headers=alice.headers,
                          json={"name": "GRE"}), 201)["tests"][0]
    document = ok(upload(client, alice, "sop", pdf(["Statement"])), 201)["documents"][0]

    url = f"/api/documents/{document['id']}"
    box = {"page": 1, "x": 0, "y": 0, "width": 1, "height": 1}
    for response in (
        client.put(f"/api/profile/tests/{test['id']}", headers=bob.headers, json={"name": "GRE"}),
        client.delete(f"/api/profile/tests/{test['id']}", headers=bob.headers),
        client.get(f"{url}/link", headers=bob.headers),
        client.get(f"{url}/pages/1", headers=bob.headers),
        client.get(f"{url}/extraction", headers=bob.headers),
        client.post(f"{url}/read-region", headers=bob.headers, json=box),
        client.post(f"{url}/extract", headers=bob.headers),
        client.delete(url, headers=bob.headers),
        client.patch(url, headers=bob.headers, json={"title": "mine now"}),
        upload(client, bob, f"test:{test['id']}", pdf(["x"])),
        upload(client, bob, "sop", pdf(["x"]), replaces=document["id"]),
    ):
        assert response.status_code == 404, response.text
    assert get_profile(client, bob)["documents"] == []
    assert len(get_profile(client, alice)["documents"]) == 1


# Files ------------------------------------------------------------------------


def test_the_original_is_kept_and_can_be_replaced_and_deleted(client, auth, alice):
    original = pdf(["Statement one"])
    profile = ok(upload(client, alice, "sop", original, "My SOP.pdf"), 201)
    first = profile["documents"][0]
    assert (first["title"], first["mime_type"], first["page_count"]) == (
        "My SOP", "application/pdf", 1,
    )
    assert first["extraction"] == "none"
    assert next(u for u in profile["uploads"] if u["slot"] == "sop")["uploaded"]

    renamed = ok(client.patch(f"/api/documents/{first['id']}", headers=alice.headers,
                              json={"title": "Draft one"}))
    assert renamed["documents"][0]["title"] == "Draft one"

    link = ok(client.get(f"/api/documents/{first['id']}/link", headers=alice.headers))["url"]
    assert httpx.get(link).content == original

    page = client.get(f"/api/documents/{first['id']}/pages/1", headers=alice.headers)
    assert page.headers["content-type"] == "image/jpeg"
    assert client.get(f"/api/documents/{first['id']}/pages/2",
                      headers=alice.headers).status_code == 404

    replaced = ok(upload(client, alice, "sop", pdf(["Two"]), replaces=first["id"]), 201)
    [second] = replaced["documents"]
    assert second["id"] != first["id"]

    # The file waits in the bin; deleting it there removes it for good.
    assert len(list(auth.storage.paths(alice.id))) == 2
    [binned] = ok(client.get("/api/bin", headers=alice.headers))
    ok(client.delete(f"/api/bin/{binned['id']}", headers=alice.headers))
    assert len(list(auth.storage.paths(alice.id))) == 1


def test_no_older_versions_are_kept(client, alice):
    first = ok(upload(client, alice, "sop", pdf(["one"])), 201)["documents"][0]
    [second] = ok(upload(client, alice, "sop", pdf(["two"]), replaces=first["id"]), 201)["documents"]

    wrong = upload(client, alice, "lor", pdf(["x"]), replaces=second["id"])
    assert wrong.status_code == 400

    assert ok(client.delete(f"/api/documents/{second['id']}", headers=alice.headers))["documents"] == []


def test_heic_photos_are_kept_and_shown_as_jpeg(client, auth, alice):
    heic = picture(["PHOTO"], "HEIF")
    assert files.sniff(heic) == files.HEIC
    document = ok(upload(client, alice, "other", heic, "IMG_1.HEIC"), 201)["documents"][0]
    assert document["mime_type"] == "image/heic"
    stored = sorted(path.rsplit("/", 1)[1] for path in auth.storage.paths(alice.id))
    assert stored == ["original.heic", "view.jpg"]
    page = client.get(f"/api/documents/{document['id']}/pages/1", headers=alice.headers)
    assert page.status_code == 200


@pytest.mark.parametrize(
    "data,status",
    [(b"<html>not a pdf</html>", 415), (b"%PDF-1.4 broken", 415),
     (b"\x89PNG\r\n\x1a\nbroken", 415)],
)
def test_files_are_judged_by_their_content(client, auth, alice, data, status):
    assert upload(client, alice, "sop", data).status_code == status
    assert list(auth.storage.paths(alice.id)) == []


def test_size_and_storage_limits(client, app, alice, monkeypatch):
    monkeypatch.setattr(app.state.settings, "upload_limit_mb", 0)
    assert upload(client, alice, "sop", pdf(["x"])).status_code == 413
    monkeypatch.setattr(app.state.settings, "upload_limit_mb", 20)
    monkeypatch.setattr(app.state.settings, "storage_quota_mb", 0)
    refused = upload(client, alice, "sop", pdf(["x"]))
    assert refused.json()["detail"]["code"] == "storage_full"


def test_a_bad_slot_is_refused(client, alice):
    for slot in ("semester:99", "../x", "test:not-an-id"):
        assert upload(client, alice, slot, pdf(["x"])).status_code == 400


def test_the_export_holds_files_and_decrypted_values(client, worker, alice):
    put(client, alice, "personal", {"passport_number": "X7654321"})
    original = pdf(["Statement"])
    ok(upload(client, alice, "sop", original, "sop.pdf"), 201)
    job = ok(client.post("/api/settings/export", headers=alice.headers), 202)
    assert worker.run_once()

    download = client.get(f"/api/settings/export/{job['id']}/download", headers=alice.headers)
    with zipfile.ZipFile(BytesIO(download.content)) as archive:
        data = json.loads(archive.read("data.json"))
        name = next(n for n in archive.namelist() if n.startswith("files/sop/"))
        assert archive.read(name) == original
    assert data["tables"]["personal_detail"][0]["passport_number"] == "X7654321"
    assert "storage_path" not in data["tables"]["document"][0]


def test_deleting_the_account_removes_the_files(client, auth, admin_db, alice):
    ok(upload(client, alice, "sop", pdf(["x"])), 201)
    assert list(auth.storage.paths(alice.id))

    response = client.request("DELETE", "/api/settings/account", headers=alice.headers,
                              json={"confirm_email": alice.email})
    assert response.status_code == 204
    assert list(auth.storage.paths(alice.id)) == []
    assert admin_db.execute(
        "select 1 from app.document where user_id = %s", [alice.id]
    ).fetchone() is None


# Reading documents ------------------------------------------------------------


def read(client, worker, account, slot, data, name="scan.pdf"):
    profile = ok(upload(client, account, slot, data, name), 201)
    document = next(d for d in profile["documents"] if d["slot"] == slot)
    assert document["extraction"] == "queued"
    assert worker.run_once()
    profile = get_profile(client, account)
    return profile, next(d for d in profile["documents"] if d["id"] == document["id"])


def test_a_text_pdf_fills_the_marks(client, worker, alice):
    profile, document = read(client, worker, alice, "school10", pdf(MARKSHEET))
    assert document["extraction"] == "done", document["extraction_note"]

    record = level(profile, "school10")
    assert record["board"] == "SYNTHETIC BOARD OF EXAMINATIONS"
    assert (record["end_year"], record["printed_percentage"]) == (2019, "88.33")
    assert [(s["code"], s["name"], s["marks"]) for s in record["subjects"]] == [
        ("101", "English", "80"), ("102", "Mathematics", "95"), ("103", "Science", "90"),
    ]
    assert record["percentage"]["value"] == "88.333"
    assert record["percentage"]["flags"] == []

    source = origin(profile, record["subjects"][0]["id"], "marks")
    assert (source["source"], source["confirmed"], source["page"]) == ("extracted", False, 1)
    assert source["document_id"] == document["id"]


def test_a_scanned_image_is_read_by_ocr(client, worker, alice):
    profile, document = read(
        client, worker, alice, "school10", picture(MARKSHEET), "photo.png"
    )
    assert document["extraction"] == "done", document["extraction_note"]
    record = level(profile, "school10")
    assert [s["marks"] for s in record["subjects"]] == ["80", "95", "90"]


def test_extraction_never_replaces_what_the_user_settled(client, worker, alice):
    put(client, alice, "education/school10", {
        "board": "My own wording",
        "subjects": [{"name": "Mathematics", "marks": "96", "maximum": "100"}],
    })
    profile, document = read(client, worker, alice, "school10", pdf(MARKSHEET))

    record = level(profile, "school10")
    assert record["board"] == "My own wording"
    maths = next(s for s in record["subjects"] if s["name"] == "Mathematics")
    assert maths["marks"] == "96"
    assert maths["code"] == "102", "empty fields are still filled"
    assert len(record["subjects"]) == 3

    report = ok(client.get(f"/api/documents/{document['id']}/extraction",
                           headers=alice.headers))
    kept = {f["label"] for f in report if f["status"] == "kept"}
    assert kept == {"Board", "Mathematics: Marks"}


def test_a_replaced_or_deleted_marksheet_takes_its_values_with_it(client, worker, alice):
    profile, document = read(client, worker, alice, "school10", pdf(MARKSHEET))
    record = level(profile, "school10")
    subjects = record["subjects"]
    subjects[0]["marks"] = "82"
    body = {k: record[k] for k in ("board", "end_year", "printed_percentage")}
    # Saved and edited values go with the file too.
    put(client, alice, "education/school10", {**body, "institution": "Typed", "subjects": subjects})

    newer = [line.replace("Mathematics 95", "Mathematics 91") for line in MARKSHEET]
    replaced = ok(upload(client, alice, "school10", pdf(newer), replaces=document["id"]), 201)
    assert [d["id"] != document["id"] for d in replaced["documents"]] == [True]
    assert not [e for e in replaced["educations"] if e["level"] == "school10"]
    assert worker.run_once()
    again = level(get_profile(client, alice), "school10")
    assert [s["marks"] for s in again["subjects"]] == ["80", "91", "90"]
    assert again["institution"] != "Typed"

    [current] = get_profile(client, alice)["documents"]
    after = ok(client.delete(f"/api/documents/{current['id']}", headers=alice.headers))
    assert after["documents"] == []
    assert not [e for e in after["educations"] if e["level"] == "school10"]


def test_editing_and_confirming_protect_a_value_from_a_new_reading(client, worker, alice):
    profile, document = read(client, worker, alice, "school10", pdf(MARKSHEET))
    record = level(profile, "school10")
    subjects = record["subjects"]
    subjects[0]["marks"] = "82"
    body = {k: record[k] for k in ("board", "end_year", "printed_percentage")}
    profile = put(client, alice, "education/school10", {**body, "subjects": subjects})
    assert origin(profile, subjects[0]["id"], "marks")["source"] == "manual"

    confirmed = ok(client.post("/api/profile/confirm", headers=alice.headers, json={
        "record_type": "subject", "record_id": subjects[1]["id"]}))
    assert origin(confirmed, subjects[1]["id"], "marks")["confirmed"] is True

    ok(client.post(f"/api/documents/{document['id']}/extract", headers=alice.headers))
    assert worker.run_once()
    again = level(get_profile(client, alice), "school10")
    assert [s["marks"] for s in again["subjects"]] == ["82", "95", "90"]


def test_a_total_that_does_not_add_up_is_reported(client, worker, alice):
    lines = [line.replace("Total: 265", "Total: 300") for line in MARKSHEET]
    _, document = read(client, worker, alice, "school10", pdf(lines))
    assert "add up to 265" in document["extraction_note"]


def test_marks_above_the_maximum_are_marked_invalid(client, worker, alice):
    lines = [line.replace("English 80", "English 180") for line in MARKSHEET]
    profile, _ = read(client, worker, alice, "school10", pdf(lines))
    english = level(profile, "school10")["subjects"][0]
    assert origin(profile, english["id"], "marks")["valid"] is False


def test_a_ruled_table_fills_a_semester(client, worker, alice):
    data = pdf(
        ["SYNTHETIC UNIVERSITY", "Grade Card", "SGPA: 9.00", "Total Credits: 7"],
        [["Code", "Course Title", "Credits", "Grade"],
         ["CS101", "Programming", "4", "O"],
         ["MA101", "Calculus", "3", "A"]],
    )
    profile, document = read(client, worker, alice, "semester:1", data)
    assert document["extraction"] == "done", document["extraction_note"]
    semester = profile["semesters"][0]
    assert semester["printed_gpa"] == "9"
    assert [(c["code"], c["credits"], c["grade"]) for c in semester["courses"]] == [
        ("CS101", "4", "O"), ("MA101", "3", "A"),
    ]
    assert "add up" not in document["extraction_note"]


def test_a_replaced_or_deleted_semester_marksheet_takes_its_values_with_it(client, worker, alice):
    def card(sgpa, rows):
        return pdf(["SYNTHETIC UNIVERSITY", "Grade Card", f"SGPA: {sgpa}", "Total Credits: 7"],
                   [["Code", "Course Title", "Credits", "Grade"], *rows])

    old = card("9.00", [["CS101", "Programming", "4", "O"], ["MA101", "Calculus", "3", "A"]])
    profile, document = read(client, worker, alice, "semester:1", old)
    kept_id = profile["semesters"][0]["courses"][0]["id"]

    new = card("8.00", [["CS101", "Programming", "4", "A"], ["PH101", "Physics", "3", "B"]])
    replaced = ok(upload(client, alice, "semester:1", new, replaces=document["id"]), 201)
    assert replaced["semesters"][0]["printed_gpa"] is None
    assert {c["grade"] for c in replaced["semesters"][0]["courses"]} == {None}
    assert worker.run_once()
    again = get_profile(client, alice)
    semester = again["semesters"][0]
    assert semester["printed_gpa"] == "8"
    assert sorted((c["code"], c["grade"]) for c in semester["courses"]) == [("CS101", "A"), ("PH101", "B")]
    assert kept_id in [c["id"] for c in semester["courses"]], "a course in both files is the same course"

    [current] = again["documents"]
    after = ok(client.delete(f"/api/documents/{current['id']}", headers=alice.headers))
    assert after["documents"] == [] and after["semesters"] == []


def test_cgpa_can_be_the_plain_average_of_the_semesters(client, alice):
    put(client, alice, "semesters/1", {"printed_gpa": "8", "courses": []})
    put(client, alice, "semesters/2", {"printed_gpa": "9", "courses": []})
    ok(client.patch("/api/me", headers=alice.headers, json={"cgpa_method": "average"}))
    assert get_profile(client, alice)["cgpa"]["value"] == "8.5"
    put(client, alice, "semesters/2", {"printed_gpa": "10", "courses": []})
    assert get_profile(client, alice)["cgpa"]["value"] == "9"


def test_a_test_report_fills_its_test(client, worker, alice):
    test = ok(client.post("/api/profile/tests", headers=alice.headers,
                          json={"name": "IELTS"}), 201)["tests"][0]
    data = pdf(["SYNTHETIC LANGUAGE REPORT", "Test Date: 14/03/2026", "Listening 8.0",
                "Reading 7.5", "Overall Band 7.5"])
    profile, document = read(client, worker, alice, f"test:{test['id']}", data)
    assert document["extraction"] == "done", document["extraction_note"]
    filled = profile["tests"][0]
    assert (filled["test_date"], filled["score"]) == ("2026-03-14", "7.5")
    assert filled["sections"] == [
        {"name": "Listening", "score": "8.0"}, {"name": "Reading", "score": "7.5"},
    ]


def test_an_unrecognised_document_fills_nothing(client, worker, alice):
    profile, document = read(client, worker, alice, "school10", pdf(["Something else"]))
    assert document["extraction"] == "no_template"
    assert profile["educations"] == []


def test_without_a_template_nothing_is_queued(client, alice):
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    profile = ok(upload(client, alice, "aps", pdf(["x"])), 201)
    assert profile["documents"][0]["extraction"] == "no_template"


def test_a_box_on_the_page_can_be_read(client, alice):
    document = ok(upload(client, alice, "other", picture(["HELLO 4521"]), "a.png"),
                  201)["documents"][0]
    response = client.post(
        f"/api/documents/{document['id']}/read-region",
        headers=alice.headers,
        json={"page": 1, "x": 0, "y": 0, "width": 0.6, "height": 1},
    )
    assert "4521" in ok(response)["text"]
