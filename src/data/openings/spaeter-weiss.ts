import type { OpeningDef } from './types'

export const spanisch: OpeningDef = {
  id: 'spanisch',
  name: 'Spanisch',
  color: 'w',
  group: 'spaeter',
  short: 'Bauer nach e4, Springer nach f3, Läufer nach b5',
  idea: 'Der Läufer greift den Springer an, der den Bauern e5 deckt. So setzt du Schwarz lange unter Druck.',
  myPlans: ['Kurz rochieren und den Turm nach e1 stellen.', 'Mit c3 und d4 eine starke Mitte bauen.', 'Den Läufer über a4 und b3 auf die Diagonale nach f7 bringen.'],
  theirPlans: ['Schwarz vertreibt den Läufer mit a6 und b5.', 'Schwarz greift e4 mit Sf6 an.', 'Schwarz befreit sich mit d7-d5.'],
  structure: { fen: 'r1bq1rk1/2p1bppp/p1np1n2/1p2p3/4P3/1BP2N2/PP1P1PPP/RNBQR1K1 w - - 1 9', text: 'Schwarz hat am Damenflügel Bauern vorgezogen und damit Angriffspunkte geschaffen. Du bereitest mit c3 den Vorstoß d4 vor.' },
  traps: [{ title: 'Arche-Noah-Falle', text: 'Achtung, Falle gegen dich: Schlägst du zu früh mit der Dame auf d4, sperren die schwarzen Bauern deinen Läufer auf b3 ein.', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4' }],
  lines: [
    {
      id: 'spa-1', name: 'Geschlossen mit a6', section: 'haupt', when: 'Schwarz fragt den Läufer sofort mit a6.',
      moves: `e4 {Mitte besetzen.} e5
        Nf3 {Entwickeln und e5 angreifen.} Nc6
        Bb5 {Greift den Verteidiger von e5 an.} a6
        Ba4 {Zurück, aber der Druck auf c6 bleibt.} Nf6
        O-O {Du lässt e4 kurz stehen. Der König ist wichtiger, und den Bauern bekommst du zurück.} Be7
        Re1 {Jetzt ist e4 gedeckt, und e5 ist wirklich bedroht.} b5
        Bb3 {Auf die Diagonale nach f7.} d6
        c3 {Bereitet d4 vor und gibt dem Läufer ein Rückzugsfeld.} O-O
        h3 {Verhindert, dass Lg4 deinen Springer fesselt.}`,
    },
    {
      id: 'spa-2', name: 'Berliner Verteidigung', section: 'haupt', when: 'Schwarz spielt sofort Sf6 und greift e4 an.',
      moves: `e4 e5 Nf3 Nc6 Bb5 Nf6
        d3 {Deckt e4 und hält die Stellung ruhig.} Bc5
        c3 {Nimmt dem Springer das Feld d4 und plant d4.} O-O
        O-O {König in Sicherheit.} d6
        Nbd2 {Der Springer ist auf dem Weg über f1 nach g3.} a6
        Ba4 {Den Läufer behalten.}`,
    },
    {
      id: 'spa-3', name: 'Schwarz deckt mit d6', section: 'haupt', when: 'Schwarz stützt e5 mit dem d-Bauern.',
      moves: `e4 e5 Nf3 Nc6 Bb5 d6
        d4 {Sofort die Mitte öffnen: Der Springer c6 ist jetzt gefesselt.} Bd7
        Nc3 {Entwickeln und e4 decken.} exd4
        Nxd4 {Starker Springer in der Mitte.} Nf6
        O-O {König sicher.} Be7
        Re1 {Du hast mehr Raum, und der Turm deckt e4. Als Nächstes kommt der Läufer von c1.}`,
    },
    {
      id: 'spa-4', name: 'Springer nach d4', section: 'strafe', when: 'Schwarz springt mit dem Springer nach d4, statt zu entwickeln.',
      moves: `e4 e5 Nf3 Nc6 Bb5 Nd4
        Nxd4 {Tauschen: Schwarz verliert Zeit.} exd4
        O-O {Du bist mit der Entwicklung vorn.} c6
        Bc4 {Der Läufer findet sein zweites gutes Feld.} Nf6
        Re1 {Stützt e4 und droht e5.} d6
        d3 {Alles fest. Danach Sd2 und c3.}`,
    },
  ],
}

export const damengambit: OpeningDef = {
  id: 'damengambit',
  name: 'Damengambit',
  color: 'w',
  group: 'spaeter',
  short: 'Bauern nach d4 und c4',
  idea: 'Du bietest einen Bauern an, um den schwarzen Bauern aus der Mitte zu locken. Es ist kein echtes Opfer, denn du bekommst ihn fast immer zurück.',
  myPlans: ['Druck auf d5 mit Sc3 und Lg5.', 'Den Vorstoß e3-e4 vorbereiten.', 'Nach dem Tausch auf d5 die c-Linie mit den Türmen nutzen.'],
  theirPlans: ['Schwarz hält d5 mit e6 oder c6 fest.', 'Schwarz nimmt auf c4 und versucht, den Bauern zu behalten.', 'Schwarz greift d4 mit c5 an.'],
  structure: { fen: 'r1bq1rk1/pp1nbppp/2p2n2/3p2B1/3P4/2NBPN2/PP3PPP/R2QK2R w KQ - 0 9', text: 'Nach dem Tausch auf d5 hat Schwarz einen festen Bauern dort. Du kannst mit dem Bauern von b2 bis b5 am Damenflügel angreifen oder mit f3 und e4 in der Mitte.' },
  traps: [{ title: 'Bauer c4 lässt sich nicht halten', text: 'Schwarz nimmt auf c4 und will den Bauern mit b5 festhalten. Nach a4 und Df3 hängt der Turm a8.', moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3' }],
  lines: [
    {
      id: 'dg-1', name: 'Gegen e6: Tausch auf d5', section: 'haupt', when: 'Schwarz stützt d5 mit e6.',
      moves: `d4 {Mitte besetzen, gedeckt von der Dame.} d5
        c4 {Greift d5 von der Seite an.} e6
        Nc3 {Noch mehr Druck auf d5.} Nf6
        cxd5 {Klärt die Mitte und gibt dir einen klaren Plan.} exd5
        Bg5 {Fesselt den Springer, der d5 deckt.} Be7
        e3 {Öffnet den Weg für den Läufer nach d3.} O-O
        Bd3 {Zielt auf h7.} c6
        Qc2 {Dame und Läufer schauen gemeinsam auf h7.}`,
    },
    {
      id: 'dg-2', name: 'Schwarz nimmt auf c4', section: 'haupt', when: 'Schwarz schlägt den Bauern und entwickelt sich normal.',
      moves: `d4 d5 c4 dxc4
        e3 {Der Läufer f1 holt sich gleich den Bauern zurück.} Nf6
        Bxc4 {Bauer zurück, Läufer auf dem besten Feld.} e6
        Nf3 {Entwickeln.} c5
        O-O {König in Sicherheit.} a6
        Bb3 {Der Läufer weicht aus, bevor b5 ihn angreift.}`,
    },
    {
      id: 'dg-3', name: 'Schwarz will den Bauern behalten', section: 'strafe', when: 'Schwarz deckt den Bauern c4 mit b5.',
      moves: `d4 d5 c4 dxc4 e3 b5
        a4 {Greif die Stütze sofort an.} c6
        axb5 {Öffnet die Linien.} cxb5
        Qf3 {Angriff auf den Turm a8. Schwarz verliert Material.} Nc6
        Qxc6+ {Der Springer hing. Mit Schach gewonnen.} Bd7
        Qa6 {Die Dame weicht aus und behält die Mehrfigur.}`,
    },
    {
      id: 'dg-4', name: 'Gegen c6 (Slawisch)', section: 'haupt', when: 'Schwarz stützt d5 mit dem c-Bauern.',
      moves: `d4 d5 c4 c6
        Nf3 {Entwickeln und e5 kontrollieren.} Nf6
        Nc3 {Druck auf d5.} dxc4
        a4 {Verhindert, dass Schwarz den Bauern mit b5 festhält.} Bf5
        e3 {Der Läufer holt den Bauern zurück.} e6
        Bxc4 {Material wieder gleich, und du hast die bessere Mitte.} Bb4
        O-O {König sicher.}`,
    },
  ],
}
