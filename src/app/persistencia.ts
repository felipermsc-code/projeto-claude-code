/**
 * Salvamento automático no navegador via IndexedDB (comporta bases
 * topográficas grandes, ao contrário do localStorage, limitado a ~5 MB).
 */
const BANCO = 'rede-esgoto'
const LOJA = 'projetos'
const CHAVE = 'atual'
const CHAVE_LOCAL_ANTIGA = 'rede-esgoto:projeto'

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(BANCO, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => falha(r.error)
  })
}

export async function salvarLocal(valor: unknown): Promise<boolean> {
  try {
    const db = await abrir()
    await new Promise<void>((ok, falha) => {
      const tx = db.transaction(LOJA, 'readwrite')
      tx.objectStore(LOJA).put(valor, CHAVE)
      tx.oncomplete = () => ok()
      tx.onerror = () => falha(tx.error)
    })
    db.close()
    return true
  } catch {
    return false
  }
}

export async function carregarLocal<T>(): Promise<T | null> {
  try {
    const db = await abrir()
    const v = await new Promise<T | undefined>((ok, falha) => {
      const r = db.transaction(LOJA, 'readonly').objectStore(LOJA).get(CHAVE)
      r.onsuccess = () => ok(r.result as T | undefined)
      r.onerror = () => falha(r.error)
    })
    db.close()
    if (v) return v
  } catch {
    /* IndexedDB indisponível: tenta o formato antigo */
  }
  try {
    const s = localStorage.getItem(CHAVE_LOCAL_ANTIGA)
    if (s) return JSON.parse(s) as T
  } catch {
    /* sem armazenamento */
  }
  return null
}
