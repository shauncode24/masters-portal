import { useEffect, useRef } from 'react'

/** Keeps the chosen tab of a sideways-scrolling strip on screen. */
export function useActiveInView<T extends HTMLElement>(active: string) {
  const strip = useRef<T>(null)
  useEffect(() => {
    const chosen = strip.current?.querySelector<HTMLElement>('[aria-current="page"], [aria-current="step"], [aria-selected="true"]')
    if (strip.current && chosen) {
      strip.current.scrollLeft = chosen.offsetLeft - (strip.current.clientWidth - chosen.offsetWidth) / 2
    }
  }, [active])
  return strip
}
