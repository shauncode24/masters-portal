"""Reading scans: tinted and ruled pages, tilted photos, and the issuer templates in
api/templates run against invented OCR output. No database is needed. Nothing here comes
from a real document."""

from io import BytesIO
from pathlib import Path

import numpy as np
import pytest
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from app.pipeline import read
from app.pipeline.prepare import cleaned, straightened, tilt
from app.pipeline.boxes import find_boxes
from app.pipeline.read import Line, Page, Word, lines, ocr_words, read_pages
from app.pipeline.templates import _repair, classify, extract, load_templates

TESSERACT = "tesseract"
REAL_TEMPLATES = Path(__file__).parents[1] / "templates"


def texts(words):
    return [line.text for line in lines([Page(1, words)])]


def has_row(rows, *tokens):
    return any(all(t in row.replace("|", " ").split() for t in tokens) for row in rows)


# Repairing lookalike characters ------------------------------------------------------

CODE = r"\d{3}U\d{2}[A-HJ-NP-Z]\d{3}"


def test_a_code_is_repaired_when_exactly_one_fix_fits():
    assert _repair("2160061106", CODE) == "216U06L106"
    assert _repair("216U06C101", CODE) == "216U06C101"


def test_a_code_is_left_alone_when_no_fix_or_several_fit():
    assert _repair("HELLO", CODE) == "HELLO"
    # A character with no lookalike cannot be repaired.
    assert _repair("A?", "A[12]") == "A?"
    # Q could be 0 or O, and both fit, so neither is chosen.
    assert _repair("Qx", "[0O]x") == "Qx"


def test_a_grade_read_as_letters_is_repaired():
    for misread in ("Al", "At", "Ai", "A|"):
        assert _repair(misread, "[A-E][12]") == "A1"


# Comparing readings -------------------------------------------------------------------


def word(text, middle, x=0.1, confidence=95.0, half=0.005):
    return Word(text, x, middle - half, x + 0.05, middle + half, confidence)


def test_the_stronger_reading_of_each_row_wins_and_stays_one_row():
    clear = [word("0580", 0.30), word("Mathematics", 0.30, 0.2), word("95", 0.302, 0.6)]
    muddy = [word("0580", 0.30, confidence=80), word("Maths", 0.30, 0.2, confidence=30)]
    other = [word("0620", 0.40, confidence=90), word("Chemistry", 0.40, 0.2, confidence=90)]
    rows = texts(read._best_rows([muddy + other, clear]))
    assert rows == ["0580 Mathematics 95", "0620 Chemistry"]


def test_a_tall_stray_mark_does_not_split_a_row():
    row = [word("301", 0.3), word("ENGLISH", 0.3, 0.2), word("097", 0.3, 0.6)]
    stray = Word("S", 0.01, 0.28, 0.02, 0.32, 20.0)
    assert texts(row + [stray]) == ["S 301 ENGLISH 097"]


def test_borders_and_replacement_characters_are_not_words(monkeypatch):
    header = "level\tpage\tblock\tpar\tline\tword\tleft\ttop\twidth\theight\tconf\ttext"

    def row(text, conf="90"):
        return f"5\t1\t1\t1\t1\t1\t10\t10\t30\t20\t{conf}\t{text}"

    output = "\n".join([header, row("|"), row("�"), row("="), row("Maths"), row("95")])
    monkeypatch.setattr(read, "_tesseract", lambda *args: output)
    words = read._read(Image.new("L", (100, 100)), "unused", 6)
    assert [w.text for w in words] == ["Maths", "95"]


# Real OCR on synthetic scans ----------------------------------------------------------

TABLE = [
    ("101", "English", "80", "100"),
    ("102", "Mathematics", "95", "100"),
    ("103", "Science", "90", "100"),
    ("104", "History", "71", "100"),
]


def draw_table(paper, ink, rule) -> Image.Image:
    image = Image.new("RGB", (1500, 900), paper)
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=44)
    x_edges = [60, 260, 800, 1060, 1380]
    top = 100
    step = 110
    for i in range(len(TABLE) + 1):
        draw.line([(x_edges[0], top + i * step), (x_edges[-1], top + i * step)], fill=rule, width=4)
    for x in x_edges:
        draw.line([(x, top), (x, top + len(TABLE) * step)], fill=rule, width=4)
    for i, cells in enumerate(TABLE):
        for x, cell in zip(x_edges, cells):
            draw.text((x + 22, top + i * step + 28), cell, fill=ink, font=font)
    return image


def test_a_ruled_table_on_tinted_paper_reads_row_by_row():
    image = draw_table(paper=(255, 205, 205), ink=(20, 20, 20), rule=(200, 60, 60))
    rows = texts(ocr_words(image, TESSERACT))
    for cells in TABLE:
        assert has_row(rows, *cells), (cells, rows)


