"""Splitting a syllabus into course sections, and matching them to marksheet courses.

Plain rules only. The original wording is kept; nothing here guesses a link that a person
has not been shown.
"""

import re
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from .read import Line

# A course code: an optional two-digit year prefix, letters, then digits ("CS101", "18CS51",
# "MA-102"), or the eight-or-more character kind with letters inside ("216U06C101").
_CODE = r"(?:\d{3}[A-Z]\d{2}[A-Z]\d{3}|(?:\d{2})?[A-Z]{2,6}[ \-]?\d{2,4}[A-Z]{0,2})"
_LABEL = r"(?i:(?:(?:course|subject|paper|unit)\s*)?(?:code|no\.?|number)?)\s*[:.\-]?\s*"
_HEADING = re.compile(rf"^\s*{_LABEL}(?P<code>{_CODE})\b\s*(?:[:\-–—|]\s*|\s+)?(?P<title>.*?)\s*$")
_TITLE_LINE = re.compile(r"^\s*(?:course|subject|paper)\s*(?:title|name)\s*[:\-]\s*(?P<title>.+?)\s*$", re.I)
# The header row printed above each course in a detailed syllabus. The teaching-scheme tables
# have the same two columns followed by more, so nothing may come after.
_ANCHOR = re.compile(r"^\s*(?:course|subject)\s+code\s+name\s+of\s+the\s+(?:course|subject)\s*$", re.I)
_FOOTER = re.compile(r"\bpage\s+\d+\s+of\s+\d+\s*$", re.I)
# A code with a page number or dot leader after it is a contents entry, not a heading.
_LEADER = re.compile(r"(?:\.{3,}|\s\d{1,3})\s*$")
_MAX_TITLE = 120
_MAX_BODY = 60_000
# A heading with less text than this under it is likely a contents line or a mention.
_THIN = 60


@dataclass
class Section:
    code: str
    title: str
    body: str
    page_start: int
    page_end: int


def normal_code(code: str | None) -> str:
    return re.sub(r"[^A-Z0-9]", "", (code or "").upper())


def _heading(text: str) -> tuple[str, str] | None:
    found = _HEADING.match(text)
    if not found:
        return None
    code = re.sub(r"\s+", " ", found["code"].strip())
    title = found["title"].strip(" :-–—|")
    # A sentence that merely starts with a code.
    if len(title) > _MAX_TITLE or title.endswith("."):
        return None
    # Needs at least one digit and one letter; "SECTION 12" style words are not codes.
    if not re.search(r"\d", code) or _LEADER.search(text):
        return None
    return code, title


def _anchored(lines: list[Line]) -> set[int]:
    """Positions of the headings that follow a "Course Code / Name of the Course" row."""
    return {
        i + 1 for i, line in enumerate(lines[:-1])
        if _ANCHOR.match(line.text) and _heading(lines[i + 1].text.strip())
    }


def split(lines: list[Line]) -> list[Section]:
    """Cut the text at course-code headings. Text before the first heading is dropped.

    Where the document marks each course with a header row, only those headings count: its
    scheme tables and outcome lists also have lines that start with a code.
    """
    lines = [line for line in lines if line.text.strip() and not _FOOTER.search(line.text)]
    anchors = _anchored(lines)
    sections: list[Section] = []
    current: dict | None = None

    def close() -> None:
        if current is None:
            return
        body = "\n".join(current["lines"]).strip()[:_MAX_BODY]
        sections.append(Section(current["code"], current["title"], body, current["start"], current["end"]))

    for i, line in enumerate(lines):
        text = line.text.strip()
        if anchors and _ANCHOR.match(text):
            continue
        head = _heading(text) if not anchors or i in anchors else None
        if head:
            close()
            current = {"code": head[0], "title": head[1], "start": line.page, "end": line.page, "lines": []}
            continue
        if current is None:
            continue
        # Under a header row, a bare code has its name on the next line.
        if anchors and not current["title"] and not current["lines"]:
            current["title"] = text[:_MAX_TITLE]
            continue
        # "Course Title: ..." on the line after a bare code.
        titled = _TITLE_LINE.match(text)
        if titled and not current["title"] and not current["lines"]:
            current["title"] = titled["title"][:_MAX_TITLE]
            continue
        current["lines"].append(text)
        current["end"] = line.page
    close()
    return _drop_contents(sections)


