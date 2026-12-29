import { useEffect, useState } from 'react'
import { dayKey } from '../lib/time'

/** Der heutige Trainingstag. Bleibt die App über Nacht offen, wechselt er bei der Rückkehr von selbst. */
export function useDay(): string {
  const [day, setDay] = useState(() => dayKey(Date.now()))
  useEffect(() => {
    const check = () => setDay(dayKey(Date.now()))
    const every = setInterval(check, 60_000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(every)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}
