# German credit matching (curricular analysis): implementation plan

Status: **built 16 December 2026**, including required modules, the repeated-content discount, unit editing and the course-to-area form. Checked in a desktop and a phone-width browser with invented data.

Where the build differs from the plan below:

- Every rule is a field the user types on the programme; section 3a is reference only and nothing is preset.
- Three tables (`credit_setting`, `course_fact`, `credit_rule`) instead of seven. Units are stored on the course when you edit them.
- A required module is a list of topic words typed from the programme's module description, with its own ECTS and a coverage threshold (depth gate).
- The topic list is in `api/app/pipeline/topics.py`, not a YAML file.
- The export is a general course-to-area form (spreadsheet or print/PDF), not any university's own layout.
- Still open: the accuracy gate for topic suggestions, which needs your hand-checked list. No AI is used.

## 1. What it answers

For each German programme: how many ECTS you have in each subject area it asks for, how many you are short, which courses and syllabus units each number came from, and what that shortfall usually means under that programme's rules.

It is an **estimate to prepare an application**, never an admission decision.

## 2. Deterministic or AI

**The calculation is fully deterministic. The one judgement step is confirmed by you. No AI at run time to begin with.**

The work splits into two different problems:

| Step | Nature | How |
| --- | --- | --- |
| Credit conversion, filtering, splitting, summing, gaps, outcome, German grade | Arithmetic and rules | Code |
| Reading units and hours from the syllabus | Printed tables | Code (table reading already exists) |
| Deciding which topics a unit teaches | Wording varies | Concept list with synonyms, then your confirmation |
| Turning a programme's examination regulations into areas and thresholds | Legal text, differs per programme | Typed in by you; Claude can draft it during development |
| Judging academic depth | Human judgement | A coverage rule plus your override. No method settles this |

"Deterministic" therefore means: the same confirmed inputs always give the same result, and every number can be traced. It cannot mean the result equals the committee's.

**Where AI helps without running in the app:** Claude writes the concept list and drafts programme profiles as files you review. That costs nothing and no data leaves the app.

**When AI would be added (phase 6):** only if the concept list misses the phase 3 gate. It would only *suggest* topics for unrecognised units, and you would confirm each. It never produces a number or a verdict. First choice is a small embedding model on your own computer (free, private, repeatable); second is a free hosted model that is sent syllabus unit text only, never marks or personal details. Either needs your approval.

## 3. Corrections to the supplied specification

The specification is a good base. These points are changed because following them literally would give false confidence.

| Specification says | Plan does |
| --- | --- |
| 1 ECTS = 30 hours | 25 to 30 hours is allowed; 30 is the default and each programme can override it |
| Committees are bound, so rules are deterministic | Committees use judgement. Results are labelled estimates |
| Anabin/ZAB sets 180 or 240 ECTS | Treated as the usual convention for a 3 or 4 year degree, editable per programme. Anabin rates institutions and degrees; do not rely on it for an ECTS figure |
| Typical area minimums (for example mathematics 18 to 24) | Never used as real requirements. Only figures entered from a programme's own documents |
| Named universities use particular methods, cut-offs and point rubrics | Not verified. Each is a per-programme setting with a source link and checked date |
| Conditional admission limit is 15 to 30 ECTS | Entered per programme. Some allow none. Unknown stays "unknown" |
| No syllabus means 0 ECTS | Kept for the result, with a second "possible if you add the syllabus" figure so the gap is visible |

### The conversion method changes the answer

For a course taught 3 lecture + 1 tutorial hours a week, worth 4 home credits:

| Method | Assumption | ECTS |
| --- | --- | --- |
| Proportional | 160 credits to graduate (example), 240 ECTS target | 6.0 |
| Contact hours | 15 weeks, multiplier 2.5, 30 hours per ECTS | 5.0 |

One ECTS per course, over many courses, can flip an area from met to short. So the screen shows the method in use, and lets you compare methods. Your real total credits to graduate is needed before any figure is meaningful.

## 3a. The two target programmes: TUM and TU Berlin (read 16 December 2026)

Computer science assumed. Check both again before applying.

### TUM M.Sc. Informatics

