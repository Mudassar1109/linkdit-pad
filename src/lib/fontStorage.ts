import type { FontEntry } from "../store/useFontStore";

export type FontCategory = FontEntry["category"];
export type FontFormat = "truetype" | "opentype";

/**
 * One imported font as it lives on disk. Deliberately stores the raw glyph data
 * rather than a base64 data URI: base64 inflates a 10 MB Nastaliq face to ~13.7
 * MB and IndexedDB, unlike localStorage, has no 5 MB per-origin ceiling.
 */
export interface StoredFontRecord {
  family: string;
  category: FontCategory;
  format: FontFormat;
  bytes: ArrayBuffer;
  fileName: string;
  importedAt: number;
}

const DB_NAME = "linkdit-pad-fonts";
const DB_VERSION = 1;
const STORE_NAME = "imported-fonts";
/**
 * The key a previous version of the app wrote base64 fonts into. Kept only so
 * `migrateLegacyFonts` can rescue the handful of files that fit under the old
 * quota; nothing writes here any more.
 */
const LEGACY_STORAGE_KEY = "linkdit-pad-imported-fonts";

/**
 * Upper bound for an imported file. Nastaliq faces are unusually heavy — the
 * Jameel Noori face alone is ~10 MB — so this is generous enough not to reject
 * a legitimate font while still refusing something absurd before we try to hold
 * it in memory and persist it.
 */
export const MAX_FONT_BYTES = 50 * 1024 * 1024;
export const MAX_FONT_SIZE_LABEL = "50 MB";

let dbPromise: Promise<IDBDatabase> | null = null;

export function isFontStorageAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "family" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open the font database."));
    request.onblocked = () =>
      reject(new Error("The font database is blocked by another window."));
  });
  return dbPromise;
}

function withStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, mode);
        let request: IDBRequest<T>;
        try {
          request = work(transaction.objectStore(STORE_NAME));
        } catch (err) {
          reject(err);
          return;
        }
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = () =>
          reject(transaction.error ?? new Error("The font database request failed."));
        transaction.onabort = () =>
          reject(transaction.error ?? new Error("The font database request was aborted."));
      })
  );
}

export async function getStoredFonts(): Promise<StoredFontRecord[]> {
  if (!isFontStorageAvailable()) return [];
  try {
    const records = await withStore<StoredFontRecord[]>("readonly", (store) =>
      store.getAll() as IDBRequest<StoredFontRecord[]>
    );
    return records.sort((a, b) => a.importedAt - b.importedAt);
  } catch {
    return [];
  }
}

export async function putStoredFont(record: StoredFontRecord): Promise<void> {
  if (!isFontStorageAvailable()) {
    throw new Error("This environment does not provide IndexedDB storage.");
  }
  await withStore("readwrite", (store) => store.put(record));
}

export async function deleteStoredFont(family: string): Promise<void> {
  if (!isFontStorageAvailable()) return;
  await withStore("readwrite", (store) => store.delete(family));
}

function isQuotaError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "QuotaExceededError";
  }
  return error instanceof Error && error.name === "QuotaExceededError";
}

export { isQuotaError };

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export function fontDataUri(bytes: ArrayBuffer, format: FontFormat): string {
  const mime = format === "truetype" ? "font/ttf" : "font/otf";
  return `data:${mime};base64,${arrayBufferToBase64(bytes)}`;
}

function base64ToArrayBuffer(dataUri: string): ArrayBuffer | null {
  const comma = dataUri.indexOf(",");
  if (comma < 0) return null;
  try {
    const binary = atob(dataUri.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  } catch {
    return null;
  }
}

interface LegacyImportedFont {
  family?: string;
  category?: FontCategory;
  data?: string;
  format?: FontFormat;
}

/**
 * Move any fonts persisted by the old localStorage scheme into IndexedDB, then
 * drop the old key. Runs on every startup and is a no-op once the key is gone.
 * Nothing is removed from the legacy store until every record has been copied,
 * so a failure part-way cannot lose a font that previously loaded fine.
 */
export async function migrateLegacyFonts(): Promise<void> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;

  let legacy: LegacyImportedFont[] = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) legacy = parsed as LegacyImportedFont[];
  } catch {
    legacy = [];
  }

  const existing = new Set((await getStoredFonts()).map((record) => record.family));
  for (const entry of legacy) {
    if (!entry?.family || typeof entry.data !== "string") continue;
    if (existing.has(entry.family)) continue;
    const bytes = base64ToArrayBuffer(entry.data);
    if (!bytes || bytes.byteLength === 0) continue;
    try {
      await putStoredFont({
        family: entry.family,
        category: entry.category ?? "other",
        format: entry.format ?? "truetype",
        bytes,
        fileName: entry.family,
        importedAt: Date.now(),
      });
      existing.add(entry.family);
    } catch {
      // Keep the legacy copy; something in the new store is unhealthy and the
      // old data may be the only surviving reference to the font.
      return;
    }
  }

  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Nothing more we can do; the records are safely in IndexedDB.
  }
}
