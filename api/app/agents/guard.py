"""The outbound filter. Every request to Groq is built here and nowhere else.

Two checks over every piece of text: patterns (email, phone, ID and card numbers, keys) and the
owner's own stored values (name, passport number, date of birth and so on), which are read into
memory only to be removed. Filters cannot catch everything; the allowlists in views.py are the
first line of defence and this is the second.
"""

import re
from dataclasses import dataclass, field
from datetime import date

from ..db import Conn
from ..services.crypto import FieldCipher

_MONTHS = (
    "january", "february", "march", "april", "may", "june", "july", "august", "september",
    "october", "november", "december",
)
# Words in a name or address that are too common to remove on their own.
_COMMON = set(_MONTHS) | {
    "road", "street", "lane", "nagar", "near", "flat", "floor", "building", "india", "mumbai",
    "delhi", "germany", "berlin", "university", "college", "institute", "dear", "professor",
    "test", "example",
}


def _luhn(digits: str) -> bool:
    total = 0
    for index, char in enumerate(reversed(digits)):
        value = int(char) * (2 if index % 2 else 1)
        total += value - 9 if value > 9 else value
    return total % 10 == 0


# (what it is called, pattern). Order matters: the longer shapes come first.
_PATTERNS: list[tuple[str, re.Pattern]] = [
    ("key or token", re.compile(r"\b(?:gsk_|sk-|sb_secret_)[A-Za-z0-9_\-]{8,}|\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+")),
    ("internal ID", re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.I)),
    ("email address", re.compile(r"[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+")),
    ("card number", re.compile(r"(?<![\w.])\d(?:[ \-]?\d){12,18}(?![\w.])")),
    ("Aadhaar number", re.compile(r"(?<![\w.\-])[2-9]\d{3}[ \-]?\d{4}[ \-]?\d{4}(?![\w\-]|\.\d)")),
    ("PAN number", re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.I)),
    ("passport number", re.compile(r"\b[A-PR-WY][ \-]?\d{7}\b", re.I)),
    ("phone number", re.compile(
        r"(?<![\w.])(?:\+\d(?:[ \-.()]{0,2}\d){7,13}|[6-9]\d{4}[ \-]?\d{5}|\(?\d{3}\)?[ \-.]\d{3}[ \-.]\d{4}|0\d{2,4}[ \-/]\d{6,8})(?!\w)"
    )),
]


@dataclass
class Secrets:
    """The owner's own values, as patterns to remove."""

    patterns: list[tuple[str, re.Pattern]] = field(default_factory=list)

    def add(self, label: str, value: str | None, *, words: bool = False) -> None:
        value = (value or "").strip()
        if len(value) < 3:
            return
        self._literal(label, value)
        if words:
            for part in re.split(r"[\s,;/]+", value):
                if len(part) >= 4 and part.lower() not in _COMMON and not part.isdigit():
                    self._literal(label, part)

    def _literal(self, label: str, value: str) -> None:
        body = r"\s+".join(re.escape(p) for p in value.split())
        self.patterns.append((label, re.compile(rf"(?<!\w){body}(?!\w)", re.I)))

    def add_code(self, label: str, value: str | None) -> None:
        """A number or code, however it is spaced or punctuated."""
        chars = re.sub(r"[^A-Za-z0-9]", "", value or "")
        if len(chars) < 5:
            return
        body = r"[\s\-./]?".join(chars)
        self.patterns.append((label, re.compile(rf"(?<![A-Za-z0-9]){body}(?![A-Za-z0-9])", re.I)))

    def add_phone(self, value: str | None) -> None:
        digits = re.sub(r"\D", "", value or "")
        if len(digits) >= 7:
            body = r"[\s\-.()]*".join(digits[-10:])
            self.patterns.append(("phone number", re.compile(rf"(?:\+?\d{{1,3}}[\s\-]?)?{body}(?!\d)")))

    def add_date(self, label: str, value: date | None) -> None:
        if not value:
            return
        d, m, y = value.day, value.month, value.year
        name = _MONTHS[m - 1]
        month = rf"(?:{name}|{name[:3]}\.?)"
        day = rf"0?{d}(?:st|nd|rd|th)?"
        forms = [
            rf"{y}[\-/.]0?{m}[\-/.]0?{d}", rf"0?{d}[\-/.]0?{m}[\-/.](?:{y}|{y % 100:02d})",
            rf"0?{m}[\-/.]0?{d}[\-/.](?:{y}|{y % 100:02d})", rf"{day}[\s\-]+(?:of\s+)?{month},?[\s\-]+{y}",
            rf"{month}\s+{day},?\s+{y}",
        ]
        self.patterns.append((label, re.compile(rf"(?<!\d)(?:{'|'.join(forms)})(?!\d)", re.I)))


