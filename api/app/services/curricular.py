"""The credit matching rules. Plain arithmetic on what it is given: no database, no guessing.

Exact decimals throughout; figures are rounded only when handed back.
"""

from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_CEILING, ROUND_DOWN, ROUND_FLOOR, ROUND_HALF_UP, Decimal

from ..pipeline.areas import _pattern
from ..schemas_credits import (
    AreaCourse, AreaResult, CreditRules, CreditSettings, ModuleResult, PointsResult, PointsRule,
)

ZERO = Decimal(0)
_FAILED = {"F", "FF", "FAIL", "FL", "AB", "ABSENT", "W"}
_KINDS = (
    ("non_academic", ("exposure course", "communication", "environmental", "constitution", "sports", "yoga",
                      "physical education", "human values", "universal human")),
    ("thesis", ("thesis", "dissertation", "major project", "capstone", "internship")),
    ("lab", ("laboratory", " lab", "workshop")),
    ("project", ("project",)),
)
# Kinds that count towards the degree but never towards a subject area.
OUTSIDE_AREAS = ("thesis", "non_academic")


@dataclass
class Course:
    id: str
    label: str
    credits: Decimal | None
    kind: str
    status: str
    weekly_hours: Decimal | None = None
    ects_override: Decimal | None = None
    topics: list[tuple[str, Decimal]] | None = None
    code: str | None = None
    name: str | None = None
    semester: int | None = None
    grade: str | None = None
    grade_points: Decimal | None = None
    # Name, syllabus and unit titles: what module topics are looked for in.
    text: str = ""
    keywords: str = ""
    level: str = "standard"


_INTRO = ("introduction to", "introductory", "elements of", "basic ", "basics of")
# A difference this small or larger in repeated content is worth acting on.
MIN_REPEAT = Decimal(20)


def level_of(name: str | None) -> str:
    text = (name or "").lower()
    return "introductory" if any(w in text for w in _INTRO) else "standard"


def counts_for_areas(course: Course, rules: CreditRules) -> bool:
    return (
        course.kind not in OUTSIDE_AREAS and course.status != "failed"
        and (rules.count_introductory or course.level != "introductory")
    )


def kind_of(name: str | None) -> str:
    text = f" {(name or '').lower()}"
    return next((kind for kind, words in _KINDS if any(w in text for w in words)), "theory")


def status_of(grade: str | None, marks: Decimal | None, points: Decimal | None) -> str:
    letter = (grade or "").strip().upper()
    if letter in _FAILED or (letter and points == 0 and letter != "CREDIT"):
        return "failed"
    if not letter and marks is None and points is None:
        return "in_progress"
    return "completed"


def round2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def ects_of(
    course: Course, courses: list[Course], s: CreditSettings, method: str, target: int,
    hours_per_ects: Decimal,
) -> Decimal | None:
    """One course in ECTS, or None when what the method needs is missing."""
    if course.status == "failed":
        return ZERO
    if course.ects_override is not None:
        return course.ects_override
    if method == "contact_hours":
        if course.weekly_hours is None:
            return None
        return course.weekly_hours * s.weeks * s.multiplier / hours_per_ects
    if method == "course_count":
        return Decimal(target) / s.total_courses if s.total_courses else None
    if course.credits is None or not s.total_credits:
        return None
    base = s.total_credits
    if s.honours == "earned":
        earned = sum((c.credits for c in courses if c.credits and c.status != "failed"), ZERO)
        base = max(base, earned)
    return course.credits * target / base


def missing_setting(s: CreditSettings, method: str) -> str | None:
    if method == "proportional" and not s.total_credits:
        return "Enter the total credits your degree needs to graduate."
    if method == "course_count" and not s.total_courses:
        return "Enter how many graded courses your degree has."
    return None


# Areas -----------------------------------------------------------------------------------


@dataclass
class _Area:
    completed: Decimal = ZERO
    in_progress: Decimal = ZERO
    courses: list[tuple[Course, Decimal, bool]] = field(default_factory=list)

    @property
    def total(self) -> Decimal:
        return self.completed + self.in_progress

    def add(self, course: Course, ects: Decimal, in_progress: bool) -> None:
        if in_progress:
            self.in_progress += ects
        else:
            self.completed += ects
        self.courses.append((course, ects, in_progress))


def _split(rules: CreditRules, areas: list[_Area], matches: list[int], course: Course, ects: Decimal, later: bool):
    """Fill the first area up to its minimum; what it does not need may move to one that takes surplus."""
    first, rest = matches[0], [i for i in matches[1:] if rules.areas[i].takes_surplus]
    for index in [first, *rest]:
        room = max(ZERO, rules.areas[index].min_ects - areas[index].total)
        used = min(room, ects) if rest else ects
        if used > 0:
            areas[index].add(course, used, later)
            ects -= used
        if ects <= 0:
            return
    areas[rest[-1] if rest else first].add(course, ects, later)


