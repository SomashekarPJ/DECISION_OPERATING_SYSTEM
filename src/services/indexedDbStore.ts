import { ColumnarDataset, DatasetMeta } from '../types/engine.ts';

const DB_NAME = 'decision_os_columnar_db';
const DB_VERSION = 1;
const STORE_DATASETS = 'datasets';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATASETS)) {
        db.createObjectStore(STORE_DATASETS, { keyPath: 'meta.id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function saveDatasetToIdb(dataset: ColumnarDataset): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DATASETS, 'readwrite');
    const store = tx.objectStore(STORE_DATASETS);
    // Structured clone preserves Float64Array / Uint32Array natively without JSON overhead
    store.put(dataset);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to persist dataset to IndexedDB.'));
    };
  });
}

export async function loadDatasetFromIdb(id: string): Promise<ColumnarDataset | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readonly');
      const store = tx.objectStore(STORE_DATASETS);
      const req = store.get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as ColumnarDataset) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read dataset from IndexedDB.'));
      };
    });
  } catch {
    return null;
  }
}

export async function listDatasetMetasFromIdb(): Promise<DatasetMeta[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readonly');
      const store = tx.objectStore(STORE_DATASETS);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        const records = (req.result as ColumnarDataset[]) || [];
        resolve(records.map((r) => r.meta));
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to list datasets from IndexedDB.'));
      };
    });
  } catch {
    return [];
  }
}

export async function deleteDatasetFromIdb(id: string): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, 'readwrite');
      const store = tx.objectStore(STORE_DATASETS);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Failed to delete dataset from IndexedDB.'));
      };
    });
  } catch {
    // Ignore cleanup failures gracefully
  }
}
