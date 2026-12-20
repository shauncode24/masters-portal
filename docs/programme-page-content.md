# Programme page: everything it has to show

This page is about **one Master's programme at one university** that the user is tracking. This document lists what the page contains and what the user can do there. It says nothing about layout, order, tabs or visual style. The headings only group related information.

## About the product

- A private tracker for one student applying for a Master's in the **US or Germany**, from choosing programmes to leaving the country.
- Nearly everything is typed by the user or read from their own documents. The app never guesses a figure; anything unknown is shown as not added.
- The app compares each programme's requirements with the user's profile (grades, courses, tests, documents, work experience).
- Some content exists only for German programmes. It is marked **(Germany)**.

## Conventions

- Dates: "29 Jan 2027". Countdown: "in 40 days", "Today", "Tomorrow", "3 days ago".
- Money: whole units with currency, such as "€12,000" or "$52,000". Currencies: USD, EUR, INR. Tuition periods: per year, per semester, total.
- Empty values: "Not added", "Not checked yet", "Not set" or "None added".
- Any amount of text may be long: programme names, requirement messages, conditions, notes.

---

## 1. Identity

- University name, logo (or initials when there is none), city, country, ranking number
- University website link; official programme page link
- Programme name, degree (MS, MSc), department, subject or discipline, specialisation
- Duration in months, language, total credits (ECTS or credit hours)
- Start term and year ("WS 2027", "Fall 2027")
- Free-text notes about the programme
- Note when the user's field of study is not in the programme's name
- Way back to the list of universities

## 2. Stage, outcome and page-level actions

**Stage** (the user can change it): Interested, Shortlisted, Researching, Applying, Applied, Under review, Decision received, Enrolled, Archived.

**Decision outcome**, once recorded: Admitted, Waitlisted, Rejected.

**Actions**

- Edit the programme (opens a separate form)
- Ask the AI assistant about this programme
- Move the programme to the other country
- Remove the programme (confirmation; kept in a bin for 30 days)
- Accept a programme that came from research and is not yet accepted
- After an offer is answered: "See what usually follows"

**Messages**

- Marking it Applied while items are open: the app lists them and asks "Mark it as submitted anyway?"
- After saving an edit: "Saved. This application is ready to submit.", or "Saved. It is not ready to apply yet." with up to three open items, or "Saved."

**Warnings** (each can lead to where it is fixed)

- "It starts {term year}; your chosen intake is {term year}."
- "Your passport expires {date}. It should be valid until at least {date}, 6 months after you start."
- "Your CGPA is flagged in the profile: {reasons}"

## 3. Key figures at a glance

| Figure | Content |
| --- | --- |
| Deadline | Date, days left or "Passed"; no countdown once applied; "Not added" |
| Requirements | "{n} of {total} met"; how many to verify, not met, not specified |
| Credits (Germany) | Result (see section 9), areas met of total, ECTS short so far; or "No rules yet" |
| Documents | "{n} of {total}" final |
| Recommendation letters | "{n} of {total}" submitted |
| Cost | Estimated cost, or cost after funding when funding is awarded; Within budget, Over budget, Incomplete or No budget set |

## 4. Programme facts

**The programme:** start, duration, language, credits, degree, department, subject, location, ranking, thesis or project, internship.

**What they ask for:** minimum grade with its scale; each exam with minimum overall and per-section minimums; GRE rule; GMAT rule; APS certificate (Germany); months of work experience; required background (text); test notes (text). Rules are Required, Optional or Not accepted. Grade scales: 4.0, 10-point, percentage, German (1.0 best, 4.0 pass).

**Costs:** tuition and period; semester contribution (Germany) or fees per semester (US); living cost per month; application fee and whether paid, not paid or waived; blocked account (Germany) or proof of funds (US); names of scholarships.

**Applying:** apply through (portal name, the university, or uni-assist), portal link, opening date, deadline, documents due, letters due, expected decision.

The page also names which of these facts have not been entered.

## 5. What the user has and needs

Worked out from the profile. Explanation shown: "Having a file in your profile is not the same as being ready to submit."

