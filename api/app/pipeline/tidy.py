"""What is printed in a syllabus but is not part of a course: running headers and book lists."""

import re

# The university's running header or footer, such as "SVU R-2023_v2.0 F Y B Tech ... Page 5 of 50"
# or "SVU- KJSCE 2023_1.0 T Y B Tech COMP BoS". Every one starts with "SVU".
_RUNNING = re.compile(r"^\s*SVU(?![A-Za-z])|\bpage\s+\d+\s+of\s+\d+\s*$", re.I)
_BOOKS = re.compile(
    r"^\W*(?:(?:text|reference|recommended|suggested)\s*(?:and|[/&])?\s*)*"
    r"(?:text\s*books?|books?|references?\s+books?|references|bibliography|reading)\s*:?\s*$",
    re.I,
)
# The column headings of a book table.
BOOK_TABLE = re.compile(r"title\s+of\s+(?:the\s+)?book", re.I)
# What may follow a book list in the same course.
_AFTER_BOOKS = re.compile(
    r"^\W*(?:term\s*work|tutorials?\b|laboratory|list of|internal assessment|"
    r"end semester|assessment|course (?:objectives|outcomes))",
    re.I,
)


def running(line: str) -> bool:
    return bool(_RUNNING.search(line))


def books_heading(line: str) -> bool:
    return bool(_BOOKS.match(line)) or bool(BOOK_TABLE.search(line))


def without_books(lines: list[str]) -> list[str]:
    """The lines without the headings and entries of book lists."""
    kept, inside = [], False
    for line in lines:
        if books_heading(line):
            inside = True
        elif inside and _AFTER_BOOKS.match(line):
            inside = False
        if not inside:
            kept.append(line)
    return kept


def clean(text: str) -> str:
    return "\n".join(without_books([line for line in text.split("\n") if not running(line)]))
