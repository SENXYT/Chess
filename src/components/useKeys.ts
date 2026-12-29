import { useEffect, useRef } from 'react'

/** Tastenkürzel; in Eingabefeldern und Dialogen deaktiviert. */
export function useKeys(map: Record<string, (() => void) | undefined>) {
  const ref = useRef(map)
  ref.current = map
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      // Enter/Leertaste auf einem Knopf bedient den Knopf selbst.
      if ((e.key === 'Enter' || e.key === ' ') && /^(BUTTON|A|SUMMARY)$/.test(t.tagName)) return
      const fn = ref.current[e.key === ' ' ? 'Space' : e.key]
      if (fn) {
        e.preventDefault()
        fn()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}
