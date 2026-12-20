import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Logo } from '../components/AuthLayout'
import { headButton, PageHead, Panel } from '../components/layout'
import { ThemeToggle } from '../components/ThemeToggle'
import { PRIVACY_POLICY_VERSION } from '../lib/config'
import { ALWAYS_SENT, NEVER_SENT } from '../lib/copilot'

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-4">
      <Panel title={title}>
        <p className="text-sm leading-6">{children}</p>
      </Panel>
    </div>
  )
}

/** A draft. It must be completed and approved before sign-up opens to others. */
export function Privacy() {
  const { hash } = useLocation()
  // The page loads lazily, so the browser cannot jump to a section by itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.()
  }, [hash])

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface pt-[env(safe-area-inset-top)]">
        <div className="flex min-h-16 items-center justify-between gap-3 px-4 lg:min-h-12 lg:px-5">
          <Logo />
          <ThemeToggle />
        </div>
      </header>
      <main className="space-y-6 px-4 pt-6 pb-10 lg:px-5">
        <PageHead
          title="Privacy policy"
          note={`Draft (${PRIVACY_POLICY_VERSION}). Not yet final, and sign-up is not open to the public.`}
        >
          <Link to="/" className={headButton('outline')}>
            Back to the app
          </Link>
        </PageHead>
        <Section title="What is stored">
          Your email address, a protected form of your password, your consent record, a log of
          significant actions on your account, and whatever you add: personal and passport details,
          marks, test scores, experience, preferences, the files you upload and the text read from
          them. Passport number and date of birth are stored encrypted. Files are read on our own
          server; they are not sent to any AI service. Copilot chats are stored until you delete them.
        </Section>
        <Section title="AI Copilot" id="ai">
          AI answers are off unless you turn them on, at sign-up or later. When you use the AI, the app
          sends {ALWAYS_SENT} to Groq, a company in the United States. Marks, money and your own notes
          are sent only if you switch each one on. {NEVER_SENT} A filter removes such details from what
          you type, but it cannot catch everything. Groq does not train on this data and by default does
          not keep it, though it may log it for up to 30 days to check for faults or misuse. You can
          turn the AI off at any time.
        </Section>
        <Section title="Who can see it">
          Other users cannot see your data. The administrator has a screen listing accounts (email,
          dates of joining and last sign-in, storage used) and failed background jobs, and can delete an
          account; it does not show what is in your records. However, whoever administers the database
          and hosting can technically reach stored data.
        </Section>
        <Section title="Where it is kept">
          Accounts, data and files are held by Supabase. The app is served by Cloudflare and the backend
          runs on a hosting provider. Backups are kept by the administrator.
        </Section>
        <Section title="Data retention and your control" id="retention">
          In Settings you can export your data and delete your account. Programmes, files and expenses
          you remove stay in a bin for 30 days. Deleting your account removes your data from the live
          system at once; copies remain in backups until those are discarded. If you switch on email
          reminders, the task title and date are sent to your address through an email provider.
        </Section>
      </main>
    </div>
  )
}
