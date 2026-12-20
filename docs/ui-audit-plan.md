# UI/UX audit: implementation plan

Written 19 December 2026 from the owner's "Departure — Comprehensive UI/UX Audit", checked against the code. The audit was made from screenshots, so some of what it asks for already exists, and reading the code turned up problems it did not see (marked **new**).

**Status: phases 1 to 3 built (19 December 2026); see [progress.md](progress.md). Phase 5 (Universities) and phase 3b built 20 December 2026. Next: phase 4.**

## Ground rules

- Refine, do not redesign: keep the sidebar, serif and sans pairing, neutral background, programme page structure, credit-match view, finance tabs, sign-in layout and dialog look.
- Colours only in `web/src/styles/theme.css`.
- No feature is removed. Every change works in light, dark, US, Germany, at 1366 px and at 390 px.
- No paid service. No new branch, no commits.

## Decisions taken (change any of them)

| Decision | Reason |
| --- | --- |
| Blue is the one primary button colour; the black buttons become blue | The audit asks for one convention. This departs from your designs, and is a small change to undo |
| [design.md](design.md) stays the scale (Inter and Newsreader, 16 px card corners, 8 px radius) | The audit's smaller radii differ by little and it also says to keep the identity |
| No "Verified" state for profile sections | Nothing in the app verifies a section. "To check" (values read but not confirmed, or failing a check) is shown instead |
| On "Add a programme", the first two sections stay open | Each holds a required field, so one open section would hide one of them |
| Shared-with-AI stays as three checkboxes, with fuller text | Cards would add weight without adding information |
| Visa orderings are hints; no step is ever "blocked" | The real order varies by university and mission, so blocking could mislead |
| AI answer structure waits for a live Groq key | It cannot be judged with the stand-in |
| Phase 5: a checklist document gets separate preparation and submission states, including "Accepted" (a migration) | The audit asks not to overload one dropdown; one field cannot say "final but not sent" and "sent and accepted" clearly |
| Phase 5: the research assistant is not offered as a manual action | It is not built |

## Already done (no work)

| Audit asks for | Where it is |
| --- | --- |
| Warning before leaving with unsaved changes | `components/UnsavedGuard.tsx`, `Modal.tsx` |
| "Not saved yet" by the sticky save button; Add and Edit titled differently | `ProgrammeForm.tsx` |
| Profile tabs scroll sideways; key for the status dots; dot status read by screen readers | `ProfilePages.tsx` |
| Dashboard attention list ranked and capped; automatic changes labelled | `Dashboard.tsx` |
| Back, Skip and Continue in fixed places; step count shown | `onboarding/parts.tsx`, `Wizard.tsx` |
| Original currency shown beside conversions on payments | `finance/Overview.tsx` |

## Phase 1: trust, consistency, wrong information

### 1.1 AI privacy wording (High)

- `settings/SecuritySection.tsx:167` says "Nothing you upload is sent to an AI service" with the pill "No AI in use". The pill is false since the Copilot was built. Remove this row; the AI Copilot panel on the same page owns the subject.
- **new:** the "Turn on the AI" text (`copilot/Sharing.tsx`) leaves out three things the privacy policy lists: programme requirements, visa steps and pasted requirement text.
- Check `api/app/agents/` (`views.py`, `tools.py`, `requirements.py`, `guard.py`) to confirm what is really sent, then make the consent panel, the composer note, Settings and `Privacy.tsx` say the same thing. Uploaded files are never sent; that stays.
- If the policy text changes in meaning, raise `PRIVACY_POLICY_VERSION`.

**Done when:** all four places match the code.

### 1.2 One button system (High)

- `components/ui.tsx`: add a `tertiary` (text only) variant and `size="sm"`. Replace the repeated `min-h-9 px-3 text-[13px]` class strings with it.
- `components/layout.tsx`: `headButton('dark')` becomes the primary style.
- Use the same primary style in `onboarding/parts.tsx` and `AuthLayout.tsx`. The logo square and today's date marker are not buttons and keep their colour.
- One filled primary button per view. Delete buttons that open a confirmation are red text or red outline; the confirming button is filled red.
- `size="sm"` stays at least 44 px tall below 1024 px (**new:** header buttons are 36 px and wizard buttons 32 px on phones, against the 44 px in design.md).
- **new:** pages using `PageHeader` (bold sans, for example Visa) move to `PageHead` (serif), so headings match.

