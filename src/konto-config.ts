/**
 * Zugang zum Firebase-Projekt, in dem die Konten liegen. Einrichtung: README, Abschnitt „Konten“.
 * Diese Werte sind nicht geheim: Sie stehen in jeder Firebase-Web-App offen im Code.
 * Geschützt werden die Daten durch das Passwort und die Regeln in `firestore.rules`.
 * Steht hier null, zeigt die App nichts von Konten.
 */
export interface KontoConfig { apiKey: string; authDomain: string; projectId: string; appId?: string }

export const kontoConfig: KontoConfig | null = {
  apiKey: 'AIzaSyCuPXL6zTtOewvaZq4cAAeVbtXoc2L027A',
  authDomain: 'chess-f6f8b.firebaseapp.com',
  projectId: 'chess-f6f8b',
  appId: '1:1010864533203:web:985e737032b3b58a7d6e26',
}
