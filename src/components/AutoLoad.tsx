import { useState } from 'react'
import { checkedText, checkGames, cleanName, SITE_KEYS, SITES, useChecked, type Site } from '../lib/autoload'
import { saveSettings, useSettings, type Settings } from '../lib/settings'
import { Button, inputCls, Note } from './ui'

/** Was bei der letzten Prüfung herauskam */
export function CheckedLine({ site, user }: { site: Site; user: string }) {
  const c = useChecked()?.[site]
  if (!user || c?.user !== user) return null
  return <p role="status" className={`mt-1.5 text-sm ${c.error ? 'text-bad' : 'text-muted'}`}><span aria-hidden>{c.error ? '✕' : '✓'}</span> {checkedText(c, Date.now())}</p>
}

/** Namen bei Lichess und Chess.com eintragen. Ab dann kommen neue Partien von allein. */
export function AutoLoadForm() {
  const s = useSettings()
  const [draft, setDraft] = useState<Partial<Record<Site, string>>>({})
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  if (!s) return null
  const changed = SITE_KEYS.some((k) => draft[k] !== undefined && cleanName(draft[k]) !== s[SITES[k].field])
  const save = async () => {
    setBusy(true)
    setOffline(navigator.onLine === false)
    const patch: Partial<Settings> = {}
    for (const k of SITE_KEYS) if (draft[k] !== undefined) patch[SITES[k].field] = cleanName(draft[k])
    await saveSettings(patch)
    setDraft({})
    await checkGames(true)
    setBusy(false)
  }
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <p className="text-muted">Trag deinen Namen ein. Die App lädt neue Partien dann immer von allein, sobald du sie öffnest. Leeres Feld heißt: nichts laden.</p>
      {SITE_KEYS.map((k) => (
        <div key={k}>
          <label className="block">
            <span className="font-semibold">Name bei {SITES[k].name}</span>
            <input className={`${inputCls} mt-1`} value={draft[k] ?? s[SITES[k].field]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </label>
          <CheckedLine site={k} user={s[SITES[k].field]} />
        </div>
      ))}
      {offline && <Note tone="info" title="Gespeichert">Du bist gerade offline. Geladen wird, sobald wieder Internet da ist.</Note>}
      <Button type="submit" disabled={busy || (!changed && SITE_KEYS.every((k) => !s[SITES[k].field]))}>{busy ? 'Lädt …' : changed ? 'Speichern' : 'Jetzt prüfen'}</Button>
    </form>
  )
}
