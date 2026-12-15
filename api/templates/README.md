# Issuer templates

One `.yaml` file per kind of document you actually have. There are none yet: they are written
from the owner's real samples, and a template guessed without a sample would misread them.
Until then every document is typed in by hand, with the box-to-read tool to help.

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
  table:                           # optional, for ruled tables in text PDFs
    name: "Subject"                # field: text in the column header
    marks: "Obtained"

sections:                          # test reports only
  - { name: Listening, pattern: "listening\\s+([0-9.]+)" }

totals:                            # checked against the sum of the rows
  marks: "total\\s+(\\d+)"

maximum: 100                       # when rows do not print their own
```

Fields that can be filled:

| Kind | Fields | Row fields |
| --- | --- | --- |
| `school10`, `school12` | board, institution, stream, end_year, printed_percentage | code, name, marks, maximum, grade |
| `semester` | printed_gpa | code, name, grade, marks, maximum, credits, grade_points |
| `test` | test_date, expiry_date, score | (use `sections`) |
| `aps` | issued_on, certificate_number | none |
