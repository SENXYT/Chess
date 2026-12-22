import { kontoEnabled, useKonto, type KontoState } from '../lib/konto'
import { LinkButton, Note } from './ui'

export function syncText(k: KontoState): string {
  if (k.sync === 'laeuft') return 'Wird gerade gespeichert …'
  if (k.sync === 'offline') return 'Ohne Internet. Alles bleibt auf diesem Gerät und wird später gesendet.'
  if (k.sync === 'fehler') return k.error
  return k.last ? `Alles gespeichert, zuletzt um ${new Date(k.last).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.` : 'Bereit.'
}

/** Meldet sich nur, wenn etwas zu tun ist. */
export function KontoHint() {
  const k = useKonto()
  if (!kontoEnabled) return null
  const text =
    k.status === 'abgelaufen' ? 'Melde dich neu an, damit dein Fortschritt wieder im Konto gespeichert wird.'
    : k.status === 'waehlen' || k.status === 'fremd' ? 'Es fehlt noch eine Entscheidung zu deinen Daten.'
    : k.status === 'angemeldet' && k.sync === 'fehler' ? k.error
    : ''
  if (!text) return null
  return (
    <Note tone="warn" title="Dein Konto speichert gerade nicht">
      <p>{text}</p>
      <LinkButton to="/konto" className="mt-2">Zum Konto</LinkButton>
    </Note>
  )
}
