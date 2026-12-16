"""Content that two syllabi both teach, found by comparing their sub-topic lines.

A line such as "2.3 Loops, arrays and functions" is compared by its meaningful words. It is a
rough measure, shown to the user, who can overrule it.
"""

import re

from .units import read

_NUMBERED = re.compile(r"^\s*\d{1,2}\.\d{1,2}\.?\s+(?P<text>.+)$", re.M)
_WORD = re.compile(r"[a-z][a-z+#]*")
_EMPTY = {
    "and", "the", "for", "with", "using", "its", "their", "from", "into", "other", "such", "introduction",
    "basic", "basics", "concept", "concepts", "type", "types", "definition", "example", "examples",
    "application", "applications", "simple", "problem", "problems", "various", "overview", "study",
    "related", "topic", "topics", "self", "learning",
}
# Two lines are the same topic when this much of their words is shared.
_SAME = 0.6


def lines(body: str) -> list[frozenset[str]]:
    """The sub-topic lines of a section, each as its set of words. One-word lines say too little."""
    found = [m["text"] for m in _NUMBERED.finditer(body)]
    if not found:
        found = [line for unit in read(body) for line in unit.text.splitlines()]
    out = []
    for line in found:
        words = frozenset(w for w in _WORD.findall(line.lower()) if len(w) > 1 and w not in _EMPTY)
        if len(words) >= 2:
            out.append(words)
    return out


def repeated(later: list[frozenset[str]], earlier: list[frozenset[str]]) -> set[int]:
    """Positions of the later course's lines that the earlier course already covers."""
    return {
        i for i, a in enumerate(later)
        if any(len(a & b) / len(a | b) >= _SAME for b in earlier)
    }