def test_a_tilted_photo_still_reads_row_by_row():
    level = draw_table(paper=(250, 250, 250), ink=(20, 20, 20), rule=(120, 120, 120))
    tilted = level.rotate(3, resample=Image.Resampling.BICUBIC, expand=True,
                          fillcolor=(250, 250, 250))
    assert 2.0 <= abs(tilt(tilted)) <= 4.0
    rows = texts(ocr_words(tilted, TESSERACT))
    for cells in TABLE:
        assert has_row(rows, *cells), (cells, rows)


def test_a_straight_page_is_not_turned():
    level = draw_table(paper=(250, 250, 250), ink=(20, 20, 20), rule=(120, 120, 120))
    assert tilt(level) == 0.0
    assert straightened(level) is level


def test_cleaning_drops_tint_and_ruled_lines():
    image = draw_table(paper=(255, 205, 205), ink=(20, 20, 20), rule=(200, 60, 60))
    page = cleaned(image).convert("L")
    # Paper and rules are white; only the text is left, so ink is a small part of the page.
    ink = sum(page.histogram()[:128])
    assert 0 < ink < 0.06 * page.width * page.height


# The issuer templates -----------------------------------------------------------------


@pytest.fixture(scope="module")
def templates():
    return {t.kind + ":" + t.name.split(",")[0]: t for t in load_templates(REAL_TEMPLATES)}


def run(templates, kind, key, rows):
    template = templates[f"{kind}:{key}"]
    text = [Line(1, row, 90.0) for row in rows]
    assert classify([t for t in templates.values() if t.kind == kind], text) is template
    return extract(template, text, [Page(1)])


def values(result):
    return [{k: str(v.value) for k, v in row.items()} for row in result.rows]


def test_every_real_template_loads(templates):
    assert {t.kind for t in templates.values()} == {"school10", "school12", "semester", "test"}


def test_the_class_12_board_template_survives_noise_around_the_table(templates):
    result = run(templates, "school12", "CBSE", [
        "CENTRAL BOARD OF SECONDARY EDUCATION _ i",
        "SENIOR SCHOOL CERTIFICATE EXAMINATION, 2031 a",
        "School 99999 EXAMPLE HIGH SCHOOL TESTVILLE ee Poa Ste",
        "SUB. SUBJECT THEORY TOTAL",
        "301 ENGLISH CORE 077 020 097 NINETYSEVEN Al <<: o34",
        "SS 041 MATHEMATICS 059 020 079 SEVENTY NINE A2 eS",
        "ese 043 CHEMISTRY 060 030 090 NINETY At",
        "500 WORK EXPERIENCE Al fees ioe",
        "503 GENERAL STUDIES . Al",
        "Result PASS",
    ])
    assert result.fields["end_year"].value == 2031
    assert result.fields["institution"].value == "EXAMPLE HIGH SCHOOL TESTVILLE"
    assert values(result) == [
        {"code": "301", "name": "ENGLISH CORE", "marks": "97", "grade": "A1", "maximum": "100"},
        {"code": "041", "name": "MATHEMATICS", "marks": "79", "grade": "A2", "maximum": "100"},
        {"code": "043", "name": "CHEMISTRY", "marks": "90", "grade": "A1", "maximum": "100"},
        {"code": "500", "name": "WORK EXPERIENCE", "grade": "A1"},
        {"code": "503", "name": "GENERAL STUDIES", "grade": "A1"},
    ]


def test_the_igcse_template_reads_codes_grades_and_percentages(templates):
    result = run(templates, "school10", "Cambridge IGCSE", [
        "Statement of Results",
        "INTERNATIONAL GENERAL CERTIFICATE OF SECONDARY EDUCATION",
        "EXAMPLE SCHOOL TESTVILLE March 2031 correspondence",
        "Syllabus Syllabus Title Result Percentage Uniform Mark",
        "0417 Information and Communication Technology A*(a*) 94 %",
        "0500 First Language English A(a) 82 %",
        "Explanatory Notes",
    ])
    assert result.fields["end_year"].value == 2031
    assert result.fields["institution"].value == "EXAMPLE SCHOOL TESTVILLE"
    assert values(result) == [
        {"code": "0417", "name": "Information and Communication Technology",
         "grade": "A*(a*)", "marks": "94", "maximum": "100"},
        {"code": "0500", "name": "First Language English",
         "grade": "A(a)", "marks": "82", "maximum": "100"},
    ]


