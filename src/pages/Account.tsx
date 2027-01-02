import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { syncText } from '../components/KontoStatus'
import { Button, inputCls, Loading, Note, Page, Panel, Segmented } from '../components/ui'
import { chooseData, kontoEnabled, login, logout, message, openKonto, register, removeAccount, resetPassword, syncNow, useKonto } from '../lib/konto'
import { useSettings } from '../lib/settings'

export default function Account() {
  const k = useKonto()
  const s = useSettings()
  const nav = useNavigate()
  const [failed, setFailed] = useState('')
  const [entered, setEntered] = useState(false)
  const open = () => { setFailed(''); void openKonto().catch((e) => setFailed(message(e))) }
  useEffect(() => { if (kontoEnabled) open() }, [])
  // Nach dem Anmelden auf einem neuen Gerät: weiter, sobald der Stand da ist
  const go = entered && k.status === 'angemeldet' && k.sync === 'fertig' && k.last > 0 && !!s
  useEffect(() => { if (go) nav(s!.onboarded ? '/' : '/start', { replace: true }) }, [go])
  if (!kontoEnabled) return <Navigate to="/" replace />
  if (!s) return <Loading />

  let body
  if (failed) body = <Note tone="warn" title="Konto nicht erreichbar"><p>{failed}</p><Button className="mt-2" onClick={open}>Noch einmal versuchen</Button></Note>
  else if (k.status === 'aus' || k.status === 'laden') body = <Loading text="Konto wird geöffnet …" />
  else if (k.status === 'abgemeldet' || k.status === 'abgelaufen') body = <SignIn expired={k.status === 'abgelaufen'} onDone={() => setEntered(true)} />
  else if (k.status === 'waehlen' || k.status === 'fremd') body = <Choose foreign={k.status === 'fremd'} email={k.email} />
  else body = <SignedIn />
  return (
    <Page title="Konto" back={s.onboarded ? '/einstellungen' : '/start'}>
      <div className="max-w-xl space-y-4">
        {body}
        <details className="border-t border-line py-4">
          <summary className="cursor-pointer font-bold">Was wird gespeichert?</summary>
          <div className="mt-2 space-y-2 text-muted">
            <p>Deine E-Mail-Adresse, dein Fortschritt, deine Partien mit Analyse, eigene Varianten und Einstellungen. Der Lichess-Schlüssel bleibt nur auf diesem Gerät.</p>
            <p>Die Daten liegen bei Firebase, einem Dienst von Google. Nur wer deine Anmeldedaten hat, sieht sie in der App. Wer die App betreibt, kann sie im Firebase-Projekt einsehen, dein Passwort aber nicht.</p>
            <p>Wenn du dein Konto löschst, werden auch alle Daten im Konto gelöscht.</p>
          </div>
        </details>
      </div>
    </Page>
  )
}

function SignIn({ expired, onDone }: { expired: boolean; onDone: () => void }) {
  const k = useKonto()
  const [mode, setMode] = useState<'neu' | 'da'>(expired ? 'da' : 'neu')
  const [email, setEmail] = useState(k.email)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; title: string; text?: string } | null>(null)
  const run = async (f: () => Promise<void>, title: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await f()
    } catch (e) {
      setMsg({ ok: false, title, text: message(e) })
    }
    setBusy(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'neu' && password.length < 8) return setMsg({ ok: false, title: 'Das Passwort ist zu kurz', text: 'Nimm mindestens 8 Zeichen.' })
    void run(async () => {
      await (mode === 'neu' ? register : login)(email, password)
      onDone()
    }, mode === 'neu' ? 'Konto nicht angelegt' : 'Anmelden fehlgeschlagen')
  }
  return (
    <Panel title={expired ? 'Bitte neu anmelden' : undefined}>
      {k.gone && <div className="mb-4"><Note tone="info" title="Dein Konto wurde gelöscht">Das war auf einem anderen Gerät. Dein Stand auf diesem Gerät ist noch da.</Note></div>}
      <p className="mb-4 text-muted">
        {expired
          ? 'Deine Anmeldung gilt nicht mehr. Dein Stand auf diesem Gerät ist noch da und wird nach dem Anmelden gespeichert.'
          : 'Mit einem Konto sind Fortschritt und Partien im Internet gespeichert. Du kannst am Handy und am PC mit demselben Stand üben.'}
      </p>
      {!expired && <Segmented label="Konto" value={mode} onChange={(m) => { setMode(m); setMsg(null) }} options={[{ value: 'neu', label: 'Neues Konto' }, { value: 'da', label: 'Anmelden' }]} />}
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <label className="block">
          <span className="font-semibold">E-Mail</span>
          <input type="email" name="email" required autoComplete="username" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="font-semibold">Passwort</span>
          <input type="password" name="password" required autoComplete={mode === 'neu' ? 'new-password' : 'current-password'} className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === 'neu' && <span className="text-sm text-muted">Mindestens 8 Zeichen. Nimm eines, das du sonst nirgends benutzt.</span>}
        </label>
        {msg && <Note tone={msg.ok ? 'good' : 'bad'} title={msg.title}>{msg.text}</Note>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Einen Moment …' : mode === 'neu' ? 'Konto anlegen' : 'Anmelden'}</Button>
      </form>
      {mode === 'da' && (
        <Button
          variant="ghost"
          className="mt-2 w-full"
          disabled={busy}
          onClick={() => void run(async () => {
            await resetPassword(email)
            setMsg({ ok: true, title: 'E-Mail ist unterwegs', text: 'Falls es ein Konto mit dieser Adresse gibt, bekommst du einen Link für ein neues Passwort. Schau auch im Spam-Ordner nach.' })
          }, 'E-Mail nicht gesendet')}
        >
          Passwort vergessen
        </Button>
      )}
    </Panel>
  )
}