### 1.3 Honest progress (High, new)

- The setup wizard ticks every step before the current one, so a skipped step looks done, and "% done" counts it. Take ticks and percentage from `profile.sections[].status`.
- Add one line under Skip saying what that step feeds (for example, "Without marks, grade requirements cannot be checked").
- After the last step, show a short summary: what was saved, what is still empty, link to the dashboard.
- Check that a failed document read tells the user to type the values instead.

### 1.4 Profile status (High)

- `ProfilePages.tsx`: add the "To check" state (warning icon, not only a colour) from `profile.provenance`, reusing the rule in `reviewCount` (`lib/attention.ts`). Add it to the key, the screen-reader text and a tooltip on each tab.
- Define "Complete" in the key as "Filled in, not checked by a university".
- Group the tabs with thin dividers, in one row: Personal, 10th, 12th | B.Tech, Syllabus | Tests, APS | SOP, LOR | Experience, Projects | Preferences. Each group gets a screen-reader label.
- Make the active tab stand out more (accent underline and bold).

### 1.5 Form errors

- `components/ui.tsx` `Field`, `Select`, `TextArea`: add an `error` prop shown under the field with `aria-invalid` and `aria-describedby`.
- Where the API names the field, show the message there; otherwise keep the current form-level notice.
- Check that email, password, two-factor on, off and failed each show a clear result.

## Phase 2: the two heavy workflows

### 2.1 Add and edit programme (`ProgrammeForm.tsx`)

- Label each section header "Required" (University, Programme) or "Optional".
- Mark the two required fields, and say in the footer which one is still missing.
- Highlight the section in view in the left list (`aria-current`).
- Keep saving separate from being ready: after saving, say what is still missing and link to the programme's readiness view.
- Move the Stage select out of the header into the Programme section or beside the save button, so the header is not two rows of controls.

### 2.2 AI Copilot (`copilot/Copilot.tsx`)

- Empty chat: two AI suggestions and "More suggestions" (today: four, plus five chips below).
- Once a chat has messages, the five quick-answer chips fold behind one "Quick answers" button.
- Put the conversation and composer in one card with a divider.
- "What the AI saw": lead with plain sections (your question, records used from `sources`, what is never sent), then the raw text under "Technical details". Do not claim which switches were on for an old answer unless the API stores it.
- Add one line there on why the records were used ("to answer your question about …").
- Keep suggestion cards visually separate from the answer bubble (already true; keep it through the change).
- Later, after a live Groq key: ask in the system prompt for answer, supporting records, caveats, next step. Not before, since it cannot be judged with the stand-in.

## Phase 3: page hierarchy

### 3.1 Dashboard

- On phones, "Needs attention" comes above "Coming up" and "Pipeline".
- The first item in "Needs attention" becomes a next-action card with a button; the rest stay a list. Label each as action required, check needed or information.
- Group changes made by one operation into one entry ("5 checklist items ticked"), not only identical text.
- "What changed": your own actions first, automatic ones in one foldable group; four shown, then "View all". Merge identical messages.
- **new:** the same "Ticked Passport valid…" entry appears twice. Probable cause: two requests run `visa.sync` at once and both log it. Reproduce it; if so, update only where the status is still `todo` and log only when a row changed. Check the checklist automation for the same pattern.
- **new:** "Uploaded a file." and "Deleted a file." name no file. Add the name in `services/feed.py`.

### 3.2 Finance overview

