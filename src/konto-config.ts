/**
 * Zugang zum Firebase-Projekt, in dem die Konten liegen. Einrichtung: README, Abschnitt „Konten“.
 * Diese Werte sind nicht geheim: Sie stehen in jeder Firebase-Web-App offen im Code.
 * Geschützt werden die Daten durch das Passwort und die Regeln in `firestore.rules`.
 * Solange hier null steht, zeigt die App nichts von Konten.
 */
export interface KontoConfig { apiKey: string; authDomain: string; projectId: string; appId?: string }

export const kontoConfig: KontoConfig | null = null
