import { THEMES } from './themes'

/**
 * Fachliche Sätze, die jeder Coach als Aufnahme sprechen kann. Feldnamen und Prozente stehen nur auf dem Bildschirm:
 * Gesprochen wird die kürzere Form ohne Feld („Du kannst die gegnerische Dame schlagen.“), die Pfeile zeigen den Rest.
 */
const FOE = ['den gegnerischen Bauern', 'den gegnerischen Springer', 'den gegnerischen Läufer', 'den gegnerischen Turm', 'die gegnerische Dame']
const OWN = ['deinen Bauern', 'deinen Springer', 'deinen Läufer', 'deinen Turm', 'deine Dame']
const N = ['einem Zug', 'zwei Zügen', 'drei Zügen', 'mehreren Zügen']

/** Merksätze der Motive: als Hinweis bei Aufgaben und am Ende einer besprochenen Partie. Aufzählungen von Feldern klingen vorgelesen nicht. */
const TIPS = THEMES.map((t) => t.tip).filter((t) => !/\b[a-h][1-8]\b/.test(t))

/** Andere Worte für die häufigsten Sätze, damit eine Trainingsrunde nicht eintönig klingt. Der Sinn bleibt genau gleich. */
export const VARIANTS: Record<string, string[]> = {
  'Das ist Schachmatt.': ['Schachmatt, die Partie ist vorbei.', 'Und damit ist der König matt.', 'Matt. Der König hat kein Feld mehr.'],
  'Der Zug gibt Schach.': ['Das ist Schach.', 'Damit steht der König im Schach.'],
  'Die andere Seite muss sofort reagieren.': ['Darauf muss sofort geantwortet werden.', 'Das lässt sich nicht ignorieren.'],
  'Er konnte sonst geschlagen werden.': ['Sonst wäre er verloren gegangen.'],
  'Sie konnte sonst geschlagen werden.': ['Sonst wäre sie verloren gegangen.'],
  'Er ist nicht gedeckt.': ['Niemand passt auf ihn auf.', 'Er steht ohne Schutz da.'],
  'Sie ist nicht gedeckt.': ['Niemand passt auf sie auf.', 'Sie steht ohne Schutz da.'],
  'Das ist eine Gabel: Mehrere Figuren sind zugleich angegriffen.': ['Eine Gabel! Ein Zug, und mehrere Figuren sind angegriffen.', 'Hier werden mehrere Figuren auf einmal angegriffen. Das nennt man Gabel.'],
  'Nur eine Figur kann sich retten.': ['Alle zugleich lassen sich nicht retten.'],
  'Auch wenn zurückgeschlagen wird, bleibt am Ende ein Vorteil.': ['Selbst nach dem Zurückschlagen lohnt es sich.', 'Zurückschlagen hilft da nicht genug.'],
  'Der Zug verhindert Matt.': ['Ohne diesen Zug wäre es bald Matt.'],
  'Der Zug macht den Weg frei für einen zweiten Angriff.': ['Dahinter wartet schon der nächste Angriff.'],
  'Hier wird getauscht.': ['Beide Seiten geben etwas her.'],
  'Das war der beste Zug.': ['Einen besseren Zug gab es nicht.', 'Genau der richtige Zug.', 'Den hätte ich auch gespielt.'],
  'Das war ein sehr guter Zug.': ['Sehr gut gespielt.', 'Das ist fast der beste Zug.'],
  'Das war ein guter Zug.': ['Ordentlich gespielt.', 'Der Zug ist in Ordnung.'],
  'Das ist ein bekannter Eröffnungszug.': ['Den Zug kennt man aus der Eröffnung.', 'So spielen das viele in der Eröffnung.'],
  'Das war etwas ungenau.': ['Da gab es etwas Besseres.', 'Nicht schlecht, aber auch nicht ganz genau.'],
  'Der Gegner hat gut gespielt.': ['Ein guter Zug vom Gegner.', 'Da hat der Gegner aufgepasst.'],
}

