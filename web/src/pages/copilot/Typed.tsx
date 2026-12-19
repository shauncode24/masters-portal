// Shows an answer a few characters at a time, however fast it arrives.
import { useEffect, useState } from 'react'
import type { Source } from '../../lib/copilot'
import { Answer } from './Answer'

const STEP_MS = 16

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A half-typed citation or bold mark is held back until it is whole. */
function whole(part: string): string {
  const text = part.replace(/\[[^\]]*$/, '').replace(/\*$/, (stars) => (stars.length === 1 ? '' : stars))
  return (text.match(/\*\*/g)?.length ?? 0) % 2 ? text.replace(/\*\*(?![\s\S]*\*\*)/, '') : text
}

export function Typed({ text, sources, onShow }: { text: string; sources?: Source[]; onShow: (shown: number) => void }) {
  const [shown, setShown] = useState(0)
  const length = text.length

  useEffect(() => {
    onShow(Math.min(shown, length))
    if (shown >= length) return
    // A few characters at a time, quicker while far behind.
    const timer = setTimeout(
      () => setShown((n) => (still() ? length : Math.min(length, n + Math.max(4, Math.ceil((length - n) / 40))))),
      STEP_MS,
    )
    return () => clearTimeout(timer)
  }, [shown, length, onShow])

  return <Answer text={shown >= length ? text : whole(text.slice(0, shown))} sources={sources} />
}