def allocate(rules: CreditRules, courses: list[tuple[Course, Decimal]]) -> list[_Area]:
    """Put each course's ECTS into areas. A topic belongs to the first area that lists it."""
    areas = [_Area() for _ in rules.areas]
    # Completed courses first, so that what is still running is what counts as surplus.
    for course, ects in sorted(courses, key=lambda c: c[0].status == "in_progress"):
        if not counts_for_areas(course, rules) or ects <= 0:
            continue
        later = course.status == "in_progress"
        shares: dict[int, Decimal] = {}
        options: dict[int, list[int]] = {}
        for topic, share in course.topics or []:
            matches = [i for i, a in enumerate(rules.areas) if topic in a.topics]
            if matches:
                shares[matches[0]] = shares.get(matches[0], ZERO) + share
                options.setdefault(matches[0], matches)
        if rules.split_courses:
            for first, share in sorted(shares.items()):
                _split(rules, areas, options[first], course, ects * share, later)
            continue
        # One course, one area: the whole course, if at least half of it is that area's.
        if not shares:
            continue
        best = max(sorted(shares), key=lambda i: shares[i])
        if shares[best] < Decimal("0.5"):
            continue
        usable = [best, *(i for i in options[best][1:] if rules.areas[i].takes_surplus)]
        target = next((i for i in usable if areas[i].total < rules.areas[i].min_ects), usable[-1])
        areas[target].add(course, ects, later)
    return areas


def _module(rules: CreditRules, module, courses: list[tuple[Course, Decimal]]) -> ModuleResult:
    """Topics found in the courses' text, and whether enough ECTS stand behind them."""
    words = [w.strip() for w in module.keywords if w.strip()]
    needed = Decimal(rules.module_threshold) / 100

    def look(pool):
        patterns = [(w, _pattern(w)) for w in words]
        found = [w for w, p in patterns if any(p.search(c.text) for c, _ in pool)]
        covering = [(c, e) for c, e in pool if any(p.search(c.text) for _, p in patterns)]
        share = Decimal(len(found)) / len(words) if words else ZERO
        depth = sum((e for _, e in covering), ZERO) >= module.ects * needed
        return found, covering, share, bool(words) and share >= needed and depth

    found, covering, share, met = look(courses)
    done = look([(c, e) for c, e in courses if c.status != "in_progress"])[3]
    missing = ZERO
    if not met:
        missing = module.ects
        if rules.module_partial:
            missing = module.ects - min(module.ects * share, sum((e for _, e in covering), ZERO))
    return ModuleResult(
        name=module.name, ects=module.ects, coverage=int(share * 100), met=met, if_passed=met and not done,
        missing=round2(missing), found=found, absent=[w for w in words if w not in found],
        courses=[c.label for c, _ in covering],
    )


def area_results(
    rules: CreditRules, areas: list[_Area], courses: list[tuple[Course, Decimal]] = (),
) -> list[AreaResult]:
    # Only courses the user has confirmed are evidence for a module.
    evidence = [(c, e) for c, e in courses if c.topics is not None and counts_for_areas(c, rules)]
    out = []
    for rule, a in zip(rules.areas, areas):
        modules = [_module(rules, m, evidence) for m in rule.modules]
        short_ects = max(ZERO, rule.min_ects - a.total)
        short_modules = sum((m.missing for m in modules), ZERO)
        missing = max(short_ects, short_modules)
        out.append(AreaResult(
            name=rule.name, min_ects=rule.min_ects, completed=round2(a.completed),
            in_progress=round2(a.in_progress), missing=round2(missing), modules=modules,
            if_passed=missing == 0 and (rule.min_ects > a.completed or any(m.if_passed for m in modules)),
            courses=[
                AreaCourse(
                    label=c.label, ects=round2(e), in_progress=p, code=c.code, name=c.name, semester=c.semester,
                    grade=c.grade, credits=c.credits, weekly_hours=c.weekly_hours, keywords=c.keywords,
                )
                for c, e, p in a.courses
            ],
        ))
    return out


def best_average(courses: list[tuple[Course, Decimal]], limit: Decimal) -> Decimal | None:
    """The mean grade point of the best courses adding up to `limit` ECTS, weighted by ECTS."""
    graded = [(c.grade_points, e) for c, e in courses if c.grade_points is not None and c.status == "completed" and e > 0]
    total, weighted = ZERO, ZERO
    for points, ects in sorted(graded, key=lambda g: -g[0]):
        used = min(ects, limit - total)
        if used <= 0:
            break
        total += used
        weighted += points * used
    return weighted / total if total else None


# Grade, points and outcome ---------------------------------------------------------------


