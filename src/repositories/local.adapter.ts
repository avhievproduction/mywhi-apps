import { createStore, get as idbGet, set as idbSet } from 'idb-keyval';
import type { CollectionEntityMap, CollectionName, Counter } from '@/types';
import type {
  BatchOperation,
  IDataRepository,
  ITransactionContext,
  OrderByClause,
  PagedResult,
  QueryOptions,
  WhereClause,
} from './repository.interface';
import { generateSeedDatabase } from './seed.data';

const ALL_COLLECTIONS: CollectionName[] = [
  'lembaga_settings',
  'sarpras_ruangan',
  'pengurus',
  'guru',
  'kelas',
  'santri',
  'santri_verifikasi_data',
  'tahun_ajaran',
  'sesi_jam',
  'pembelajaran',
  'ujian_syarat_master',
  'ujian_persyaratan',
  'nilai_rapor',
  'keamanan_perizinan',
  'keamanan_pelanggaran',
  'keamanan_denda',
  'master_biaya',
  'tarif_khusus_biaya',
  'paket_biaya',
  'tagihan_santri',
  'pembayaran_transaksi',
  'pembayaran_transaksi_item',
  'pembayaran_verifikasi_wali',
  'beasiswa',
  'alokasi_setoran',
  'tabungan_rekening',
  'tabungan_mutasi',
  'tabungan_pengajuan_setor',
  'berita',
  'pengumuman',
  'kalender_agenda',
  'pengaduan_saran',
  'doa_harian',
  'users',
  'activity_logs',
  'system_settings',
  'restore_points',
  'counters',
  'notifikasi',
];

const SEED_VERSION_KEY = '__mywhi_seed_version__';
const CURRENT_SEED_VERSION = '1.0.0';

type MemoryStore = Record<CollectionName, Map<string, Record<string, unknown>>>;
type Subscriber = (items: unknown[]) => void;

function cloneDeep<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function matchesWhere<T extends Record<string, unknown>>(
  row: T,
  clauses?: WhereClause<T>[]
): boolean {
  if (!clauses || clauses.length === 0) return true;
  return clauses.every(({ field, op, value }) => {
    const actual = row[field];
    switch (op) {
      case '==':
        return actual === value;
      case '!=':
        return actual !== value;
      case 'in':
        return Array.isArray(value) && value.includes(actual);
      case '>':
        return (actual as number | string) > (value as number | string);
      case '>=':
        return (actual as number | string) >= (value as number | string);
      case '<':
        return (actual as number | string) < (value as number | string);
      case '<=':
        return (actual as number | string) <= (value as number | string);
      default:
        return true;
    }
  });
}

