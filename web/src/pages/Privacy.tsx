import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { linkClass } from '../components/AuthLayout'
import { PRIVACY_POLICY_VERSION } from '../lib/config'

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** A draft. It must be completed and approved before sign-up opens to others. */
export function Privacy() {
  return (
    <main className="mx-auto my-6 max-w-2xl space-y-6 rounded-2xl border border-border bg-surface p-6 text-sm leading-6 shadow-card max-sm:m-3">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Privacy policy</h1>
        <p className="text-text-muted">
          Draft ({PRIVACY_POLICY_VERSION}). Not yet final, and sign-up is not open to the public.
        </p>
      </header>
      <Section title="What is stored">
        <p>
          Your email address, a protected form of your password, your consent record, a log of
          significant actions on your account, and whatever you add: personal and passport details,
          marks, test scores, experience, preferences, the files you upload and the text read from
          them. Passport number and date of birth are stored encrypted. Files are read on our own
          server; they are not sent to any AI service. Copilot chats are stored until you delete them.
        </p>
      </Section>
      <Section title="AI Copilot" id="ai">
        <p>
          AI answers are off until you turn them on. When you ask a question, the app sends it to
          Groq, a company in the United States, with your university and programme names,
          requirements, deadlines, stages, checklist, task titles and visa steps. Text you paste to
          read requirements is sent too. Marks, money and your own notes are sent only if you switch
          each one on. Passport details, date of birth, your name and contact details, recommender
          names, application numbers and uploaded files are never sent. A filter removes such details
          from what you type, but it cannot catch everything. Groq does not train on this data and by
          default does not keep it, though it may log it for up to 30 days to check for faults or
          misuse. You can turn the AI off at any time.
        </p>
      </Section>
      <Section title="Who can see it">
        <p>
          Other users cannot see your data. The administrator has a screen listing accounts (email,
          dates of joining and last sign-in, storage used) and failed background jobs, and can delete
          an account; it does not show what is in your records. However, whoever administers the
          database and hosting can technically reach stored data.
        </p>
      </Section>
      <Section title="Where it is kept">
        <p>
          Accounts, data and files are held by Supabase. The app is served by Cloudflare and the
          backend runs on a hosting provider. Backups are kept by the administrator.
        </p>
      </Section>
      <Section title="Your control" id="retention">
        <p>
          In Settings you can export your data and delete your account. Programmes, files and expenses
          you remove stay in a bin for 30 days. Deleting your account removes your data from the live
          system at once; copies remain in backups until those are discarded. If you switch on email
          reminders, the task title and date are sent to your address through an email provider.
        </p>
      </Section>
      <p>
        <Link to="/" className={linkClass}>
          Back to the app
        </Link>
      </p>
    </main>
  )
}