export const FACTS: string[] = [
  ...FOE.flatMap((x) => [`Du kannst ${x} schlagen.`, `Du konntest ${x} schlagen.`]),
  ...OWN.map((x) => `Der Gegner kann ${x} schlagen.`),
  ...[...FOE, ...OWN].flatMap((x) => [`Der Zug gewinnt ${x}.`, `Der Zug droht, ${x} zu schlagen.`]),
  ...OWN.flatMap((x) => [`Der Zug bringt ${x} aus der Gefahr.`, `Der Zug schützt ${x}.`]),
  'Er ist nicht gedeckt.', 'Sie ist nicht gedeckt.',
  'Er konnte sonst geschlagen werden.', 'Sie konnte sonst geschlagen werden.',
  'Die Figur ist mehr wert als die, die sie schlägt.',
  'Auch Zurückschlagen gleicht das nicht aus.',
  'Auch wenn zurückgeschlagen wird, bleibt am Ende ein Vorteil.',
  'Das ist eine Gabel: Mehrere Figuren sind zugleich angegriffen.', 'Nur eine Figur kann sich retten.',
  'Das ist eine Fesselung: Die Figur kann nicht weg, ohne die dahinter preiszugeben.',
  'Das ist ein Spieß: Die vordere Figur muss weichen, und dahinter steht die nächste.',
  'Der Zug macht den Weg frei für einen zweiten Angriff.',
  ...N.flatMap((n) => [`Hier gab es Matt in ${n}.`, `Danach kann der Gegner in ${n} mattsetzen.`]),
  'Danach kannst du mattsetzen.',
  'Vorher stand er sicher.', 'Vorher stand sie sicher.', 'Vorher war die Figur gedeckt.',
  'Das neue Feld ist auch nicht sicher.',
  'Er war schon vorher in Gefahr, und der Zug hat das nicht gelöst.', 'Sie war schon vorher in Gefahr, und der Zug hat das nicht gelöst.',
  'Der Zug hat den Weg dorthin geöffnet.',
  'Danach verlierst du Material.', 'Danach verliert der Gegner Material.',
  'Der Zug lässt eine Chance liegen.',
  'Du darfst jetzt nicht mehr rochieren.', 'Der Gegner darf jetzt nicht mehr rochieren.',
  'Der König bleibt eher in der Mitte stehen, wo er leichter angegriffen wird.',
  'Mit dem besseren Zug hättest du später mehr Material.', 'Mit dem besseren Zug hätte der Gegner später mehr Material.',
  'Das ist Schachmatt.', 'Das führt zum Matt, egal was die andere Seite spielt.',
  'Hier wird getauscht.', 'Der Zug verhindert Matt.', 'Als Nächstes droht Matt.',
  'Der König kommt in Sicherheit, und der Turm kommt ins Spiel.', 'Der Bauer wird zur neuen Dame.',
  'Der Zug bringt deinen Springer ins Spiel.', 'Der Zug bringt deinen Läufer ins Spiel.', 'In der Eröffnung sollen alle Figuren schnell heraus.',
  'Der Bauer nimmt Platz in der Mitte ein.', 'Von dort kommen die Figuren leichter ins Spiel.',
  'Der Zug gibt Schach.', 'Die andere Seite muss sofort reagieren.',
  'Der Zug schadet nicht, aber gesucht ist ein stärkerer.', 'Es gibt hier einen Zug, der deutlich mehr bringt.',
  'Einen einzelnen klaren Grund gibt es nicht.', 'Sieh dir an, wie es weitergeht.',
  'Deine Gewinnchance ist dadurch gesunken.', 'Deine Gewinnchance ist dadurch gestiegen.',
  'Du standest zwischendurch schon klar besser.', 'Du lagst zwischendurch schon deutlich hinten und hast es noch gedreht.',
  'Du warst in der ganzen Partie nie in ernster Gefahr.', 'Hier ist die Partie gekippt.', 'Das war dein teuerster Zug.',
  'Du hast keinen schweren Fehler gemacht.', 'Du hast keinen einzigen Fehler gemacht.',
  'Der rote Pfeil zeigt deinen Zug aus der Partie.', 'Der Gegner hat hier einen schweren Fehler gemacht.',
  'Hier hast du deine gelernte Eröffnung verlassen.',
  'Finde einen besseren Zug.', 'Das war das Problem an deinem Zug.',
  'Eine Stelle sehen wir uns genauer an.', 'Ein paar Stellen sehen wir uns genauer an.', 'Besondere Stellen gab es keine.',
  'Du hast alle besseren Züge selbst gefunden.', 'Einige bessere Züge hast du selbst gefunden.', 'Den besseren Zug hast du selbst gefunden.',
  'Den besseren Zug kennst du jetzt.', 'Die besseren Züge kennst du jetzt.',
  // Einstufung eines Zuges
  'Das war ein brillanter Zug.', 'Das war der einzige gute Zug.', 'Das war der beste Zug.', 'Das war ein sehr guter Zug.', 'Das war ein guter Zug.',
  'Das ist ein bekannter Eröffnungszug.', 'Das war etwas ungenau.', 'Das war ein Fehler.', 'Da hast du eine Chance verpasst.', 'Das war ein schwerer Fehler.',
  'Der Gegner hat gut gespielt.', 'Der Gegner war hier etwas ungenau.', 'Der Gegner hat hier einen Fehler gemacht.', 'Der Gegner hat hier eine Chance verpasst.',
  'Das hier wäre besser gewesen.', 'Mit deinen besseren Zügen wäre deine Genauigkeit höher.',
  // Gegen den Coach spielen
  'Los geht es. Du fängst an.', 'Los geht es. Ich fange an.', 'Weiter geht es. Du bist am Zug.',
  ...OWN.map((x) => `Pass auf: Ich drohe, ${x} zu schlagen.`), 'Pass auf: Ich drohe, dich mattzusetzen.',
  ...OWN.map((x) => `Danach kann ich ${x} schlagen.`), ...N.map((n) => `Danach kann ich dich in ${n} mattsetzen.`), 'Schach! Bring deinen König in Sicherheit.',
  'Mein letzter Zug war ein Fehler. Siehst du, wie du ihn ausnutzt?', 'Diese Figur kann etwas Gutes. Findest du den Zug selbst?', 'Das ist mein Vorschlag.',
  'Du hast mich besiegt. Gut gespielt.', 'Diesmal habe ich gewonnen.', 'Unentschieden. Wir waren gleich stark.',
  // Aufgabenstellungen
  'Setze in einem Zug matt.', 'Setze in zwei Zügen matt.', 'Setze in drei Zügen matt.', 'Setze in vier Zügen matt.', 'Setze deinen Gegner matt.', 'Rette deine Stellung.',
  'Hol dir einen entscheidenden Vorteil.', 'Hol dir einen Vorteil.', 'Finde den besten Zug.',
  'Welche deiner Figuren kann der Gegner schlagen?', 'Welche gegnerischen Figuren kannst du schlagen?', 'Welche gegnerischen Figuren sind ungedeckt?', 'Was ist dein bester Zug?',
  'Mit dieser Figur geht es los.', 'Das ist der Zug. Spiele ihn, damit du ihn dir merkst.',
  ...TIPS,
]
