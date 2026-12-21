"""Percentage, semester GPA and CGPA rules. No database needed."""

from decimal import Decimal

import pytest

from app.services.marks import Course, Semester, Subject, cgpa, percentage, semester_gpa

D = Decimal
SCALE = {"O": D(10), "A+": D(9), "A": D(8), "B": D(6), "F": D(0)}


def subjects(*rows):
    return [
        Subject(name, None if marks is None else D(marks), D(maximum), counts=counts)
        for name, marks, maximum, counts in rows
    ]


BOARD = subjects(
    ("English", "80", "100", True),
    ("Maths", "95", "100", True),
    ("Physics", "90", "100", True),
    ("Optional", "99", "100", False),
)


def codes(result):
    return [flag.code for flag in result.flags]


# Percentage -----------------------------------------------------------------


def test_all_subjects_includes_unticked_ones():
    result = percentage(BOARD, "all")
    assert result.value == D("91.00")
    assert result.used == ["English", "Maths", "Physics", "Optional"]


def test_marked_subjects_only():
    assert percentage(BOARD, "marked").value == D("88.333")


def test_best_of_picks_the_highest_among_marked_subjects():
    result = percentage(BOARD, "best_of", best_n=2)
    assert result.value == D("92.50")
    assert result.used == ["Maths", "Physics"]


def test_best_of_compares_by_percentage_not_raw_marks():
    rows = subjects(("A", "45", "50", True), ("B", "80", "100", True))
    assert percentage(rows, "best_of", best_n=1).used == ["A"]


def test_different_maximums_are_summed():
    rows = subjects(("Theory", "70", "80", True), ("Practical", "18", "20", True))
    assert percentage(rows, "all").value == D("88.00")


def test_halves_round_up():
    # Three places, and a half must round up, not to even: 0.0625 gives 0.063, not 0.062.
    rows = subjects(("A", "0.0625", "100", True))
    assert percentage(rows, "all").value == D("0.063")


def test_best_of_without_enough_subjects_gives_no_value():
    result = percentage(BOARD, "best_of", best_n=5)
    assert result.value is None
    assert "not_enough_subjects" in codes(result)


def test_best_of_without_a_count_gives_no_value():
    assert "best_n_missing" in codes(percentage(BOARD, "best_of"))


def test_a_counted_subject_without_marks_blocks_the_result():
    rows = subjects(("A", "90", "100", True), ("B", None, "100", True))
    result = percentage(rows, "marked")
    assert result.value is None
    assert codes(result) == ["marks_missing"]


def test_graded_subjects_are_left_out_and_reported():
    rows = [*subjects(("A", "90", "100", True)), Subject("Art", None, None, grade="A")]
    result = percentage(rows, "all")
    assert result.value == D("90.00")
    assert codes(result) == ["graded_left_out"]


@pytest.mark.parametrize("marks,maximum", [("101", "100"), ("-1", "100"), ("5", "0")])
def test_impossible_marks_block_the_result(marks, maximum):
    result = percentage(subjects(("A", marks, maximum, True)), "all")
    assert result.value is None
    assert "marks_invalid" in codes(result)


@pytest.mark.parametrize("printed,flagged", [("88.33", False), ("88.34", False), ("88.50", True)])
def test_printed_percentage_is_compared(printed, flagged):
    result = percentage(BOARD, "marked", printed=D(printed))
    assert ("percentage_mismatch" in codes(result)) is flagged
    assert result.value == D("88.333")


def test_no_subjects_is_not_an_error():
    result = percentage([], "all", printed=D("80"))
    assert result.value is None
    assert result.flags == []


# Semester GPA ----------------------------------------------------------------


def course(name, grade=None, credits="4", points=None, code=None):
    return Course(
        name,
        code=code,
        grade=grade,
        credits=None if credits is None else D(credits),
        grade_points=None if points is None else D(points),
    )


def semester(number, *courses, printed=None):
    return Semester(number, list(courses), None if printed is None else D(printed))


def test_gpa_is_credit_weighted():
    result = semester_gpa(semester(1, course("A", "O", "4"), course("B", "B", "2")), SCALE)
    assert result.value == D("8.667")
    assert result.credits == D("6")


