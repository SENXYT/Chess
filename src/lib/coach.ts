import { colorName, type Color, type Move } from './chess'
import type { GameReport, GameRow, MoveClass } from './db'
import { forColor, scoreOf, winPercent } from './eval'
import { moveWords } from './words'

/**
 * Drei Trainer mit eigener Art. Sie bringen nur den Ton mit: Alles Fachliche kommt aus geprüften Fakten
 * (`explain.ts`, `gameStory`). Ihre Sprüche dürfen deshalb nie etwas über die Stellung behaupten.
 */
export type CoachId = 'frieda' | 'konrad' | 'jojo'
export type Mood = 'normal' | 'froh' | 'ernst'

export interface CoachDef { id: CoachId; name: string; kind: string; about: string; voice: { pitch: number; rate: number } }
export const COACHES: CoachDef[] = [
  { id: 'frieda', name: 'Frieda', kind: 'die Freundliche', about: 'Macht Mut und bleibt immer geduldig.', voice: { pitch: 1.2, rate: 1 } },
  { id: 'konrad', name: 'Konrad', kind: 'der Strenge', about: 'Sagt, was Sache ist. Lob gibt es, wenn es verdient ist.', voice: { pitch: 0.7, rate: 0.95 } },
  { id: 'jojo', name: 'Jojo', kind: 'der Lustige', about: 'Nimmt Schach ernst, sich selbst nicht.', voice: { pitch: 1.4, rate: 1.12 } },
]
export const coachById = (id: CoachId) => COACHES.find((c) => c.id === id)!

