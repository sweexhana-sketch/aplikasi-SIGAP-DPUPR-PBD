// IndexedDB kecil tanpa dependensi: antrian laporan offline + cache data (proyek, DKH, profil).
const DB_NAME = "sigap-offline";
const DB_VERSION = 1;
export const STORE_ANTRIAN = "antrian_laporan";
export const STORE_CACHE = "cache";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ANTRIAN)) db.createObjectStore(STORE_ANTRIAN, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const idb = {
  put: <T>(store: string, value: T, key?: IDBValidKey) =>
    run(store, "readwrite", (s) => (key === undefined ? s.put(value) : s.put(value, key))),
  get: <T>(store: string, key: IDBValidKey) => run<T | undefined>(store, "readonly", (s) => s.get(key)),
  getAll: <T>(store: string) => run<T[]>(store, "readonly", (s) => s.getAll()),
  delete: (store: string, key: IDBValidKey) => run(store, "readwrite", (s) => s.delete(key)),
  count: (store: string) => run<number>(store, "readonly", (s) => s.count()),
};

// Cache sederhana berbasis kunci
export const cache = {
  set: (key: string, value: unknown) => idb.put(STORE_CACHE, { value, savedAt: Date.now() }, key).catch(() => undefined),
  get: async <T>(key: string): Promise<T | undefined> => {
    try {
      const row = await idb.get<{ value: T }>(STORE_CACHE, key);
      return row?.value;
    } catch {
      return undefined;
    }
  },
};
