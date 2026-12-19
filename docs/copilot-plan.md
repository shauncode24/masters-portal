# AI Copilot plan

Written 18 December 2026. Status: **built 18 December 2026, not yet run against the real Groq service.** It details the Orchestrator / Copilot row of [specification.md](specification.md) §12 and phase 7 of [implementation-plan.md](implementation-plan.md). The Research, Document, Planning and Application agents stay in the specification and are not covered here.

## 1. What it is

A chat screen that answers questions about your own records and suggests small changes that you approve.

**Free only.** The Copilot uses only free APIs: Groq's free plan and nothing paid. No payment card is added, there is no paid fallback, and when a free limit is reached it stops until the limit resets.

Three rules decide the design:

1. **The backend chooses what the model sees.** The model never reads the database, and there is no "fetch any record" tool.
2. **Code calculates, the model explains.** Dates, days left, totals, CGPA, ECTS and eligibility come from the existing services. The model never works them out.
3. **Nothing changes without a click.**

## 2. What it should do (first release)

Questions it answers:

| Area | Example questions | Source |
| --- | --- | --- |
| What next | "What is due this month?", "What should I do first?" | `planner.summary`, `planner.calendar_items` |
| One programme | "What is still missing for this application?", "Do I meet the requirements?" | `universities.get_detail`, `readiness` |
| Compare | "Which of my shortlisted programmes has the earliest deadline?" | `universities.list_programmes` |
| Money | "How much have I planned for visa costs?", "Am I within budget?" | `finance.summary` |
| Visa | "What is left before I can apply?" | `services/visa.py` |
| German credit match | "Which subject area am I short in?" | `services/credits.py` |
| Using the app | "Where do I upload my IELTS report?" | A short help text written by us |

Also in the first release:

- **Citations.** Each fact links to the record it came from (programme tab, task, expense).
- **Honest gaps.** "That is not in your records", never a guess.
- **Country toggle.** It sees only the country you are on, decided by the server as everywhere else.
- **Page context.** An "Ask about this" button on a programme page, Finance and Visa starts a chat about that item.
- **Suggested questions** on an empty chat.

### 2.1 Instant answers without AI

Buttons above the message box: **Due this month**, **Missing for my applications**, **Spend against budget**, **Visa steps left**.

- The server builds the answer from the database with the existing services and shows it in the chat with its links.
- Nothing goes to Groq, so it costs no quota and works without consent, without a key and after the daily limit.
- A typed question goes to the model; only the buttons are instant.

### 2.2 Propose a task

"Remind me to ask for my LOR next Friday" becomes a card with title, date, priority and linked application.

- The model supplies the title and your words for the date. Fixed rules on the server turn "next Friday" into a date, in your time zone.
- A date the rules cannot read is left empty for you to pick. The model never chooses it.
- You can edit the card, then **Add** or **Dismiss**. Add uses the normal task service, once.

### 2.3 Weekly summary

A **Summarise my week** button.

- The server computes the facts: done in the last 7 days, due in the next 14, overdue, open items per application, and money paid (only with the Money switch on).
- One model request writes them up. Every figure and date comes from the server.
- On request only, never scheduled. Without the model (no key, no consent, limit reached) the same facts are shown as a plain list.

### 2.4 Read a requirement you paste

On a programme's Admission tab, **Paste requirements**: paste text from the official page and give its address.

- The model returns suggested requirements (kind, label, value) with the sentence each came from.
- The server checks that each sentence appears word for word in your text and drops those that do not.
- Each suggestion is a card to edit, **Add** or **Dismiss**. Nothing is saved on the programme before Add.
- Added ones are marked "AI" with your source link, and count as unverified until you press "I have checked this".
- One request per paste, at most about 6,000 characters; longer text is refused with a message, not cut silently.
- The pasted text goes to Groq through the same outbound filter as chat. It needs consent but none of the data switches.

This is AI reading of text you paste, which you asked for on 18 December 2026. Document extraction stays OCR and rules.

### 2.5 Add a university (19 December 2026)

Type the details in any form, even misspelt. A card shows the university and programme fields; nothing is saved before **Yes, add it**.

- The model may correct spelling and write names in full (university, programme, degree, city).
- Year, deadline, tuition, fee and web address are kept only if you typed them; the deadline is read by fixed rules.
- A university in the other country makes no card: switch the US / Germany control and send it again.

## 3. What it could do (later)

| Feature | Notes |
| --- | --- |
| Propose an expense, checklist item or visa step | Same card as tasks; uses the existing services |
| Make a preparation plan | Calls the existing timeline function; the model only explains the result |
| Draft a recommender follow-up | Draft with `[name]` placeholders for you to copy; never sent |

## 4. What it will not do

