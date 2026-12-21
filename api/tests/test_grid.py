"""Reading a ruled marksheet table cell by cell. All values here are invented."""

import shutil
from pathlib import Path

import pytest
from PIL import Image, ImageDraw, ImageFont

from app.pipeline import grid, templates
from app.pipeline.read import Page, _read

TEMPLATES = templates.load_templates(Path(__file__).parents[1] / "templates")
CARD = next(t for t in TEMPLATES if t.rows and t.rows.grid)
TESSERACT = shutil.which("tesseract")


def extract(cells):
    return read(cells).rows


def read(cells, again=None):
    header = ["Code", "Name", "Credits", "a", "b", "c", "Points", "CxG"]
    page = Page(1, grid=[header, *cells], grid_again=["Code", *(again or [c[0] for c in cells])])
    return templates.extract(CARD, [], [page])


def values(row):
    return {name: found.text for name, found in row.items()}


def test_cells_become_course_rows_and_misreads_are_repaired():
    rows = extract([
        ["999006C101", "Applied Widgets - I I", "3", "oO", "-", '"3', "10", "30"],
        ["999U006T101", "Widget Talk", "2", "-", "At", "2", "9", "18"],
        ["TOTAL", "", "5", "", "", "5", "", "48"],
    ])
    assert [values(r) for r in rows] == [
        {"code": "999U06C101", "name": "Applied Widgets - II", "credits": "3",
         "grade": "O", "grade_points": "10"},
        {"code": "999U06T101", "name": "Widget Talk", "credits": "2",
         "grade": "A+", "grade_points": "9"},
    ]


def test_a_cell_that_is_not_a_value_is_left_out():
    row = values(extract([["999U06C101", "Widgets", "UNIVE", "vee", "", "3", "10", "30"]])[0])
    assert "credits" not in row and "grade" not in row


def test_a_stray_mark_in_one_reading_of_a_code_is_not_a_doubt():
    cells = [
        ["999U06L101", "Widgets", "3", "O", "", "3", "10", "30"],
        ["999U061L.102", "Gadgets", "3", "O", "", "3", "10", "30"],
        ["999U06L103", "Sprockets", "3", "O", "", "3", "10", "30"],
    ]
    result = read(cells, again=["999U061L.101", "999U06L102", "999U061.103"])
    assert [r["code"].text for r in result.rows] == ["999U06L101", "999U06L102", "999U06L103"]
    assert "Check these rows" not in " ".join(result.problems)


def test_a_credit_only_course_and_the_table_total():
    cells = [
        ["999U06C101", "Widgets", "3", "@", "-", "3", "10", "30"],
        ["999U06H5XX", "Online Courses", "3!", "--", "--", "3!", "--", "--"],
        ["", "TOTAL", "6", "", "", "6", "", "30"],
    ]
    result = read(cells)
    assert [(r["grade"].text, r["credits"].text) for r in result.rows] == [("O", "3"), ("Credit", "3")]
    assert "grade_points" not in result.rows[1]
    assert not result.problems
    short = read([cells[0], cells[2]])
    assert "add up to 3, but the document prints 6" in " ".join(short.problems)
    assert "could not be read" in " ".join(read(cells[:2]).problems)


def test_every_doubtful_row_is_named():
    result = read(
        [
            ["999U06C101", "Widgets", "3", "O", "-", "3", "10", "30"],
            ["999U06C102", "Gadgets", "3", "", "", "3", "10", "30"],
            ["999U06C103", "Sprockets", "3", "O", "", "3", "20", "30"],
            ["999U06C104", "Levers", "1", "O", "", "1", "10", "10"],
            # An unreadable code does not lose a row whose numbers agree.
            ["99?", "Pulleys", "2", "O", "", "2", "9", "18"],
        ],
        again=["999U06C101", "999U06C102", "999U06C103", "999U06C164", "99?"],
    )
    assert [r["name"].text for r in result.rows] == [
        "Widgets", "Gadgets", "Sprockets", "Levers", "Pulleys",
    ]
    note = " ".join(result.problems)
    assert "Widgets" not in note
    assert "Gadgets (grade not read)" in note
    assert "Sprockets (credits, points and their product disagree)" in note
    assert "Levers (code read two different ways)" in note
    assert "Pulleys (code looks wrong)" in note


@pytest.mark.skipif(TESSERACT is None, reason="Tesseract is not installed")
def test_a_ruled_table_is_found_and_read():
    page = Image.new("RGB", (2000, 2800), "white")
    draw = ImageDraw.Draw(page)
    font = ImageFont.load_default(size=36)
    columns = [100, 420, 1100, 1300, 1500, 1700]
    table = [
        ["CS101", "Data Widgets", "3", "10", "30"],
        ["CS102", "Widget Theory", "4", "9", "36"],
        ["CS103", "Widget Practice", "1", "8", "8"],
    ]
    for i in range(len(table) + 1):
        draw.line([(columns[0], 400 + i * 90), (columns[-1], 400 + i * 90)], fill=0, width=3)
    for x in columns:
        draw.line([(x, 400), (x, 400 + len(table) * 90)], fill=0, width=3)
    for r, row in enumerate(table):
        for c, text in enumerate(row):
            draw.text((columns[c] + 30, 420 + r * 90), text, font=font, fill=0)
    # A lean too small for page straightening must not break the rules.
    page = page.rotate(0.2, resample=Image.Resampling.BICUBIC, fillcolor="white")
    cells, again = grid.read_table(page, lambda image, mode: _read(image, TESSERACT, mode))
    # The table, its cells and its rows must be found. The case of the letters in a code is left
    # out: Tesseract versions differ on "CS" against "Cs", and the templates settle codes.
    fold = lambda rows: [[row[0].upper(), *row[1:]] for row in rows]  # noqa: E731
    assert fold(cells) == fold(table)
    assert [code.upper() for code in again] == [row[0] for row in table]
