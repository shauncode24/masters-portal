"""Laying a syllabus page out again as tables and paragraphs. All text here is invented."""

from io import BytesIO

from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet

from app.pipeline import layout


def booklet() -> bytes:
    styles = getSampleStyleSheet()
    ruled = TableStyle([("GRID", (0, 0), (-1, -1), 0.5, "black")])
    out = BytesIO()
    story = []
    for code, name in (("999U01C101", "Widgets"), ("999U01C102", "Gadgets")):
        story += [
            Table([["Course Code", "Name of the Course"], [code, name]], style=ruled),
            Paragraph("", styles["Normal"]),
            Table([["Unit", "Contents"], ["1.1", f"All about {name}"]], style=ruled, spaceBefore=12),
            Table(
                [[f"Course Objectives:\nTo study {name}."], ["Course pre-requisites: Nil"]],
                style=ruled, spaceBefore=12,
            ),
        ]
    SimpleDocTemplate(out).build(story)
    return out.getvalue()


def test_one_course_keeps_its_tables_and_stops_at_the_next():
    found = layout.blocks(booklet(), 1, 1, "999U01C101")
    assert [b["kind"] for b in found] == ["table", "text", "text"]
    assert [[c["text"] for c in row] for row in found[0]["rows"]] == [
        ["Unit", "Contents"], ["1.1", "All about Widgets"],
    ]
    assert found[2]["lines"] == ["Nil"]
    assert found[1] == {"kind": "text", "heading": "Course Objectives", "lines": ["To study Widgets."]}


def test_pages_without_the_course_table_give_nothing():
    assert layout.blocks(booklet(), 1, 1, "999U01C999") == []
