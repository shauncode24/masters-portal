"""Prerequisite areas found by keyword rules. These are suggestions with their evidence, never a verdict.

An area is a topic that programmes often ask for (mathematics, programming, ...). A course counts
towards it when the area's keywords appear in the course name or in its syllabus text.
"""

import re
from dataclasses import dataclass, field

# key, label, keywords (each matched as whole words, case-insensitive; a trailing "*" accepts any ending).
AREAS: list[tuple[str, str, tuple[str, ...]]] = [
    ("mathematics", "Mathematics", (
        "calculus", "linear algebra", "matri*", "differential equation*", "vector*", "mathematics",
        "maths", "discrete mathematics", "numerical method*", "numerical analysis", "transform*",
        "complex analysis", "optimization", "optimisation")),
    ("probability_statistics", "Probability and statistics", (
        "probability", "statistic*", "random variable*", "stochastic", "regression", "hypothesis test*",
        "bayes*", "sampling")),
    ("programming", "Programming", (
        "programming", "c++", "java", "python", "object oriented", "object-oriented", "coding",
        "scripting")),
    ("data_structures_algorithms", "Data structures and algorithms", (
        "data structure*", "algorithm*", "complexity", "graph theory", "sorting", "dynamic programming")),
    ("databases", "Databases", ("database*", "dbms", "sql", "relational", "nosql", "data warehous*")),
    ("operating_systems", "Operating systems", (
        "operating system*", "process scheduling", "deadlock*", "memory management", "kernel")),
    ("networks", "Computer networks", (
        "computer network*", "networking", "tcp", "routing", "network protocol*", "wireless network*")),
    ("architecture", "Computer architecture", (
        "computer architecture", "computer organization", "computer organisation", "microprocessor*", "microcontroller*",
        "digital logic", "digital design", "embedded")),
    ("software_engineering", "Software engineering", (
        "software engineering", "software design", "software testing", "software process*",
        "agile", "uml", "requirements engineering")),
    ("machine_learning", "Machine learning and AI", (
        "machine learning", "artificial intelligence", "neural network*", "deep learning",
        "data mining", "pattern recognition", "natural language processing", "computer vision")),
    ("signals_electronics", "Signals and electronics", (
        "signals and systems", "signal processing", "electronic*", "circuit*", "control system*",
        "communication system*", "analog", "vlsi")),
    ("physics", "Physics", ("physics", "mechanics", "thermodynamics", "electromagnet*", "optics")),
]
LABELS = {key: label for key, label, _ in AREAS}


def _pattern(keyword: str) -> re.Pattern:
    body = re.escape(keyword).replace(r"\ ", r"\s+").replace(r"\*", r"\w*")
    # "c++" ends in a symbol, so a trailing word boundary would never match it.
    tail = r"(?!\w)"
    return re.compile(rf"(?<!\w){body}{tail}", re.I)


_RULES = {key: [(kw, _pattern(kw)) for kw in words] for key, _, words in AREAS}


@dataclass
class CourseText:
    course_id: str
    code: str | None
    name: str | None
    semester: int | None
    credits: float | None
    # Syllabus text of the sections linked to this course; empty when there is none.
    syllabus: str = ""


@dataclass
class Evidence:
    course: CourseText
    source: str  # "syllabus" or "name"
    strength: str  # "strong" or "weak"
    keywords: list[tuple[str, int]] = field(default_factory=list)


def _count(patterns, text: str) -> list[tuple[str, int]]:
    found = [(kw, len(p.findall(text))) for kw, p in patterns]
    return sorted(((kw, n) for kw, n in found if n), key=lambda item: -item[1])


def show(keyword: str) -> str:
    return keyword.replace("*", "")


def evidence_for(key: str, course: CourseText) -> Evidence | None:
    patterns = _RULES[key]
    in_name = _count(patterns, course.name or "")
    in_syllabus = _count(patterns, course.syllabus) if course.syllabus else []
    if in_syllabus:
        total = sum(n for _, n in in_syllabus)
        merged = dict(in_syllabus)
        for kw, n in in_name:
            merged[kw] = merged.get(kw, 0) + n
        words = sorted(merged.items(), key=lambda item: -item[1])
        return Evidence(course, "syllabus", "strong" if in_name or total >= 3 else "weak", words)
    if in_name:
        return Evidence(course, "name", "strong", in_name)
    return None


def suggest(courses: list[CourseText]) -> dict[str, list[Evidence]]:
    result: dict[str, list[Evidence]] = {}
    for key, _, _ in AREAS:
        found = [e for c in courses if (e := evidence_for(key, c))]
        if found:
            result[key] = found
    return result
