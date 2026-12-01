import { repo } from '@/repositories';
import type { ActivityLog, AppRole } from '@/types';
import { generateUUID, toISOJakarta } from '@/utils/formatters';

export interface LogActivityPayload {
  kategori_actor: 'ADMIN_PENGURUS' | 'WALI_SANTRI';
  role: AppRole | string;
  actor_id: string;
  actor_nama: string;
  modul: string;
  aksi: string;
  detail: string;
}

export const auditService = {
  async logActivity(payload: LogActivityPayload): Promise<ActivityLog> {
    const entry: ActivityLog = {
      id: generateUUID(),
      kategori_actor: payload.kategori_actor,
      role: payload.role,
      actor_id: payload.actor_id,
      actor_nama: payload.actor_nama,
      modul: payload.modul,
      aksi: payload.aksi,
      detail: payload.detail,
      created_at: toISOJakarta(),
    };
    return repo.create('activity_logs', entry);
  },

  async listLogs(limit = 100): Promise<ActivityLog[]> {
    return repo.list('activity_logs', {
      orderBy: { field: 'created_at', direction: 'desc' },
      limit,
    });
  },
};
