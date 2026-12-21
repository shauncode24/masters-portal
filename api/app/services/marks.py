"""Percentage, semester GPA and CGPA.

Pure and deterministic. A value is only given when everything it needs is present:
missing marks or credits produce a flag, never an estimate.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

# Printed figures are rounded or cut to two places, so this much difference is expected.
TOLERANCE = Decimal("0.01")
# Percentages, semester GPAs and CGPAs are given to three decimal places, rounded half up.
_PLACES = Decimal("0.001")


@dataclass(frozen=True)
class Subject:
    name: str
    marks: Decimal | None = None
    maximum: Decimal | None = None
    grade: str | None = None
    counts: bool = True


@dataclass(frozen=True)
class Course:
    name: str
    code: str | None = None
    grade: str | None = None
    credits: Decimal | None = None
    # As printed on the marksheet. When absent, the grade is looked up in the scale.
    grade_points: Decimal | None = None


@dataclass(frozen=True)
class Semester:
    number: int
    courses: Sequence[Course] = ()
    printed_gpa: Decimal | None = None


@dataclass(frozen=True)
class Flag:
    code: str
    message: str


@dataclass
class Result:
    value: Decimal | None = None
    flags: list[Flag] = field(default_factory=list)
    # Percentage: the subjects used. GPA and CGPA: the credits counted.
    used: list[str] = field(default_factory=list)
    credits: Decimal | None = None

    def flag(self, code: str, message: str) -> None:
        self.flags.append(Flag(code, message))


def _round(value: Decimal) -> Decimal:
    return value.quantize(_PLACES, rounding=ROUND_HALF_UP)


def _names(items: Sequence) -> str:
    return ", ".join(item.name or "(unnamed)" for item in items)


def _compare(result: Result, printed: Decimal | None, code: str, label: str) -> None:
    if printed is None or result.value is None:
        return
    if abs(printed - result.value) > TOLERANCE:
        result.flag(code, f"Printed {label} is {printed}; the rows give {result.value}.")


def percentage(
    subjects: Sequence[Subject],
    rule: str,
    best_n: int | None = None,
    printed: Decimal | None = None,
) -> Result:
    """`rule` is "all", "marked" (ticked subjects) or "best_of" (the best N ticked ones)."""
    result = Result()
    chosen = [s for s in subjects if rule == "all" or s.counts]
    graded = [s for s in chosen if s.marks is None and s.maximum is None and s.grade]
    chosen = [s for s in chosen if s not in graded]
    if graded:
        result.flag("graded_left_out", f"Graded subjects are not counted: {_names(graded)}.")
    if not chosen:
        return result

    missing = [s for s in chosen if s.marks is None or s.maximum is None]
    if missing:
        result.flag("marks_missing", f"Enter marks and maximum for: {_names(missing)}.")
    invalid = [
        s
        for s in chosen
        if s not in missing and (s.maximum <= 0 or not 0 <= s.marks <= s.maximum)
    ]
    if invalid:
        result.flag("marks_invalid", f"Marks are outside 0 to the maximum: {_names(invalid)}.")
    if missing or invalid:
        return result

    if rule == "best_of":
        if not best_n:
            result.flag("best_n_missing", "Choose how many subjects count.")
            return result
        if len(chosen) < best_n:
            result.flag(
                "not_enough_subjects",
                f"The best {best_n} are asked for but only {len(chosen)} are ticked.",
            )
            return result
        # A stable sort keeps the marksheet order between equal subjects.
        best = sorted(chosen, key=lambda s: s.marks / s.maximum, reverse=True)[:best_n]
        chosen = [s for s in chosen if s in best]

    total = sum(s.maximum for s in chosen)
    result.value = _round(sum(s.marks for s in chosen) * 100 / total)
    result.used = [s.name for s in chosen]
    _compare(result, printed, "percentage_mismatch", "percentage")
    return result


def grade_key(grade: str) -> str:
    return grade.strip().upper()


def _points(course: Course, scale: dict[str, Decimal]) -> Decimal | None:
    if course.grade_points is not None:
        return course.grade_points
    if course.grade is None:
        return None
    return scale.get(grade_key(course.grade))


def _credit_only(course: Course) -> bool:
    """Passed for credit alone, as printed: it has no points and stays out of the average."""
    return course.grade_points is None and grade_key(course.grade or "") == "CREDIT"


def _weigh(courses: Sequence[Course], scale: dict[str, Decimal]):
    """Total points and credits, and the courses that stop them being complete."""
    courses = [c for c in courses if not _credit_only(c)]
    no_credits = [c for c in courses if c.credits is None]
    no_points = [
        c for c in courses if c.credits is not None and c.credits > 0 and _points(c, scale) is None
    ]
    points = credits = Decimal(0)
    for c in courses:
        if c.credits and (value := _points(c, scale)) is not None:
            points += value * c.credits
            credits += c.credits
    return points, credits, no_credits, no_points


def _normalised(scale: dict[str, Decimal]) -> dict[str, Decimal]:
    return {grade_key(grade): points for grade, points in scale.items()}


def semester_gpa(semester: Semester, scale: dict[str, Decimal]) -> Result:
    result = Result()
    points, credits, no_credits, no_points = _weigh(semester.courses, _normalised(scale))
    if no_credits:
        result.flag("credits_missing", f"Enter credits for: {_names(no_credits)}.")
    if no_points:
        result.flag(
            "grade_points_missing",
            f"No grade points for: {_names(no_points)}. Add the grade to your scale.",
        )
    if no_credits or no_points or not credits:
        return result
    result.value = _round(points / credits)
    result.credits = credits
    _compare(result, semester.printed_gpa, "gpa_mismatch", "semester GPA")
    return result


def cgpa(
    semesters: Sequence[Semester],
    scale: dict[str, Decimal],
    printed: Decimal | None = None,
) -> Result:
    result = Result()
    if not semesters:
        return result
    scale = _normalised(scale)

    numbers = {s.number for s in semesters}
    gaps = [str(n) for n in range(1, max(numbers) + 1) if n not in numbers]
    if gaps:
        result.flag("semester_missing", f"Semester {', '.join(gaps)} has not been entered.")

    seen: dict[str, int] = {}
    for sem in sorted(semesters, key=lambda s: s.number):
        for course in sem.courses:
            key = (course.code or "").strip().upper()
            # A subject and its tutorial share a code within one semester.
            if key and seen.get(key, sem.number) != sem.number:
                result.flag(
                    "course_repeated",
                    f"{key} is in semesters {seen[key]} and {sem.number}. Both are counted.",
                )
            elif key:
                seen[key] = sem.number

    incomplete = []
    running = []
    points = credits = Decimal(0)
    for sem in semesters:
        sem_points, sem_credits, no_credits, no_points = _weigh(sem.courses, scale)
        # Not one grade yet: the semester is still running, and does not hold the others back.
        if sem.courses and all(c.grade is None and c.grade_points is None for c in sem.courses):
            running.append(str(sem.number))
            continue
        if not sem.courses or no_credits or no_points:
            incomplete.append(str(sem.number))
        points += sem_points
        credits += sem_credits
    if incomplete:
        result.flag(
            "semester_incomplete",
            f"Finish semester {', '.join(sorted(incomplete))} to get a CGPA.",
        )
        return result
    if not credits:
        if running:
            result.flag("semester_incomplete", f"Finish semester {', '.join(sorted(running))} to get a CGPA.")
        return result

    if running:
        result.flag(
            "semester_running",
            f"Semester {', '.join(sorted(running))} is not graded yet, so the CGPA leaves it out.",
        )
    result.value = _round(points / credits)
    result.credits = credits
    # A printed overall figure covers all semesters, so a gap would make the comparison unfair.
    if not gaps:
        _compare(result, printed, "cgpa_mismatch", "CGPA")
    return result


def average_cgpa(
    semesters: Sequence[Semester],
    scale: dict[str, Decimal],
    printed: Decimal | None = None,
) -> Result:
    """The plain mean of the semester averages: each semester counts once, whatever its credits.

    A semester's average is the one computed from its courses, else the figure on its marksheet.
    """
    result = Result()
    if not semesters:
        return result
    numbers = {s.number for s in semesters}
    gaps = [str(n) for n in range(1, max(numbers) + 1) if n not in numbers]
    if gaps:
        result.flag("semester_missing", f"Semester {', '.join(gaps)} has not been entered.")

    averages, incomplete = [], []
    for sem in semesters:
        value = semester_gpa(sem, scale).value
        value = sem.printed_gpa if value is None else value
        if value is not None:
            averages.append(value)
        elif any(c.grade is not None or c.grade_points is not None for c in sem.courses):
            incomplete.append(str(sem.number))
    if incomplete:
        result.flag("semester_incomplete", f"Finish semester {', '.join(sorted(incomplete))} to get a CGPA.")
        return result
    if not averages:
        return result
    result.value = _round(sum(averages, Decimal(0)) / len(averages))
    if not gaps:
        _compare(result, printed, "cgpa_mismatch", "CGPA")
    return result
