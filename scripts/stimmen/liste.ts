/** Schreibt, was welcher Coach sprechen soll: { coach: [Sätze] } */
import { COACHES } from '../../src/data/coaches'
import { recordingList } from '../../src/lib/stimme'

process.stdout.write(JSON.stringify(Object.fromEntries(COACHES.map((c) => [c.id, recordingList(c.id)]))))
