import type { OpeningDef } from './types'

export const london: OpeningDef = {
  id: 'london',
  name: 'Londoner System',
  color: 'w',
  group: 'start',
  short: 'Bauer nach d4, dann Läufer nach f4',
  idea: 'Du baust fast immer dieselbe feste Stellung auf: Bauern auf d4, e3 und c3, Läufer auf f4. Du brauchst wenig auswendig zu lernen und stehst sicher.',
  myPlans: [
    'Aufbau: Lf4, e3, Sf3, c3, Sbd2, Ld3, kurze Rochade.',
    'Der Springer springt nach e5, gestützt von d4 und dem Läufer.',
    'Danach f2-f4 oder Dame nach f3 und Angriff auf den König.',
  ],
  theirPlans: [
    'Schwarz greift d4 mit c7-c5 an.',
    'Die Dame geht nach b6 und greift deinen Bauern b2 an.',
    'Schwarz tauscht deinen starken Läufer mit Ld6 ab.',
  ],
  structure: {
    fen: 'r1bq1rk1/pp3ppp/2nbpn2/2pp4/3P4/2PBPNB1/PP1N1PPP/R2QK2R b KQ - 3 8',
    text: 'Deine Bauern auf c3, d4 und e3 bilden eine feste Kette. Weil der Läufer schon vorher herausgekommen ist, sperrt der Bauer e3 ihn nicht ein. Das Feld e5 ist dein wichtigster Vorposten: ein Platz für den Springer, von dem ihn kein Bauer leicht vertreibt.',
  },
  traps: [
    { title: 'Falle im Englund-Gambit', text: 'Nach 1. d4 e5 lauert Schwarz darauf, dass du mit Lf4 den Bauern verteidigst und b2 verlierst. Mit Sc3 und Sd5 drehst du den Spieß um.', moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7 Nc3 Nxe5 Nd5 Nxf3+ gxf3 Qd8 Qd4' },
    { title: 'Springergabel auf c7', text: 'Der Läufer auf f4 zielt auf c7. Springt dein Springer nach b5, droht Sc7 mit Schach und Angriff auf den Turm. Schlägt die Dame dort, nimmt dein Läufer sie.', moves: 'd4 d5 Bf4 Nf6 e3 c5 Nc3 Qb6 Nb5 cxd4 Nc7+ Qxc7 Bxc7' },
  ],
  lines: [
    {
      id: 'lon-1', name: 'Hauptvariante mit c5 und Ld6', section: 'haupt', when: 'Schwarz greift die Mitte an und bietet den Läufertausch an.',
      moves: `d4 {Du besetzt die Mitte. Der Bauer ist schon von der Dame gedeckt.} d5
        Bf4 {Der Läufer kommt heraus, bevor e3 ihm den Weg versperrt. Das ist die Idee des Systems.} Nf6
        e3 {Stützt d4 und öffnet den Weg für den anderen Läufer.} c5
        c3 {Deckt d4 noch einmal. Deine Mitte steht fest.} Nc6
        Nd2 {Der Springer lässt c3 für den Bauern frei und hilft später e4 oder Se5.} e6
        Ngf3 {Kontrolliert e5, dein wichtigstes Feld.} Bd6
        Bg3 {Du tauschst nicht selbst. Tauscht Schwarz, öffnet sich für dich die h-Linie.} O-O
        Bd3 {Der Läufer zielt auf h7, wo jetzt der König steht.}`,
    },
    {
      id: 'lon-2', name: 'Dame auf b6', section: 'haupt', when: 'Schwarz greift deinen Bauern b2 an.',
      moves: `d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Qb6
        Qb3 {Deckt b2 und bietet den Damentausch an. Schlägt Schwarz, bekommst du die halb offene a-Linie.} c4
        Qc2 {Die Dame weicht aus und stützt den Vorstoß e4.} Bf5
        Qxf5 {Nimm den Läufer. Schwarz holt sich zwar b2, aber eine Figur ist mehr wert als ein Bauer.} Qxb2
        Qb1 {Die Dame kommt zurück, rettet den Turm a1 und bietet den Tausch an. Du hast eine Figur mehr.}`,
    },
    {
      id: 'lon-3', name: 'Gegen den Läufer auf g7', section: 'haupt', when: 'Schwarz spielt Sf6, g6 und Lg7.',
      moves: `d4 Nf6
        Bf4 {Dein Aufbau bleibt gleich, egal was Schwarz macht.} g6
        e3 {Stützt die Mitte.} Bg7
        Nf3 {Entwickeln und e5 kontrollieren.} O-O
        Be2 {Gegen den Läufer g7 steht dein Läufer hier bescheiden, aber sicher.} d6
        h3 {Macht dem Läufer ein Fluchtfeld auf h2, falls Sh5 kommt.} Nbd7
        O-O {König sicher. Danach kommt oft c4 mit Raumgewinn.}`,
    },
    {
      id: 'lon-4', name: 'Schwarz spielt auch Lf5', section: 'haupt', when: 'Schwarz macht deinen Läuferzug nach.',
      moves: `d4 d5 Bf4 Bf5
        e3 {Erst die eigene Stellung sichern.} e6
        c4 {Hier darf es aktiver sein: Der Läufer f5 fehlt bei der Verteidigung von b7.} Nf6
        Nc3 {Druck auf d5.} c6
        Qb3 {Greift b7 an.} Qb6
        c5 {Gewinnt Raum und verjagt die Dame.} Qxb3
        axb3 {Mit dem a-Bauern: Dein Turm bekommt die halb offene a-Linie.}`,
    },
    {
      id: 'lon-5', name: 'Springer nach e5 und Angriff', section: 'haupt', when: 'Schwarz entwickelt sich ruhig und greift d4 nicht an.',
      moves: `d4 d5 Bf4 Nf6 e3 e6
        Nf3 {Kontrolliert e5.} Bd6
        Bg3 {Der Läufer bleibt auf seiner starken Diagonale.} O-O
        Bd3 {Blick auf h7.} b6
        Nbd2 {Der zweite Springer stützt e4 und den Kollegen auf f3.} Bb7
        Ne5 {Der Springer steht stark. Von hier aus beginnt dein Angriff.} Nbd7
        f4 {Der Springer bekommt festen Halt.}`,
    },
    {
      id: 'lon-6', name: 'Gegen 1…e5 (Englund-Gambit)', section: 'strafe', when: 'Schwarz opfert im ersten Zug einen Bauern und hofft auf eine Falle.',
      moves: `d4 e5
        dxe5 {Nimm den Bauern. Er ist umsonst.} Nc6
        Nf3 {Deckt e5 und entwickelt.} Qe7
        Nc3 {Wichtig: Nicht Lf4, denn dann kommt Db4 mit Schach und Angriff auf b2.} Nxe5
        Nd5 {Greift die Dame an und droht Sxc7 mit Schach.} Nxf3+
        gxf3 {Zurückschlagen. Die Dame ist immer noch angegriffen.} Qd8
        Qd4 {Starke Dame in der Mitte. Schwarz ist kaum entwickelt.}`,
    },
  ],
}