function Choose({ foreign, email }: { foreign: boolean; email: string }) {
  const [sure, setSure] = useState(false)
  return (
    <Panel title={foreign ? 'Hier liegen Daten von einem anderen Konto' : 'Welchen Stand möchtest du behalten?'}>
      <p className="mb-3 text-muted">
        {foreign
          ? `Du bist jetzt als ${email} angemeldet. Auf diesem Gerät liegt aber noch der Stand eines anderen Kontos.`
          : `Im Konto ${email} und auf diesem Gerät gibt es schon einen Fortschritt.`}
      </p>
      <div className="grid grid-cols-1 gap-2">
        {!foreign && <Button variant="primary" onClick={() => void chooseData(true)}>Beides zusammenführen</Button>}
        {!sure ? (
          <Button onClick={() => setSure(true)}>Nur den Stand aus dem Konto nehmen</Button>
        ) : (
          <>
            <Note tone="warn" title="Der Stand auf diesem Gerät wird gelöscht">{foreign ? 'Was davon noch nicht im anderen Konto gespeichert war, geht verloren.' : 'Das lässt sich nicht rückgängig machen.'}</Note>
            <Button variant="danger" onClick={() => void chooseData(false)}>Ja, hier löschen</Button>
          </>
        )}
        <Button variant="ghost" onClick={() => void logout(true)}>Abbrechen und abmelden</Button>
      </div>
      {!foreign && <p className="mt-3 text-sm text-muted">Beim Zusammenführen bleiben alle Aufgaben und Partien erhalten. Die Einstellungen kommen aus dem Konto.</p>}
    </Panel>
  )
}

function SignedIn() {
  const k = useKonto()
  const [busy, setBusy] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [remove, setRemove] = useState(false)
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; title: string; text?: string } | null>(null)
  const tone = k.sync === 'fertig' ? 'good' : k.sync === 'laeuft' ? 'info' : 'warn'
  const out = async (force: boolean) => {
    setBusy(true)
    try {
      if (!(await logout(force))) setUnsaved(true)
    } catch (e) {
      setMsg({ ok: false, title: 'Abmelden fehlgeschlagen', text: message(e) })
    }
    setBusy(false)
  }
  return (
    <>
      <Panel title="Du bist angemeldet">
        <p className="mb-3 break-words">{k.email}</p>
        <Note tone={tone} title={k.sync === 'fertig' ? 'Gespeichert' : k.sync === 'laeuft' ? 'Speichern' : 'Noch nicht gespeichert'}>{syncText(k)}</Note>
        <p className="my-3 text-muted">Das Speichern läuft von selbst. Melde dich auf deinen anderen Geräten mit derselben E-Mail an, dann ist dein Stand auch dort.</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || k.sync === 'laeuft'} onClick={() => void syncNow()}>Jetzt abgleichen</Button>
          <Button disabled={busy} onClick={() => void out(false)}>Abmelden</Button>
        </div>
        {unsaved && (
          <div className="mt-3 space-y-2">
            <Note tone="warn" title="Es ist noch nicht alles gespeichert">Beim Abmelden wird dieses Gerät geleert. Verbinde dich zuerst mit dem Internet, sonst fehlt dein letzter Stand.</Note>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => setUnsaved(false)}>Angemeldet bleiben</Button>
              <Button variant="danger" disabled={busy} onClick={() => void out(true)}>Trotzdem abmelden</Button>
            </div>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">Beim Abmelden wird dieses Gerät geleert. Im Konto bleibt alles erhalten.</p>
      </Panel>
      <Panel title="Passwort und Konto löschen">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void resetPassword(k.email).then(() => setMsg({ ok: true, title: 'E-Mail ist unterwegs', text: 'Öffne den Link darin und wähle ein neues Passwort.' }), (e) => setMsg({ ok: false, title: 'E-Mail nicht gesendet', text: message(e) }))}>Passwort ändern</Button>
          {!remove && <Button variant="danger" onClick={() => setRemove(true)}>Konto löschen</Button>}
        </div>
        {remove && (
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              setBusy(true)
              void removeAccount(password).catch((x) => setMsg({ ok: false, title: 'Konto nicht gelöscht', text: message(x) })).finally(() => setBusy(false))
            }}
          >
            <Note tone="warn" title="Alles im Konto wird gelöscht">Der Stand auf diesem Gerät bleibt. Auf anderen Geräten wird nichts mehr abgeglichen.</Note>
            <label className="block">
              <span className="font-semibold">Dein Passwort zur Bestätigung</span>
              <input type="password" required autoComplete="current-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="danger" disabled={busy}>Endgültig löschen</Button>
              <Button onClick={() => setRemove(false)}>Abbrechen</Button>
            </div>
          </form>
        )}
        {msg && <div className="mt-3"><Note tone={msg.ok ? 'good' : 'bad'} title={msg.title}>{msg.text}</Note></div>}
      </Panel>
    </>
  )
}