- Counts: to add, to verify, in place
- **Each missing item:** name, explanation, a way to fix it. Missing items are either grades and tests, or documents.
- **Each item in place:** name, explanation
- When everything is in place: "Your profile currently satisfies all listed admission requirements", plus whichever apply: all requirements met; all academic requirements satisfied; required profile documents available; programme documents may still need to be finalised
- Empty: "Nothing is listed to check yet." with a way to add requirements

## 6. Next steps

A list of open actions, each leading to where it is done. Some are grouped as **In progress**, **Ready to submit**, **Not started** or **Waiting for someone else**.

- Add the application deadline
- Enter the admission requirements from the official page
- {Requirement}: {why it is not met}
- Add the documents to the checklist
- Start: {document} / Finish: {document}
- Ask {name} for a letter / Wait for the letter from {name}
- Pay the application fee
- Everything is in. Submit the application and set the stage to Applied
- You flagged the requirements for a recheck
- {n} document or test results are missing from your profile
- Costs are incomplete: {what}
- The estimated cost is over your budget

Empty: "Nothing is open for this programme."

## 7. Dates

Each has a date, a name and days left or ago. Past dates and the next deadline are distinguished. Several can fall on one day.

Application deadline, Documents due, Recommendation letters due, Test scores due, Scholarship deadline, Decision expected (a decision date, not a deadline), and "{scholarship name} deadline" for each scholarship.

Empty: "No dates yet. Add the deadlines and each one appears in the calendar."

---

## 8. Admission requirements

### 8.1 Rules from the programme

Each check has a name, a result and an explanation.

**Results:** Meets, Does not meet, Needs verification, Not specified.

**Checks:** minimum grade; GRE required; GMAT required; APS certificate required (Germany); work experience; each required document.

Explanation examples:

- "Your grade there is 1.38; 2.50 is asked (lower is better)."
- "Uploaded in your profile." / "Not uploaded in your profile yet."
- "Your profile has {n} months of jobs and internships (overlaps counted once); {n} are asked."

**Converted grade** (when it applies): the user's grade on the German scale, and how it was worked out ("Modified Bavarian formula: best 10, lowest pass 4.00, yours 9.25. Used the computed CGPA.").

**As entered:** minimum grade, GRE, GMAT, APS, work experience; plus text notes: how they convert your grade, required background, tests and other notes, work experience.

### 8.2 Requirements the user tracks

For each one:

- Name, result, explanation ("Your score is 7.5; 6.50 is asked."). Documents that are met read "You have the file".
- Section minimums, "At least {n} in each section", "Valid for {n} months"
- Source type: **Official, Third party, AI summary**; date checked; source link; quoted evidence
- Actions: remove; for documents "Not needed here" / "Needed after all"; for manual checks "I have checked this" / undo; for a grade entry "Move to the grade rule"

Explanations can also say a score is missing, a section is below the minimum, a result is too old or expires before the deadline, another attempt would meet it, or list the courses that suggest a subject background ("Suggested by keywords: … Confirm it covers what is asked.").

Also here:

- Flag all requirements for a recheck / clear the flag. Flagged: "confirm these on the official page. Passed requirements show as needs verification until you clear the flag."
- **Missing from your profile:** message and type (Missing, Expired, Unreadable, Incomplete), with a way to the uploads. When nothing is missing: "Your profile has something for every listed requirement. That does not guarantee admission."
- Copy requirements from another programme at the same university

**Add a requirement:** kind (test score, subject background, something else), label, test name, minimum overall, minimum per section, months a result is valid, subject area, minimum credits, source link, source type, date checked, evidence quote.

### 8.3 AI suggestions from pasted text

- The user pastes text from the official page (up to 6,000 characters, with a character count) and the page address. Notice: "This text is sent to Groq."
- Each suggestion: kind (Grade, Test score, Subject background, Document, Other), label, test, minimum. Actions: Approve, Edit, Dismiss. Nothing is saved until approved.
- States: AI not available for this account; AI not turned on; none waiting; nothing could be matched.

---

## 9. Credit match (Germany)

Compares the user's courses, converted to ECTS, with the subject minimums this university asks for.

### 9.1 Result