def test_the_grade_card_template_repairs_codes_joins_wrapped_names_and_checks_credits(templates):
    result = run(templates, "semester", "Somaiya Vidyavihar University", [
        "EXAMPLE VIDYAVIHAR UNIVERSITY",
        "GRADE CARD",
        "Course Name of the Course Course Earned Points CxG",
        "999U01C101 |Applied Mathematics - I 3 fe) 3 10 30",
        "999U01C102 Engineering Chemistry it 3 Re nad 3 9 27 i",
        ": 999U01C103 Elements Of Electrical And. 2 Oo - 2 10 20",
        "Electronics Engineering ie ; icc (Suianeiet. oy",
        "9990011104 Basic Workshop Practice �1 2 . re) 2 8 16 ;",
        "TOTAL 9 9 93",
        "Final Result : Successful SGPI: T(C xG)/ZC: 9.33 I",
    ])
    assert str(result.fields["printed_gpa"].value) == "9.33"
    assert values(result) == [
        {"code": "999U01C101", "name": "Applied Mathematics - I", "credits": "3", "grade_points": "10"},
        {"code": "999U01C102", "name": "Engineering Chemistry", "credits": "3", "grade_points": "9"},
        {"code": "999U01C103", "name": "Elements Of Electrical And Electronics Engineering",
         "credits": "2", "grade_points": "10"},
        {"code": "999U01L104", "name": "Basic Workshop Practice", "credits": "2", "grade_points": "8"},
    ]
    # 3 + 3 + 2 + 2 is 10, but the card prints 9: the check must say so.
    assert result.problems and "10" in result.problems[0] and "9" in result.problems[0]


# Test reports: IELTS, dMAT and GRE ------------------------------------------------------


def sections(result):
    return {name: found.text for name, found in result.sections}


def test_repair_puts_back_a_dropped_decimal_point_and_a_point_read_as_a_colon():
    score = r"[0-5](?:\.[05])?|6(?:\.0)?"
    assert _repair("45", score) == "4.5"
    assert _repair("5:5", r"\d\.[05]") == "5.5"
    # No safe fix: 99 cannot be a score, and 7 fits as it is.
    assert _repair("99", score) == "99"
    assert _repair("4", score) == "4"


def test_the_ielts_template_reads_the_official_layout(templates):
    result = run(templates, "test", "IELTS", [
        "Test Report Form IELTS Academic",
        "Centre Number IA000 Test Date 05/MAR/2031 Candidate Number 000001",
        "Date of Birth 01/01/1990 Sex M Scheme Code Private Candidate",
        "Listening Reading Writing Speaking Overall CEFR",
        "8.5 9.0 8.0 7.5 Band 8.5 Level C2",
        "Issue Date 06/03/2031 Form Number 31XX000001EXMP001A",
    ])
    assert str(result.fields["test_date"].value) == "2031-03-05"
    assert result.fields["score"].text == "8.5"
    assert sections(result) == {
        "Listening": "8.5", "Reading": "9.0", "Writing": "8.0", "Speaking": "7.5",
    }


def test_the_ielts_template_reads_a_scanned_copy_and_repairs_misread_points(templates):
    result = run(templates, "test", "IELTS", [
        "Test Report Form GENERAL TRAINING",
        "Centre Number EX001 Date 29/AUG/2031 Candidate Number 000002",
        "Listening 4.0 Reading 45 Writing 5:5 Speaking 5.0 Overall Band Score 5.0 CEFR Level B1",
        "Issue Date 10/09/2031",
        "The validity of this IELTS Test Report Form can be verified online",
    ])
    assert str(result.fields["test_date"].value) == "2031-08-29"
    assert result.fields["score"].text == "5.0"
    assert sections(result) == {
        "Listening": "4.0", "Reading": "4.5", "Writing": "5.5", "Speaking": "5.0",
    }


def test_the_ielts_template_reads_nothing_it_cannot_read(templates):
    # The score boxes came out as noise: no score is better than a wrong one.
    result = run(templates, "test", "IELTS", [
        "Test Report Form GENERAL TRAINING",
        "Listening se Reading Writing 5. Speaking 502 Band CEFR Level",
        "The validity of this IELTS Test Report Form can be verified online",
    ])
    assert result.sections == [] and "score" not in result.fields


DMAT = [
    "dMAT Certificate",
    "has taken the digital master test",
    "on 26.09.2031",
    "Core Module or 86) 100 Wa 153 .\\ 200",
    "Subject Module or 85] 100 iL 150 G\\ 200",
    "Total score 303",
]


def test_the_dmat_template_reads_scores_around_gauge_noise_and_checks_the_total(templates):
    result = run(templates, "test", "dMAT", DMAT)
    assert str(result.fields["test_date"].value) == "2031-09-26"
    assert result.fields["score"].text == "303"
    assert sections(result) == {"Core Module": "153", "Subject Module": "150"}
    assert result.problems == []


