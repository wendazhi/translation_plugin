import type { WordEntry, UserConfig } from '@translation-plugin/shared-types';

const DB_NAME = 'TranslationPluginDB';
const DB_VERSION = 1;

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('words')) {
        const wordsStore = db.createObjectStore('words', { keyPath: 'id' });
        wordsStore.createIndex('word', 'word', { unique: false });
        wordsStore.createIndex('timestamp', 'timestamp', { unique: false });
        wordsStore.createIndex('tags', 'tags', { unique: false, multiEntry: true });
        wordsStore.createIndex('isDeleted', 'isDeleted', { unique: false });
      }
      if (!db.objectStoreNames.contains('config')) {
        db.createObjectStore('config', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

export async function getWord(id: string): Promise<WordEntry | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readonly');
    const store = tx.objectStore('words');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWord(entry: WordEntry): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readwrite');
    const store = tx.objectStore('words');
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function searchWords(query: string, tags?: string[]): Promise<WordEntry[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readonly');
    const store = tx.objectStore('words');
    const req = store.openCursor();
    const results: WordEntry[] = [];
    req.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest).result;
      if (!cursor) {
        resolve(results);
        return;
      }
      const entry: WordEntry = cursor.value;
      if (!entry.isDeleted && entry.word.toLowerCase().includes(query.toLowerCase())) {
        if (!tags || tags.length === 0 || tags.some((t) => entry.tags.includes(t))) {
          results.push(entry);
        }
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getConfig(): Promise<UserConfig | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('config', 'readonly');
    const store = tx.objectStore('config');
    const req = store.get('userConfig');
    req.onsuccess = () => resolve(req.result?.value);
    req.onerror = () => reject(req.error);
  });
}

export async function setConfig(config: UserConfig): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('config', 'readwrite');
    const store = tx.objectStore('config');
    const req = store.put({ key: 'userConfig', value: config });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueSync(entryId: string, operation: 'save' | 'delete'): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('syncQueue', 'readwrite');
    const store = tx.objectStore('syncQueue');
    const req = store.add({ entryId, operation, timestamp: Date.now() });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