def german_grade(yours: Decimal | None, best: Decimal | None, passing: Decimal | None, decimals: int) -> Decimal | None:
    """The modified Bavarian formula. One decimal is cut off, as some regulations say; two are rounded."""
    if yours is None or best is None or passing is None or best <= passing or not 0 <= yours <= best:
        return None
    grade = 1 + 3 * (best - yours) / (best - passing)
    grade = max(Decimal(1), min(Decimal(5), grade))
    if decimals == 1:
        return grade.quantize(Decimal("0.1"), rounding=ROUND_DOWN)
    return round2(grade)


def grade_points(p: PointsRule, grade: Decimal) -> Decimal | None:
    if p.grade_max is None or p.grade_better_than is None or p.grade_step is None:
        return None
    steps = max(ZERO, p.grade_better_than - grade) / p.grade_step
    steps = steps.to_integral_value(rounding=ROUND_CEILING if p.part_step_counts else ROUND_FLOOR)
    return min(p.grade_max, steps * p.grade_per_step)


def points_result(rules: CreditRules, areas: list[AreaResult], grade: Decimal | None) -> PointsResult | None:
    p = rules.points
    if p is None:
        return None
    curriculum = ZERO
    for rule, got in zip(rules.areas, areas):
        if rule.points is None:
            continue
        if got.missing == 0:
            curriculum += rule.points
        elif p.area_mode == "proportional" and rule.min_ects:
            curriculum += rule.points * (rule.min_ects - got.missing) / rule.min_ects
    from_grade = None if grade is None else grade_points(p, grade)
    total = round2(curriculum + (from_grade or ZERO))
    unsure = " Grade points are not counted: the grade or its point rule is missing." if from_grade is None else ""
    if p.pass_at is None:
        verdict, text = "unknown", "No passing score is entered."
    elif total >= p.pass_at:
        verdict, text = "pass", f"{_n(total)} points; {_n(p.pass_at)} pass outright."
    elif from_grade is None and p.grade_max is not None and total + p.grade_max >= p.pass_at:
        verdict, text = "unknown", f"{_n(total)} points so far; the grade could still decide it."
    elif p.fail_below is not None and total < p.fail_below:
        verdict, text = "fail", f"{_n(total)} points; below {_n(p.fail_below)} is rejected."
    else:
        verdict, text = "second_stage", f"{_n(total)} points; the next stage decides."
        if p.final_pass_at is not None and p.other_max is not None:
            text += f" You would need {_n(max(ZERO, p.final_pass_at - total))} of the {_n(p.other_max)} points there."
    return PointsResult(
        curriculum=round2(curriculum), grade=from_grade, total=total, verdict=verdict, message=text + unsure
    )


def _n(value: Decimal) -> str:
    """12.00 reads as 12, and 4.50 as 4.5."""
    text = f"{value:f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def decide(rules: CreditRules, areas: list[AreaResult], degree: int, unreviewed: int) -> tuple[str, str]:
    """The outcome and a plain sentence for it. An estimate, never an admission decision."""
    if not rules.areas:
        return "no_rules", "Add the areas and minimum ECTS from the programme's regulations."
    total = sum((a.missing for a in areas), ZERO)
    core = sum((a.missing for r, a in zip(rules.areas, areas) if r.core), ZERO)
    missing = f"Short by {_n(total)} ECTS."
    if total > 0 and unreviewed:
        left = "1 course still needs" if unreviewed == 1 else f"{unreviewed} courses still need"
        return "cannot_tell", f"Short by {_n(total)} ECTS so far, but {left} checking."
    if rules.max_core_missing is not None and core >= rules.max_core_missing:
        return "short_beyond_limit", (
            f"{_n(core)} core ECTS are missing; {_n(rules.max_core_missing)} or more rules it out."
        )
    if rules.min_degree_ects and degree < rules.min_degree_ects:
        return "short", f"Your degree counts as {degree} ECTS; {rules.min_degree_ects} are asked."
    if total == 0:
        if any(a.if_passed for a in areas):
            return "sufficient_if_passed", "Enough in every area, if you pass the courses still running."
        return "sufficient", "Enough ECTS in every area."
    if rules.conditional == "none":
        return "short", f"{missing} This programme gives no conditional admission."
    if rules.conditional == "unknown":
        return "short", f"{missing} Whether conditional admission exists is not entered."
    barred = [a.name for r, a in zip(rules.areas, areas) if a.missing > 0 and not r.conditions_allowed]
    if barred:
        return "short_beyond_limit", f"{missing} No conditions are allowed for {', '.join(barred)}."
    if rules.conditional_max is None:
        return "may_be_conditional", f"{missing} Conditional admission exists; its limit is not entered."
    if total <= rules.conditional_max:
        return "may_be_conditional", f"{missing} Conditions are possible up to {_n(rules.conditional_max)} ECTS."
    return "short_beyond_limit", f"{missing} Conditions are possible only up to {_n(rules.conditional_max)} ECTS."


def stale(checked_on: date | None, today: date) -> str | None:
    if checked_on is None:
        return "Note where these rules come from and the date you checked them."
    if (today - checked_on).days > 180:
        return "These rules were checked more than six months ago."
    return None
