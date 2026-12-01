import type { CollectionEntityMap, CollectionName } from '@/types';

export type WhereOperator = '==' | '!=' | 'in' | '>' | '>=' | '<' | '<=';

export interface WhereClause<T = Record<string, unknown>> {
  field: keyof T & string;
  op: WhereOperator;
  value: unknown;
}

export interface OrderByClause<T = Record<string, unknown>> {
  field: keyof T & string;
  direction: 'asc' | 'desc';
}

export interface QueryOptions<T = Record<string, unknown>> {
  where?: WhereClause<T>[];
  orderBy?: OrderByClause<T> | OrderByClause<T>[];
  limit?: number;
  cursor?: string | null;
}

export interface PagedResult<T> {
  items: T[];
  nextCursor: string | null;
  total: number;
}

export type BatchOperation<K extends CollectionName = CollectionName> =
  | {
      type: 'create';
      collection: K;
      data: CollectionEntityMap[K];
    }
  | {
      type: 'update';
      collection: K;
      id: string;
      patch: Partial<CollectionEntityMap[K]>;
    }
  | {
      type: 'delete';
      collection: K;
      id: string;
    };

export interface ITransactionContext {
  get<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<CollectionEntityMap[K] | null>;
  list<K extends CollectionName>(
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K][]>;
  create<K extends CollectionName>(
    collection: K,
    data: CollectionEntityMap[K]
  ): Promise<CollectionEntityMap[K]>;
  update<K extends CollectionName>(
    collection: K,
    id: string,
    patch: Partial<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K]>;
  delete<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<void>;
  nextSequence(key: string): Promise<number>;
}

export interface IDataRepository {
  init(): Promise<void>;
  isMemoryFallback(): boolean;

  get<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<CollectionEntityMap[K] | null>;

  list<K extends CollectionName>(
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K][]>;

  listPaged<K extends CollectionName>(
    collection: K,
    options?: QueryOptions<CollectionEntityMap[K]>
  ): Promise<PagedResult<CollectionEntityMap[K]>>;

  create<K extends CollectionName>(
    collection: K,
    data: CollectionEntityMap[K]
  ): Promise<CollectionEntityMap[K]>;

  update<K extends CollectionName>(
    collection: K,
    id: string,
    patch: Partial<CollectionEntityMap[K]>
  ): Promise<CollectionEntityMap[K]>;

  delete<K extends CollectionName>(
    collection: K,
    id: string
  ): Promise<void>;

  batchWrite(operations: BatchOperation[]): Promise<void>;

  nextSequence(key: string): Promise<number>;

  transaction<R>(fn: (tx: ITransactionContext) => Promise<R>): Promise<R>;

  exportCollections(
    collections: CollectionName[]
  ): Promise<Partial<Record<CollectionName, unknown[]>>>;

  importCollections(
    payload: Partial<Record<CollectionName, unknown[]>>,
    mode: 'replace' | 'merge'
  ): Promise<{ imported: number }>;

  subscribe<K extends CollectionName>(
    collection: K,
    callback: (items: CollectionEntityMap[K][]) => void
  ): () => void;

  resetToSeed(): Promise<void>;
}
