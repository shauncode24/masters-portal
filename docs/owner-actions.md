# Your to-do list

Things only you can do. Claude adds to this file whenever something needs you, and ticks items you confirm are done.

Never write passwords or keys in this file. Keep them in a password manager.

## Now

- [ ] Put one real sample of each in a `samples/` folder at the project root (never committed): 10th and 12th marksheets, one or two semester marksheets, any test reports, APS certificate
- [ ] Try the profile screens locally and report anything wrong
- [x] Create a GitHub repository and connect this folder to it
- [x] Install Node, Python, Docker and Tesseract (the Supabase CLI runs through `npx`)
- [x] Commit and push the phase 1 code
- [ ] Check that the "tests" run in the repository's Actions tab passes (the repository is private, so Claude cannot see it)

## To put the app online (steps in [deployment.md](deployment.md))

- [ ] Create a Supabase account and project (choose the plan with Claude)
- [ ] Create a Cloudflare account
- [ ] Choose a backend host and create an account (Render or Fly.io suggested; the worker needs an always-on process, which is usually paid)
- [ ] Choose an email provider for sign-up emails
- [ ] Get Cloudflare Turnstile keys (bot protection)
- [ ] Deploy, keeping public sign-up switched off
- [ ] Add your own account, make it admin and turn on two-factor login
- [ ] Install the app on your phone and sign in (use the code in the email, not the link)

## Backups

- [ ] Choose where backup copies go (they are not encrypted)
- [ ] Schedule the daily backup
- [ ] Rehearse one restore with Claude on hosted projects, before uploading real documents

## Later

- [ ] Phase 1: replace the placeholder app icons in `web/public/icons/` if you want your own
- [ ] When deploying: save `FIELD_ENCRYPTION_KEY` in your password manager
- [ ] Phase 3: enter your real university shortlist and deadlines
- [ ] Phase 4: check the finance totals by hand
- [ ] Phase 5: provide your syllabus
- [ ] Phase 6: check the visa checklists against current official pages
- [ ] Before opening sign-up to others: approve the privacy policy
- [ ] Phase 7: choose the AI provider and monthly spending cap

## Decisions waiting for you

- [ ] Supabase plan: Free to start (pauses after a week unused, no backups of its own) or Pro at $25 a month (daily backups, no pausing)
- [ ] Backend host: Render, about $14 a month (suggested); Fly.io, cheaper but set up from the command line; or one Render service with the worker inside it (needs a small code change)
- [ ] Sign-up email: Gmail with an app password for now (suggested), or buy a domain
- [ ] Should other users get AI features? (Suggested: off unless you enable them.)
