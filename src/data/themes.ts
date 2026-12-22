export interface Theme { key: string; name: string; what: string; tip: string }

const T = (key: string, name: string, what: string, tip: string): Theme => ({ key, name, what, tip })

/** Reihenfolge = Lernreihenfolge. */
export const LADDER: Theme[] = [
  T('hangingPiece', 'Hängende Figur', 'Eine Figur ist gar nicht oder zu wenig gedeckt und kann geschlagen werden.', 'Schau bei jeder gegnerischen Figur: Wer deckt sie? Zähle Angreifer und Verteidiger.'),
  T('mateIn1', 'Matt in 1', 'Ein einziger Zug setzt matt.', 'Geh alle Schachs durch. Hat der König danach noch ein freies Feld? Kann jemand schlagen oder dazwischenziehen?'),
  T('fork', 'Gabel', 'Eine Figur greift zwei Ziele zugleich an. Der Gegner kann nur eins retten.', 'Suche Felder, von denen Springer, Bauer oder Dame zwei Ziele treffen – am besten mit Schach.'),
  T('pin', 'Fesselung', 'Eine Figur darf nicht wegziehen, weil dahinter etwas Wertvolleres steht.', 'Suche zwei gegnerische Figuren auf einer Linie. Greife die gefesselte Figur noch einmal an.'),
  T('skewer', 'Spieß', 'Du greifst eine wertvolle Figur an. Zieht sie weg, gewinnst du die Figur dahinter.', 'Suche König oder Dame auf einer Linie mit einer anderen Figur.'),
  T('mateIn2', 'Matt in 2', 'Mit zwei eigenen Zügen setzt du matt, egal was der Gegner spielt.', 'Beginne mit Schachs. Prüfe jede Antwort des Gegners, es sind meist nur ein oder zwei.'),
  T('discoveredAttack', 'Abzug', 'Eine Figur zieht weg und öffnet die Linie für eine andere, die jetzt angreift.', 'Steht eine deiner Figuren zwischen deinem Turm, Läufer oder deiner Dame und einem Ziel?'),
]

export const THEMES: Theme[] = [
  ...LADDER,
  T('backRankMate', 'Grundreihe', 'Matt auf der letzten Reihe, weil die eigenen Bauern dem König die Flucht versperren.', 'Ist die Grundreihe nur einmal gedeckt? Dann zwinge den Verteidiger weg.'),
  T('mateIn3', 'Matt in 3', 'Drei eigene Züge bis zum Matt.', 'Suche Züge, die dem Gegner kaum Wahl lassen: Schach, Schlagen, Mattdrohung.'),
  T('mateIn4', 'Matt in 4', 'Vier eigene Züge bis zum Matt.', 'Rechne nur erzwungene Züge und stell dir nach jedem die neue Stellung vor.'),
  T('trappedPiece', 'Gefangene Figur', 'Eine Figur hat kein sicheres Feld mehr.', 'Zähle die Fluchtfelder der angegriffenen Figur.'),
  T('deflection', 'Ablenkung', 'Du zwingst einen Verteidiger, seine Aufgabe zu verlassen.', 'Welche gegnerische Figur hat zwei Aufgaben?'),
  T('attraction', 'Hinlenkung', 'Du lockst eine Figur auf ein schlechtes Feld.', 'Wo müsste der König oder die Dame stehen, damit dein Trick klappt?'),
  T('capturingDefender', 'Verteidiger schlagen', 'Du schlägst die Figur, die etwas Wichtiges deckt.', 'Was hält die Stellung des Gegners zusammen?'),
  T('doubleCheck', 'Doppelschach', 'Zwei Figuren geben zugleich Schach. Der König muss ziehen.', 'Bei Doppelschach hilft kein Schlagen und kein Dazwischenziehen.'),
  T('sacrifice', 'Opfer', 'Du gibst Material her und bekommst mehr zurück.', 'Rechne bis zum Ende: Was bekommst du genau?'),
  T('advancedPawn', 'Weit vorgerückter Bauer', 'Ein Bauer steht kurz vor der Umwandlung.', 'Kann der Gegner die Umwandlung überhaupt noch aufhalten?'),
  T('promotion', 'Umwandlung', 'Ein Bauer erreicht die letzte Reihe.', 'Manchmal ist ein Springer besser als eine Dame.'),
  T('defensiveMove', 'Verteidigung', 'Nur ein genauer Zug hält die Stellung.', 'Frage zuerst: Was droht?'),
  T('quietMove', 'Stiller Zug', 'Kein Schach, kein Schlagen, und trotzdem ist die Drohung nicht zu stoppen.', 'Wenn kein Schach hilft: Welcher Zug droht etwas Unaufhaltsames?'),
  T('intermezzo', 'Zwischenzug', 'Vor dem erwarteten Zug kommt erst ein stärkerer.', 'Musst du wirklich sofort zurückschlagen?'),
  T('exposedKing', 'Offener König', 'Der König hat kaum Schutz.', 'Bring mehr Angreifer zum König, als Verteidiger da sind.'),
  T('kingsideAttack', 'Angriff am Königsflügel', 'Angriff auf den kurz rochierten König.', 'Achte auf die Felder h7 und g7 (h2 und g2).'),
  T('smotheredMate', 'Ersticktes Matt', 'Der König ist von eigenen Figuren eingesperrt, ein Springer setzt matt.', 'Hat der König kein freies Feld? Dann genügt ein Springerschach.'),
  T('xRayAttack', 'Angriff durch eine Figur hindurch', 'Eine Figur wirkt durch eine andere hindurch.', 'Verlängere die Linien von Turm, Läufer und Dame.'),
  T('zugzwang', 'Zugzwang', 'Jeder Zug verschlechtert die Stellung.', 'Welche guten Züge hat der Gegner noch?'),
  T('endgame', 'Endspiel', 'Nur noch wenige Figuren sind auf dem Brett.', 'Aktiviere den König und schau auf freie Bauern.'),
]

const byKey = new Map(THEMES.map((t) => [t.key, t]))
export const themeOf = (key: string): Theme | undefined => byKey.get(key)

/** Das aussagekräftigste Motiv einer Aufgabe (für Hinweis 1 und Statistik). */
const PRIORITY = ['mateIn1', 'smotheredMate', 'backRankMate', 'mateIn2', 'mateIn3', 'mateIn4', 'doubleCheck', 'fork', 'skewer', 'discoveredAttack', 'pin', 'trappedPiece', 'hangingPiece', 'capturingDefender', 'deflection', 'attraction', 'intermezzo', 'xRayAttack', 'zugzwang', 'promotion', 'advancedPawn', 'sacrifice', 'defensiveMove', 'quietMove', 'exposedKing', 'kingsideAttack', 'endgame']
export function mainTheme(themes: string[]): Theme | undefined {
  const key = PRIORITY.find((k) => themes.includes(k))
  return key ? themeOf(key) : undefined
}