- Change marks, profile, documents or application status.
- Delete anything, pay, submit, send email or make a declaration.
- Read uploaded files or their extracted text.
- Extract documents (extraction stays OCR and rules).
- Browse the web or run code (Groq's built-in tools stay off; finding programmes belongs to the Research agent).
- Write or edit your SOP, give admission chances, or give immigration advice.

## 5. Sensitive data safeguards

This reads requirement 2 as: **no sensitive data may reach the AI.**

### 5.1 Data classes

| Never sent | Sent only if you switch the group on | Sent once the Copilot is on |
| --- | --- | --- |
| Passport number, issue and expiry dates, date of birth | **Academics:** marks, CGPA, test scores, subjects, ECTS | University and programme names, public requirements |
| Name, email, phone, address, nationality, residence | **Money:** expenses, budget, funding, scholarships | Deadlines, stages, checklist status |
| Recommender and referee names and emails | **Free text:** your notes, task and experience descriptions | Task titles (after scrubbing) |
| Application reference IDs, portal links and account references, APS certificate number | | Visa step titles and status |
| Uploaded files, file names, extracted text | | |
| Passwords, keys, tokens, internal user and row IDs | | |

All three switches start **off**. Passport expiry warnings stay in the app's own screens.

### 5.2 Layers

1. **Allowlist views.** Each tool returns its own small model listing the allowed fields. Database rows and existing API responses are never passed through, so a new column stays private until someone adds it on purpose.
2. **No route to the secrets.** The context builders never decrypt or query the "never sent" fields.
3. **Aliases.** Records appear as `P1`, `T3`; the server maps them back for citations and actions.
4. **Outbound filter.** One function is the only way to call Groq. It scans the whole request (your message, history, tool results) for emails, phone numbers, passport, Aadhaar, PAN and card patterns, and for your own stored values (name, passport number, date of birth in common formats, phone, address). To do the last check it reads those values in the backend's memory, and only to remove them.
5. **Warn on your own typing.** If your message contains something like this, it is not sent. You see what was found and can send it with that part removed. Only the cleaned message is saved.
6. **Consent.** Off by default. Turning it on records `ai_processing` consent with a version, naming Groq, the United States and what is sent. Withdrawing it stops all calls at once.
7. **See what was sent.** Each answer has "What the AI saw", showing the exact data.
8. **Groq settings.** Turn on Zero Data Retention before any real data is sent.
9. **Logs.** Request logs hold counts, timing and errors, never message text or keys.

**Limit:** pattern filters cannot catch everything. A name you type for someone else, or a private detail in your own words, can get through. The screen says so under the message box.

### 5.3 Untrusted text and output

Requirement evidence and notes may be pasted from websites and could contain instructions to the model.

- Record text is passed as data, clearly delimited.
- No tool can write, so injected text can at most produce a wrong answer or a card you can dismiss.
- Answers render as plain formatted text: no HTML, images or model-written links. This matters because the current Content Security Policy allows images from any `https` address.
- Links come only from the server's citations.

### 5.4 Tests (release gate)

- Seed an account with marker values in every "never sent" field, run every tool and a chat with a fake Groq, and assert that no marker appears in any outgoing request.
- With a group switched off, none of its data is sent.
- Another user's records are unreachable; new tables pass the isolation tests.
- Without consent, or after withdrawal, no request is made.

## 6. Groq and gpt-oss

| Setting | Choice |
| --- | --- |
| Model | `openai/gpt-oss-120b`; `openai/gpt-oss-20b` when the first is rate limited |
| Reasoning | `reasoning_effort: low`, `include_reasoning: false` |
| Output | Streamed, with a capped `max_completion_tokens` (900, a setting) |
| Tools | Our functions only, arguments validated with Pydantic |
| Cost | Free plan only; a limit error is shown, never worked around by paying |
| Key | `GROQ_API_KEY` in the backend environment only; empty switches the Copilot off |
| Client | `httpx`, already a dependency |
| Address and model names | Settings, so they can change without code |

### 6.1 Free limits

Read from Groq's [rate limits page](https://console.groq.com/docs/rate-limits) on 18 December 2026, per model:

| Requests a minute | Requests a day | Tokens a minute | Tokens a day |
| --- | --- | --- | --- |
| 10 | 100 | 8,000 | 200,000 |

The page does not make clear whether that table is the Free or Developer plan, so **check the Limits page of your own account.** The limits are shared by everyone using one key.

What this means for the design:

- One question should normally cost **one** request. The server picks the likely data from the question and page, and tools are only the fallback (at most 2 rounds).
- About 4,000 tokens per request including the answer: short instructions, the last few turns only, compact data.
- Roughly 40 to 50 questions a day on the main model.
- Per-user daily cap in `usage_counter`; a clear "limit reached, try again at …" message; the rest of the app is unaffected.
- **Owner only at first.** Only an admin account, or one the admin enables, can use the AI. The default daily cap is 60 requests per user.

### 6.2 Terms to know

From Groq's [data page](https://console.groq.com/docs/your-data) and [services agreement](https://console.groq.com/docs/legal/services-agreement):

- Inputs and outputs are not kept by default, but may be logged up to 30 days for reliability or abuse checks. Zero Data Retention turns that off.
- Groq may not train on them without permission.
- Data it retains is stored in the United States.
- The agreement requires users to be **18 or older** and says the services are **not for consumer use**. Read it before enabling the Copilot for anyone else.

## 7. Interface

Built from what the app already has. No new colours, fonts or component library.

- **Navigation:** "AI Copilot" returns to the sidebar (second group) and to the phone account menu, as in [design.md](design.md).
- **Header:** the same `PageHead` as Dashboard and Universities (serif title, divider, full width).
- **Parts:** existing `Button`, `Panel`, `Pill`, `Notice`, `EmptyState`, `ErrorState`, `Loading`, `Modal`, `controlClass`; Lucide icons; `theme.css` variables, so dark mode works unchanged.

Desktop:

```
AI Copilot                                        [New chat]
─────────────────────────────────────────────────────────────
┌ Chats ───────┐  ┌ What is due this month? ──────────────┐
│ Today        │  │                      (your message)   │
│  Due dates   │  │ Two deadlines: ...   [1] [2]          │
│  TUM gaps    │  │ Sources: TUM · Tasks                  │
│              │  │ What the AI saw                       │
│ Sharing:     │  │ ┌ Suggested task ───────────────────┐ │
│  Academics ○ │  │ │ Ask for LOR · 25 Dec  [Add] [No]  │ │
│  Money     ○ │  │ └───────────────────────────────────┘ │
│  Notes     ○ │  ├───────────────────────────────────────┤
└──────────────┘  │ Ask about your applications…  [Send]  │
                  │ Sent to Groq. Don't type ID numbers.  │
                  └───────────────────────────────────────┘
```

- **Phone:** the chat fills the screen; chats and sharing open from a header button; the message box sits above the bottom tabs and the keyboard, 16 px text, 44 px targets.
- **First visit:** what it does, what is sent, what is never sent, the three switches, "Turn on".
- **States:** off, no key on the server, empty (suggestions), answering with Stop, rate limited, offline, error with Retry.
- **Accessibility:** new answers announced politely, keyboard send (Enter) and new line (Shift+Enter), visible focus, reduced motion respected.
- **Settings:** an AI section with on/off, the switches and "Delete all chats".

## 8. How it is built

```
web/src/pages/copilot/      screen, message list, composer, cards, consent
api/app/routers/copilot.py  chats, send (streamed), proposals, settings
api/app/agents/
  groq.py                   the only code that calls Groq
  store.py                  consent, switches, chats and cards
  dates.py                  "next Friday" to a date, by fixed rules
  guard.py                  outbound filter
  views.py                  allowlist models
  tools.py                  functions over existing services
  chat.py                   context choice, turn loop, citations
  instant.py                answers and summary facts without AI
  requirements.py           pasted text to suggested requirements
```

- **New tables** (with `user_id` and Row Level Security): `ai_conversation`, `ai_message` (including what was sent), `ai_proposal`. The daily count reuses `usage_counter`.
- **Who may use it:** `role.ai_enabled`, set from the Admin screen. An admin always may.
- All three join the data export and are removed with the account.
- **Streaming:** read the records in a short transaction, close it, call Groq, then save the answer in a second one. No database connection is held while waiting.
- **Instant answers and summary facts** come from the same allowlist views, in `agents/instant.py`.
- **Proposals** (tasks and pasted requirements): stored by the server; "Add" runs the stored, validated values through the normal service once, and writes to the activity log.
- **Privacy page:** it now says files are not sent to any AI service. Add what the Copilot does send, raise `PRIVACY_POLICY_VERSION`.

## 9. Build

Everything in section 2 is built **in one go**, without stopping between phases for approval. The later items in section 3 are not included.

| Phase | Contents | Done when |
| --- | --- | --- |
| 1 | Consent, settings, tables, `views.py`, `guard.py`, leak tests | Section 5.4 passes; no Groq call exists yet |
| 2 | Screen, navigation, instant answers, privacy page | Instant answers work with no key |
| 3 | Groq client, limits, send and stream, read tools, page context, citations | Works against a fake Groq |
| 4 | Propose a task, weekly summary | Nothing is written without a click |
| 5 | Read a pasted requirement | Unquoted suggestions are dropped (test) |

At the end: the full API tests, web type check, tests, colour check and build, a browser check at 1366 and 390 px in light and dark, and, once your key is in `.env`, a live run with made-up data. Anything that fails or could not be checked is reported.

### 9.1 Commits

After the build, Claude gives you the `git add` and `git commit` commands, one pair per phase, in order, for you to run. Claude does not commit ([CLAUDE.md](../CLAUDE.md), rule 2).

- Each command names its files; no `git add .`.
- A file changed in several phases goes in the commit of the last one, so an earlier commit may not run on its own. All five together do.

**Release gate:** answers cite records, nothing sensitive leaves (tests), and no action runs without approval.

## 10. Choices made here

Change any of them.

- Owner only until you enable others.
- Academics, Money and Free text are off until you switch them on.
- Chats are kept until you delete them.
- Instant answers, task proposals, the weekly summary and pasted requirements are in the first release.
- Free APIs only.

## 11. Needed from you

1. A free Groq account and API key, placed in `.env` as `GROQ_API_KEY` (never in chat or the repository).
2. Zero Data Retention switched on in Groq's Data Controls.
3. The limits shown on your account's Limits page.
4. A read of the two terms in 6.2.
