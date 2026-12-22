/** OpeningTags der Lichess-Aufgaben je Eröffnung im Trainer. */
export const OPENING_TAGS: Record<string, string[]> = {
  schottisch: ['Scotch_Game'],
  london: ['Queens_Pawn_Game_London_System', 'Indian_Defense_London_System', 'London_System', 'Queens_Pawn_Game_Accelerated_London_System'],
  'caro-kann': ['Caro-Kann_Defense'],
  damengambit_abgelehnt: ['Queens_Gambit_Declined'],
  italienisch: ['Italian_Game'],
  koenigsindisch: ['Kings_Indian_Defense'],
  spanisch: ['Ruy_Lopez'],
  damengambit: ['Queens_Gambit_Accepted', 'Queens_Gambit'],
  sizilianisch: ['Sicilian_Defense'],
  franzoesisch: ['French_Defense'],
  offen: ['Italian_Game', 'Kings_Pawn_Game', 'Petrovs_Defense', 'Vienna_Game', 'Kings_Gambit_Accepted'],
  slawisch: ['Slav_Defense'],
}
