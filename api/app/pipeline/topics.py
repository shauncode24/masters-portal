"""The topics a course can teach, and rule-based suggestions for them.

A suggestion is only a starting point: nothing counts until the user confirms it. Programmes
say which topics each of their areas accepts, so the list here is not tied to any university.
"""

from decimal import ROUND_DOWN, Decimal

from .areas import _pattern
from .units import printed_total, read

# key, label, words (whole words, case-insensitive; "*" accepts any ending).
TOPICS: list[tuple[str, str, tuple[str, ...]]] = [
    ("linear_algebra", "Linear algebra", ("linear algebra", "matrix", "matrices", "vector space*", "eigen*")),
    ("calculus", "Calculus and analysis", (
        "calculus", "differential equation*", "partial differentiation", "partial derivative*", "integral*",
        "integration", "complex number*", "laplace", "fourier")),
    ("discrete_mathematics", "Discrete mathematics", (
        "discrete mathematics", "discrete structures", "set theory", "combinatorics", "graph theory",
        "recurrence relation*", "lattice*")),
    ("probability_statistics", "Probability and statistics", (
        "probability", "statistic*", "random variable*", "stochastic", "regression", "hypothesis test*")),
    ("numerical_methods", "Numerical methods and optimisation", (
        "numerical method*", "numerical analysis", "optimisation", "optimization", "linear programming")),
    ("automata_languages", "Automata and formal languages", (
        "automata", "automaton", "formal language*", "context free grammar*", "context-free grammar*",
        "turing machine*", "pumping lemma", "theory of computation", "theoretical computer science")),
    ("computability_complexity", "Computability and complexity", (
        "computability", "decidability", "undecidab*", "complexity theory", "computational complexity",
        "np complete*", "np-complete*", "halting problem")),
    ("logic", "Logic", (
        "propositional logic", "predicate logic", "first order logic", "first-order logic", "mathematical logic")),
    ("programming", "Programming", (
        "programming", "python", "java", "c++", "pointer*", "control structures", "object oriented",
        "object-oriented")),
    ("functional_programming", "Functional programming and verification", (
        "functional programming", "haskell", "lambda calculus", "program verification", "formal verification")),
    ("algorithms_data_structures", "Algorithms and data structures", (
        "data structure*", "algorithm*", "sorting", "searching", "dynamic programming", "linked list*",
        "binary tree*")),
    ("databases", "Databases", ("database*", "dbms", "sql", "relational", "nosql", "normalization", "normalisation")),
    ("software_engineering", "Software engineering", (
        "software engineering", "software design", "software testing", "software process*", "agile", "uml",
        "requirements engineering")),
    ("digital_logic", "Digital logic and design", (
        "digital logic", "digital design", "logic gate*", "boolean algebra", "combinational circuit*",
        "sequential circuit*", "flip flop*", "flip-flop*")),
    ("computer_architecture", "Computer architecture", (
        "computer architecture", "computer organization", "computer organisation", "microprocessor*",
        "microcontroller*", "instruction set", "pipelining", "cache memory")),
    ("operating_systems", "Operating systems", (
        "operating system*", "process scheduling", "deadlock*", "memory management", "kernel")),
    ("computer_networks", "Computer networks", (
        "computer network*", "tcp", "routing", "network protocol*", "osi model", "data communication*")),
    ("distributed_systems", "Distributed and cloud systems", (
        "distributed system*", "distributed computing", "cloud computing", "parallel computing")),
    ("compilers", "Compilers", ("compiler*", "lexical analysis", "parsing", "code generation")),
    ("security", "Security and cryptography", ("cryptograph*", "network security", "information security", "cyber*")),
    ("machine_learning", "Machine learning and AI", (
        "machine learning", "artificial intelligence", "neural network*", "deep learning", "data mining",
        "natural language processing", "computer vision")),
    ("graphics", "Graphics and interaction", ("computer graphics", "human computer interaction", "image processing")),
    ("electronics_signals", "Electronics and signals", (
        "electronic*", "semiconductor*", "signals and systems", "signal processing", "electric circuit*",
        "control system*", "transformer*")),
    ("physics", "Physics", ("physics", "optics", "quantum mechanics", "laser*", "electromagnet*")),
    ("chemistry", "Chemistry", ("chemistry", "polymer*", "electrochem*", "corrosion")),
    ("mechanical_drawing", "Mechanics and engineering drawing", (
        "engineering mechanics", "engineering drawing", "thermodynamics", "statics")),
    ("project_seminar", "Project and seminar", ("project", "seminar", "project-based learning")),
]
LABELS = {key: label for key, label, _ in TOPICS}
_RULES = [(key, [_pattern(w) for w in words]) for key, _, words in TOPICS]

_STEP = Decimal("0.0001")


def _main(text: str, title: str | None = None) -> list[str]:
    """The topics a text is mostly about: those with at least half the hits of the strongest.

    With a title, a topic must also be named there or be mentioned twice: one passing word in a
    unit is not what the unit teaches.
    """
    hits = {key: sum(len(p.findall(text)) for p in patterns) for key, patterns in _RULES}
    if title is not None:
        for key, patterns in _RULES:
            if hits[key] == 1 and not any(p.search(title) for p in patterns):
                hits[key] = 0
    top = max(hits.values())
    return [k for k, n in hits.items() if n and n * 2 >= top] if top else []


def _shares(weights: dict[str, Decimal], total: Decimal) -> list[tuple[str, Decimal]]:
    # Cut off rather than rounded, so the shares of a course never add up to more than one.
    out = [(k, (v / total).quantize(_STEP, rounding=ROUND_DOWN)) for k, v in weights.items()]
    return sorted((item for item in out if item[1] > 0), key=lambda item: -item[1])


def unit_topics(text: str) -> list[str]:
    """The topics of one unit, judged as suggestions are."""
    return _main(text, text.split("\n", 1)[0])


def suggest(name: str | None, body: str) -> tuple[list[tuple[str, Decimal]], str]:
    """(topic, share of the course) pairs, and what they were worked out from."""
    named = _main(name or "")
    units = read(body) if body else []
    if units:
        weights: dict[str, Decimal] = {}
        for unit in units:
            # A unit nothing matches takes the course's own topic, when its name gives just one.
            found = _main(unit.text, unit.text.split("\n", 1)[0]) or (named if len(named) == 1 else [])
            for key in found:
                weights[key] = weights.get(key, Decimal(0)) + Decimal(unit.hours) / len(found)
        if weights:
            # Units that were missed still take their part of the printed total.
            hours = max(sum(u.hours for u in units), printed_total(body) or 0)
            return _shares(weights, Decimal(hours)), "unit hours"
    found, basis = (named, "course name") if named else (_main(body) if body else [], "syllabus words")
    if not found:
        return [], ""
    return _shares({k: Decimal(1) for k in found}, Decimal(len(found))), basis
