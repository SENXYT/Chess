import type { OpeningDef } from './types'

export const schottisch: OpeningDef = {
  id: 'schottisch',
  name: 'Schottisch',
  color: 'w',
  group: 'start',
  short: 'Bauer nach e4, Springer nach f3, Bauer nach d4',
  idea: 'Du öffnest sofort die Mitte. Deine Figuren bekommen schnell gute Felder, und du musst weniger Theorie kennen als in vielen anderen Eröffnungen.',
  myPlans: [
    'Schnell entwickeln: Springer nach c3, Läufer nach e3 oder c4, dann kurz rochieren.',
    'Den Raum nutzen: Dein Bauer auf e4 steht gegen einen Bauern auf d6. Du hast mehr Platz.',
    'Oft folgt später f2-f4 mit Angriff am Königsflügel.',
  ],
  theirPlans: [
    'Schwarz greift deinen Springer auf d4 an, mit Lc5 oder Df6.',
    'Schwarz greift deinen Bauern auf e4 an, mit Sf6 und Lb4.',
    'Schwarz möchte irgendwann d7-d5 spielen und sich damit befreien.',
  ],
  structure: {
    fen: 'r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4',
    text: 'Dein e-Bauer gegen den d-Bauern von Schwarz. Die d-Linie ist für deine Dame und deinen Turm halb offen, das heißt: Kein eigener Bauer steht dort im Weg. Schwarz hat dafür die halb offene e-Linie gegen deinen Bauern auf e4.',
  },
  traps: [
    { title: 'Springergabel auf c7', text: 'Schwarz jagt mit der Dame Bauern. Du springst nach b5 und drohst Sxc7 mit Schach und Angriff auf den Turm.', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2 Qxe4 Nb5 Bxc3+ bxc3 Kd8 O-O' },
    { title: 'Seekadettenmatt', text: 'Schwarz fesselt deinen Springer zu früh. Du nimmst trotzdem auf e5. Schlägt Schwarz deine Dame, bist du mit drei kleinen Figuren schneller.', moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#' },
  ],
  lines: [
    {
      id: 'sco-1', name: 'Hauptvariante mit Lc5', section: 'haupt', when: 'Schwarz greift deinen Springer mit dem Läufer an.',
      moves: `e4 {Du nimmst die Mitte und machst Platz für Läufer und Dame.} e5
        Nf3 {Entwickelt eine Figur und greift sofort den Bauern e5 an.} Nc6
        d4 {Du öffnest die Mitte, solange du schneller entwickelt bist.} exd4
        Nxd4 {Der Springer steht stark in der Mitte.} Bc5
        Be3 {Deckt den Springer. Außerdem droht jetzt Sxc6 mit Angriff auf den Läufer c5.} Qf6
        c3 {Noch einmal gedeckt: Der Springer d4 wackelt nicht mehr.} Nge7
        Bc4 {Der Läufer zielt auf f7, den schwächsten Punkt bei Schwarz.} O-O
        O-O {König in Sicherheit, Turm im Spiel.}`,
    },
    {
      id: 'sco-2', name: 'Schwarz spielt 4…Sf6', section: 'haupt', when: 'Schwarz greift deinen Bauern e4 an statt deinen Springer.',
      moves: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6
        Nxc6 {Erst tauschen, damit der Springer c6 das Feld e5 nicht mehr angreift.} bxc6
        e5 {Der Bauer verjagt den Springer und gewinnt Raum.} Qe7
        Qe2 {Deckt den Bauern e5. Der Springer f6 ist weiter angegriffen.} Nd5
        c4 {Noch ein Bauernzug mit Angriff: Der Springer muss wieder weg.} Ba6
        b3 {Deckt c4 ein zweites Mal und macht dem Läufer Platz auf b2.}`,
    },
    {
      id: 'sco-3', name: 'Schwarz tauscht auf d4', section: 'haupt', when: 'Schwarz schlägt deinen Springer auf d4. Das machen viele Anfänger.',
      moves: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4
        Qxd4 {Deine Dame steht stark in der Mitte, und der Springer von c6 ist weg und kann sie nicht mehr vertreiben.} d6
        Nc3 {Entwickeln und das Feld d5 kontrollieren.} Nf6
        Bc4 {Läufer auf die aktive Diagonale Richtung f7.} Be7
        O-O {Erst der König in Sicherheit.} O-O
        Bf4 {Alle leichten Figuren sind im Spiel. Du bist besser entwickelt.}`,
    },
    {
      id: 'sco-4', name: 'Frühe Dame auf h4 bestrafen', section: 'strafe', when: 'Schwarz bringt die Dame früh heraus und greift e4 an.', gambit: true,
      moves: `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4
        Nc3 {Deckt e4 und entwickelt. Du reagierst ruhig.} Bb4
        Be2 {Du lässt den Bauern e4 stehen. Nimmt die Dame ihn, wird sie zur Zielscheibe.} Qxe4
        Nb5 {Droht Sxc7 mit Schach und Angriff auf den Turm a8.} Bxc3+
        bxc3 {Zurückschlagen. Der Springer b5 steht weiter bedrohlich.} Kd8
        O-O {Der schwarze König steckt in der Mitte fest. Als Nächstes kommt der Turm nach e1. Zieht dann der Läufer von e2 weg, greift der Turm die Dame an.}`,
    },
    {
      id: 'sco-5', name: 'Schwarz stützt mit 3…d6', section: 'haupt', when: 'Schwarz schlägt nicht auf d4, sondern deckt e5 mit dem Bauern.',
      moves: `e4 e5 Nf3 Nc6 d4 d6
        dxe5 {Schlagen öffnet die d-Linie. Schwarz muss sich entscheiden.} dxe5
        Qxd8+ {Damentausch mit Schach. Nun fehlt Schwarz ein Verteidiger für e5.} Nxd8
        Nxe5 {Ein gesunder Mehrbauer: Der Springer hat auf d8 geschlagen und deckt e5 nicht mehr. Nimmt Schwarz mit dem König, lass e5 stehen.} f6
        Nf3 {Zurück in Sicherheit. Der Mehrbauer bleibt.} Bd7
        Nc3 {In Ruhe weiter entwickeln. Mit einem Bauern mehr hast du es nicht eilig.}`,
    },
    {
      id: 'sco-6', name: 'Schwarz spielt 2…d6', section: 'anti', when: 'Schwarz deckt e5 mit dem d-Bauern statt mit dem Springer.',
      moves: `e4 e5 Nf3 d6
        d4 {Auch hier: Die Mitte sofort angreifen.} exd4
        Nxd4 {Der Springer steht in der Mitte, du hast mehr Raum.} Nf6
        Nc3 {Deckt e4 und entwickelt.} Be7
        Bf4 {Läufer auf ein aktives Feld, der Weg zur langen Rochade wird frei.} O-O
        Qd2 {Jetzt kannst du lang rochieren und hast die Türme schnell in der Mitte.}`,
    },
    {
      id: 'sco-7', name: 'Schwarz spielt 2…Sf6', section: 'anti', when: 'Schwarz greift deinen Bauern e4 an, statt seinen zu decken.',
      moves: `e4 e5 Nf3 Nf6
        Nxe5 {Nimm den Bauern. Er war nicht gedeckt.} d6
        Nf3 {Der Springer geht zurück. Auf e4 kann Schwarz nun den Bauern zurückholen.} Nxe4
        d4 {Mitte besetzen und den Läufer befreien.} d5
        Bd3 {Entwickeln und den vorgerückten Springer angreifen.} Be7
        O-O {König sicher, der Turm schaut bald auf die e-Linie.}`,
    },
    {
      id: 'sco-8', name: 'Fehler bestrafen: 3…Sxe4?', section: 'strafe', when: 'Nach 2…Sf6 nimmst du auf e5, und dann schlägt Schwarz sofort auf e4 zurück. Das ist ein Fehler.',
      moves: `e4 e5 Nf3 Nf6 Nxe5 Nxe4
        Qe2 {Greift den Springer an. Zieht er weg, gewinnt der Springer e5 mit einem Abzugsschach die Dame.} Nf6
        Nc6+ {Abzug: Deine Dame gibt Schach, und der Springer greift gleichzeitig die Dame an.} Be7
        Nxd8 {Die Dame ist gewonnen.}`,
    },
    {
      id: 'sco-9', name: 'Gegen Sizilianisch (1…c5)', section: 'anti', when: 'Schwarz antwortet auf 1. e4 mit dem c-Bauern.',
      moves: `e4 c5
        c3 {Einfach und gut: Du bereitest d4 vor und bekommst eine starke Mitte.} Nf6
        e5 {Der Bauer verjagt den Springer.} Nd5
        d4 {Wie geplant: zwei Bauern in der Mitte.} cxd4
        Nf3 {Du musst nicht sofort zurückschlagen. Entwickeln ist genauer.} Nc6
        cxd4 {Jetzt steht deine Mitte.} d6
        Bc4 {Greift den Springer d5 an und zielt auf f7.}`,
    },
    {
      id: 'sco-10', name: 'Gegen Sizilianisch mit 2…d5', section: 'anti', when: 'Schwarz greift nach 2. c3 sofort deinen Bauern e4 an.',
      moves: `e4 c5 c3 d5
        exd5 {Tauschen. Die schwarze Dame muss früh heraus.} Qxd5
        d4 {Du kannst die Mitte besetzen, weil dein Bauer auf c3 den Bauern auf d4 deckt.} Nf6
        Nf3 {Entwickeln und d4 decken.} e6
        Bd3 {Der Läufer blickt Richtung Königsflügel.} Nc6
        O-O {Du bist fertig für das Mittelspiel.}`,
    },
    {
      id: 'sco-11', name: 'Gegen Französisch (1…e6)', section: 'anti', when: 'Schwarz spielt 1…e6 und 2…d5.',
      moves: `e4 e6
        d4 {Schwarz lässt dich die Mitte besetzen, also nimm sie.} d5
        exd5 {Die einfachste Antwort: Der Tausch macht die Stellung übersichtlich.} exd5
        Nf3 {Entwickeln und bald rochieren.} Nf6
        Bd3 {Der Läufer schaut auf h7.} Bd6
        O-O {König in Sicherheit.} O-O
        Bg5 {Fesselt den Springer an die Dame.}`,
    },
    {
      id: 'sco-12', name: 'Gegen Caro-Kann (1…c6)', section: 'anti', when: 'Schwarz spielt 1…c6 und 2…d5.',
      moves: `e4 c6
        d4 {Mitte besetzen.} d5
        exd5 {Auch hier ist der Tausch am einfachsten.} cxd5
        Bd3 {Bevor Schwarz seinen Läufer nach f5 bringt, nimmst du ihm dieses Feld.} Nc6
        c3 {Deckt d4 sicher.} Nf6
        Bf4 {Der Läufer steht außerhalb der Bauernkette aktiv.} Bg4
        Qb3 {Greift den Bauern b7 an, den der Läufer verlassen hat.}`,
    },
    {
      id: 'sco-13', name: 'Gegen Skandinavisch (1…d5)', section: 'anti', when: 'Schwarz greift sofort mit 1…d5 an.',
      moves: `e4 d5
        exd5 {Nimm den Bauern. Die Dame muss zurückschlagen.} Qxd5
        Nc3 {Entwickeln mit Angriff auf die Dame. So gewinnst du Zeit.} Qa5
        d4 {Mitte besetzen und dem Läufer c1 Platz machen.} Nf6
        Nf3 {Weiter entwickeln.} Bf5
        Bc4 {Aktiver Läufer Richtung f7.} e6
        Bd2 {Droht, den Springer mit Angriff auf die Dame wegzuziehen.}`,
    },
    {
      id: 'sco-14', name: 'Gegen 1…d6 und 1…g6', section: 'anti', when: 'Schwarz überlässt dir die Mitte und stellt den Läufer nach g7.',
      moves: `e4 d6
        d4 {Zwei Bauern in der Mitte. Mehr kann man sich nicht wünschen.} Nf6
        Nc3 {Deckt e4.} g6
        Nf3 {Einfach entwickeln, keine Abenteuer.} Bg7
        Be2 {Bereitet die Rochade vor.} O-O
        O-O {Du hast mehr Raum und eine sichere Stellung.}`,
    },
  ],
}