function sortRows<T extends Record<string, unknown>>(
  rows: T[],
  orderBy?: OrderByClause<T> | OrderByClause<T>[]
): T[] {
  if (!orderBy) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
  if (clauses.length === 0) return rows;

  return [...rows].sort((a, b) => {
    for (const { field, direction } of clauses) {
      const av = a[field];
      const bv = b[field];
      if (av === bv) continue;
      if (av == null) return direction === 'asc' ? -1 : 1;
      if (bv == null) return direction === 'asc' ? 1 : -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return direction === 'asc' ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), 'id');
      if (cmp !== 0) return direction === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

export class LocalStorageAdapter implements IDataRepository {
  private memory: MemoryStore;
  private subscribers: Map<CollectionName, Set<Subscriber>> = new Map();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private memoryFallback = false;
  private idbStore: ReturnType<typeof createStore> | null = null;

  constructor() {
    this.memory = this.createEmptyMemory();
    try {
      if (typeof indexedDB !== 'undefined') {
        this.idbStore = createStore('mywhi-local-db', 'collections');
      } else {
        this.memoryFallback = true;
      }
    } catch {
      this.memoryFallback = true;
      this.idbStore = null;
    }
  }

  private createEmptyMemory(): MemoryStore {
    const store = {} as MemoryStore;
    for (const col of ALL_COLLECTIONS) {
      store[col] = new Map();
    }
    return store;
  }

  isMemoryFallback(): boolean {
    return this.memoryFallback;
  }

  private async safeIdbGet<T>(key: string): Promise<T | undefined> {
    if (!this.idbStore || this.memoryFallback) return undefined;
    try {
      return await idbGet<T>(key, this.idbStore);
    } catch {
      this.memoryFallback = true;
      return undefined;
    }
  }

  private async safeIdbSet(key: string, val: unknown): Promise<void> {
    if (!this.idbStore || this.memoryFallback) return;
    try {
      await idbSet(key, val, this.idbStore);
    } catch {
      this.memoryFallback = true;
    }
  }

  private async persistCollection(col: CollectionName): Promise<void> {
    const rows = Array.from(this.memory[col].values());
    await this.safeIdbSet(col, rows);
  }

  private notify(col: CollectionName): void {
    const subs = this.subscribers.get(col);
    if (!subs || subs.size === 0) return;
    const rows = Array.from(this.memory[col].values()).map((r) => cloneDeep(r));
    subs.forEach((cb) => cb(rows));
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const existingVersion = await this.safeIdbGet<string>(SEED_VERSION_KEY);
      if (existingVersion) {
        // Load all collections from IndexedDB into memory cache
        for (const col of ALL_COLLECTIONS) {
          const rows = await this.safeIdbGet<Array<Record<string, unknown>>>(col);
          this.memory[col].clear();
          if (Array.isArray(rows)) {
            for (const row of rows) {
              if (row && typeof row.id === 'string') {
                this.memory[col].set(row.id, row);
              }
            }
          }
        }
        // Check if empty (e.g., cleared manually); if users empty, re-seed
        if (this.memory.users.size === 0) {
          await this.seedInternal();
        }
      } else {
        await this.seedInternal();
      }
      this.initialized = true;
    })();

    return this.initPromise;
  }

  private async seedInternal(): Promise<void> {
    const seed = await generateSeedDatabase();
    this.memory = this.createEmptyMemory();
    for (const col of ALL_COLLECTIONS) {
      const rows = (seed[col] ?? []) as unknown as Array<Record<string, unknown>>;
      for (const row of rows) {
        this.memory[col].set(String(row.id), cloneDeep(row));
      }
      await this.persistCollection(col);
    }
    await this.safeIdbSet(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
  }

  async resetToSeed(): Promise<void> {
    await this.seedInternal();
    this.initialized = true;
    for (const col of ALL_COLLECTIONS) {
      this.notify(col);
    }
  }

  async get<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<CollectionEntityMap[K] | null> {
    await this.init();
    const found = this.memory[collection].get(id);
    return found ? cloneDeep(found as unknown as CollectionEntityMap[K]) : null;
  }

  private queryMemory<K extends CollectionName>(
    store: MemoryStore,
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): PagedResult<CollectionEntityMap[K]> {
    const all = Array.from(store[collection].values()) as Array<
      CollectionEntityMap[K] & Record<string, unknown>
    >;
    const filtered = all.filter((r) => matchesWhere(r, options?.where));
    const sorted = sortRows(filtered, options?.orderBy);
    const total = sorted.length;

    let startIndex = 0;
    if (options?.cursor) {
      const cursorIndex = sorted.findIndex(
        (item) => (item as { id: string }).id === options.cursor
      );
      if (cursorIndex >= 0) {
        startIndex = cursorIndex + 1;
      }
    }

    const limit = options?.limit;
    const sliced =
      typeof limit === 'number' && limit > 0
        ? sorted.slice(startIndex, startIndex + limit)
        : sorted.slice(startIndex);

    const hasMore =
      typeof limit === 'number' && limit > 0 && startIndex + limit < sorted.length;
    const lastItem = sliced[sliced.length - 1] as { id: string } | undefined;
    const nextCursor = hasMore && lastItem ? lastItem.id : null;

    return {
      items: sliced.map((item) => cloneDeep(item)),
      nextCursor,
      total,
    };
  }

  async list<K extends CollectionName>(
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K][]> {
    await this.init();
    return this.queryMemory(this.memory, collection, options).items;
  }

  async listPaged<K extends CollectionName>(
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<PagedResult<CollectionEntityMap[K]>> {
    await this.init();
    return this.queryMemory(this.memory, collection, options);
  }

  async create<K extends CollectionName>(
    collection: K,
    data: CollectionEntityMap[K]
  ): Promise<CollectionEntityMap[K]> {
    await this.init();
    const record = cloneDeep(data) as CollectionEntityMap[K] & { id: string };
    this.memory[collection].set(
      record.id,
      record as unknown as Record<string, unknown>
    );
    await this.persistCollection(collection);
    this.notify(collection);
    return cloneDeep(record);
  }

  async update<K extends CollectionName>(
    collection: K,
    id: string,
    patch: Partial<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K]> {
    await this.init();
    const existing = this.memory[collection].get(id);
    if (!existing) {
      throw new Error(`Dokumen ${collection}/${id} tidak ditemukan`);
    }
    const updated = {
      ...cloneDeep(existing),
      ...cloneDeep(patch),
      id,
    } as CollectionEntityMap[K] & Record<string, unknown>;
    this.memory[collection].set(id, updated);
    await this.persistCollection(collection);
    this.notify(collection);
    return cloneDeep(updated);
  }

  async delete<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<void> {
    await this.init();
    this.memory[collection].delete(id);
    await this.persistCollection(collection);
    this.notify(collection);
  }

  async batchWrite(operations: BatchOperation[]): Promise<void> {
    await this.init();
    if (operations.length === 0) return;

    // Clone affected collections first so batch stays atomic on error
    const touched = new Set<CollectionName>();
    const snapshot = new Map<
      CollectionName,
      Map<string, Record<string, unknown>>
    >();

    for (const op of operations) {
      if (!snapshot.has(op.collection)) {
        const mapCopy = new Map<string, Record<string, unknown>>();
        this.memory[op.collection].forEach((v, k) => {
          mapCopy.set(k, cloneDeep(v));
        });
        snapshot.set(op.collection, mapCopy);
      }
      const colMap = snapshot.get(op.collection)!;
      if (op.type === 'create') {
        const rec = cloneDeep(op.data) as unknown as Record<string, unknown>;
        colMap.set(String(rec.id), rec);
      } else if (op.type === 'update') {
        const existing = colMap.get(op.id);
        if (!existing) {
          throw new Error(`Batch update gagal: ${op.collection}/${op.id} tidak ditemukan`);
        }
        colMap.set(op.id, {
          ...existing,
          ...cloneDeep(op.patch as Record<string, unknown>),
          id: op.id,
        });
      } else if (op.type === 'delete') {
        colMap.delete(op.id);
      }
      touched.add(op.collection);
    }

    // Commit snapshot into memory & persist
    for (const col of touched) {
      this.memory[col] = snapshot.get(col)!;
      await this.persistCollection(col);
      this.notify(col);
    }
  }

  async nextSequence(key: string): Promise<number> {
    await this.init();
    const current = this.memory.counters.get(key) as Counter | undefined;
    const nextVal = (current?.nilai_terakhir ?? 0) + 1;
    this.memory.counters.set(key, {
      id: key,
      nilai_terakhir: nextVal,
    });
    await this.persistCollection('counters');
    this.notify('counters');
    return nextVal;
  }

  async transaction<R>(fn: (tx: ITransactionContext) => Promise<R>): Promise<R> {
    await this.init();
    const stagedMemory = this.createEmptyMemory();
    for (const col of ALL_COLLECTIONS) {
      this.memory[col].forEach((v, k) => {
        stagedMemory[col].set(k, cloneDeep(v));
      });
    }
    const touched = new Set<CollectionName>();

    const txCtx: ITransactionContext = {
      get: async <K extends CollectionName>(collection: K, id: string) => {
        const found = stagedMemory[collection].get(id);
        return found ? cloneDeep(found as unknown as CollectionEntityMap[K]) : null;
      },
      list: async <K extends CollectionName>(
        collection: K,
        options?: QueryOptions<CollectionEntityMap[K]>
      ) => {
        return this.queryMemory(stagedMemory, collection, options).items;
      },
      create: async <K extends CollectionName>(
        collection: K,
        data: CollectionEntityMap[K]
      ) => {
        const rec = cloneDeep(data) as CollectionEntityMap[K] & { id: string };
        stagedMemory[collection].set(
          rec.id,
          rec as unknown as Record<string, unknown>
        );
        touched.add(collection);
        return cloneDeep(rec);
      },
      update: async <K extends CollectionName>(
        collection: K,
        id: string,
        patch: Partial<CollectionEntityMap[K]>
      ) => {
        const existing = stagedMemory[collection].get(id);
        if (!existing) {
          throw new Error(`Transaksi gagal: ${collection}/${id} tidak ditemukan`);
        }
        const updated = {
          ...cloneDeep(existing),
          ...cloneDeep(patch),
          id,
        } as CollectionEntityMap[K] & Record<string, unknown>;
        stagedMemory[collection].set(id, updated);
        touched.add(collection);
        return cloneDeep(updated);
      },
      delete: async <K extends CollectionName>(collection: K, id: string) => {
        stagedMemory[collection].delete(id);
        touched.add(collection);
      },
      nextSequence: async (key: string) => {
        const current = stagedMemory.counters.get(key) as Counter | undefined;
        const nextVal = (current?.nilai_terakhir ?? 0) + 1;
        stagedMemory.counters.set(key, { id: key, nilai_terakhir: nextVal });
        touched.add('counters');
        return nextVal;
      },
    };

    const result = await fn(txCtx);
    // Commit all staged collections
    for (const col of touched) {
      this.memory[col] = stagedMemory[col];
      await this.persistCollection(col);
      this.notify(col);
    }
    return result;
  }

  async exportCollections(
    collections: CollectionName[]
  ): Promise<Partial<Record<CollectionName, unknown[]>>> {
    await this.init();
    const out: Partial<Record<CollectionName, unknown[]>> = {};
    for (const col of collections) {
      out[col] = Array.from(this.memory[col].values()).map((r) => cloneDeep(r));
    }
    return out;
  }

  async importCollections(
    payload: Partial<Record<CollectionName, unknown[]>>,
    mode: 'replace' | 'merge'
  ): Promise<{ imported: number }> {
    await this.init();
    let imported = 0;
    const touched: CollectionName[] = [];

    for (const [key, rows] of Object.entries(payload)) {
      const col = key as CollectionName;
      if (!ALL_COLLECTIONS.includes(col) || !Array.isArray(rows)) continue;

      if (mode === 'replace') {
        this.memory[col].clear();
      }
      for (const rawRow of rows) {
        const row = rawRow as Record<string, unknown>;
        if (row && typeof row.id === 'string') {
          this.memory[col].set(row.id, cloneDeep(row));
          imported++;
        }
      }
      touched.push(col);
    }

    for (const col of touched) {
      await this.persistCollection(col);
      this.notify(col);
    }

    return { imported };
  }

  subscribe<K extends CollectionName>(
    collection: K,
    callback: (items: CollectionEntityMap[K][]) => void
  ): () => void {
    let subs = this.subscribers.get(collection);
    if (!subs) {
      subs = new Set();
      this.subscribers.set(collection, subs);
    }
    const wrapped: Subscriber = (items) => {
      callback(items as CollectionEntityMap[K][]);
    };
    subs.add(wrapped);

    // Emit initial snapshot asynchronously once initialized
    void this.list(collection).then((rows) => {
      if (subs?.has(wrapped)) {
        callback(rows);
      }
    });

    return () => {
      subs?.delete(wrapped);
    };
  }
}
