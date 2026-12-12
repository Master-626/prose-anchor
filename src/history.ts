import type { Fact } from './facts'
import type { Mode } from './settings'

export type HistoryEntry = {
  id: number
  savedAt: number
  input: string
  result: { text: string; canned: boolean }
  custom: Fact[]
  unlocked: string[]
  mode: Mode
}

async function historyTransaction(
  change?: (store: IDBObjectStore) => void,
): Promise<HistoryEntry[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('prose-anchor.history', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('sessions', change ? 'readwrite' : 'readonly')
      const store = transaction.objectStore('sessions')
      transaction.onabort = () => reject(transaction.error)
      change?.(store)
      const request = store.getAll()
      transaction.oncomplete = () => {
        const entries = request.result as HistoryEntry[]
        resolve(entries.sort((a, b) => b.id - a.id))
      }
    })
  } finally {
    db.close()
  }
}

export function listHistory() {
  return historyTransaction()
}

export function saveHistory(entry: Omit<HistoryEntry, 'id' | 'savedAt'>) {
  const session = { ...entry, savedAt: Date.now() }
  return historyTransaction((store) => store.add(session))
}

export function deleteHistory(id: number) {
  return historyTransaction((store) => store.delete(id))
}

export function clearHistory() {
  return historyTransaction((store) => store.clear())
}
