import type { OpeningDef } from './types'

export const sizilianisch: OpeningDef = {
  id: 'sizilianisch',
  name: 'Sizilianisch (Drachen)',
  color: 'b',
  group: 'spaeter',
  short: 'Bauer nach c5',
  idea: 'Du kämpfst mit dem c-Bauern um die Mitte. Nach dem Tausch auf d4 hast du einen Mittelbauern mehr und die halb offene c-Linie. Dein Läufer auf g7 ist sehr stark.',
  myPlans: ['Läufer nach g7 und kurz rochieren.', 'Den Turm auf die c-Linie stellen.', 'Im richtigen Moment d6-d5 spielen.'],
  theirPlans: ['Weiß rochiert lang und stürmt mit g4 und h4.', 'Weiß tauscht mit Lh6 deinen Läufer.', 'Weiß nutzt das Feld d5 für einen Springer.'],
  structure: { fen: 'rnbq1rk1/pp2ppbp/3p1np1/8/3NP3/2N1BP2/PPP3PP/R2QKB1R w KQ - 1 8', text: 'Deine Bauern auf d6, e7, f7 und g6 schützen den Läufer g7. Die c-Linie ist für deine Türme halb offen.' },
  traps: [{ title: 'Springer d4 hängt an einem Faden', text: 'Schiebt Weiß den Bauern nach f4, greift deine Dame von b6 aus den Springer d4 und den Bauern b2 an. Passt Weiß nicht auf, schlägst du mit dem Springer auf e4.', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Be3 Nc6 f4 Qb6 a3 Nxe4' }],
  lines: [
    {
      id: 'siz-1', name: 'Offene Hauptvariante', section: 'haupt', when: 'Weiß spielt Sf3 und d4.',
      moves: `e4 c5 {Kontrolliert d4, ohne die Stellung gleich zu machen.}
        Nf3 d6 {Verhindert e5 und öffnet den Weg für den Läufer c8.}
        d4 cxd4 {Tausche deinen Flügelbauern gegen einen Mittelbauern.}
        Nxd4 Nf6 {Entwickeln mit Angriff auf e4.}
        Nc3 g6 {Der Läufer kommt nach g7.}
        Be2 Bg7 {Die lange Diagonale gehört dir.}
        O-O O-O {König in Sicherheit.}
        Be3 Nc6 {Druck auf d4.}`,
    },
    {
      id: 'siz-2', name: 'Scharfer Angriff mit f3', section: 'haupt', when: 'Weiß will lang rochieren und angreifen.',
      moves: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
        Be3 Bg7 {Nicht Sg4, denn dann kommt Lb5 mit Schach.}
        f3 O-O {Zuerst der König.}
        Qd2 Nc6 {Entwickeln und d4 angreifen.}
        O-O-O d5 {Gegenschlag in der Mitte, wenn Weiß am Flügel angreifen will.}`,
    },
    {
      id: 'siz-3', name: 'Weiß spielt c3', section: 'haupt', when: 'Weiß bereitet d4 mit dem c-Bauern vor.',
      moves: `e4 c5 c3 Nf6 {Greift e4 an, bevor Weiß die Mitte aufbaut.}
        e5 Nd5 {Der Springer steht hier gut. Kein Springer kann ihn von c3 aus vertreiben.}
        d4 cxd4 {Mitte tauschen.}
        Nf3 Nc6 {Entwickeln und e5 angreifen.}
        cxd4 d6 {Greift die Spitze der weißen Bauern an.}
        Bc4 Nb6 {Der Springer weicht aus und greift den Läufer an.}`,
    },
    {
      id: 'siz-4', name: 'Früher Läufer c4', section: 'strafe', when: 'Weiß zielt mit dem Läufer auf f7.',
      moves: `e4 c5 Bc4 e6 {Der Läufer beißt auf Granit. Bald kommt d5, und der Läufer muss wieder ziehen.}
        Nf3 d5 {Greift Bauer und Läufer an.}
        exd5 exd5 {Zurückschlagen, der Läufer ist weiter angegriffen.}
        Bb5+ Nc6 {Schach abwehren und entwickeln.}
        O-O Bd6 {Aktiver Läufer Richtung h2.}
        d4 Nge7 {Deckt c6 und d5 und bereitet die Rochade vor.}`,
    },
  ],
}

export const franzoesisch: OpeningDef = {
  id: 'franzoesisch',
  name: 'Französisch',
  color: 'b',
  group: 'spaeter',
  short: 'Bauer nach e6, dann Bauer nach d5',
  idea: 'Du baust eine feste Bauernkette und greifst die weiße Mitte von der Seite mit c7-c5 an.',
  myPlans: ['Mit c5 und Db6 den Bauern d4 unter Druck setzen.', 'Mit f7-f6 die Spitze e5 angreifen.', 'Den Läufer c8 über d7 ins Spiel bringen.'],
  theirPlans: ['Weiß gewinnt mit e5 Raum am Königsflügel.', 'Weiß greift mit Dg4 und Ld3 deinen König an.', 'Weiß will d4 halten.'],
  structure: { fen: 'r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R w KQkq - 3 6', text: 'Zwei Bauernketten stehen sich gegenüber. Greif die weiße Kette unten bei d4 an. Dein Läufer c8 ist wegen e6 vorerst eingesperrt.' },
  traps: [{ title: 'Bauer d4 mit Falle', text: 'Achtung, Falle gegen dich: Nimmst du nach Ld3 zu gierig auf d4, verlierst du die Dame durch Lb5 mit Schach. Spiele zuerst Ld7.', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+ Bd7 Qxd4' }],
  lines: [
    {
      id: 'fra-1', name: 'Weiß rückt vor', section: 'haupt', when: 'Weiß spielt 3. e5.',
      moves: `e4 e6 {Bereitet d5 vor.}
        d4 d5 {Angriff auf die Mitte.}
        e5 c5 {Greif die Kette am Fuß an.}
        c3 Nc6 {Noch mehr Druck auf d4.}
        Nf3 Qb6 {Greift d4 und b2 zugleich an.}
        Be2 cxd4 {Tausche. Danach greifst du den Bauern d4 mit mehreren Figuren an.}
        cxd4 Nge7 {Der Springer geht nach f5 und greift d4 noch einmal an.}
        O-O Nf5 {Drei Figuren greifen d4 an.}`,
    },
    {
      id: 'fra-2', name: 'Weiß tauscht', section: 'haupt', when: 'Weiß schlägt auf d5.',
      moves: `e4 e6 d4 d5 exd5 exd5 {Jetzt ist dein Läufer c8 frei.}
        Nf3 Nf6 {Entwickeln.}
        Bd3 Bd6 {Spiegelbildlich und gesund.}
        O-O O-O {König in Sicherheit.}
        Bg5 Bg4 {Du fesselst genauso zurück.}
        c3 Nbd7 {Deckt f6 noch einmal.}`,
    },
    {
      id: 'fra-3', name: 'Springer nach c3', section: 'haupt', when: 'Weiß deckt e4 mit dem Springer.',
      moves: `e4 e6 d4 d5 Nc3 Nf6 {Greift e4 noch einmal an.}
        Bg5 Be7 {Löst die Fesselung.}
        e5 Nfd7 {Der Springer geht zurück und hilft gleich bei c5.}
        Bxe7 Qxe7 {Der Tausch entlastet deine enge Stellung.}
        f4 O-O {König in Sicherheit.}
        Nf3 c5 {Der wichtige Angriff auf die Mitte.}`,
    },
    {
      id: 'fra-4', name: 'Springer nach d2', section: 'haupt', when: 'Weiß deckt e4 mit Sd2.',
      moves: `e4 e6 d4 d5 Nd2 Nf6 {Greift e4 an und lädt Weiß zum Vorrücken ein.}
        e5 Nfd7 {Zurück, um c5 zu unterstützen.}
        Bd3 c5 {Angriff auf d4.}
        c3 Nc6 {Druck erhöhen.}
        Ne2 cxd4 {Tausch in der Mitte.}
        cxd4 f6 {Jetzt greifst du auch die Spitze der Kette an.}`,
    },
  ],
}

export const offen: OpeningDef = {
  id: 'offen',
  name: 'Offene Spiele (1…e5)',
  color: 'b',
  group: 'spaeter',
  short: 'Bauer nach e5',
  idea: 'Du nimmst dir sofort deinen Anteil an der Mitte und entwickelst dich mit natürlichen Zügen.',
  myPlans: ['Springer c6 und f6, Läufer c5 oder e7, kurz rochieren.', 'Den Bauern e5 gut gedeckt halten.', 'Mit d7-d5 befreien, wenn es geht.'],
  theirPlans: ['Weiß zielt auf f7.', 'Weiß baut mit c3 und d4 eine starke Mitte.', 'Weiß bringt manchmal sofort die Dame heraus.'],
  structure: { fen: 'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 6', text: 'Die Mitte ist ausgeglichen. Der Bauer e5 ist dein Anker, d6 stützt ihn.' },
  traps: [{ title: 'Schäfermatt abwehren', text: 'Weiß droht Matt auf f7. Mit g6 vertreibst du die Dame. Geht sie nach f3, droht sie noch einmal Matt. Dann stellt sich dein Springer auf f6 dazwischen.', moves: 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6' }],
  lines: [
    {
      id: 'off-1', name: 'Gegen Italienisch', section: 'haupt', when: 'Weiß spielt Lc4.',
      moves: `e4 e5 {Gleich viel Mitte für dich.}
        Nf3 Nc6 {Deckt e5 und entwickelt.}
        Bc4 Bc5 {Dein Läufer steht genauso aktiv.}
        c3 Nf6 {Greift e4 an.}
        d3 d6 {Stützt e5 und befreit den Läufer c8.}
        O-O O-O {König in Sicherheit.}
        Re1 a6 {Gibt dem Läufer ein Rückzugsfeld auf a7.}`,
    },
    {
      id: 'off-2', name: 'Schäfermatt und Dame auf h5', section: 'strafe', when: 'Weiß bringt sofort die Dame heraus.',
      moves: `e4 e5 Qh5 Nc6 {Deckt e5. Das ist wichtiger, als die Dame zu jagen.}
        Bc4 g6 {Wehrt das Matt auf f7 ab und vertreibt die Dame.}
        Qf3 Nf6 {Wehrt die neue Mattdrohung ab und entwickelt.}
        Ne2 Bg7 {Der Läufer steht hier gut.}
        Nbc3 d6 {Stützt e5. Du hast bequem entwickelt, die weiße Dame steht im Weg.}
        d3 Bg4 {Greift die Dame an.}`,
    },
    {
      id: 'off-3', name: 'Gegen Spanisch', section: 'haupt', when: 'Weiß spielt Lb5.',
      moves: `e4 e5 Nf3 Nc6 Bb5 a6 {Frag den Läufer, was er will.}
        Ba4 Nf6 {Entwickeln und e4 angreifen.}
        O-O Be7 {Bereitet die Rochade vor.}
        Re1 b5 {Vertreibt den Läufer, denn jetzt war e5 bedroht.}
        Bb3 d6 {Stützt e5.}
        c3 O-O {König in Sicherheit.}`,
    },
    {
      id: 'off-4', name: 'Gegen Schottisch', section: 'haupt', when: 'Weiß spielt früh d4.',
      moves: `e4 e5 Nf3 Nc6 d4 exd4 {Tauschen, sonst verlierst du die Mitte.}
        Nxd4 Nf6 {Entwickeln mit Angriff auf e4.}
        Nc3 Bb4 {Fesselt den Springer. Er kann den Bauern e4 jetzt nicht mehr decken.}
        Nxc6 bxc6 {Mit dem Bauern: Deine Mitte wird stärker.}
        Bd3 d5 {Jetzt greifst du e4 direkt an.}
        exd5 cxd5 {Gleiche Stellung mit freien Figuren.}
        O-O O-O {König in Sicherheit.}`,
    },
    {
      id: 'off-5', name: 'Gegen das Königsgambit', section: 'strafe', when: 'Weiß opfert den f-Bauern.',
      moves: `e4 e5 f4 exf4 {Nimm den Bauern an.}
        Nf3 d5 {Gib ihn gleich zurück und entwickle dich frei.}
        exd5 Nf6 {Entwickeln mit Angriff auf d5.}
        Bc4 Nxd5 {Bauer zurück, der Springer steht in der Mitte.}
        O-O Be7 {Bereitet die Rochade vor.}
        d4 O-O {Dein König ist sicher, der von Weiß steht luftiger.}`,
    },
  ],
}

export const slawisch: OpeningDef = {
  id: 'slawisch',
  name: 'Slawisch',
  color: 'b',
  group: 'spaeter',
  short: 'Bauern nach d5 und c6',
  idea: 'Du stützt d5 mit dem c-Bauern. So bleibt der Weg für deinen Läufer c8 frei.',
  myPlans: ['Den Läufer nach f5 bringen und erst dann e6 spielen.', 'Auf c4 nehmen, wenn Weiß Zeit für das Zurückholen braucht.', 'Später c6-c5 oder e6-e5.'],
  theirPlans: ['Weiß holt den Bauern c4 zurück und spielt e4.', 'Weiß jagt deinen Läufer mit Sh4.', 'Weiß tauscht auf d5 und spielt auf der c-Linie.'],
  structure: { fen: 'rn1qkb1r/pp3ppp/2p1pn2/5b2/P1BP4/2N1PN2/1P3PPP/R1BQK2R b KQkq - 0 7', text: 'Du hast die Mitte aufgegeben, aber dein Läufer auf f5 steht gut. Der Zug a4 hat auf b4 ein schönes Feld für deine Figuren geschaffen.' },
  traps: [{ title: 'Nicht zu früh nach f5', text: 'Achtung: Kommt der Läufer schon im dritten Zug nach f5, greift Weiß mit Db3 deinen Bauern b7 an.', moves: 'd4 d5 c4 c6 Nf3 Bf5 cxd5 cxd5 Qb3' }],
  lines: [
    {
      id: 'sla-1', name: 'Hauptvariante', section: 'haupt', when: 'Weiß entwickelt beide Springer.',
      moves: `d4 d5 {Anteil an der Mitte.}
        c4 c6 {Stützt d5 und lässt dem Läufer c8 den Weg frei.}
        Nf3 Nf6 {Entwickeln.}
        Nc3 dxc4 {Jetzt nehmen: Weiß muss Zeit aufwenden, um den Bauern zurückzuholen.}
        a4 Bf5 {Der Läufer kommt heraus und kontrolliert e4.}
        e3 e6 {Nun ist der Läufer draußen, also darf e6 kommen.}
        Bxc4 Bb4 {Nutzt das Feld, das a4 geschwächt hat.}
        O-O O-O {König in Sicherheit.}`,
    },
    {
      id: 'sla-2', name: 'Weiß tauscht', section: 'haupt', when: 'Weiß schlägt auf d5.',
      moves: `d4 d5 c4 c6 cxd5 cxd5 {Zurückschlagen. Die Stellung ist gleich.}
        Nc3 Nf6 {Entwickeln und d5 decken.}
        Nf3 Nc6 {Der beste Platz für den Springer.}
        Bf4 Bf5 {Auch dein Läufer kommt heraus, bevor e6 ihn einsperrt.}
        e3 e6 {Feste Mitte.}
        Bd3 Bxd3 {Tauschen nimmt Weiß den Angriff.}
        Qxd3 Bd6 {Biete auch hier den Tausch an.}`,
    },
    {
      id: 'sla-3', name: 'Ruhig mit e3', section: 'haupt', when: 'Weiß deckt c4 sofort.',
      moves: `d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 {Weiß hat seinen Läufer eingesperrt, du bringst deinen heraus.}
        Nc3 e6 {Feste Kette.}
        Nh4 Bg6 {Lass Weiß tauschen: Dann öffnet sich für dich die h-Linie.}
        Nxg6 hxg6 {Dein Turm h8 steht sofort auf einer halb offenen Linie.}
        Bd3 Bd6 {Zielt auf h2.}`,
    },
    {
      id: 'sla-4', name: 'Gegen das Londoner System', section: 'haupt', when: 'Weiß spielt Lf4 statt c4.',
      moves: `d4 d5 Bf4 Nf6 {Entwickeln.}
        e3 Bf5 {Auch dein Läufer kommt heraus.}
        Nf3 e6 {Jetzt ist die Kette fest.}
        Bd3 Bxd3 {Tauschen: Ohne diesen Läufer ist der weiße Angriff harmlos.}
        Qxd3 c5 {Jetzt greifst du die Mitte an.}
        c3 Nc6 {Druck auf d4.}
        Nbd2 Be7 {Bereitet die Rochade vor.}`,
    },
  ],
}
