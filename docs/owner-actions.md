# Your to-do list

Things only you can do. Claude adds to this file whenever something needs you, and ticks items you confirm are done.

Never write passwords or keys in this file. Keep them in a password manager.

**Free services only.** Nothing below should ever need a payment.

## If the app cannot reach the database (port 54322 refused)

- [ ] Windows may have reserved Supabase's ports. In PowerShell as Administrator: `net stop winnat`, then `netsh int ipv4 add excludedportrange protocol=tcp startport=54320 numberofports=10`, then `net start winnat`. Then, in this folder, `npx supabase@3.6.0 stop` and `.\run`. Never add `--no-backup`: that erases your data.

## Before you start using it (20 December 2026)

- [ ] Run `.\run` once, so the database and containers match the code.
- [ ] Copy `FIELD_ENCRYPTION_KEY` from `.env` into your password manager. Backups do not contain it, and without it your passport number and date of birth cannot be read back.
- [ ] Set `BACKUP_PASSWORD` in `.env` (save it in your password manager too), then run `.\scripts\schedule-backup.ps1`. Backups now work locally with no other settings. Without the password they are plain, readable copies inside your OneDrive folder.
- [ ] Set `BACKUP_DIR` to a folder on another drive or a different cloud account, so one lost disk or account does not take both copies.
- [ ] Never run `supabase db reset` or delete the Docker volumes: that erases your data.
- [ ] After uploading each real document, compare what was filled in with the paper. Only a few layouts are read automatically (Somaiya grade card, CBSE class 12, Cambridge IGCSE, IELTS, GRE, DMAT); others are kept but typed by you.
- [ ] Sign up with your real account and, if you want the Admin page, make it an admin (see [deployment.md](deployment.md)).

## Now

- [ ] Test certificates are not filling in for you: tell Claude which test (IELTS, GRE, dMAT, TOEFL, PTE...) and the line shown under the file after upload (for example "This document was not recognised"). Put your own certificate of each test in `samples/` (never committed) so a template can be written from it. Only IELTS, GRE and dMAT have templates; the others are typed by hand
- [ ] In `.env.production`, replace `DATABASE_URL` with the exact value from Render (it has stray characters), then run `.\run-worker --check`
- [ ] For a big upload session: set `RUN_WORKER=false` in Render, run `.\run-worker`, upload, then stop it and set `RUN_WORKER=true` again ([deployment.md](deployment.md), section 3)
- [ ] Stop `.\run` (Ctrl+C) and start it again so the API, worker and web app drop two-factor and email (the database migration is already applied locally), then try "Create an account"
- [ ] Run `.\run` again so the API gets the marksheet and passport changes, then try replacing and deleting a 10th or 12th marksheet
- [ ] Look over the new sign-up consent boxes and the restyled `/privacy` page
- [ ] Before hosting: apply migration `20261231020000_signup_ai_consent.sql` to the hosted database along with the others
- [ ] Run `.\run` again so the API gets privacy policy `draft-3`, then accept it when asked, and read the new AI paragraph at `/privacy`
- [ ] After the phase 3 changes, run `.\run` again (the API changed), then look over the Dashboard, Finance, Review queue, Calendar, Visa and Settings pages

- [ ] Read [ui-audit-plan.md](ui-audit-plan.md), mainly "Decisions taken" (the black buttons from your designs become blue); say if any should differ
- [x] Put your page designs in a `designs/` folder
- [ ] Check the new look with `.\run` on your computer and report anything that differs from your designs
- [ ] Reload the app and check the programme tabs and cards, the document and recommendation letter rows, Finance → Rates and the collapsible sidebar
- [x] App name and logo: Ascendence (your choice, 20 December)
- [ ] If you ever ran `schedule-backup.ps1`, remove the old task: `Unregister-ScheduledTask -TaskName 'Departure backup'`
- [ ] On your phone, remove the installed app and install it again to get the new name and icon
- [ ] Decide whether to add the City and Teaching language fields shown in your designs
- [ ] Commit and push, then check that the "tests" run in the repository's Actions tab passes (the repository is private, so Claude cannot see it)
- [x] Put 10th, 12th and one semester marksheet in `samples/` (never committed)
- [ ] If you have them, add test score reports and the APS certificate to `samples/`
- [ ] Start the app with `.\run`, try the profile screens and report anything wrong ([README](../README.md))
- [x] Create a GitHub repository and connect this folder to it
- [x] Install Node, Python, Docker and Tesseract (the Supabase CLI runs through `npx`)

- [ ] Rebuild the Docker images (`docker compose build`, or `.\run`) so the API and worker get the new OCR (it adds `numpy`) and the three marksheet templates
- [ ] OCR gate: upload your real 10th, 12th and semester 1 files on their profile tabs, check every filled value (subjects, marks, credits, grades) against the paper, and tell Claude anything wrong. Also try one phone photo of a marksheet, taken in normal room light
- [ ] To get more documents read automatically (test reports, the APS certificate, other semesters if their layout differs), put a sample of each in `samples/`

