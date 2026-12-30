import type { OpeningDef } from './types'

export const caroKann: OpeningDef = {
  id: 'caro-kann',
  name: 'Caro-Kann',
  color: 'b',
  group: 'start',
  short: 'Bauer nach c6, dann Bauer nach d5',
  idea: 'Du greifst mit d7-d5 die Mitte an und stützt den Bauern mit c6. Deine Stellung ist sehr stabil, und dein weißfeldriger Läufer kommt meistens gut ins Spiel.',
  myPlans: [
    'Den Läufer nach f5 oder g4 bringen, bevor du e6 spielst. Sonst sperrt ihn dein eigener Bauer ein.',
    'Später mit c6-c5 die weiße Mitte angreifen.',
    'Springer nach d7 und f6, kurz rochieren und solide stehen.',
  ],
  theirPlans: [
    'Weiß rückt mit e5 vor und will Raum gewinnen.',
    'Weiß tauscht auf d5 und spielt mit offenen Linien.',
    'Weiß jagt deinen Läufer mit h4 und h5.',
  ],
  structure: {
    fen: 'rn1qkbnr/pp3ppp/2p1p3/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5',
    text: 'Deine Bauern auf c6, d5 und e6 bilden eine feste Kette. Der Läufer steht außerhalb der Kette auf f5, das ist der große Vorteil gegenüber Französisch. Dein Hebel gegen die weiße Mitte ist der Zug c6-c5.',
  },
  traps: [
    { title: 'Ersticktes Matt auf d6', text: 'Achtung, Falle gegen dich: Steht die weiße Dame auf e2, ist dein Bauer e7 gefesselt. Spielst du jetzt Sgf6, setzt der Springer auf d6 matt. Spiele zuerst e6 oder ziehe den Springer von d7 nach f6.', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#' },
    { title: 'Dame zu früh auf d5', text: 'Weiß tauscht und stellt die Dame auf d5 ein, wenn er zu gierig ist.', moves: 'e4 c6 Qf3 d5 exd5 cxd5 Bb5+ Nc6 Qxd5 Qxd5' },
  ],
  lines: [
    {
      id: 'car-1', name: 'Weiß rückt vor (3. e5)', section: 'haupt', when: 'Weiß schiebt den Bauern nach e5. Das kommt sehr oft vor.',
      moves: `e4 c6 {Bereitet d5 vor. Schlägt Weiß dort, kannst du mit dem Bauern zurückschlagen.}
        d4 d5 {Angriff auf die Mitte.}
        e5 Bf5 {Erst der Läufer heraus, dann e6. Diese Reihenfolge ist wichtig.}
        Nf3 e6 {Jetzt steht die Kette, und der Läufer ist nicht eingesperrt.}
        Be2 c5 {Greift die weiße Mitte an ihrem Fuß d4 an.}
        Be3 cxd4 {Tauschen, damit deine Springer gute Felder bekommen.}
        Nxd4 Ne7 {Deckt den Läufer f5 noch einmal und lässt c6 für den anderen Springer frei.}
        O-O Nbc6 {Beide Springer drücken auf die Mitte.}`,
    },
    {
      id: 'car-2', name: 'Weiß tauscht (3. exd5)', section: 'haupt', when: 'Weiß schlägt auf d5. Das kommt oft vor.',
      moves: `e4 c6 d4 d5 exd5 cxd5 {Immer mit dem c-Bauern zurückschlagen. So hältst du die Mitte.}
        Bd3 Nc6 {Entwickeln und d4 angreifen.}
        c3 Nf6 {Der zweite Springer kommt, die Rochade rückt näher.}
        Bf4 Bg4 {Der Läufer kommt heraus, bevor du e6 spielst.}
        Qb3 Qd7 {Deckt b7 und hält alles zusammen.}
        Nd2 e6 {Jetzt ist der Läufer draußen, also darf e6 kommen.}
        Ngf3 Bd6 {Tauscht den aktiven weißen Läufer oder treibt ihn zurück.}`,
    },
    {
      id: 'car-3', name: 'Springer nach c3', section: 'haupt', when: 'Weiß deckt e4 mit dem Springer.',
      moves: `e4 c6 d4 d5 Nc3 dxe4 {Tauschen macht den Weg für deinen Läufer frei.}
        Nxe4 Bf5 {Entwickeln mit Angriff auf den Springer.}
        Ng3 Bg6 {Der Läufer bleibt auf seiner Diagonale.}
        h4 h6 {Wichtig: Gibt dem Läufer ein Fluchtfeld auf h7, sonst fängt ihn h5.}
        Nf3 Nd7 {Verhindert, dass der weiße Springer nach e5 springt.}
        h5 Bh7 {Ruhig zurück.}
        Bd3 Bxd3 {Tausch der Läufer: Damit ist der weiße Angriff schwächer.}
        Qxd3 e6 {Stabil und ohne Schwächen. Der Läufer f8 kommt nach d6 oder e7.}`,
    },
    {
      id: 'car-4', name: 'Weiß spielt 2. Sf3', section: 'haupt', when: 'Weiß entwickelt zuerst beide Springer.',
      moves: `e4 c6 Nf3 d5 {Wie immer: die Mitte angreifen.}
        Nc3 Bg4 {Fesselt den Springer an die Dame.}
        h3 Bxf3 {Tauschen ist hier gut. Deine Bauern stehen auf weißen Feldern und sind deinem anderen Läufer nicht im Weg.}
        Qxf3 e6 {Feste Kette. Du hast keine Schwächen.}
        d4 Nf6 {Entwickeln und e4 angreifen.}
        Bd3 dxe4 {Löst die Spannung in der Mitte auf.}
        Nxe4 Nxe4 {Tauschen: Weniger Figuren bedeuten weniger Angriff gegen dich.}`,
    },
    {
      id: 'car-5', name: 'Früher Läufer auf c4 bestrafen', section: 'strafe', when: 'Weiß spielt 2. Lc4 und hofft auf ein schnelles Matt auf f7.',
      moves: `e4 c6 Bc4 d5 {Der Bauer greift Läufer und Mitte zugleich an. Du gewinnst Zeit.}
        exd5 cxd5 {Jetzt ist der Läufer angegriffen, und du hast die bessere Mitte.}
        Bb3 Nf6 {Entwickeln und d5 stützen.}
        d4 Nc6 {Druck auf d4.}
        Nf3 Bg4 {Fesselt den Springer. Du stehst schon bequem.}
        O-O e6 {Feste Mitte, danach Läufer entwickeln und rochieren.}`,
    },
    {
      id: 'car-6', name: 'Frühe Dame auf h5 bestrafen', section: 'strafe', when: 'Weiß bringt schon im zweiten Zug die Dame heraus.',
      moves: `e4 c6 Qh5 Nf6 {Entwickeln mit Angriff auf die Dame. Sie muss schon wieder ziehen.}
        Qh4 d5 {Du nimmst dir die Mitte, während die Dame herumirrt.}
        exd5 cxd5 {Zurückschlagen. Deine Mitte ist breiter als die von Weiß.}
        Nf3 Nc6 {Entwickeln. Du hast zwei Springer im Spiel, die weiße Dame hat bisher nur Zeit gekostet.}
        d4 Bf5 {Der Läufer kommt heraus, bevor e6 ihn einsperrt.}
        c3 e6 {Feste Mitte. Danach Läufer nach e7 und kurz rochieren.}`,
    },
  ],
}
