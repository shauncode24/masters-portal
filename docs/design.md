# Design specification

## Direction

A calm personal command center. The user checks it often, mostly to answer: what is due, what is missing, and where does each application stand. Clarity over decoration.

## Navigation

The layout follows the owner's screenshots in `designs/` (layout only; the colours are ours). The app is shown as **Ascendence**, with the owner's logo (`web/public/icons/`).

- **Phone:** bottom tabs Home, Profile, Unis, Calendar, Money. Visa, Copilot and Settings are in the account menu.
- **Desktop sidebar** (from the owner's second design): brand block with the chosen intake; Dashboard, My Profile, Universities, Calendar, Finance; a divider; Review queue (count of records to confirm), Visa, AI Copilot, Settings; the account card at the foot (sign out). The sidebar collapses to icons, and its edge drags between 176 and 320 px (arrow keys work; double-click restores 208 px). The choice is kept per device. Smaller type; headings use a serif (Newsreader).
- **Desktop top bar:** search (Ctrl+K focuses it), the **US / Germany** switch, light/dark button.
- **Phone:** the switch sits in the page header and the account is an avatar in the top bar.
- The country choice persists. Profile and documents are not affected by it.

## Layout

- Mobile first. Breakpoints: below 640 px phone, 640 to 1023 tablet, 1024 and up desktop.
- Forms: one column on phones, two where fields pair naturally on desktop.
- Document review: viewer above the form on narrow screens, beside it on wide ones.
- Tables become stacked cards on phones. Comparison scrolls sideways with the criteria column fixed.
- Safe-area insets; touch targets at least 44 px; inputs at least 16 px text so iOS does not zoom.

## Visual system

All colour values live in [theme.css](../web/src/styles/theme.css), with light and dark sets. Changing that file changes the theme of the whole app. Everything else uses its variables.

Roles: `background`, `surface`, `text`, `text-muted`, `border`, `accent`, `on-accent`, `success`, `warning`, `danger`, `overlay`.

Places that cannot read CSS variables (the PWA manifest, the `theme-color` meta tag, email templates) are generated from `theme.css` at build time. Icon image files are the one exception and are replaced by hand.

- Font: Inter with system fallback; tabular numerals for marks and money.
- Type scale, the same on every page: page title `text-2xl` serif; section heading `text-lg` serif; item title `text-sm` medium (`text-base` serif for a university in the list); body `text-compact`; labels and notes `text-xs`; large figures `text-xl` serif. Nothing larger.
- Scale: 12, 14, 16, 20, 24, 32 px. Spacing in steps of 4 px. Radius 8 px. Light is the default; the user can pick dark (top bar or Settings) or "Same as device" (Settings), kept on that device. Cards have 16 px corners.
- One extra type step, `text-compact` (13 px), for dense rows and notes; nothing else off the scale (the print sheet excepted). 2 px nudges (`mt-0.5`) are allowed only to line an icon up with text.
- After any save, delete or upload a short "Saved / Deleted / Uploaded" message appears (raised by the API client, so no screen can forget it).
- Every empty list uses `EmptyState` (`compact` inside a panel). Icon-only buttons have a label and a tooltip. Required fields show a star.
- Icons: Lucide. Status always uses text or an icon as well as colour.
- Motion: short (150 to 200 ms), only to show what changed; respect reduced motion. Every page's blocks rise in once, as do tab contents, opened folds and dialogs; controls ease between states. The dashboard also fills its bars. All of it is in `styles/index.css`.

## Screens

| Screen | Contents |
| --- | --- |
| Sign-up / login | Email and password, consent, bot check |
| Onboarding | Stepper through profile sections without the sidebar, skip on every step, resume later |
| Dashboard | Date line and headline (profile percentage), Coming up (dates from the profile; deadlines and tasks later), Needs attention, Budget, Pipeline (empty until universities exist) |
| My Profile | Same header rules as the dashboard (serif title, divider, full width). Tabs along the top with status dots. All tabs use label-and-box rows with boxes always visible, grouped into separate titled cards (foldable where long). The upload that fills a tab comes first, in a tinted card. 10th/12th have a large computed percentage and a segmented percentage rule; B.Tech has a CGPA hero, grade-scale strip and an expandable semester table; Tests are grouped by test with a starred attempt, parts side by side in one row, and attempts added and edited in a dialog; Experience and Projects have one card per entry, with its editor inside. SOP and LOR are separate tabs (frontend only; the backend keeps one `letters` section). Upload overview page |
| Universities | Same header as dashboard and profile. Status tabs with counts, full-width search with Filters and Sort, removable chips, then one line per programme (compare box, logo, university and course, deadline with days left, what is left to do, status) that opens to bars for requirements, credits (Germany) and documents and letters, with the programme facts under them. Compare (2 to 4 ticked lines) appears once one is ticked. Programme page: stage, requirements, missing documents, tasks, offers, application details; at-a-glance column. Summaries first: lists show one line per item and open for details, and tab labels count only what is left to do |
| Calendar | Month, week, agenda (default on phones); filters for country, university and category; task sheet; in-app reminders above the page |
| Finance | Header with INR/USD/EUR switch and +Expense; tabs Overview (total, by stage, month chart, payments, unknown costs, insights), Expenses (table, filters, receipts), Budgets, Programmes (cost comparison), Rates |
| Checklists | Visa and pre-departure steps for the selected country (under Dashboard and each application) |
| Copilot | Chat, job progress, approval cards |
| Settings | Account, security, your data, appearance; pipeline stages later. Intake is under Profile, Preferences |
| Admin | Accounts, quotas, job failures |

## Key patterns

- **Extracted value:** an "Extracted" chip, validation mark and "View source" link opening the page. Editing it changes the chip to "Confirmed".
- **Mismatch:** printed and computed values shown side by side with a plain explanation.
- **Eligibility:** Meets (green check), Does not meet (red cross), Needs verification (amber), Not specified (grey).
- **Source:** link and "verified on" date beside requirements; official, third-party and AI badges.
- **Money:** original currency first, conversion second with its rate date.
- **Upload:** camera, photo library or file; progress for upload and processing; failures say what to do next.
- **States:** every list has an empty state with one action, a loading state and an error with retry. Offline shows a clear message.
- **Destructive actions:** confirm, naming what will be removed.
- **iPhone install:** a dismissible hint explaining Share, then Add to Home Screen.

- **Buttons:** one filled blue primary per view; secondary is outlined; tertiary is text. A button that opens a delete confirmation is red outline or red text; the confirming button is filled red. Small buttons are 44 px tall below 1024 px.
- **Page heading:** every page uses the same serif header.
- **Profile tabs:** related tabs are grouped with a divider. A "To check" mark means a value was read and not confirmed, or a figure does not add up; "Complete" means filled in, not checked by a university.
- **Upload order:** on 10th and 12th the upload leads while there is no file; once there is one, the result leads and the file sits last. A slot with a file offers "Add another file" in place of the drop row.
- **Charts:** categories use the neutral `--chart-1` to `--chart-5` shades, never green, amber or red. Month charts show empty months as zero and have a text table.
- **Dashboard:** the first item needing attention is a next-action card; on phones it comes before the dates. Readiness is a hairline, full-width bar on the heading divider, with no text. Dated items are badged Overdue, Due soon (7 days) or Upcoming (30 days), otherwise not at all. There is no activity feed here; a programme page keeps its own.
- **Task dialog:** title, date, category, priority and application show; the rest is under "More options".
- **Folding cards:** the arrow is the last thing in the header; any file button or note comes before it.
- **Field errors:** where the server names a field, the message shows under it.
- **Programme form:** sections are labelled Required or Optional, the footer names what is still needed to save, and after saving the programme page says what is still open before it is ready to apply.
- **Copilot:** follows the owner's mockup: conversation on the left with the composer at its foot; chat history and the sharing switches in a right column (a "Chats" drawer on phones). Answers carry a "Written by AI" or "From your records" label and a "Records used" row. Suggestions are short cards with Approve, Dismiss and Edit. "What the AI saw" opens under the answer. Starter questions, including the no-AI answers, show only in an empty chat (and when the AI is off). The page is exactly one screen tall: only the conversation (and the right column) scroll.

## Accessibility and writing

WCAG 2.2 AA contrast, keyboard support, visible focus, labelled fields. Plain language; say "guidance" where something resembles official requirements.

## Status words and summary cards

- One set of words everywhere: Missing, Available, Drafted, Final, Submitted, Accepted, Needs attention. A document shows its file, preparation and submission separately, never in one dropdown.
- A summary card is label, main value, supporting line, bar. A card that leads somewhere is clickable as a whole and says "View".