- "Estimated" first and larger, then Paid, Committed, Budget, Left. (Built, then reverted at the owner's request: the five tiles stay as they were.)
- Show budget used as a percentage with a bar under the figures. (Reverted with the line above; the Estimated tile keeps its bar.)
- One line above the chart saying what it shows; a month with nothing reads as zero, and costs with no amount are noted as not included.
- Expenses table: check that original amount, converted amount and rate date can all be seen for each row.
- **new:** the month chart skips empty months (Nov 26, May 27, Jun 27 sit side by side). Fill the gaps in `services/finance.py`.
- Give non-zero bars a minimum height; show exact figures on tap and keyboard focus, not only hover; add a text table for screen readers.
- Show the exchange-rate date beside "Conversions are estimates", not only under Shortcuts.
- Right column: warnings first, shortcuts last.
- **new:** "Where it goes" colours categories green, amber and red, which read as good or bad. Add neutral `--chart-1` to `--chart-5` in `theme.css`. Show "<1%" instead of "0%".

### 3.3 Review queue (`profile/Uploads.tsx`)

- Summary tiles become filter buttons (To confirm, Missing, Expired, Uploaded).
- Group uploads by Academic, Tests, Identity, Application documents.
- Equal columns, or one column when nothing needs review.
- "Review" opens the section scrolled to the flagged value, with the document beside it.

### 3.4 Uploads in the profile (`components/profile/Documents.tsx`)

- When a slot already has a file, replace the drop row with an "Add another file" button. View, Download, Replace and Delete stay.
- On 10th and 12th, order: result (and any mismatch with the printed figure), subjects, details, file.
- On B.Tech, add a semester jump list above the table.

### 3.5 Calendar

- `TaskSheet.tsx`: show title, date, category, priority and application. Time, time zone, reminder, repeat, "waits for" and notes go under "More options", open when editing a task that uses any of them.
- Make the selected view stronger (`Calendar.tsx`).
- Week view: shorter columns, with the week's items listed below in agenda form.

### 3.6 Visa

- Progress bar; "Overdue" and "Next" pills; finished steps fold under "Done (n)".
- "Usually after: …" for obvious orderings, as a fixed map in `services/visa.py` (no migration). US: SEVIS after I-20; appointment after DS-160 and SEVIS; interview after appointment. Germany: visa after appointment and blocked account; Anmeldung after housing; residence permit after Anmeldung. A hint only; it never blocks.
- Mark your own steps "Added by you".

### 3.7 Settings

- Give Security its own clear heading and spacing; check every destructive confirmation names what will be lost.
- Move Delete account to its own panel at the bottom of the page, with the consequences written out.

## Phase 3b: shared consistency

- **Empty states:** every empty list uses `EmptyState` with one line on what goes there and one action. Check the new-account screens first (dashboard, universities, calendar, finance, visa, review queue).
- **Loading, error, success:** `Loading`, `ErrorState` and `Notice` everywhere; save, delete and upload each confirm the result.
- **Forms:** one control height (44 px, smaller only in dense desktop forms), and one look for focus, disabled, error, helper text and required marks. Native date picker everywhere.
- **Spacing and cards:** steps of 4 px only; merge `Card`, `Panel` and the profile's own `Panel` where they differ without reason.
- **Type:** the design.md scale; remove one-off sizes such as 13 px by adding it to the scale or moving to 12 or 14.
- **Icons:** 16 px inline, 20 px navigation, 32 px empty states; outline style only; every icon-only button has a label and tooltip.
- **Onboarding to app:** the finishing summary (1.3) and the dashboard use the same heading style and cards.
- **Shortcuts in context:** where something is missing, link straight to where it is added.
- **Extracted values:** check that the value read from a document can still be seen after you correct it.

## Phase 4: accessibility and responsive checks

Measured from `theme.css`: text colours pass AA in both themes (lowest 4.95:1, for tinted pills).

- **new:** field borders are 1.65:1 (light) and 1.93:1 (dark) against the card; WCAG asks 3:1. Add `--border-input` in `theme.css` for controls only, leaving card borders as they are.
- **new:** `Sheet` in `universities/detail/Readiness.tsx` has no Escape or focus trap, and `creditGuide.tsx` has no focus trap. Move both to `components/Modal.tsx`.
- Raise 10 and 11 px text that carries information (chart labels, weekday names) to 12 px.
- Keyboard walk: sidebar, menus, every dialog, focus returns on close. Screen-reader names on icon buttons. Errors announced.
- Widths 390, 768, 1024, 1366; both themes; both countries. A real phone is for the owner.

## Phase 5: Universities

The list, the add and edit form, and every programme tab, from the owner's second audit, "Departure — Programme Management UI/UX Audit" (14 screenshots, added 20 December 2026). Checked against the code; section numbers in brackets are the audit's. It stands apart from phases 3b and 4 and can be built before or after them.

The programme header, the six summary cards, the tabs, the neutral cards, the serif headings and the credit-match view stay. No redesign.

Audit priorities: (1) status that is hard to reconcile, (2) a dense Application tab, (3) a weakly balanced Overview, (4) a cramped form on narrow screens, (5) history competing with tasks. Build in the order below; 5.1 comes first because the tabs depend on it.

### Already done

| Audit asks for | Where it is |
| --- | --- |
| Blue "Add programme" instead of black | Phase 1 |
| Required and Optional labels on form sections; footer names what is missing; save disabled until both names are given | Phase 2 |
| Unsaved-change warning and "Not saved yet" | `UnsavedGuard.tsx`, `ProgrammeForm.tsx` |
| Add and Edit share one form, headers, field sizes and layout (2.8 E) | `FormBody` in `ProgrammeForm.tsx` |
| Calculated German grade in its own box with the method under it | `detail/Admission.tsx` |
| Filter chips that remove their filter | `Universities.tsx` |
| Collapse arrow at the far end of every block header | `detail/shared.tsx` |

One correction: the audit saw the full sidebar at about 615 px. In the code the sidebar shows only from 1024 px (`AppShell.tsx`), so that was probably a scaled screenshot. Confirm in a browser.

### 5.1 One status model and one document component (3.1, 3.4; High)

Words, with the same meaning on Overview, Admission, Application and Tasks:

| Word | Meaning |
| --- | --- |
| Missing | No file or information |
| Available | The file is in your profile or attached |
| Drafted | Being prepared for this programme |
| Final | Ready to send |
| Submitted | Sent |
| Accepted | The university has acknowledged it |
| Needs attention | You have to act (expired, unreadable, incomplete, declined, overdue) |

- A document has three separate facts, not one dropdown: **file** (Missing or Available, worked out, never typed), **preparation** (Not started, Drafted, Final) and **submission** (Not submitted, Submitted, Accepted).
- **new:** today one field holds `not_started / drafted / final / submitted` and is independent of the file, which is why the audit saw "Final" with no file and "Not started" with one. Migration: split preparation from submission; existing `submitted` becomes Final and Submitted. "Accepted" is only ever set by you.
- A Final or Drafted item with no file shows "No file selected" as a warning. Nothing is changed automatically.
- Letters: show "Submitted", not "Received"; "Declined" counts as Needs attention.
- One document row component used by Application, recommendation letters, Admission, the profile and the review queue, each showing only the facts that apply there.
- Tests for the migration, the counts and the automatic ticks (`services/automation.py`, `tasks.py`, `readiness.py`).

### 5.2 Application tab (2.4; High)

- **A.** Each row: name, file state and file picker first; then preparation and submission. "Required" and delete move to the end, quieter.
- **B.** Each thing once. Label rows "From your profile" or "For this programme". "Recommendation letters" becomes one parent row with the recommenders under it, not a row plus a separate block.
- **B, new:** the two "Motivation letter" rows are possible because items are unique by kind, not by name, and "Something else" can repeat any name. Also `motivation_letter` has no profile file, so it never ticks itself. Refuse a second item with the same name, and check the owner's existing rows before changing any; nothing is deleted without asking.
- **C.** The three facts from 5.1.
- **D.** Compact recommender card: name and role, request status, due date, follow-up date, attachment. An overdue follow-up is marked "Needs attention".
- **E.** "Portal, fee and confirmation" becomes three groups: Application portal; Fee and payment; Submission confirmation. Notes is optional and opens on request.

### 5.3 Overview, summary cards and dates (2.1, 3.2; Medium)

- "You have / You need": satisfied on the left, only missing or needing attention on the right. When nothing is missing, one success summary across the width: "Programme requirements 7/7 met", "All academic requirements satisfied", "Required profile documents available", "Programme-specific submission documents may still need to be finalised". Each line appears only when it is true.
- Say in one line that having a file in your profile is not the same as being ready to submit.
- "What to do next": grouped as Not started, In progress, Ready to submit, Waiting for someone else; no two lines with the same text (`readiness.next_actions` writes one line per checklist item). The groups come from the server.
- The six cards stay, each as label, main value, supporting line, optional bar, optional link. One bar height, colour scale and position. Cards with an action (Credits, Documents, Letters, Requirements, Cost) are wholly clickable and look it; Deadline is information only. The Credits link looks like the others.
- Dates: the nearest important deadline stands out; the others get a quiet label (Deadline, Milestone, Decision).

### 5.4 Admission tab (2.2; Medium)

- Three named groups: **Official admission rules**; **Requirements tracked against your profile** (with "Missing from your profile" inside it); **AI suggestions waiting for you**.
- Make the German grade result larger than the method text under it.
- Suggestion cards: category, the quotation, the source address or document name, an editable reading, and Add and Dismiss in the same place on every card. The server already stores the address; the card does not show it (`copilot/Cards.tsx`). "Approve" becomes "Add".
- Pasting stays in its dialog; with several suggestions, show them as compact rows.
- Empty: keep "No suggestions waiting" and add how to get one: paste text from the official page. **new:** the whole block is hidden when the AI is off or not set up; keep a one-line pointer.

### 5.5 Tasks, decision, history, what changed (2.7; Medium)

- Open tasks first, High badge kept. Completed tasks fold under "Completed (n)" with the date done (`task.done_at` exists; the API has to send it).
- "Record a decision" is the clearer button when nothing is recorded, and Decision sits right under Tasks.
- What changed: system events only, without ordinary task ticks; group the same kind of event on one day ("Updated 4 document statuses · 16 Dec 2026"), opening to the list. History stays stage changes only.

### 5.6 Add and edit form on narrow screens (2.8; High)

- **A.** One column up to 768 px (today two from 640 px); two only where they fit. No dropdown or date field overflows. Sidebar is a drawer below 1024 px already; verify.
- **B.** Counters say what they count: "Required details complete" apart from "Optional 1 of 5", and a missing required field is marked in the section list.
- **C.** Below 1024 px one section is open at a time; the numbered section strip stays. Desktop keeps two open.
- **D.** Shorter footer that never covers the last field (space under the form, scroll margin), full-width Save on phones.

### 5.7 Money tab (2.5; Medium)

- "What it adds up to" stays the main block, with a stronger "After funding" line.
- Separate "Your budget" (against the estimated cost) from a card renamed "Visa blocked-account requirement" (US: "Visa proof of funds"), noting that it is not an extra tuition or living cost.
- "Charges" repeats the figures above: fold it into a quieter section below, keeping what only it shows (application fee and its state).
- Each scholarship shows its status and its effect: "Lowers the cost by …" when Awarded, otherwise "Not counted yet".

### 5.8 List, filters, pending, Credit match and Fit (2.3, 2.6, 2.9, 2.10; Low to Medium)

- Deadlines: one deadline is a short horizontal strip; several keep the timeline.
- Smaller summary cards and spacing so the list starts higher; no figure removed.
- Filters: while the filter panel is open, the chips that repeat its selected values are hidden.
- Compare: when disabled, a visible hint and tooltip, "Choose at least two programmes".
- Pending from research: **new:** the research assistant is not built, so nothing can arrive and nothing can be started by hand. Say that, offer "Add a programme", keep "Back to programmes" secondary. No time is promised.
- Credit match: with no subject area, "Add a subject area" is the primary button, with a one-line example and "Save the rules to compare them with your courses". More settings stays folded.
- Fit: interest dropdown wide enough for "Very interested" (today "Interest…" is cut off); delete at the far right; each course, group, lab or professor clearly its own row.

### 5.9 Section headers and buttons (3.3, 3.5)

- Admission, Application, Money and Fit use one header: same heading baseline, arrow position, action link position, padding, description spacing and divider. One shared component (`Block`).
- Buttons: blue primary (Save, Add, Confirm); outlined secondary (Cancel, Edit); text tertiary (View, Open, navigation); red destructive (Delete, Remove); one disabled look.

### As built (differences from the above)

- 5.1: the shared document row is on the Application tab. The profile and review queue hold files, not checklist items, so they keep their own rows.
- 5.3: "Waiting for someone else" and "Ready to submit" come from letters and the final "everything is in" step; there is no line per finished document.
- 5.4: with the AI off the block stays, with one line saying it is not available.
- 5.8: "Approve" became "Add" for requirement suggestions only; task and programme suggestions keep "Approve".

### Phase 5 is done when

- Each audit point above is visible in the app, or listed under "Already done".
- The same document reads the same way on every screen.
- API tests cover 5.1, 5.3 and 5.5; the usual checks below pass at 1366, 768, 615 and 390 px, in both countries and both themes.

## Checks after each phase

1. Web type check, unit tests, colour check, build.
2. API tests when `api/` changes (1.1, 3.1, 3.2, 3.6). `test_second_factor_is_enforced_once_enabled` is a known local failure.
3. Browser check at 1366 and 390 px.
4. Update [progress.md](progress.md), and [design.md](design.md) where a rule changes (button colour, chart colours, input border).

After phase 4, retake the screenshots and compare.
