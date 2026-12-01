import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit as fsLimit,
  onSnapshot,
  orderBy as fsOrderBy,
  query,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc,
  where as fsWhere,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';
import { getFirebaseServices } from '@/config/firebase.config';
import type { CollectionEntityMap, CollectionName } from '@/types';
import type {
  BatchOperation,
  IDataRepository,
  ITransactionContext,
  PagedResult,
  QueryOptions,
} from './repository.interface';

const FIRESTORE_BATCH_LIMIT = 500;

function buildConstraints<T>(options?: QueryOptions<T>): QueryConstraint[] {
  const constraints: QueryConstraint[] = [];
  if (options?.where) {
    for (const w of options.where) {
      constraints.push(fsWhere(w.field, w.op, w.value));
    }
  }
  if (options?.orderBy) {
    const list = Array.isArray(options.orderBy)
      ? options.orderBy
      : [options.orderBy];
    for (const ob of list) {
      constraints.push(fsOrderBy(ob.field, ob.direction));
    }
  }
  if (options?.limit && options.limit > 0) {
    constraints.push(fsLimit(options.limit));
  }
  return constraints;
}

export async function uploadDataUrlToStorage(
  path: string,
  dataUrl: string
): Promise<string> {
  if (!dataUrl.startsWith('data:')) {
    return dataUrl;
  }
  const { storage } = getFirebaseServices();
  const storageRef = ref(storage, path);
  await uploadString(storageRef, dataUrl, 'data_url');
  return getDownloadURL(storageRef);
}

export class FirebaseAdapter implements IDataRepository {
  async init(): Promise<void> {
    getFirebaseServices();
  }

  isMemoryFallback(): boolean {
    return false;
  }

  async get<K extends CollectionName>(
    colName: K,
    id: string
  ): Promise<CollectionEntityMap[K] | null> {
    const { db } = getFirebaseServices();
    const snap = await getDoc(doc(db, colName, id));
    if (!snap.exists()) return null;
    return snap.data() as CollectionEntityMap[K];
  }