## From the audit follow-up (18 December 2026)

- [ ] Stop the app and run `npx supabase@3.6.0 stop`, then `.\run` again: this applies new migrations and rebuilds the API and worker
- [ ] Set `BACKUP_PASSWORD` in `.env`, save it in your password manager, then run `.\scripts\schedule-backup.ps1`
- [ ] To see the Admin screen, make your account admin (the SQL is in [deployment.md](deployment.md), step 2)
- [ ] Attach your SOP and letters to each programme's checklist (they are no longer attached by themselves; ones attached earlier stay until you remove them)
- [ ] Check the decisions listed in [progress.md](progress.md) under "Audit follow-up"
- [ ] Before hosting: turn on the captcha in Supabase, approve the updated privacy policy, and check the live site loads with the new Content-Security-Policy

## Later: to use it on your phone (steps in [deployment.md](deployment.md))

Free hosts have no separate worker, so set `RUN_WORKER=true` on the API.

- [ ] Create a Supabase account and project on the Free plan (region: Singapore)
- [ ] Create a Cloudflare account (free) and get Turnstile keys
- [ ] Create a Render account and one free web service (no worker service)
- [ ] Deploy with sign-up on and "Confirm email" off (see [deployment.md](deployment.md))
- [ ] Create your own account in the app and make it admin
- [ ] Install the app on your phone and sign in with your email and password
- [ ] Save `FIELD_ENCRYPTION_KEY` in your password manager

## Backups (once it is online)

The free database keeps no backups of its own, so these matter.

- [ ] Choose a folder for backup copies (set `BACKUP_DIR`; encrypted once `BACKUP_PASSWORD` is set)
- [ ] Schedule the daily backup
- [ ] Rehearse one restore with Claude on a second free project, before relying on it

## Later

- [ ] Phase 1: replace the placeholder app icons in `web/public/icons/` if you want your own
- [ ] Phase 3: enter your real university shortlist and deadlines
- [ ] Phase 4: check the finance totals by hand in INR, USD and EUR (gate)
- [ ] Phase 4: enter real amounts for the starter costs (they are added with no amount) and check the typical-cost lists against official pages
- [ ] Phase 5 (gate): run `run.cmd` again so the containers pick up the syllabus fix, then upload `samples/Year_1_Syllabus.pdf` on the Syllabus tab (or press "Split again" if it is already there) and check the matches. Semester 2 subjects are matched when that marksheet is saved
- [ ] Run `npx supabase migration up` (or rebuild) so the syllabus migration `20261217000000_syllabus.sql` is applied, and rebuild the Docker api image so the worker knows the new `syllabus` job. Until then an old worker fails syllabus jobs
- [ ] Upload your IELTS, dMAT and GRE reports in the app and check the filled values (rebuild the images first). If a scan is too blurry the fields stay empty; upload a clearer copy or type them
- [ ] Grade cards: run `.\run` again, then press "Read again" on the semester marksheets and check the rows against the paper, especially any named in a warning. For new semesters upload the original PDF or a sharp scan; blurred copies do not read
- [ ] Syllabus: run `.\run` (new migration), then check the third-year syllabus sections for leftover header lines, books or split tables, and try "Add syllabus" on a subject that has none
- [ ] Phase 6: check the visa checklists against current official pages
- [ ] Before opening sign-up to others: approve the privacy policy
- [x] Phase 7: choose a free AI option: Groq with gpt-oss (18 December 2026)
- [x] Copilot: plan approved and built (18 December 2026)
- [ ] Copilot: run the `git add` and `git commit` commands Claude gave you, one phase at a time
- [ ] Copilot: run `.\run` (applies migration `20261229000000_copilot.sql` elsewhere and rebuilds the API and worker images)
- [ ] Copilot: make your account admin ([deployment.md](deployment.md), step 2), or AI answers stay off for it
- [ ] Copilot: create a free Groq account and API key and put it in `.env` as `GROQ_API_KEY` (never in chat or the repository), then run `.\run` again
- [ ] Copilot: switch on Zero Data Retention in Groq's Data Controls before using real data
- [ ] Copilot: check the limits on your Groq account's Limits page and tell Claude if they differ from 10 requests a minute, 100 a day, 8,000 tokens a minute
- [ ] Copilot: read Groq's services agreement (18 or older, "not for consumer use") before enabling it for anyone else
- [ ] Copilot: read the new privacy policy (`draft-2`) and approve it
- [ ] Copilot: try a few questions with the real key, open "What the AI saw", and tell Claude about wrong answers or anything sent that should not be

