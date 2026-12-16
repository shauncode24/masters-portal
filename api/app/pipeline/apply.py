"""Putting what was read into the profile, without touching anything the user settled."""

import re
from uuid import UUID

from ..db import Conn
from ..services import profile, provenance
from .templates import Extraction, Found, Template

_LABELS = {
    "end_year": "Year of passing",
    "printed_percentage": "Printed percentage",
    "printed_gpa": "Printed GPA",
    "test_date": "Test date",
    "expiry_date": "Valid until",
    "score": "Overall score",
    "issued_on": "Issue date",
    "certificate_number": "Certificate number",
}


def _label(field: str) -> str:
    return _LABELS.get(field, field.replace("_", " ").capitalize())


class _Writer:
    def __init__(self, conn: Conn, user_id: UUID, document_id: UUID):
        self.conn, self.user_id, self.document_id = conn, user_id, document_id
        self.counts = {"applied": 0, "kept": 0, "invalid": 0}

    def record(self, label: str, found: Found, status: str, message: str | None = None) -> None:
        self.counts[status] += 1
        self.conn.execute(
            "insert into app.extracted_field "
            "(user_id, document_id, label, value, page, confidence, status, message) "
            "values (%s, %s, %s, %s, %s, %s, %s, %s)",
            [self.user_id, self.document_id, label, found.text, found.page,
             found.confidence, status, message],
        )

    def source(self, record_type: str, record_id: UUID, field: str, found: Found) -> None:
        provenance.mark_extracted(
            self.conn, self.user_id, record_type, record_id, field, self.document_id,
            found.page, found.confidence, found.problem is None,
        )

    def merge(
        self, record_type: str, record_id: UUID, current: dict, values: dict[str, Found],
        prefix: str = "",
    ) -> dict:
        """The changes allowed to an existing record."""
        changes = {}
        for field, found in values.items():
            label = prefix + _label(field)
            if found.value is None:
                self.record(label, found, "invalid", found.problem)
                continue
            old = current.get(field)
            locked = provenance.is_locked(
                self.conn, self.user_id, record_type, record_id, field, old
            )
            if locked:
                if old == found.value:
                    self.record(label, found, "applied")
                else:
                    shown = "nothing, on purpose" if old is None else old
                    self.record(label, found, "kept", f"Left as it is: you have {shown}.")
                continue
            changes[field] = found.value
            self.source(record_type, record_id, field, found)
            status = "invalid" if found.problem else "applied"
            self.record(label, found, status, found.problem)
        return changes

    def create(
        self, table: str, record_type: str, values: dict[str, Found], fixed: dict,
        prefix: str = "",
    ) -> None:
        readable = {k: v for k, v in values.items() if v.value is not None}
        row = profile.insert_row(
            self.conn, table,
            {"user_id": self.user_id, **fixed, **{k: v.value for k, v in readable.items()}},
        )
        for field, found in values.items():
            label = prefix + _label(field)
            if field not in readable:
                self.record(label, found, "invalid", found.problem)
                continue
            self.source(record_type, row["id"], field, found)
            self.record(label, found, "invalid" if found.problem else "applied", found.problem)


def _key(value: object) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())


def _match(existing: list[dict], row: dict[str, Found]) -> dict | None:
    """The stored row this one describes: same course code, or else same name.

    A subject and its tutorial share a code, so code and name together are tried first.
    """
    for columns in (("code", "name"), ("code",), ("name",)):
        wanted = [_key(row[c].value) if c in row else "" for c in columns]
        if all(wanted):
            for item in existing:
                if [_key(item[c]) for c in columns] == wanted:
                    return item
    return None


def _rows(
    writer: _Writer, table: str, record_type: str, parent: str, parent_id: UUID,
    rows: list[dict[str, Found]],
) -> None:
    existing = writer.conn.execute(
        f"select * from app.{table} where user_id = %s and {parent} = %s order by position",
        [writer.user_id, parent_id],
    ).fetchall()
    position = len(existing)
    for row in rows:
        name = row.get("name")
        if name is None or not name.value:
            continue
        prefix = f"{name.value}: "
        item = _match(existing, row)
        if item:
            existing.remove(item)
            changes = writer.merge(record_type, item["id"], item, row, prefix)
            profile.update_row(writer.conn, table, item["id"], writer.user_id, changes)
        else:
            writer.create(
                table, record_type, row, {parent: parent_id, "position": position}, prefix
            )
            position += 1


def apply(
    conn: Conn,
    user_id: UUID,
    document_id: UUID,
    slot: str,
    template: Template,
    extraction: Extraction,
) -> str:
    """Write the extraction into the profile. Returns a note for the user."""
    writer = _Writer(conn, user_id, document_id)
    kind, _, part = slot.partition(":")

    if kind in ("school10", "school12"):
        row = profile.education_row(conn, user_id, kind) or profile.insert_row(
            conn, "education_record", {"user_id": user_id, "level": kind}
        )
        changes = writer.merge("education", row["id"], row, extraction.fields)
        profile.update_row(conn, "education_record", row["id"], user_id, changes)
        _rows(writer, "subject_row", "subject", "education_id", row["id"], extraction.rows)

    elif kind == "semester":
        row = profile.semester_row(conn, user_id, int(part)) or profile.insert_row(
            conn, "semester", {"user_id": user_id, "number": int(part)}
        )
        changes = writer.merge("semester", row["id"], row, extraction.fields)
        profile.update_row(conn, "semester", row["id"], user_id, changes)
        _rows(writer, "academic_course", "course", "semester_id", row["id"], extraction.rows)

    elif kind == "test":
        row = profile.test_row(conn, user_id, UUID(part))
        if row is None:
            return "The test this belongs to has been deleted."
        if template.test_name and template.test_name.casefold() != row["name"].casefold():
            return (
                f"This looks like a {template.test_name} report, but it is attached to "
                f"{row['name']}. Nothing was filled in."
            )
        changes = writer.merge("test", row["id"], row, extraction.fields)
        if extraction.sections:
            sections = [
                {"name": name, "score": found.value} for name, found in extraction.sections
            ]
            first = extraction.sections[0][1]
            merged = Found(sections, ", ".join(f"{s['name']} {s['score']}" for s in sections),
                           first.page, first.confidence)
            changes |= writer.merge("test", row["id"], row, {"sections": merged})
        profile.update_row(conn, "test_record", row["id"], user_id, changes)

    elif kind == "aps":
        current = conn.execute(
            "select * from app.aps_record where user_id = %s for update", [user_id]
        ).fetchone()
        if current is None:
            current = profile.insert_row(conn, "aps_record", {"user_id": user_id})
        found = dict(extraction.fields)
        # A certificate in hand means it was received.
        if found:
            first = next(iter(found.values()))
            found["status"] = Found("received", "received", first.page, first.confidence)
        changes = writer.merge("aps", user_id, current, found)
        if changes:
            columns = ", ".join(f"{c} = %s" for c in changes)
            conn.execute(
                f"update app.aps_record set {columns} where user_id = %s",
                [*changes.values(), user_id],
            )

    return _note(writer.counts, extraction.problems)


def _note(counts: dict[str, int], problems: list[str]) -> str:
    total = sum(counts.values())
    if not total:
        return "The document was recognised, but no values could be found in it."
    parts = [f"Filled {counts['applied']} of {total} values. Check them against the document."]
    if counts["kept"]:
        parts.append(f"{counts['kept']} differ from what you have and were left alone.")
    if counts["invalid"]:
        parts.append(f"{counts['invalid']} look wrong.")
    return " ".join([*parts, *problems])