Source: [FPSO as amended 19 August 2024](https://www.tum.de/fileadmin/w00bfo/www/Studium/Studienangebot/Lesbare_Fassung/Master/Informatik_MA_FPSO_Lesb._Fassung_19082024.pdf), § 36 and Anlage 2. No later amendment was found; only the German text is binding.

| Group | Minimum credits | Points |
| --- | --- | --- |
| CS fundamentals: introduction to informatics, computer architecture, software engineering, algorithms and data structures, databases, operating systems, networks and distributed systems | 50 | 20 |
| Theoretical informatics | 6 | 10 |
| Functional programming and verification | 5 | 10 |
| Mathematics: discrete structures, linear algebra, analysis, discrete probability, numerical programming | 28 | 10 |

- Judged on competences, not module by module. A group with missing competences scores **0**, with no partial points.
- Degree does not qualify if fundamentals are under 50 credits, or if 14 or more credits of competences are missing across the theory, functional programming and mathematics modules.
- Grade: 1 point per 0.2 better than 2.3, at most 7, on the best 140 / 164 / 187 credits (6 / 7 / 8 semester degrees), German grade cut to one decimal.
- Stage 1 (0 to 57): 51 or more passes, under 41 fails.
- Stage 2: letter (24) and essay (27) added. 85 or more passes, under 70 fails, 70 to 84 sit a 90 minute test (51 points). Test plus stage 1 points must then reach 85.
- A transcript with at least 187 credits is needed to apply from an 8 semester degree. Degrees from India need GRE or GATE.
- Deadlines: 31 May (winter), 30 November (summer).

### TU Berlin M.Sc. Computer Science

Sources: [course form and hints, November 2025](https://www.static.tu.berlin/fileadmin/www/10000040/1_Studium_Lehre/1_Studienangebot/2_Masterstudiengaenge/2_M_CS/Msc_Computer_Science_SAF_11.2025.pdf), entry regulations AMBl. 26 of 31 October 2018 § 3.

| Area | Minimum ECTS |
| --- | --- |
| Theoretical computer science | 12 |
| Computer engineering or information technology | 12 |
| Methodical-practical computer science | 12 |
| Mathematics | 18 |
| Further computer science, thesis excluded | 30 |

- **No conditional admission.** Everything must be on the transcript when you apply.
- **Theory means formal languages, automata, computability, complexity, logic.** Discrete mathematics, algorithms, data structures and digital logic do not count, nor does theory covered in passing inside another course.
- Each module counts in one area only, on their form.
- Open admission: no grade ranking. TU Berlin reports that under 5% of applicants met the requirements.
- English B2 (IELTS 6.5). Foreign degrees need a uni-assist VPD. Windows: 1 June to 31 August (winter), 1 December to 28 February (summer).

### What this changes

| Before | Now |
| --- | --- |
| A course is split between areas by unit hours | A per-programme switch. Off for TU Berlin: one course, one area |
| Any confirmed unit topic counts in its area | A programme can require the course itself to be about the area |
| Points fall in proportion to missing credits | A points profile supports all-or-nothing groups |
| German grade to two decimals | Rounding is set per programme; TUM cuts to one decimal |
| Export a general course-to-area table | Also lay out the rows the way TU Berlin's form asks |

The supplied specification's examples of conditional admission at TU Berlin, of splitting Discrete Structures into theory, and of TUM's 55 / 20 / 25 points do not match these documents.

## 4. How it works

```mermaid
flowchart LR
  A[Marksheet courses] --> B[Filter: passed, in progress, excluded]
  B --> C[Convert to ECTS]
  D[Syllabus units and hours] --> E[Tag topics, you confirm]
  C --> F[Split each course by unit hours]
  E --> F
  G[Programme profile] --> H[Put topics into its areas]
  F --> H
  H --> I[Totals, gaps, outcome, trace]
```

**The key design choice:** you confirm *course unit → topic* once. Each programme separately says *topic → area*. So one review serves every programme.

### 4.1 Filtering

- Failed or withdrawn: 0 ECTS.
- Completed: **verified**. Currently enrolled: **provisional**, shown separately. Not yet enrolled: not counted.
- Pass or "Credit" courses without a numeric grade: count for ECTS, not for the German grade.
- Thesis and capstone: degree total only, unless an area asks for project work.
- Non-academic (exposure courses, communication, environment, sports): degree total only.
- The app proposes each course's kind (theory, lab, project, thesis, non-academic); you can change it.

### 4.2 Conversion

In order of preference, chosen per programme with a default in your settings:

1. **Proportional:** course credits ÷ credits required to graduate × target ECTS.
2. **Contact hours:** (lecture + tutorial + lab hours per week) × weeks × multiplier ÷ hours per ECTS.
3. **Course count:** target ECTS ÷ graded courses, only when there are no credits or hours.

Honours credits: choose between dividing by the base graduation credits or by total earned credits (the second never exceeds the target). Exact decimals throughout; rounding is for display only.

### 4.3 Splitting a course

- Each unit's share is its hours ÷ the course's unit hours. Your syllabus prints these (for example Applied Mathematics I: 12, 8, 9, 4, 12 of 45).
- No hours printed: equal shares, marked as an assumption.
- A unit with topics in two areas is divided by topic, and you can adjust it.
- Shares plus "unmapped" always equal 1. Nothing counts twice.
- A lab and its theory course are separate rows that map to the same area and add up.

### 4.4 Depth and overlap

- A programme can list **mandatory reference modules** with their topics. Coverage = topics you have ÷ topics listed. Below the threshold (default 50%, editable) the module counts as missing.
- **Area** requirements accept any confirmed topic in the area.
- A topic taught in two courses covers a module once. Reducing credits for overlap is off by default, shown as a warning, and can be switched on per programme.
- Limit: a topic match does not prove depth. Units from introductory courses are flagged for you to judge.
- A course with no syllabus contributes nothing to areas and is listed as "needs syllabus".

### 4.5 Gaps and outcome

Gap per area = minimum − matched, never below zero. **A surplus in one area never covers another.**

| Result shown | When |
| --- | --- |
| Looks sufficient | Degree ECTS and grade are met and every gap is zero |
| Short, may be conditional | Total gap is within the programme's stated limit and no gap is in an area that bars conditions |
| Short beyond the limit | Otherwise |
| Cannot tell | A needed rule or figure is missing, or unconfirmed topics could change the result |

Provisional ECTS can give "sufficient if you pass your current semester".

**Points programmes** (two-stage aptitude assessment) get their own type: points for curriculum, grade and essay or test, with the direct-admit and interview thresholds typed from that programme. Essay and interview points are never predicted; the screen shows the range they allow.

## 5. Data and code

### New tables (all with Row Level Security, export and isolation tests)

| Table | Holds |
| --- | --- |
| `credit_setting` | Credits to graduate, target ECTS, default method, weeks, multiplier, honours choice |
| `course_fact` | Per course: kind, weekly hours, enrolled or completed, overrides |
| `syllabus_unit` | Per section: number, title, text, hours |
| `unit_topic` | Topic on a unit, its share, source (rule, user, later AI), confirmed |
| `credit_profile` | Per programme: model type, degree minimum, conditional limit, method overrides, source URL, checked date |
| `credit_area` | Area: minimum ECTS, conditions allowed, its topics |
| `reference_module` | Module in an area: ECTS, mandatory, topics, coverage threshold |

`academic_course` and `syllabus_section` stay as they are. Editing or re-splitting a syllabus keeps confirmed topics for unchanged units.

### Code

| File | Job |
| --- | --- |
| `api/curriculum/concepts.yaml` | Topics, their synonyms and default areas. Versioned in the repository |
| `api/app/pipeline/units.py` | Read units and hours from a section; check they add up to the printed total |
| `api/app/pipeline/topics.py` | Suggest topics by rules |
| `api/app/services/ects.py` | Conversion methods |
| `api/app/services/curricular.py` | Pure engine: inputs in, result and trace out; no database |
| `api/app/routers/curricular.py` | API |

The existing keyword areas (`pipeline/areas.py`) stay until this replaces them. The existing `subject_area` requirement then reads the new result. It may say "met" only from confirmed topics. The German grade formula in `services/eligibility.py` is reused.

### Screens (German mode only)

1. **ECTS** (profile): settings, and every course with its ECTS, kind and status; method comparison.
2. **Topics** (profile, Syllabus tab): per course, units with suggested topics; confirm in one tap; unrecognised first.
3. **Credit profile** (programme): areas, modules, rules and source; copy from another programme.
4. **Match** (programme): per area a bar of verified and provisional ECTS against the minimum; open it to see the courses and units; outcome; what to add.
5. **Export:** the course-to-area table as a spreadsheet and PDF, since some applications ask applicants to fill one in.

## 6. Phases and gates

| Phase | Build | Gate before moving on |
| --- | --- | --- |
| 0 | Gather inputs (section 7) | Credits to graduate known; at least one real programme's regulations in hand |
| 1 | Credit settings, course facts, ECTS table | You check the converted total against your own arithmetic |
| 2 | Unit and hour reading | On the first-year file, every taught theory course has its units and the hours match the printed total; failures can be typed in |
| 3 | Concept list, tagging, review screen | Against a hand-checked list for your first-year courses: at least 85% of suggestions right and 80% of topics found (proposed targets) |
| 4 | Programme profiles, engine, match screen, updated requirement check | One real programme worked by hand gives the same numbers |
| 5 | Points model, provisional results, export | The export matches the screen |
| 6 | AI suggestions, only if phase 3 missed its gate | Your approval; the same gate passes |

Phase 1 is useful on its own.

**Tests:** hand-worked cases for each conversion method, the 3 + 3 ECTS split example, a theory and lab pair (4.5 + 1.5), thesis and non-academic exclusion, no compensation between areas, a 0.5 ECTS shortfall, shares always summing to 1, honours capping, and other-user isolation.

**Docs to update when building:** specification (this feature, and that a points estimate is shown only where a programme publishes a rubric), architecture, progress.

## 7. What is needed from you

1. Total credits required to graduate from your B.Tech, and whether you take honours or a minor.
2. Syllabus files for years 2 to 4.
3. ~~Target programmes.~~ TUM and TU Berlin, see section 3a. Say if you meant a programme other than computer science.
4. Which semester you are currently in.

## 8. Risks

| Risk | Handling |
| --- | --- |
| Result read as a guarantee | "Estimate" wording, sources and dates on every programme profile |
| Programme rules change | Checked date; flagged after six months, as requirements already are |
| Syllabus tables that do not parse, or scans | Manual unit entry |
| Lost formulas and symbols in PDF text | Topics come from words; you can correct the unit |
| Review effort (about 50 to 70 courses) | Confirm once, reused everywhere; bulk confirm |
| Official transfer or conversion certificate from your university says otherwise | It overrides the calculated figure per course or in total |