def test_printed_grade_points_win_over_the_scale():
    result = semester_gpa(semester(1, course("A", "O", "4", points="9")), SCALE)
    assert result.value == D("9.00")


def test_grades_are_matched_without_case_or_spaces():
    assert semester_gpa(semester(1, course("A", " a+ ")), SCALE).value == D("9.00")


def test_a_failed_course_counts_with_zero_points():
    result = semester_gpa(semester(1, course("A", "O"), course("B", "F")), SCALE)
    assert result.value == D("5.00")


def test_missing_credits_are_never_invented():
    result = semester_gpa(semester(1, course("A", "O"), course("B", "A", credits=None)), SCALE)
    assert result.value is None
    assert codes(result) == ["credits_missing"]
    assert "B" in result.flags[0].message


def test_an_unknown_grade_blocks_the_result():
    result = semester_gpa(semester(1, course("A", "Z")), SCALE)
    assert result.value is None
    assert codes(result) == ["grade_points_missing"]


def test_zero_credit_courses_need_no_grade_points():
    result = semester_gpa(semester(1, course("A", "O"), course("Audit", "PP", "0")), SCALE)
    assert result.value == D("10.00")


@pytest.mark.parametrize("printed,flagged", [("8.67", False), ("8.66", False), ("8.90", True)])
def test_printed_gpa_is_compared(printed, flagged):
    sem = semester(1, course("A", "O", "4"), course("B", "B", "2"), printed=printed)
    assert ("gpa_mismatch" in codes(semester_gpa(sem, SCALE))) is flagged


# CGPA -----------------------------------------------------------------------


def test_cgpa_weights_every_course_by_credits():
    result = cgpa(
        [semester(1, course("A", "O", "4")), semester(2, course("B", "B", "2"))], SCALE
    )
    assert result.value == D("8.667")
    assert result.credits == D("6")
    assert result.flags == []


def test_cgpa_is_not_the_average_of_the_semester_gpas():
    result = cgpa(
        [semester(1, course("A", "O", "20")), semester(2, course("B", "B", "4"))], SCALE
    )
    assert result.value == D("9.333")


def test_a_gap_in_the_semesters_is_flagged():
    result = cgpa([semester(1, course("A", "O")), semester(3, course("B", "O"))], SCALE)
    assert "semester_missing" in codes(result)
    assert "2" in result.flags[0].message


def test_an_incomplete_semester_blocks_the_cgpa():
    result = cgpa(
        [semester(1, course("A", "O")), semester(2, course("B", "A", credits=None))], SCALE
    )
    assert result.value is None
    assert "semester_incomplete" in codes(result)


def test_an_empty_semester_blocks_the_cgpa():
    result = cgpa([semester(1, course("A", "O")), semester(2, printed="9")], SCALE)
    assert result.value is None


def test_a_repeated_course_code_is_flagged_and_both_count():
    result = cgpa(
        [
            semester(1, course("Maths", "F", code="MA1")),
            semester(2, course("Maths", "O", code="ma1")),
        ],
        SCALE,
    )
    assert result.value == D("5.00")
    assert "course_repeated" in codes(result)


@pytest.mark.parametrize("printed,flagged", [("8.67", False), ("8.20", True)])
def test_printed_cgpa_is_compared(printed, flagged):
    sems = [semester(1, course("A", "O", "4")), semester(2, course("B", "B", "2"))]
    assert ("cgpa_mismatch" in codes(cgpa(sems, SCALE, printed=D(printed)))) is flagged


def test_no_semesters_is_not_an_error():
    result = cgpa([], SCALE)
    assert result.value is None
    assert result.flags == []


def test_a_credit_only_course_stays_out_of_the_average():
    result = semester_gpa(
        semester(1, course("A", "O", "3"), course("Online", "Credit", "3")), SCALE
    )
    assert result.value == D("10.00")
    assert result.flags == []


def test_a_subject_and_its_tutorial_are_not_a_repeat():
    result = cgpa(
        [semester(1, course("A", "O", code="X1"), course("A", "O", "1", code="X1"))], SCALE
    )
    assert "course_repeated" not in codes(result)
