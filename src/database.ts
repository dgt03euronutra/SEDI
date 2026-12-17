import { createInitialState } from './data';
import type { SediRepository, SediState } from './models';

const DATABASE_NAME = 'sedi-local';
const DATABASE_VERSION = 1;
const STATE_STORE = 'workspace';
const STATE_KEY = 'advenion';

export class IndexedDbSediRepository implements SediRepository {
  private databasePromise: Promise<IDBDatabase> | null = null;

  async load(): Promise<SediState> {
    const database = await this.openDatabase();
    const stored = await new Promise<SediState | undefined>((resolve, reject) => {
      const request = database.transaction(STATE_STORE, 'readonly').objectStore(STATE_STORE).get(STATE_KEY);
      request.onsuccess = () => resolve(request.result as SediState | undefined);
      request.onerror = () => reject(request.error);
    });

    if (stored) return stored;
    const initial = createInitialState();
    await this.save(initial);
    return initial;
  }

  async save(state: SediState): Promise<void> {
    const database = await this.openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STATE_STORE, 'readwrite');
      transaction.objectStore(STATE_STORE).put(state, STATE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (!this.databasePromise) {
      this.databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STATE_STORE)) {
            request.result.createObjectStore(STATE_STORE);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('La base de datos local está bloqueada por otra pestaña.'));
      });
    }
    return this.databasePromise;
  }
}