Intro: "An estimate to prepare your application. The admissions committee makes its own assessment."

**Overall result**, one of:

| Result | Meaning | Next step |
| --- | --- | --- |
| Looks sufficient | Every subject area is met | Check deadlines and documents |
| Sufficient if you pass | Met once running courses are passed | Pass them; check the programme accepts an application before then |
| Cannot tell yet | Short so far, but some courses have no confirmed topic | Confirm the remaining courses |
| Short, may be conditional | Short, but may be admitted and asked to make it up | Read the conditions or ask admissions |
| Short | Not enough, with no known way to make it up | Check the rules; consider extra courses or another programme |
| Short beyond the limit | More missing than the programme allows | Unlikely as things stand |
| No rules yet | Nothing entered | Add what it requires |

With it: a sentence of explanation; "Degree counted as {n} ECTS"; German grade; number of courses that still need topics or ECTS, with a way to check them.

**Notes that may appear:** a setting is missing; reduced or counted-in-full repeated content; not enough ECTS on the transcript to apply; what the German grade needs; rules have no source or date; rules checked more than six months ago.

**Each subject area:**

- Name, completed ECTS, running ECTS, minimum, ECTS short or "met"
- Required modules: name, ECTS, Met / Met if you pass / ECTS short, % of topics covered, topics not found, courses it came from
- Courses counted: name, ECTS, whether still running

**Points** (only for programmes that score applicants): Passes outright, Second stage, Below the line or Cannot tell; curriculum points; grade points; explanation.

**Exports:** spreadsheet, and print or PDF. Columns: Area, Minimum ECTS, Code, Course, Semester, Grade, Home credits, Hours per week, ECTS, Contents, Status.

### 9.2 What the university requires (entered by the user)

Intro: "Copy the subject minimums from this programme's regulations. The app compares your courses with them."

- Start from another programme's rules
- Number of areas saved
- **Each area:** name, minimum ECTS, topics that count, core subject, gap can be made up later, takes surplus from areas above, points for this area, required modules (name, ECTS, topics one per line; "*" accepts endings); remove
- **Topics:** Linear algebra; Calculus and analysis; Discrete mathematics; Probability and statistics; Numerical methods and optimisation; Automata and formal languages; Computability and complexity; Logic; Programming; Functional programming and verification; Algorithms and data structures; Databases; Software engineering; Digital logic and design; Computer architecture; Operating systems; Computer networks; Distributed and cloud systems; Compilers; Security and cryptography; Machine learning and AI; Graphics and interaction; Electronics and signals; Physics; Chemistry; Mechanics and engineering drawing; Project and seminar

**Optional settings**

- Counting: degree counts as (ECTS); minimum degree ECTS; conversion method (your own setting, proportional, contact hours, equal share per course); hours in 1 ECTS; German grade rounding (two decimals rounded, one decimal cut off); lowest pass grade; % of topics a module needs; content taught twice (count in full and warn, count once); grade from the best n ECTS; ECTS needed on the transcript; a course may be split between areas; introductory courses count; a short module still counts the covered part
- Shortfalls: conditional admission (not checked, possible, none); up to how many ECTS; rejected when core areas lack n ECTS
- Points: whether the programme uses points; a short area earns none or in proportion; score that passes outright; rejected below; most points for the grade; grade points start better than; grade step; points per step; most points in the next stage; score needed after the next stage; whether a part step earns points
- Source: link to the regulations, date checked, notes

### 9.3 Help text

**Short help, result:** courses are measured against what the programme asks in each subject. Extra ECTS in one subject never fill a gap in another. It is an estimate, not an admission decision.

**Short help, requirements:** the app cannot know what a university requires, so the user copies it from the examination or admission regulations: add one area per subject, give the minimum ECTS and tick the topics, save. Required module: a specific demanded course. Core: for programmes that reject when core subjects fall short. Conditions allowed: a gap can be made up after admission. Takes surplus: counts ECTS earlier areas did not need.

**Full guide, "How credit matching works":**