def test_a_misread_module_score_is_reported_by_the_total(templates):
    result = run(templates, "test", "dMAT", [*DMAT[:4], "Subject Module 85 100 156 200", "Total score 303"])
    assert sections(result)["Subject Module"] == "156"
    assert result.problems and "309" in result.problems[0] and "303" in result.problems[0]


def test_a_missing_module_score_is_reported_by_the_total(templates):
    result = run(templates, "test", "dMAT", [*DMAT[:4], "Subject Module 0 0 0 200", "Total score 303"])
    assert sections(result) == {"Core Module": "153"}
    assert result.problems


def test_the_gre_template_reads_the_history_row_and_restores_the_writing_point(templates):
    result = run(templates, "test", "GRE", [
        "TEST TAKER SCORE REPORT",
        "GRE Note: This report is not valid for transmission of scores to an institution",
        "Pat Example Most Recent Test Date: May 15, 2031",
        "Test Date Scaled Score Percentile Scaled Score Percentile Score Percentile",
        "May 15, 2031 164 94 161 77 45 82",
    ])
    assert str(result.fields["test_date"].value) == "2031-05-15"
    assert sections(result) == {
        "Verbal Reasoning": "164", "Quantitative Reasoning": "161", "Analytical Writing": "4.5",
    }


# Text PDFs ------------------------------------------------------------------------------


class FakePage:
    width, height = 100.0, 100.0
    images: list = []

    def extract_words(self):
        box = {"x0": 1, "x1": 9, "top": 1, "bottom": 5}
        return [{"text": "Overall\n", **box}, {"text": "\n", **box}, {"text": " Band ", **box}]

    def extract_tables(self):
        return []


def test_words_of_a_text_layer_have_no_line_breaks_and_blank_words_are_dropped():
    from app.pipeline.read import _text_layer

    assert [w.text for w in _text_layer(FakePage(), 1).words] == ["Overall", "Band"]


def chart_picture() -> Image.Image:
    """A purple half-ring on white with a black number in its middle, as a gauge chart."""
    image = Image.new("RGB", (240, 130), (255, 255, 255))
    draw = ImageDraw.Draw(image)
    draw.pieslice((10, 10, 230, 230), 180, 360, fill=(170, 40, 120))
    draw.pieslice((70, 70, 170, 170), 180, 360, fill=(255, 255, 255))
    draw.text((78, 92), "184", fill=(0, 0, 0), font=ImageFont.load_default(size=34))
    return image


def test_a_number_drawn_inside_a_picture_of_a_text_page_is_read():
    buffer = BytesIO()
    page = canvas.Canvas(buffer, pagesize=(595, 842))
    page.setFont("Helvetica", 14)
    for row, text in enumerate(["Core Module 0 100 0 200", "Total score 372", "Participant ref ABCDE"]):
        page.drawString(60, 760 - row * 40, text)
    page.drawImage(ImageReader(chart_picture()), 250, 600, width=240, height=130)
    page.save()
    data = buffer.getvalue()

    words = read_pages(data, "application/pdf", 1, TESSERACT)[0].words
    texts_ = [w.text for w in words]
    assert "184" in texts_, texts_
    # The text layer's own words are not read twice.
    assert texts_.count("Total") == 1


# Shaded boxes -------------------------------------------------------------------------


def shaded_page(box_fill=(130, 130, 130), text="8.0") -> Image.Image:
    rng = np.random.default_rng(7)
    page = Image.new("RGB", (1100, 2000), (255, 255, 255))
    pixels = np.asarray(page).copy()
    noise = rng.integers(-15, 16, size=(130, 120, 1))
    pixels[600:730, 300:420] = np.clip(np.array(box_fill) + noise, 0, 255)
    page = Image.fromarray(pixels.astype(np.uint8))
    draw = ImageDraw.Draw(page)
    draw.rectangle((300, 600, 420, 730), outline=(0, 0, 0), width=4)
    draw.text((330, 640), text, fill=(0, 0, 0), font=ImageFont.load_default(size=44))
    draw.text((60, 640), "Reading", fill=(0, 0, 0), font=ImageFont.load_default(size=40))
    return page


def test_a_grey_box_is_found_but_a_line_of_text_is_not():
    boxes = find_boxes(shaded_page())
    assert len(boxes) == 1
    left, top, right, bottom = boxes[0]
    assert 280 <= left <= 320 and 580 <= top <= 620 and 400 <= right <= 440 and 710 <= bottom <= 750


def test_a_coloured_box_is_not_a_form_field():
    assert find_boxes(shaded_page(box_fill=(40, 50, 130))) == []


def test_text_in_a_grey_box_is_read_on_its_own_and_placed_beside_its_label():
    page = shaded_page()
    words = read.ocr_words(page, TESSERACT)
    rows = texts(words)
    assert any("Reading" in row and "8.0" in row.split() for row in rows), rows
