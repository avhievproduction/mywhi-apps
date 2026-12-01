import { getDataMode } from '@/config/firebase.config';
import { FirebaseAdapter } from './firebase.adapter';
import { LocalStorageAdapter } from './local.adapter';
import type { IDataRepository } from './repository.interface';

export * from './repository.interface';
export { FirebaseAdapter, uploadDataUrlToStorage } from './firebase.adapter';
export { LocalStorageAdapter } from './local.adapter';
export { DEMO_ADMIN_PASSWORD } from './seed.data';

let repoInstance: IDataRepository | null = null;

export function getRepository(): IDataRepository {
  if (!repoInstance) {
    const mode = getDataMode();
    if (mode === 'firebase') {
      repoInstance = new FirebaseAdapter();
    } else {
      repoInstance = new LocalStorageAdapter();
    }
  }
  return repoInstance;
}

export const repo: IDataRepository = getRepository();