1. **The idea.** Many German Master's need minimum ECTS in certain subjects (for example 24 in mathematics). One semester is 30 ECTS. The app converts, sorts and compares. It does show which subjects are met or short, by how much, and which courses counted. It does not decide admission.
2. **Three steps.** Enter the credits needed to graduate; confirm each course's topic (both on the profile's ECTS page); enter what the programme requires. Semester courses must be in the profile; a syllabus improves topic suggestions.
3. **Converting credits.** Course ECTS = course credits × degree ECTS ÷ credits needed to graduate. Example: 4 × 240 ÷ 160 = 6 ECTS. Degree ECTS = semesters × 30. Alternatives: weekly hours × weeks × self-study multiplier ÷ hours in 1 ECTS; or degree ECTS ÷ number of graded courses. Extra honours or minor credits matter only beyond what is needed to graduate.
4. **Your courses.** A course counts only through its topic. A suggested topic counts for nothing until confirmed. Kind: theory, lab, project, thesis or general (thesis and general never count). Status: completed, running, failed (failed counts 0). Level: standard or introductory. Optional: official ECTS, repeated %.
5. **What a programme requires.** Found in the admission or examination regulations (Prüfungsordnung), aptitude assessment (Eignungsverfahren) or module handbook (Modulhandbuch). Save the link and date. The fields are those in 9.2. A module keyword ending in * also matches longer forms.
6. **Reading the result.** The result table above. Spreadsheet and print give a course-by-course list for application forms.
7. **How it counts.** No compensation between subjects. A topic goes to the first area unless a later one takes surplus. A module needs enough of its topics (50% by default) and enough ECTS. Repeated content is flagged from 20% and reduced only if the settings say so. German grade (modified Bavarian) = 1 + 3 × (best − yours) ÷ (best − lowest pass). Example: 1 + 3 × (10 − 8.5) ÷ (10 − 4) = 1.75.
8. **If something looks wrong.** Course not counted: topic confirmed, area ticks it, an earlier area took it. No ECTS: credits to graduate, or the course has no credits. No German grade: CGPA, scale and lowest pass are all needed, and every course graded. All figures off: credits to graduate and method. Wrong suggested topic: change it.

---

## 10. Application documents

Explanation: "Files you upload in your profile tick the matching item. Attach what was written for this programme here. Having a file is not the same as having sent it."

Total: "{n} of {total}" final.

**Each document**

- Name; required or optional
- File: Available or Missing
- Preparation: **Not started, Drafted, Final** (changeable)
- Submission: **Not submitted, Submitted, Accepted** (changeable)
- Where it comes from: "From your profile" or "For this programme"; file name
- "Ticked by the app" when set automatically
- Problem, such as "No file selected"
- Choose which file is used (programme-specific documents); upload in the profile (missing profile documents)
- Remove

**Kinds:** Statement of purpose, CV / resume, Transcripts, Degree certificate, Recommendation letters, Passport, APS certificate (Germany), Language scores, Motivation letter, Portfolio, Writing sample, Something else.

**Actions:** add the usual documents for the country in one step; add one (kind, name).

## 11. Recommendation letters

Total: "{n} of {total}" submitted.

**Each recommender:** name; role; email; status (**To ask, Requested, Submitted, Declined**, changeable); due date; date asked or "Not asked yet"; date submitted; follow-up date (a week after an unanswered request); letter file; "Needs attention" when late or declined; remove.

**Add:** pick someone already listed or a new person (name, role, email), status, asked on, due on.

Empty: "No recommenders yet. Most US programmes ask for three; many German ones ask for none."

## 12. Portal, fee and confirmation

Editable, saved by the user.

- **Portal:** name (uni-assist, TUMonline, Direct portal, Common App, Email or other), link, account email or username ("Never a password."), open the portal
- **Fee:** amount, currency, status (Not paid, Paid, Waived), date paid
- **Submission:** date submitted, confirmation number
- **Notes**

---

## 13. Cost and budget

Intro: "The whole programme ({n} months), from the figures you entered. Nothing is guessed." The figures are edited in the programme form.

