import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { linkClass } from '../components/AuthLayout'
import { PRIVACY_POLICY_VERSION } from '../lib/config'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** A draft. It must be completed and approved before sign-up opens to others. */
export function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 text-sm leading-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Privacy policy</h1>
        <p className="text-text-muted">
          Draft ({PRIVACY_POLICY_VERSION}). Not yet final, and sign-up is not open to the public.
        </p>
      </header>
      <Section title="What is stored">
        <p>
          Your email address, a protected form of your password, the name and preferences you enter,
          your consent record, and a log of significant actions on your account. As more of the app
          is built this will include the profile details and documents you choose to add.
        </p>
      </Section>
      <Section title="Who can see it">
        <p>
          Other users cannot see your data. The app gives its administrator no screen for browsing
          it. However, whoever administers the database and hosting can technically reach stored
          data.
        </p>
      </Section>
      <Section title="Where it is kept">
        <p>
          Accounts, data and files are held by Supabase. The app is served by Cloudflare and the
          backend runs on a hosting provider. Backups are kept by the administrator.
        </p>
      </Section>
      <Section title="Your control">
        <p>
          In Settings you can export your data and delete your account. Deletion removes your data
          from the live system; copies remain in backups until those are discarded.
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
