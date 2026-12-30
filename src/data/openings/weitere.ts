import type { OpeningDef } from './types'

export const italienisch: OpeningDef = {
  id: 'italienisch',
  name: 'Italienisch',
  color: 'w',
  group: 'spaeter',
  short: 'Bauer nach e4, Springer nach f3, Läufer nach c4',
  idea: 'Der Läufer zielt auf f7, den schwächsten Punkt bei Schwarz. Danach baust du mit c3 und d3 eine feste Mitte auf.',
  myPlans: ['Mitte mit c3 und d3 sichern, später d4.', 'Kurz rochieren und den Turm nach e1 stellen.', 'Springer b1 über d2 und f1 nach g3 bringen.'],
  theirPlans: ['Schwarz entwickelt sich gleich: Lc5, Sf6, d6.', 'Schwarz fesselt deinen Springer mit Lg4.', 'Schwarz spielt d7-d5, wenn du zu langsam bist.'],
  structure: { fen: 'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 6', text: 'Beide Seiten halten die Mitte mit e- und d-Bauern. Dein Bauer c3 bereitet d4 vor und nimmt dem Springer c6 das Feld d4.' },
  traps: [{ title: 'Gieriger Springer auf d4', text: 'Schwarz lockt dich mit Sd4, den Bauern e5 zu nehmen. Danach kommt Dg5 mit doppeltem Angriff. Schlag lieber den Springer.', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#' }],
  lines: [
    {
      id: 'ita-1', name: 'Ruhiges Italienisch', section: 'haupt', when: 'Schwarz entwickelt den Läufer nach c5.',
      moves: `e4 {Mitte besetzen und Linien öffnen.} e5
        Nf3 {Entwickeln und e5 angreifen.} Nc6
        Bc4 {Der Läufer zielt auf f7.} Bc5
        c3 {Bereitet d4 vor und gibt dem Läufer das Fluchtfeld c2.} Nf6
        d3 {Deckt e4. Ruhig, aber mit Plan.} d6
        O-O {König in Sicherheit.} O-O
        Re1 {Der Turm stützt e4.} a6
        Bb3 {Der Läufer geht vorsorglich aus dem Weg, bevor Sa5 oder b5 ihn angreift.}`,
    },
    {
      id: 'ita-2', name: 'Zwei Springer', section: 'haupt', when: 'Schwarz spielt 3…Sf6 und greift e4 an.',
      moves: `e4 e5 Nf3 Nc6 Bc4 Nf6
        d3 {Deckt e4 und vermeidet wilde Abspiele.} Be7
        O-O {König sichern.} O-O
        Re1 {Der Turm stützt die Mitte.} d6
        c3 {Bereitet d4 vor und schafft Platz auf c2.} Na5
        Bb5 {Der Läufer weicht aus und lässt sich nicht gegen den Springer tauschen.} a6
        Ba4 {Zurück auf die sichere Diagonale.}`,
    },
    {
      id: 'ita-3', name: 'Falle 3…Sd4 vermeiden', section: 'strafe', when: 'Schwarz stellt dir mit 3…Sd4 eine Falle.',
      moves: `e4 e5 Nf3 Nc6 Bc4 Nd4
        Nxd4 {Einfach tauschen. Nimm nicht auf e5, denn dann kommt Dg5.} exd4
        O-O {Du bist klar besser entwickelt.} Nf6
        Re1 {Stützt e4 und droht e5.} d6
        c3 {Öffnet die Mitte, solange der schwarze König noch dort steht.}`,
    },
  ],
}

export const koenigsindisch: OpeningDef = {
  id: 'koenigsindisch',
  name: 'Königsindisch',
  color: 'b',
  group: 'spaeter',
  short: 'Springer nach f6, dann Bauer nach g6',
  idea: 'Du überlässt Weiß zuerst die Mitte und greifst sie dann mit e7-e5 an. Der Läufer auf g7 ist deine Lieblingsfigur.',
  myPlans: ['Nach d5 die Mitte schließen und mit f7-f5 am Königsflügel angreifen.', 'Springer nach e7 und g6 oder f4 bringen.', 'Der Läufer g7 wartet auf eine offene Diagonale.'],
  theirPlans: ['Weiß greift am Damenflügel mit c4-c5 an.', 'Weiß baut eine große Mitte mit c4, d4 und e4.', 'Weiß tauscht mit Lh6 deinen starken Läufer.'],
  structure: { fen: 'r1bq1rk1/ppp1npbp/3p1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 1 9', text: 'Die Mitte ist geschlossen. Die Bauernketten zeigen, wohin jeder angreift: du zum Königsflügel mit f5, Weiß zum Damenflügel mit c5.' },
  traps: [{ title: 'Bauer e5 ist vergiftet', text: 'Tauscht Weiß auf e5 und die Damen, sieht der Bauer e5 frei aus. Nimmt der Springer ihn, holst du mit dem Springer auf e4 alles zurück, denn dein Läufer g7 greift den Springer e5 an.', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 Nxe5 Nxe4 Nxe4 Bxe5' }],
  lines: [
    {
      id: 'kid-1', name: 'Klassisch mit d5', section: 'haupt', when: 'Weiß baut die große Mitte und schließt sie mit d5.',
      moves: `d4 Nf6 {Entwickeln und e4 kontrollieren.}
        c4 g6 {Macht Platz für den Läufer auf g7.}
        Nc3 Bg7 {Der Läufer blickt durch die lange Diagonale auf die Mitte.}
        e4 d6 {Verhindert e5 und bereitet deinen eigenen Vorstoß vor.}
        Nf3 O-O {König in Sicherheit, bevor es losgeht.}
        Be2 e5 {Jetzt greifst du die Mitte an.}
        O-O Nc6 {Noch mehr Druck auf d4. Weiß muss sich entscheiden.}
        d5 Ne7 {Der Springer geht zum Königsflügel, wo du bald angreifst.}`,
    },
    {
      id: 'kid-2', name: 'Weiß stützt mit f3', section: 'haupt', when: 'Weiß deckt e4 mit dem f-Bauern (Sämisch).',
      moves: `d4 Nf6 c4 g6 Nc3 Bg7 e4 d6
        f3 O-O {Zuerst der König.}
        Be3 e5 {Der übliche Angriff auf die Mitte.}
        d5 Nh5 {Macht den Weg für den f-Bauern frei.}
        Qd2 f5 {Dein wichtigster Hebel.}
        O-O-O Nd7 {Entwickeln und f6 kontrollieren.}`,
    },
    {
      id: 'kid-3', name: 'Gegen das Londoner System', section: 'haupt', when: 'Weiß spielt Lf4 statt c4.',
      moves: `d4 Nf6 Bf4 g6 {Dein Aufbau passt auch hier.}
        e3 Bg7 {Läufer auf die lange Diagonale.}
        Nf3 O-O {König sichern.}
        Be2 d6 {Kontrolliert e5 und hält den Läufer f4 im Zaum.}
        h3 c5 {Angriff auf d4 von der Seite.}
        O-O Nc6 {Noch ein Angreifer auf d4.}
        c3 Qb6 {Greift b2 an.}`,
    },
  ],
}
