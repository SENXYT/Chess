import type { OpeningDef } from './types'

export const dgAbgelehnt: OpeningDef = {
  id: 'damengambit_abgelehnt',
  name: 'Abgelehntes Damengambit',
  color: 'b',
  group: 'start',
  short: 'Bauern nach d5 und e6',
  idea: 'Du hältst deinen Bauern auf d5 fest und stützt ihn mit e6. Deine Stellung ist sicher, und du entwickelst dich mit einfachen, natürlichen Zügen.',
  myPlans: [
    'Springer f6, Läufer e7, kurze Rochade. Fertig ist die Grundstellung.',
    'Den Läufer c8 mit b6 und Lb7 ins Spiel bringen.',
    'Im richtigen Moment c7-c5 spielen und die weiße Mitte angreifen.',
  ],
  theirPlans: [
    'Weiß drückt mit Sc3 und Lg5 auf deinen Bauern d5.',
    'Weiß tauscht auf d5 und greift deinen Damenflügel mit b4-b5 an.',
    'Weiß möchte e3-e4 durchsetzen.',
  ],
  structure: {
    fen: 'rnbq1rk1/ppp1bppp/4pn2/3p2B1/2PP4/2N1PN2/PP3PPP/R2QKB1R b KQ - 2 6',
    text: 'Deine Bauern d5 und e6 halten die Mitte. Der Läufer c8 steht hinter e6 etwas eng, deshalb bringst du ihn über b7 heraus. Dein wichtigster Vorstoß ist c7-c5.',
  },
  traps: [
    { title: 'Elefantenfalle', text: 'Weiß will einen Bauern gewinnen, weil dein Springer gefesselt aussieht. Du nimmst trotzdem und holst die Dame mit Schach zurück.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8' },
    { title: 'Der Bauer auf b4 hängt', text: 'Weiß schiebt c5 und stützt mit b4. Dein a-Bauer sprengt die Kette, denn a3 ist gefesselt: Dahinter steht der Turm ungedeckt.', moves: 'd4 d5 c4 e6 c5 b6 b4 a5 a3 axb4 axb4 Rxa1' },
  ],
  lines: [
    {
      id: 'dga-1', name: 'Hauptvariante mit Lg5', section: 'haupt', when: 'Weiß fesselt deinen Springer.',
      moves: `d4 d5 {Du nimmst dir sofort deinen Anteil an der Mitte.}
        c4 e6 {Der Bauer d5 ist jetzt fest gestützt.}
        Nc3 Nf6 {Entwickeln und d5 noch einmal decken.}
        Bg5 Be7 {Löst die Fesselung: Jetzt darf sich der Springer wieder bewegen.}
        e3 O-O {König in Sicherheit.}
        Nf3 h6 {Fragt den Läufer, was er will.}
        Bh4 b6 {Der Läufer c8 bekommt ein gutes Feld auf b7.}
        Bd3 Bb7 {Alle Sorgenkinder sind entwickelt.}`,
    },
    {
      id: 'dga-2', name: 'Weiß tauscht auf d5', section: 'haupt', when: 'Weiß schlägt früh auf d5.',
      moves: `d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 {Mit dem e-Bauern: Jetzt ist die Diagonale für deinen Läufer c8 frei.}
        Bg5 Be7 {Löst die Fesselung.}
        e3 O-O {König in Sicherheit.}
        Bd3 Nbd7 {Deckt f6 noch einmal und lässt dem c-Bauern den Weg frei.}
        Nf3 Re8 {Der Turm geht auf die halb offene Linie.}
        O-O c6 {Der Bauer d5 ist nun ganz sicher.}`,
    },
    {
      id: 'dga-3', name: 'Gegen das Londoner System', section: 'haupt', when: 'Weiß spielt 2. Lf4 statt c4. Das ist auf deinem Niveau sehr beliebt.',
      moves: `d4 d5 Bf4 Nf6 {Entwickeln. Dein Aufbau bleibt derselbe.}
        e3 e6 {Stützt d5 und öffnet den Weg für deinen Läufer.}
        Nf3 Bd6 {Biete den Tausch an. Der Läufer f4 ist die beste Figur von Weiß.}
        Bg3 O-O {Erst den König sichern.}
        Bd3 c5 {Jetzt greifst du die Mitte an.}
        c3 Nc6 {Mehr Druck auf d4.}
        Nbd2 b6 {Der Läufer c8 kommt nach b7.}`,
    },
    {
      id: 'dga-4', name: 'Gegen ruhige Aufstellungen', section: 'haupt', when: 'Weiß spielt Sf3, e3 und Ld3 ohne c4.',
      moves: `d4 d5 Nf3 Nf6 {Natürlich entwickeln.}
        e3 e6 {Fester Aufbau.}
        Bd3 c5 {Nimm dir Raum. Weiß hat seinen Läufer c1 selbst eingesperrt.}
        c3 Nc6 {Druck auf d4.}
        O-O Bd6 {Der Läufer zielt auf h2 und kontrolliert e5.}
        Nbd2 O-O {König in Sicherheit.}
        dxc5 Bxc5 {Zurückschlagen. Der Läufer steht weiter aktiv.}
        e4 Qc7 {Deckt das Feld e5. So kann Weiß deinen Springer nicht mit e5 vertreiben.}`,
    },
    {
      id: 'dga-5', name: 'Weiß zieht den Bauern zu früh nach c5', section: 'strafe', when: 'Weiß schiebt den Bauern gleich weiter nach c5.',
      moves: `d4 d5 c4 e6 c5 b6 {Greif die Spitze der Kette sofort an.}
        b4 a5 {Und jetzt den Stützbauern. Die Kette fällt auseinander.}
        a3 axb4 {Weiß kann nicht mit dem a-Bauern zurückschlagen: Dann nimmst du den Turm a1.}
        cxb6 cxb6 {Du hast einen Bauern mehr und die bessere Mitte.}`,
    },
    {
      id: 'dga-6', name: 'Gegen das Bauernopfer 2. e4', section: 'strafe', when: 'Weiß opfert im zweiten Zug einen Bauern und will schnell angreifen.',
      moves: `d4 d5 e4 dxe4 {Nimm den Bauern ruhig an.}
        Nc3 Nf6 {Deckt e4 und entwickelt.}
        f3 exf3 {Noch ein Tausch. Du hast einen Bauern mehr.}
        Nxf3 e6 {Fest und sicher. Jetzt nur noch entwickeln.}
        Bg5 Be7 {Löst die Fesselung sofort.}
        Bd3 Nc6 {Entwickeln mit Angriff auf d4.}
        O-O Nxd4 {Der Bauer d4 war nur einmal gedeckt.}`,
    },
  ],
}
