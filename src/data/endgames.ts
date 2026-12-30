import type { Color } from '../lib/chess'

export interface EndgameDef {
  id: string
  name: string
  stage: 1 | 2
  /** kurze Erklärung in Schritten */
  explain: string[]
  positions: { fen: string; me: Color; goal: 'win' | 'draw'; task: string }[]
}

export const ENDGAMES: EndgameDef[] = [
  {
    id: 'dame-matt', name: 'Matt mit der Dame', stage: 1,
    explain: [
      'Dränge den König mit der Dame an den Rand. Stell sie dafür immer einen Springersprung entfernt auf.',
      'Steht der König am Rand, bleib mit der Dame stehen und hol deinen eigenen König.',
      'Achtung, Patt: Der Gegner muss immer noch ein freies Feld haben, solange du nicht mattsetzt.',
    ],
    positions: [
      { fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', me: 'w', goal: 'win', task: 'Setze matt.' },
      { fen: '8/8/2k5/8/8/8/8/K5Q1 w - - 0 1', me: 'w', goal: 'win', task: 'Setze matt. Dein König ist weit weg.' },
      { fen: '3k4/8/8/8/3q4/8/8/2K5 b - - 0 1', me: 'b', goal: 'win', task: 'Setze matt, diesmal mit Schwarz.' },
    ],
  },
  {
    id: 'turm-matt', name: 'Matt mit dem Turm', stage: 1,
    explain: [
      'Der Turm schneidet dem König eine Reihe ab. Der gegnerische König kommt nicht darüber.',
      'Stehen sich die Könige direkt gegenüber, gib Schach mit dem Turm. Der König muss eine Reihe zurück.',
      'Wird der Turm angegriffen, bring ihn weit weg auf die andere Seite, aber auf derselben Reihe.',
    ],
    positions: [
      { fen: '8/8/3k4/8/8/3K4/8/R7 w - - 0 1', me: 'w', goal: 'win', task: 'Setze matt.' },
      { fen: '4k3/8/4K3/8/8/8/8/7R w - - 0 1', me: 'w', goal: 'win', task: 'Der König steht schon am Rand. Setze matt.' },
      { fen: '8/8/8/4k3/8/8/8/4K2R w - - 0 1', me: 'w', goal: 'win', task: 'Setze matt.' },
    ],
  },
  {
    id: 'quadratregel', name: 'Quadratregel', stage: 1,
    explain: [
      'Ein Bauer läuft allein los und will zur Dame werden. Holt der andere König ihn noch ein? Das zeigt dir das Quadrat: Es reicht vom Bauern bis zur letzten Reihe und ist genauso breit wie hoch.',
      'Steht der König im Quadrat oder kommt er mit seinem Zug hinein, holt er den Bauern ein. Sonst läuft der Bauer durch.',
      'Mit jedem Schritt des Bauern wird das Quadrat kleiner. Willst du ihn einholen, zieh den König schräg auf die letzte Reihe zu, immer näher an den Bauern.',
    ],
    positions: [
      { fen: '8/8/8/7k/P7/8/8/K7 w - - 0 1', me: 'w', goal: 'win', task: 'Der König steht außerhalb des Quadrats. Lauf mit dem Bauern und setze danach matt.' },
      { fen: '8/8/8/8/P4k2/8/8/7K b - - 0 1', me: 'b', goal: 'draw', task: 'Du kommst noch ins Quadrat. Hol den Bauern ein.' },
      { fen: '8/8/8/2k5/6P1/8/8/K7 b - - 0 1', me: 'b', goal: 'draw', task: 'Hol den Bauern ein.' },
    ],
  },
  {
    id: 'opposition', name: 'Opposition', stage: 1,
    explain: [
      'Opposition heißt: Die Könige stehen sich mit einem Feld Abstand gegenüber. Wer dann ziehen muss, muss ausweichen.',
      'Hast du den Bauern, führe den König vor dem Bauern und nimm die Opposition ein.',
      'Verteidigst du, stell dich so hin, dass der Gegner ausweichen muss.',
    ],
    positions: [
      { fen: '8/8/4k3/8/4K3/4P3/8/8 b - - 0 1', me: 'w', goal: 'win', task: 'Schwarz muss ziehen, du hast die Opposition. Bring den Bauern durch und gewinne.' },
      { fen: '8/8/4k3/8/4K3/4P3/8/8 w - - 0 1', me: 'b', goal: 'draw', task: 'Weiß muss ziehen, du hast die Opposition. Halte das Remis.' },
    ],
  },
  {
    id: 'bauer-koenig', name: 'Bauer und König gegen König', stage: 1,
    explain: [
      'Mit dem Bauern: Der König geht voran, der Bauer folgt. Steht dein König auf der sechsten Reihe vor dem Bauern, gewinnst du immer.',
      'Als Verteidiger: Bleib vor dem Bauern. Musst du zurück, geh gerade zurück, nicht schräg.',
      'Bei einem Randbauern (a oder h) hält der Verteidiger Remis, wenn er in die Ecke kommt.',
    ],
    positions: [
      { fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', me: 'w', goal: 'win', task: 'Dein König steht auf der sechsten Reihe. Gewinne.' },
      { fen: '8/8/4k3/8/3K4/8/4P3/8 w - - 0 1', me: 'w', goal: 'win', task: 'Du hast noch einen Bauernzug in Reserve. Gewinne.' },
      { fen: '8/8/4k3/4P3/4K3/8/8/8 b - - 0 1', me: 'b', goal: 'draw', task: 'Geh richtig zurück und halte Remis.' },
      { fen: '8/8/8/2k5/8/K7/P7/8 b - - 0 1', me: 'b', goal: 'draw', task: 'Ein Randbauer. Lauf in die Ecke und halte Remis.' },
    ],
  },
  {
    id: 'dame-bauer', name: 'Dame gegen Bauer', stage: 2,
    explain: [
      'Der Bauer steht kurz vor der Umwandlung. Gib so lange Schach, bis der König vor seinen eigenen Bauern muss.',
      'Dann hast du Zeit für einen Zug mit deinem König. Wiederhole das, bis er nah genug ist.',
      'Bei einem Rand- oder Läuferbauern (a, c, f, h) klappt das meist nicht, weil Patt droht.',
    ],
    positions: [
      { fen: '7K/8/8/8/1Q6/8/3pk3/8 w - - 0 1', me: 'w', goal: 'win', task: 'Halte den Bauern auf und gewinne.' },
      { fen: '8/8/8/8/1Q5K/8/2pk4/8 b - - 0 1', me: 'b', goal: 'draw', task: 'Rette dich ins Remis. Tipp: Lauf mit dem König in die Ecke a1. Schlägt die Dame deinen Bauern, ist es patt.' },
    ],
  },
  {
    id: 'lucena', name: 'Turmendspiel gewinnen (Lucena)', stage: 2,
    explain: [
      'Dein König steht vor dem eigenen Bauern, der eine Reihe vor der Umwandlung ist.',
      'Vertreibe zuerst den gegnerischen König mit einem Turmschach um eine Linie.',
      'Bau dann eine Brücke: Stell den Turm auf die vierte Reihe. Er schützt deinen König später vor den Schachs.',
    ],
    positions: [
      { fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', me: 'w', goal: 'win', task: 'Bau die Brücke und wandle um.' },
      { fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', me: 'w', goal: 'win', task: 'Dasselbe mit dem d-Bauern.' },
    ],
  },
  {
    id: 'philidor', name: 'Turmendspiel halten (Philidor)', stage: 2,
    explain: [
      'Dein König steht vor dem Bauern. Stell deinen Turm auf die sechste Reihe (von Weiß aus gezählt).',
      'So kommt der gegnerische König nicht vor. Warte einfach auf dieser Reihe.',
      'Rückt der Bauer auf die sechste Reihe vor, geh mit dem Turm ganz nach hinten und gib Schach von dort.',
    ],
    positions: [
      { fen: '4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1', me: 'b', goal: 'draw', task: 'Halte Remis.' },
      { fen: '3k4/7R/8/3PK3/8/8/8/1r6 b - - 0 1', me: 'b', goal: 'draw', task: 'Dasselbe mit dem d-Bauern.' },
    ],
  },
]
export const endgameById = (id: string) => ENDGAMES.find((e) => e.id === id)