def _drop_contents(sections: list[Section]) -> list[Section]:
    """A thin entry is dropped when the same code appears again with real text under it."""
    best: dict[str, int] = {}
    for section in sections:
        key = normal_code(section.code)
        best[key] = max(best.get(key, 0), len(section.body))
    return [
        s for s in sections
        if len(s.body) >= _THIN or best[normal_code(s.code)] < _THIN or len(s.body) == best[normal_code(s.code)]
    ]


# Matching ------------------------------------------------------------------------------------

NAME_THRESHOLD = 0.6
_STOP = {"and", "of", "the", "to", "in", "for", "a", "an", "with", "lab", "laboratory"}
_ORDINAL = re.compile(r"^(?:i{1,3}|iv|v|vi{0,3}|ix|x|\d{1,2})$")


@dataclass(frozen=True)
class Course:
    id: str
    code: str | None
    name: str | None


@dataclass
class Link:
    course_id: str
    status: str  # auto or suggested
    method: str  # code or name
    score: float


def _words(name: str | None) -> list[str]:
    text = (name or "").lower().replace("&", " and ")
    return [w for w in re.findall(r"[a-z0-9]+", text) if w not in _STOP]


def similarity(a: str | None, b: str | None) -> float:
    """0 to 1. Compares words, and treats "Mathematics I" and "Mathematics II" as different."""
    first, second = _words(a), _words(b)
    if not first or not second:
        return 0.0
    ratio = SequenceMatcher(None, " ".join(first), " ".join(second)).ratio()
    shared = len(set(first) & set(second)) / len(set(first) | set(second))
    score = max(ratio * 0.9 + shared * 0.1, shared)
    last_a, last_b = first[-1], second[-1]
    if _ORDINAL.match(last_a) and _ORDINAL.match(last_b) and last_a != last_b:
        score = min(score, 0.5)
    return round(score, 3)


@dataclass
class _Candidate:
    index: int
    course: Course
    status: str
    method: str
    score: float
    # Tells apart courses that share a code, such as a subject and its tutorial.
    closeness: float
    rank: tuple = field(init=False)

    def __post_init__(self):
        self.rank = (self.status == "auto", self.method == "code", self.score, self.closeness)


def match(sections: list[Section], courses: list[Course]) -> dict[int, Link]:
    """Section index to link. Exact code first, then name similarity.

    A matching code is "auto" unless both names are present and disagree, in which case it
    is only suggested. A name match is always only suggested. A course is offered to one
    section at a time, best first.
    """
    candidates: list[_Candidate] = []
    # A course whose code has a section of its own is not offered to another by name.
    present = {normal_code(s.code) for s in sections} - {""}
    for i, section in enumerate(sections):
        code = normal_code(section.code)
        for course in courses:
            by_code = bool(code) and code == normal_code(course.code)
            name = similarity(section.title, course.name)
            if by_code:
                both = bool(_words(section.title)) and bool(_words(course.name))
                agree = not both or name >= 0.4
                candidates.append(
                    _Candidate(i, course, "auto" if agree else "suggested", "code",
                               1.0 if agree else max(name, 0.5), name)
                )
            elif name >= NAME_THRESHOLD and normal_code(course.code) not in present:
                candidates.append(_Candidate(i, course, "suggested", "name", name, name))
    candidates.sort(key=lambda c: c.rank, reverse=True)
    links: dict[int, Link] = {}
    taken: set[str] = set()
    for c in candidates:
        if c.index in links or c.course.id in taken:
            continue
        links[c.index] = Link(c.course.id, c.status, c.method, c.score)
        taken.add(c.course.id)
    return links