def load_secrets(conn: Conn, user_id, email: str, cipher: FieldCipher) -> Secrets:
    out = Secrets()
    out.add("email address", email)
    handle = email.split("@")[0]
    out.add("name", handle if len(handle) >= 5 else None)
    profile = conn.execute("select display_name from app.user_profile where user_id = %s", [user_id]).fetchone()
    out.add("name", profile and profile["display_name"], words=True)
    p = conn.execute("select * from app.personal_detail where user_id = %s", [user_id]).fetchone()
    if p:
        out.add("name", p["legal_name"], words=True)
        out.add("name", p["preferred_name"], words=True)
        out.add("email address", p["contact_email"])
        out.add_phone(p["phone"])
        out.add("address", p["address"])
        for part in (p["address"] or "").split(","):
            if len(part.strip()) >= 8:
                out.add("address", part)
        if p["passport_number_enc"]:
            out.add_code("passport number", cipher.decrypt(p["passport_number_enc"], user_id, "passport_number"))
        if p["date_of_birth_enc"]:
            born = cipher.decrypt(p["date_of_birth_enc"], user_id, "date_of_birth")
            out.add_date("date of birth", date.fromisoformat(born))
        out.add_date("passport date", p["passport_issue_date"])
        out.add_date("passport date", p["passport_expiry_date"])
    for r in conn.execute("select name, email from app.referee where user_id = %s", [user_id]).fetchall():
        out.add("recommender name", r["name"], words=True)
        out.add("email address", r["email"])
    for r in conn.execute(
        "select reference, portal_username, portal_url from app.application where user_id = %s", [user_id]
    ).fetchall():
        out.add_code("application reference", r["reference"])
        out.add("account reference", r["portal_username"])
        out.add("portal link", r["portal_url"])
    aps = conn.execute("select certificate_number from app.aps_record where user_id = %s", [user_id]).fetchone()
    out.add_code("APS certificate number", aps and aps["certificate_number"])
    return out


def clean(text: str, secrets: Secrets) -> tuple[str, list[str]]:
    """The text with sensitive parts replaced, and what was found."""
    found: list[str] = []

    def removed(label: str) -> str:
        if label not in found:
            found.append(label)
        return f"[removed: {label}]"

    for label, pattern in secrets.patterns:
        text = pattern.sub(lambda _m: removed(label), text)
    for label, pattern in _PATTERNS:
        if label == "card number":
            text = pattern.sub(
                lambda m: removed(label) if _luhn(re.sub(r"\D", "", m.group())) else m.group(), text
            )
        else:
            text = pattern.sub(lambda _m: removed(label), text)
    return text, found


_CHECKED = object()
# Fixed words and the provider's own call ids, which must come back unchanged.
_AS_IS = ("role", "id", "tool_call_id", "type", "name")


@dataclass(frozen=True)
class Outbound:
    """A request that has been through the filter. groq.py accepts nothing else."""

    messages: tuple[dict, ...]
    tools: tuple[dict, ...]
    force_tool: str | None
    _checked: object


def is_checked(value) -> bool:
    return isinstance(value, Outbound) and value._checked is _CHECKED


def outbound(
    messages: list[dict], secrets: Secrets, tools: list[dict] | None = None, force_tool: str | None = None
) -> Outbound:
    def scrub(value):
        if isinstance(value, str):
            return clean(value, secrets)[0]
        if isinstance(value, list):
            return [scrub(v) for v in value]
        if isinstance(value, dict):
            return {k: v if k in _AS_IS else scrub(v) for k, v in value.items()}
        return value

    return Outbound(tuple(scrub(m) for m in messages), tuple(tools or ()), force_tool, _CHECKED)