  async list<K extends CollectionName>(
    colName: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K][]> {
    const { db } = getFirebaseServices();
    const colRef = collection(db, colName);
    const constraints = buildConstraints(options);
    const q = constraints.length > 0 ? query(colRef, ...constraints) : colRef;
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CollectionEntityMap[K]);
  }

  async listPaged<K extends CollectionName>(
    colName: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<PagedResult<CollectionEntityMap[K]>> {
    const { db } = getFirebaseServices();
    const colRef = collection(db, colName);
    const pageLimit = options?.limit ?? 25;
    const constraints = buildConstraints({ ...options, limit: pageLimit + 1 });

    if (options?.cursor) {
      const cursorSnap = await getDoc(doc(db, colName, options.cursor));
      if (cursorSnap.exists()) {
        constraints.push(startAfter(cursorSnap));
      }
    }

    const q = query(colRef, ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageLimit;
    const sliced = hasMore ? snap.docs.slice(0, pageLimit) : snap.docs;
    const items = sliced.map((d) => d.data() as CollectionEntityMap[K]);
    const nextCursor = hasMore ? sliced[sliced.length - 1]!.id : null;

    return {
      items,
      nextCursor,
      total: items.length,
    };
  }

  async create<K extends CollectionName>(
    colName: K,
    data: CollectionEntityMap[K]
  ): Promise<CollectionEntityMap[K]> {
    const { db } = getFirebaseServices();
    const id = (data as { id: string }).id;
    await setDoc(doc(db, colName, id), data as DocumentData);
    return data;
  }

  async update<K extends CollectionName>(
    colName: K,
    id: string,
    patch: Partial<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K]> {
    const { db } = getFirebaseServices();
    const docRef = doc(db, colName, id);
    await updateDoc(docRef, patch as DocumentData);
    const updated = await getDoc(docRef);
    return updated.data() as CollectionEntityMap[K];
  }

  async delete<K extends CollectionName>(colName: K, id: string): Promise<void> {
    const { db } = getFirebaseServices();
    await deleteDoc(doc(db, colName, id));
  }

  async batchWrite(operations: BatchOperation[]): Promise<void> {
    if (operations.length === 0) return;
    const { db } = getFirebaseServices();

    for (let i = 0; i < operations.length; i += FIRESTORE_BATCH_LIMIT) {
      const chunk = operations.slice(i, i + FIRESTORE_BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.type === 'create') {
          const id = (op.data as { id: string }).id;
          batch.set(doc(db, op.collection, id), op.data as DocumentData);
        } else if (op.type === 'update') {
          batch.update(
            doc(db, op.collection, op.id),
            op.patch as DocumentData
          );
        } else {
          batch.delete(doc(db, op.collection, op.id));
        }
      }
      await batch.commit();
    }
  }

  async nextSequence(key: string): Promise<number> {
    const { db } = getFirebaseServices();
    const counterRef = doc(db, 'counters', key);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists()
        ? ((snap.data() as { nilai_terakhir?: number }).nilai_terakhir ?? 0)
        : 0;
      const next = current + 1;
      tx.set(counterRef, { id: key, nilai_terakhir: next });
      return next;
    });
  }

  async transaction<R>(fn: (tx: ITransactionContext) => Promise<R>): Promise<R> {
    const { db } = getFirebaseServices();
    return runTransaction(db, async (fsTx) => {
      const ctx: ITransactionContext = {
        get: async <K extends CollectionName>(
          colName: K,
          id: string
        ): Promise<CollectionEntityMap[K] | null> => {
          const snap = await fsTx.get(doc(db, colName, id));
          return snap.exists()
            ? (snap.data() as CollectionEntityMap[K])
            : null;
        },
        list: async <K extends CollectionName>(
          colName: K,
          options?: QueryOptions<CollectionEntityMap[K]>
        ): Promise<CollectionEntityMap[K][]> => {
          const colRef = collection(db, colName);
          const constraints = buildConstraints(options);
          const q =
            constraints.length > 0 ? query(colRef, ...constraints) : colRef;
          const snap = await getDocs(q);
          return snap.docs.map((d) => d.data() as CollectionEntityMap[K]);
        },
        create: async <K extends CollectionName>(
          colName: K,
          data: CollectionEntityMap[K]
        ): Promise<CollectionEntityMap[K]> => {
          const id = (data as { id: string }).id;
          fsTx.set(doc(db, colName, id), data as DocumentData);
          return data;
        },
        update: async <K extends CollectionName>(
          colName: K,
          id: string,
          patch: Partial<CollectionEntityMap[K]>
        ): Promise<CollectionEntityMap[K]> => {
          const docRef = doc(db, colName, id);
          const snap = await fsTx.get(docRef);
          const prev = (snap.exists() ? snap.data() : {}) as Record<
            string,
            unknown
          >;
          const merged = {
            ...prev,
            ...patch,
          } as unknown as CollectionEntityMap[K];
          fsTx.update(docRef, patch as DocumentData);
          return merged;
        },
        delete: async <K extends CollectionName>(
          colName: K,
          id: string
        ): Promise<void> => {
          fsTx.delete(doc(db, colName, id));
        },
        nextSequence: async (key: string): Promise<number> => {
          const counterRef = doc(db, 'counters', key);
          const snap = await fsTx.get(counterRef);
          const current = snap.exists()
            ? ((snap.data() as { nilai_terakhir?: number }).nilai_terakhir ??
              0)
            : 0;
          const next = current + 1;
          fsTx.set(counterRef, { id: key, nilai_terakhir: next });
          return next;
        },
      };
      return fn(ctx);
    });
  }

  async exportCollections(
    collections: CollectionName[]
  ): Promise<Partial<Record<CollectionName, unknown[]>>> {
    const result: Partial<Record<CollectionName, unknown[]>> = {};
    for (const colName of collections) {
      result[colName] = await this.list(colName);
    }
    return result;
  }

  async importCollections(
    payload: Partial<Record<CollectionName, unknown[]>>,
    mode: 'replace' | 'merge'
  ): Promise<{ imported: number }> {
    let imported = 0;
    const ops: BatchOperation[] = [];

    for (const [colName, rows] of Object.entries(payload)) {
      if (!Array.isArray(rows)) continue;
      const collectionKey = colName as CollectionName;
      if (mode === 'replace') {
        const existing = await this.list(collectionKey);
        for (const item of existing) {
          ops.push({
            type: 'delete',
            collection: collectionKey,
            id: (item as { id: string }).id,
          });
        }
      }
      for (const row of rows) {
        ops.push({
          type: 'create',
          collection: collectionKey,
          data: row as CollectionEntityMap[typeof collectionKey],
        });
        imported++;
      }
    }

    await this.batchWrite(ops);
    return { imported };
  }

  subscribe<K extends CollectionName>(
    colName: K,
    callback: (items: CollectionEntityMap[K][]) => void
  ): () => void {
    const { db } = getFirebaseServices();
    return onSnapshot(collection(db, colName), (snap) => {
      callback(snap.docs.map((d) => d.data() as CollectionEntityMap[K]));
    });
  }

  async resetToSeed(): Promise<void> {
    throw new Error(
      'resetToSeed() tidak diizinkan pada mode Firebase produksi.'
    );
  }
}