type Lines = Record<CoachId, string[]>
const LINES = {
  hallo: {
    frieda: ['Schön, dass du da bist. Wir machen einen Schritt nach dem anderen.', 'Bereit? Ein bisschen Übung jeden Tag reicht völlig.', 'Heute wird gut. Nimm dir einfach Zeit pro Zug.'],
    konrad: ['Setz dich. Erst schauen, dann denken, dann ziehen.', 'Pünktlich. Das gefällt mir. Fangen wir an.', 'Keine Ausreden heute. Der Plan steht.'],
    jojo: ['Hufe geschmiert, Brett geputzt. Es kann losgehen!', 'Ich habe die Figuren schon geweckt. Der König war mürrisch.', 'Heute galoppieren wir durch den Plan. Ich zieh um die Ecke vor.'],
  },
  weiter: {
    frieda: ['Du hast schon angefangen, der Rest geht leichter.', 'Schön, dass du weitermachst.'],
    konrad: ['Angefangen ist nicht fertig. Weiter.', 'Da liegt noch Arbeit. Also los.'],
    jojo: ['Weiter geht’s im Galopp!', 'Dein Bauer steht mitten auf dem Weg und friert.'],
  },
  geschafft: {
    frieda: ['Geschafft! Ich bin stolz auf dich.', 'Das war ein richtig guter Trainingstag.', 'Fertig für heute. Ruh dich aus, das gehört dazu.'],
    konrad: ['Plan erfüllt. So wird man besser.', 'Ordentlich. Morgen zur gleichen Zeit.', 'Fertig. Das war Arbeit, und du hast sie gemacht.'],
    jojo: ['Ziel erreicht! Ich verlange eine Möhre.', 'Wiehernder Applaus! Feierabend.', 'Dein Bauer ist drüben angekommen. Krone auf!'],
  },
  richtig: {
    frieda: ['Genau so!', 'Sehr schön gesehen.', 'Das hast du dir gut angeschaut.', 'Prima, du wirst sicherer.', 'Toll gemacht!'],
    konrad: ['Korrekt.', 'So muss das sein.', 'Gut. Das merkst du dir.', 'Sauber gelöst.', 'Richtig. Weiter so.'],
    jojo: ['Wiehaaa!', 'Zack, sitzt!', 'Das Brett verneigt sich.', 'Hufschlag auf den Punkt!', 'Ich hätte es kaum schöner gewiehert.'],
  },
  hilfe: {
    frieda: ['Mit einem kleinen Tipp geschafft. Das ist völlig in Ordnung.', 'Gut, dass du nach Hilfe gefragt hast.'],
    konrad: ['Mit Hilfe. Beim nächsten Mal ohne.', 'Gelöst, aber nicht allein. Das üben wir noch.'],
    jojo: ['Teamarbeit! Ich nehme die halbe Möhre.', 'Ein Schubser, und schon lief es.'],
  },
  falsch: {
    frieda: ['Nicht schlimm. Schau noch einmal in Ruhe hin.', 'Fast jeder übersieht so etwas mal.', 'Daraus lernst du gerade am meisten.', 'Kein Problem, wir schauen es uns zusammen an.', 'Tief durchatmen, dann noch einmal.'],
    konrad: ['Nein. Sieh dir die Antwort des Gegners an.', 'Zu schnell gezogen? Noch einmal, mit Ruhe.', 'Das war es nicht. Prüfe erst, was der Gegner kann.', 'Falsch. Aber Fehler sind zum Lernen da.', 'Hinsetzen, hinschauen, neu denken.'],
    jojo: ['Ups, da bin ich auch schon drübergestolpert.', 'Autsch. Falsch abgebogen!', 'Der Zug war mutig. Nur leider nicht richtig.', 'Kurz gestolpert. Aufstehen, Mähne richten!', 'Das Brett sagt nein. Unhöflich, aber ehrlich.'],
  },
  verlorenRunde: {
    frieda: ['Das war eine harte Runde. Morgen sieht es schon anders aus.', 'Nicht entmutigen lassen, genau dafür üben wir.'],
    konrad: ['Da ist Luft nach oben. Nächste Runde langsamer.', 'Weniger Tempo, mehr Hinschauen.'],
    jojo: ['Heute war der Boden etwas matschig.', 'Schüttel die Mähne aus, nächste Runde!'],
  },
  gezeigt: {
    frieda: ['Schau es dir in Ruhe an. Beim nächsten Mal erkennst du es wieder.', 'Auch vom Zuschauen lernt man.'],
    konrad: ['Merk dir das Bild. Es kommt wieder.', 'Ansehen, verstehen, morgen selbst finden.'],
    jojo: ['Spickzettel ausgepackt! Gut merken.', 'So also. Das Pferd in mir hat es geahnt.'],
  },
  warnung: {
    frieda: ['Warte kurz, schau lieber noch einmal.', 'Bist du sicher? Mir ist da etwas aufgefallen.'],
    konrad: ['Halt. Denk an die drei Fragen.', 'Stopp. Was macht der Gegner danach?'],
    jojo: ['Brrr! Zügel anziehen!', 'Hüa nein! Lieber noch mal gucken.'],
  },
  gewonnen: {
    frieda: ['Gewonnen! Das hast du dir verdient.', 'Glückwunsch, ich freue mich mit dir!'],
    konrad: ['Sieg. Jetzt schauen wir, was noch besser geht.', 'Gewonnen. Gut gemacht.'],
    jojo: ['Sieg! Ehrenrunde im Galopp!', 'Gewonnen! Der gegnerische König sucht noch seine Krone.'],
  },
  verloren: {
    frieda: ['Kopf hoch. Jede verlorene Partie zeigt dir etwas.', 'Schade. Aber jetzt wissen wir, was wir üben.'],
    konrad: ['Verloren. Jetzt kommt der wichtige Teil: die Fehler ansehen.', 'Niederlagen sind Unterricht. Schau hin.'],
    jojo: ['Verloren, aber mit Stil. Na ja, mit etwas Stil.', 'Heute war das Brett frech. Wir merken uns das.'],
  },
  remis: {
    frieda: ['Unentschieden. Du hast gut durchgehalten.', 'Ein halber Punkt ist auch schön.'],
    konrad: ['Remis. Schauen wir, ob mehr drin war.', 'Geteilter Punkt. Das ist kein Grund zum Ausruhen.'],
    jojo: ['Remis! Beide bekommen eine halbe Möhre.', 'Unentschieden. Die Könige gehen zusammen Eis essen.'],
  },
  glanz: {
    frieda: ['Wow, was für ein Zug!', 'Den darfst du dir einrahmen.'],
    konrad: ['Ausgezeichnet. Das sage ich selten.', 'Meisterlich gesehen.'],
    jojo: ['Ich bin vom Sattel gefallen!', 'Feuerwerk! Konfetti! Möhren für alle!'],
  },
  patzer: {
    frieda: ['Das tut weh, passiert aber allen.', 'Den schauen wir uns genau an, dann passiert er dir seltener.'],
    konrad: ['Das geht besser. Viel besser.', 'Diesen Zug üben wir, bis er nie wieder kommt.'],
    jojo: ['Oh Heu. Das war ein Eigentor.', 'Da hat wohl jemand mit dem Huf gezogen.'],
  },
  fehler: {
    frieda: ['Hier ging mehr. Schau dir den besseren Zug an.', 'Ein verzeihlicher Fehler, merk ihn dir einfach.'],
    konrad: ['Ungenügend geprüft. Vergleiche mit dem besseren Zug.', 'So verschenkt man Partien.'],
    jojo: ['Knapp daneben ist auch vorbeigaloppiert.', 'Da hat der Huf gejuckt.'],
  },
  geschenk: {
    frieda: ['Hier hat dir der Gegner geholfen.', 'Jetzt ist dein Moment.'],
    konrad: ['Der Gegner patzt. So etwas muss man bestrafen.', 'Ein Fehler drüben. Hast du ihn genutzt?'],
    jojo: ['Geschenke! Ist denn schon Weihnachten?', 'Der Gegner hat etwas fallen lassen. Höflich aufheben!'],
  },
  besser: {
    frieda: ['Man sieht richtig, dass du besser wirst!', 'Schau mal, wie gut es vorangeht.'],
    konrad: ['Es geht aufwärts. Nicht nachlassen.', 'Fortschritt. Die Arbeit lohnt sich.'],
    jojo: ['Es geht bergauf, und ich muss nicht mal ziehen!', 'Die Kurve gefällt mir. Sie galoppiert.'],
  },
  schlechter: {
    frieda: ['Gerade läuft es etwas schwerer. Das geht vorbei.', 'Kleine Delle, gar nicht schlimm.'],
    konrad: ['Zuletzt mehr Patzer. Vor jedem Zug die drei Fragen.', 'Das war schon besser. Wir arbeiten daran.'],
    jojo: ['Zuletzt etwas holprig. Neue Hufeisen helfen.', 'Kurzer Umweg über die Wiese. Wir finden zurück.'],
  },
  gleich: {
    frieda: ['Du spielst beständig. Jetzt kommt der nächste Schritt.', 'Etwa so wie zuletzt. Das ist eine gute Grundlage.'],
    konrad: ['Unverändert. Zeit, an der größten Schwäche zu arbeiten.', 'Solide. Mehr geht immer.'],
    jojo: ['Trab, trab, trab. Bereit für Galopp?', 'Gleichmäßig wie ein Uhrwerk mit Mähne.'],
  },
  stand: {
    frieda: ['Hier stehst du gerade. Mit mehr Partien sehen wir auch, wohin es geht.', 'Das ist dein Ausgangspunkt. Von hier aus schauen wir weiter.'],
    konrad: ['Das ist der Stand. Für einen Vergleich brauche ich mehr Partien.', 'Erste Zahlen. Den Vergleich gibt es nach mehr Partien.'],
    jojo: ['Startlinie markiert! Mit mehr Partien sehen wir die Strecke.', 'Erste Hufabdrücke gefunden. Mehr Partien, mehr Spur.'],
  },
  wenig: {
    frieda: ['Noch kenne ich dich zu wenig. Spiel ein paar Partien, dann sage ich dir mehr.', 'Wir fangen gerade erst an. Das wird spannend.'],
    konrad: ['Ohne Partien kein Urteil. Spiel, dann reden wir.', 'Zu wenig Material. Erst arbeiten, dann auswerten.'],
    jojo: ['Ich sehe noch fast nichts, und das liegt nicht an der Mähne.', 'Futter für die Statistik, bitte!'],
  },
  vorstellung: {
    frieda: ['Hallo, ich bin Frieda. Fehler sind bei mir erlaubt, wir lernen daraus.'],
    konrad: ['Konrad. Ich rede nicht viel, aber ich sehe jeden Fehler.'],
    jojo: ['Jojo mein Name! Ich springe um die Ecke und mache dabei Witze.'],
  },
} satisfies Record<string, Lines>
export type Say = keyof typeof LINES

