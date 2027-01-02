import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, indexedDBLocalPersistence,
  initializeAuth, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth'
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, runTransaction, startAfter, where, writeBatch, type QueryDocumentSnapshot } from 'firebase/firestore/lite'
import type { KontoConfig } from '../konto-config'
import { pack, unpack } from './pack'
import type { Remote, RemoteDoc } from './sync'

/** Einzige Stelle, die Firebase kennt. Wird erst geladen, wenn Konten gebraucht werden. */
export function connect(config: KontoConfig, emulator: boolean) {
  const app = initializeApp(config)
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  auth.languageCode = 'de'
  const store = getFirestore(app)
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(store, '127.0.0.1', 8085)
  }
  const head = (uid: string) => doc(store, 'konten', uid)
  const data = (uid: string) => collection(store, 'konten', uid, 'daten')
  const PAGE = 150

  const remote = (uid: string): Remote => ({
    head: async () => ((await getDoc(head(uid))).data()?.rev as number | undefined) ?? 0,
    changes: async (since, onPage) => {
      let last: QueryDocumentSnapshot | undefined
      for (;;) {
        const s = await getDocs(query(data(uid), where('rev', '>', since), orderBy('rev'), ...(last ? [startAfter(last)] : []), limit(PAGE)))
        if (s.empty) return
        await onPage(await Promise.all(s.docs.map(async (x) => {
          const d = x.data().d as string | null
          return { id: decodeURIComponent(x.id), d: d && (await unpack(d)) }
        })))
        if (s.size < PAGE) return
        last = s.docs.at(-1)
      }
    },
    exists: async () => {
      // Wird das Konto gerade erst gelöscht, ist die Anmeldung einen Moment länger gültig als die Daten.
      await new Promise((r) => setTimeout(r, 8000))
      try {
        await auth.currentUser?.reload() // fragt bei der Anmeldung nach, ob es den Nutzer noch gibt
      } catch (e) {
        if (/user-token-expired|user-not-found|user-disabled/.test((e as { code?: string }).code ?? '')) return false
        throw e
      }
      return auth.currentUser?.uid === uid
    },
    push: async (base, docs: RemoteDoc[]) => {
      const packed = await Promise.all(docs.map(async (x) => ({ ...x, d: x.d && (await pack(x.d)) })))
      return runTransaction(store, async (tx) => {
        const now = ((await tx.get(head(uid))).data()?.rev as number | undefined) ?? 0
        if (now !== base) return null
        const rev = base + 1
        tx.set(head(uid), { rev })
        for (const x of packed) {
          const at = doc(data(uid), encodeURIComponent(x.id))
          if (x.purge) tx.delete(at)
          else tx.set(at, { rev, d: x.d })
        }
        return rev
      })
    },
  })

  return {
    remote,
    watch: (cb: (u: { uid: string; email: string } | null) => void) => onAuthStateChanged(auth, (u: User | null) => cb(u && { uid: u.uid, email: u.email ?? '' })),
    register: async (email: string, password: string) => { await createUserWithEmailAndPassword(auth, email, password) },
    login: async (email: string, password: string) => { await signInWithEmailAndPassword(auth, email, password) },
    logout: () => signOut(auth),
    resetPassword: (email: string) => sendPasswordResetEmail(auth, email),
    confirmPassword: async (password: string) => {
      const u = auth.currentUser!
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, password))
    },
    /** Löscht erst alle Daten, dann das Konto selbst. */
    remove: async () => {
      const u = auth.currentUser!
      const empty = async () => {
        for (;;) {
          const s = await getDocs(query(data(u.uid), limit(400)))
          if (s.empty) return
          const b = writeBatch(store)
          s.docs.forEach((x) => b.delete(x.ref))
          await b.commit()
        }
      }
      await empty()
      await deleteDoc(head(u.uid))
      await empty() // was ein anderes Gerät währenddessen noch gespeichert hat
      await deleteUser(u)
    },
  }
}
export type Cloud = ReturnType<typeof connect>
