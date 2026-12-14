# Design specification

## Direction

A calm personal command center. The user checks it often, mostly to answer: what is due, what is missing, and where does each application stand. Clarity over decoration.

## Navigation

- **Phone:** bottom tabs for Dashboard, Profile, Universities, Calendar, Finance. Copilot and Settings in a top menu.
- **Desktop:** left sidebar with all seven.
- **Top bar:** page title, **US / Germany** toggle, search. The toggle persists and is always visible. Profile and documents are not affected by it.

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
- Scale: 12, 14, 16, 20, 24, 32 px. Spacing in steps of 4 px. Radius 8 px. Light and dark follow the system.
- Icons: Lucide. Status always uses text or an icon as well as colour.
- Motion: short (150 to 200 ms), only to show what changed; respect reduced motion.

## Screens

| Screen | Contents |
| --- | --- |
| Sign-up / login | Email, password or magic link, consent, bot check |
| Onboarding | Stepper through profile sections, skip on every step, resume later |
| Dashboard | Next deadlines, applications by status, missing items, budget against spend, profile completeness |
| My Profile | Section cards with completeness, each with upload and edit |
| Universities | List with filters, programme detail, comparison, application board |
| Calendar | Month, week, agenda; task sheet |
| Finance | Totals, budgets, expense list, quick add with receipt |
| Checklists | Visa and pre-departure steps for the selected country (under Dashboard and each application) |
| Copilot | Chat, job progress, approval cards |
| Settings | Account, security, intake, pipeline stages, export, delete |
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

## Accessibility and writing

WCAG 2.2 AA contrast, keyboard support, visible focus, labelled fields. Plain language; say "guidance" where something resembles official requirements.
