# Issuer templates

One `.yaml` file per kind of document you actually have. Three exist, written from the
owner's real marksheets: `cambridge-igcse.yaml` (class 10), `cbse-class12.yaml` and
`somaiya-grade-card.yaml` (semester). A document with no template is typed in by hand, with
the box-to-read tool to help. Write a template only from a real sample, never from a guess.

OCR output is noisy, so write patterns that tolerate it: do not anchor the end of a line
(`$`) unless you must, allow a stray token before a code or after the last number, and match
numbers as whole tokens. A pattern is applied ignoring case; use `(?-i:...)` for the part
that must be capitals or lowercase.

A template holds patterns only. **Never put names, roll numbers, marks or any other value from
a real document in one**, because this folder is committed.

```yaml
name: Example board, class 10      # shown to the user
kind: school10                     # school10, school12, semester, test or aps
test_name: IELTS                   # test reports only

match:                             # regular expressions, ignoring case
  all: ["example board", "secondary school"]
  any: []

fields:                            # first line that matches; group 1 is the value
  - field: printed_percentage
    pattern: "percentage\\s*:\\s*([0-9.]+)"
  - field: test_date
    pattern: "test date\\s+(\\d{2}/\\d{2}/\\d{4})"
    date_format: "%d/%m/%Y"

rows:                              # subjects or courses
  start: "subject"                 # optional: only between these two lines
  end: "total"
  pattern: "^(?P<code>\\d{3}) (?P<name>.+?) (?P<marks>\\d+) (?P<maximum>\\d+)$"
  repair: { code: "\\d{3}" }   # optional: see below
  continued: false               # optional: see below
  table:                           # optional, for ruled tables in text PDFs
    name: "Subject"                # field: text in the column header
    marks: "Obtained"

sections:                          # test reports only
  - { name: Listening, pattern: "listening\\s+([0-9.]+)" }

totals:                            # checked against the sum of the rows
  marks: "total\\s+(\\d+)"

maximum: 100                       # when rows do not print their own
```

`repair` maps a row field to a regular expression its value must fully match. OCR mistakes
`0` for `U`, `1` for `L`, `l` or `t`, `5` for `S` and so on, so a value that does not fit is
changed along those lookalikes, up to two characters, but only when exactly one change fits.
Capture the field loosely in `pattern` (for example `\w{10}`) and give the real shape here.

`continued: true` appends a line of capitalised words that directly follows a row, and has no
row of its own, to that row's name. Use it where long names wrap onto a second line.

A section rule (test scores) also takes `repair`, a shape such as `\\d\\.[05]`; a dropped decimal
point is put back (45 becomes 4.5). With several rules for one field, or one section name, the
first that matches wins. `totals.sections` is a pattern for a printed total; it is compared with
the sum of the section scores and a mismatch is reported to the user. Real test-report templates:
`ielts-trf.yaml`, `dmat-certificate.yaml`, `gre-score-report.yaml`.

Fields that can be filled:

| Kind | Fields | Row fields |
| --- | --- | --- |
| `school10`, `school12` | board, institution, stream, end_year, printed_percentage | code, name, marks, maximum, grade |
| `semester` | printed_gpa | code, name, grade, marks, maximum, credits, grade_points |
| `test` | test_date, expiry_date, score | (use `sections`) |
| `aps` | issued_on, certificate_number | none |