- **Lines:** Tuition; Semester contribution (with "{n} per semester"); Living costs (with months); Application fee (or "Waived"). Any line can be "Not added".
- **Estimated cost** (total)
- **Awarded funding** (subtracted; only funding marked Awarded), then **After funding**
- **Budget:** amount or "Not set"; Within your budget (amount to spare), Over your budget (by how much), Not complete yet, or No budget set; a way to set one
- **Blocked account (Germany) / proof of funds (US):** amount, a note, and "Money to show for the visa, not an extra tuition or living cost. It is not part of the total."
- **Not counted yet:** list of unknowns, with "The total is lower than the real cost until these are added."
- Note about fees
- **Rates:** tuition per period, semester contribution or mandatory fees, living cost per month, application fee and state

## 14. Scholarships and assistantships

Intro: "DAAD, Deutschlandstipendium, RA and TA positions and the like. Only funding marked Awarded lowers the cost."

**Each:** name; kind (Scholarship, Assistantship RA/TA, Fellowship, Other); amount and frequency (per month, semester, year, in total); apply-by date; status (**Considering, Applying, Applied, Awarded, Rejected**, changeable); whether it lowers the cost ("Not counted in the cost yet", "Lowers the estimated cost", "Awarded; add the amount to lower the cost"); who can get it; note; link; remove.

**Add:** all of the above.

Empty: "None added. Look for the university's own scholarships and for DAAD or similar national programmes."

---

## 15. Fit

- **Thesis or project:** Thesis, Project, Thesis or project, Neither, Not checked yet; note
- **Internship:** Required, Possible, Not offered, Not checked yet; note
- **Why it fits:** free text

**Things that attracted the user** (used later for the statement of purpose and emails to professors). Kinds: Core courses, Electives, Research groups, Labs, Professors.

**Each:** name; link; why it matters; linked course the user took; linked syllabus section; interest (Very interested, Interested, Maybe, not decided; changeable); remove.

**Add:** kind, interest, name, why, link, related course, related syllabus section.

Empty: "Nothing added yet."

---

## 16. Tasks

Open count. Completed ones are kept separately.

**Each task:** title; due date (or date done); category; priority (High is called out); what it waits for; "ticked by the app"; evidence that the work is not done yet; mark done or reopen. Ticking a task the app sees as unfinished asks for confirmation.

**Actions:** build a timeline counted back from the deadline; make one task for the deadline (both need a deadline); add a task. Result: "{n} added, {n} skipped".

**Add or edit a task:** title, date, category (Application, Document, Test, Recommendation letter, Fee, Visa, Accommodation, Travel, Other), priority (Low, Normal, High), application, postpone 1 day or 1 week, time, time zone, reminder (none, at the time, 1 hour, 1 day, 2 days, 1 week before), repeats (no, daily, weekly, monthly) and until when, waits for other tasks, notes, mark done, delete.

## 17. Decision and offers

**Each decision:** outcome; date received; reply (**Pending, Accepted, Declined**); conditions; scholarship offered; reply-by date; accept, decline or mark pending (admissions only); remove. There can be more than one.

**Record a decision:** outcome, received on, reply by, scholarship, conditions.

**After answering, "what usually follows"** (the user ticks what to apply; nothing changes until they do):

- Accepted: move to Enrolled; plan first semester tuition as an expense; plan the semester contribution; plan the blocked account or proof of funds; enrolment deposit. Unavailable items say why.
- Declined: archive this application.

## 18. History and changes

- **Stage history:** "Added as {stage}" or "{from} → {to}", note, date
- **What changed:** description, date, "Automatic" mark when the app did it. Repeated events on one day can be summarised, such as "Updated 3 document statuses" or "4 files uploaded".

## 19. Moving to the other country

Before moving, the app lists what **stays**, what **changes** and what is **cleared** (for example the APS certificate item when moving to the US), then asks to move or cancel.

---

## States to design for

- Loading; failed to load, with retry
- The programme belongs to the other country: "This programme is in {country}", switch country or go back
- A brand-new programme with almost nothing entered
- A full programme: 15 to 25 requirements, 8 or more documents, several recommenders, scholarships and offers, long histories
- Saving, saved, save failed (with the reason), unsaved changes
- Confirmation before removing anything
- Phone and desktop; light and dark
