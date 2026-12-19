# UI/UX audit: implementation plan

Written 19 December 2026 from the owner's "Departure — Comprehensive UI/UX Audit", checked against the code. The audit was made from screenshots, so some of what it asks for already exists, and reading the code turned up problems it did not see (marked **new**).

**Status: phases 1 to 3 built (19 December 2026); see [progress.md](progress.md). Next: phase 3b.**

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

## Checks after each phase

1. Web type check, unit tests, colour check, build.
2. API tests when `api/` changes (1.1, 3.1, 3.2, 3.6). `test_second_factor_is_enforced_once_enabled` is a known local failure.
3. Browser check at 1366 and 390 px.
4. Update [progress.md](progress.md), and [design.md](design.md) where a rule changes (button colour, chart colours, input border).

After phase 4, retake the screenshots and compare.