/** Gleicher `seed` = gleicher Spruch. So springt der Text beim Neuzeichnen nicht. */
export function say(id: CoachId, key: Say, seed: string | number): string {
  let h = 7
  for (const ch of `${key}${seed}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const l = LINES[key][id]
  return l[((h ^ (h >>> 13)) >>> 0) % l.length]!
}

/** Kommentar zu einem Zug in der Partie. Unauffällige Züge bekommen keinen. */
export function sayMove(cls: MoveClass, mine: boolean): Say | null {
  if (cls === 'brilliant' || cls === 'great') return mine ? 'glanz' : null
  if (cls === 'blunder') return mine ? 'patzer' : 'geschenk'
  if (cls === 'mistake' || cls === 'miss') return mine ? 'fehler' : null
  return null
}

export interface Story { result: 'gewonnen' | 'verloren' | 'remis' | null; facts: string[]; /** wichtigster Zug (Index) */ key: number | null }

export const resultOf = (g: Pick<GameRow, 'result' | 'myColor'>): Story['result'] =>
  g.result === '*' ? null : g.result === '1/2-1/2' ? 'remis' : (g.result === '1-0') === (g.myColor === 'w') ? 'gewonnen' : 'verloren'

/** Kurze Geschichte der Partie, nur aus den gespeicherten Bewertungen. */
export function gameStory(g: Pick<GameRow, 'myColor' | 'result' | 'evals'> & { report: GameReport }, moves: Move[]): Story {
  const me: Color = g.myColor
  const r = g.report
  const wins = g.evals.map((e) => winPercent(forColor(scoreOf(e), me)))
  const result = resultOf(g)
  const no = (ply: number) => moves[ply]!.before.split(' ')[5]
  const facts: string[] = []
  // Verlauf: Vorsprung verspielt, Rückstand gedreht?
  const peak = Math.max(...wins), low = Math.min(...wins)
  if (result === 'verloren' && peak >= 75) facts.push(`Du standest zwischendurch schon klar besser (${Math.round(peak)} % Gewinnchance).`)
  else if (result === 'gewonnen' && low <= 25) facts.push(`Du lagst zwischendurch schon deutlich hinten (${Math.round(low)} % Gewinnchance) und hast es noch gedreht.`)
  else if (result === 'gewonnen' && low >= 40) facts.push('Du warst in der ganzen Partie nie in ernster Gefahr.')
  const worst = r.moments.reduce<(typeof r.moments)[number] | null>((a, m) => (!a || r.losses[m.ply]! > r.losses[a.ply]! ? m : a), null)
  if (worst) {
    const a = Math.round(wins[worst.ply]!), b = Math.round(wins[worst.ply + 1] ?? wins[worst.ply]!)
    const flipped = a >= 50 && b < 45
    facts.push(`${flipped ? 'Gekippt ist die Partie' : 'Dein teuerster Zug kam'} in Zug ${no(worst.ply)}: ${moveWords(moves[worst.ply]!)}. Deine Gewinnchance fiel von ${a} % auf ${b} %.`)
  } else facts.push(`Du hast ${r.inaccuracies ? 'keinen schweren Fehler' : 'keinen einzigen Fehler'} gemacht.`)
  return { result, facts, key: worst?.ply ?? null }
}

export const outcomeText = (s: Story['result'], me: Color) => (s === null ? `Partie mit ${colorName(me)}` : `${{ gewonnen: 'Gewonnen', verloren: 'Verloren', remis: 'Remis' }[s]} mit ${colorName(me)}`)

// ---- Vorlesen ----
const german = () => (typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('de')))
export const canSpeak = () => !!german()
export function speak(id: CoachId, text: string): void {
  const v = german()
  if (!v) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const { pitch, rate } = coachById(id).voice
  Object.assign(u, { voice: v, lang: v.lang, pitch, rate })
  speechSynthesis.speak(u)
}
export const hush = () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel() }
