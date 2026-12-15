import type { ReactNode } from 'react'
import { APP_NAME, APP_TAGLINE } from '../lib/config'
import { ThemeToggle } from './ThemeToggle'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh content-start lg:grid-cols-2 lg:content-stretch">
      <div className="flex flex-col justify-center gap-4 bg-hero px-6 py-10 text-on-hero lg:px-12">
        <h1 className="text-3xl font-bold tracking-tight lg:text-5xl">{APP_NAME}</h1>
        <p className="text-base opacity-80 lg:text-xl">{APP_TAGLINE}</p>
      </div>
      <div className="relative flex items-center justify-center px-4 py-8 lg:py-16">
        <ThemeToggle className="absolute top-4 right-4 bg-surface max-lg:hidden" />
        <section className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-card">
          <h2 className="text-xl font-semibold">{title}</h2>
          {children}
        </section>
        <ThemeToggle className="fixed right-4 bottom-4 bg-surface lg:hidden" />
      </div>
    </main>
  )
}

export const linkClass = 'font-medium text-accent hover:underline underline-offset-2'