- [ ] Copilot (19 December): stop `.\run` and start it again so the API has the money fix and can add universities, then try a money question and one rough university line, and check the card against the official page
- [ ] Do not commit `supabase/snippets/` (SQL saved by Supabase Studio; it may hold your email). Delete the folder or leave it out of `git add`

## Decisions waiting for you

- [ ] Credit matching: run `.\run` again (two new migrations, `20261225000000` and `20261226000000`, and the API), switch to Germany, open Profile > ECTS and topics, enter the credits needed to graduate, then check and confirm each course's topics
- [ ] Credit matching: on a German programme's "Credit match" tab, type its areas and rules from its regulations, and tell Claude about any rule there is no field for
- [ ] Credit matching: run `.\run` again (new migration `20261227000000`), then on "ECTS and topics" clear "Your degree in ECTS" if it holds a figure you did not choose
- [ ] Credit matching: run `.\run` again, then look over the redesigned "ECTS and topics", university list and "Credit match" screens and say what is still unclear
- [ ] Credit matching: try the sample account (`api\.venv\Scripts\python scripts\demo_germany.py`, then sign in as `demo.germany@example.com`)
- [x] CGPA while a semester is running: now worked out from graded semesters (decided 18 December; say if you want otherwise)
- [x] German credit matching plan approved and built
- [ ] Credit matching: note which suggested topics were wrong on your courses (this is the accuracy check), and fill level and repeated % where they differ
- [ ] Credit matching: tell Claude the total credits required to graduate from your B.Tech, whether you take honours or a minor, and your current semester
- [ ] Credit matching: add the year 2 to 4 syllabus files to `samples/`
- [x] Credit matching: pick German programmes (TUM and TU Berlin; rules read, see section 3a of the plan)
- [ ] Credit matching: confirm your B.Tech branch and that computer science is the Master's you want at both
- [ ] TU Berlin: check your degree has 12 ECTS of automata, computability, complexity or logic courses (discrete maths and algorithms do not count; there is no conditional admission)
- [ ] TUM: plan the GRE or GATE, and check you will have 187 credits on your transcript by the deadline
- [x] Approve the connectivity plan (you asked for all of it to be built in one go)
- [ ] Connectivity: apply the new migration to your local database with `npx supabase migration up` (file `20261220000000_connectivity.sql`), then rebuild the Docker images (`docker compose build`, or `.\run`)
- [ ] Connectivity check, US on: no DMAT in the test list, no APS tab or setup step, the country on the programme and expense forms is a fixed label, search and calendar show only US things
- [ ] Connectivity check, Germany on: the same the other way round; a US programme opened by its link says "This programme is in the United States" with a switch button
- [ ] Connectivity check: upload an SOP in your profile and open a programme's Apply tab; its SOP item should be ticked "drafted" by the app, with the file named, and changing the status undoes it
- [ ] Connectivity check: set an application fee on a programme, then open Finance › Expenses; the fee is there once, and editing either side updates the other
- [ ] Connectivity check: answer an offer as accepted and press "See what usually follows"; untick lines you do not want and apply
- [ ] Connectivity check: on a programme, "Move to Germany" (or the US) shows what stays, changes and clears before you confirm
- [ ] Connectivity check: open Visa for each country; blocked account or deposit expenses marked paid tick their steps
- [ ] Tell Claude about anything that looks wrong; the new behaviour was tested through the API and the web unit tests, not by clicking through every screen

- [x] AI for other users: off unless you enable them on the Admin screen (as built)


- **Rebuild the API for the new experience fields.** Stop `.\run` (Ctrl+C) and run `.\run` again so the API image has `employment_type` and `readme`; the migration is already applied to the local database (`npx supabase@3.6.0 migration up` on any other database).

- **Universities redesign (phase 5).** Run `.\run` again (API and database changed; `run` applies the migration). Then open a programme's Application tab: if two rows share a name (the old duplicate "Motivation letter"), delete the one you do not want. New rows can no longer repeat a name.

## From the 20 Dec 2026 audit

- [ ] The copies already in `backups/` are not encrypted and sit in OneDrive. Once `BACKUP_PASSWORD` is set and a new encrypted backup has been made, delete the old folders there (and from the OneDrive recycle bin).
- [ ] After the audit fixes: stop `.\run`, run `npx --yes supabase@3.6.0 stop`, then `.\run` again. This applies the new password rules and migration `20261231030000` and restarts the API and worker.
- [ ] Hosted project, Authentication settings: minimum password length 10, require letters and numbers, "Confirm email" off, multi-factor off
- [ ] If you ever applied an accepted-offer plan twice, look in Finance > Expenses for duplicate lines and delete them.
- [ ] Marks lost by deleting and then restoring a marksheet before this fix cannot be recovered; open any semester you did that to and re-enter them.
