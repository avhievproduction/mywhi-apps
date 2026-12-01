import { repo } from '@/repositories';
import type { LembagaSettings, SystemSettings, TahunAjaran } from '@/types';
import { toISOJakarta } from '@/utils/formatters';

export const settingsService = {
  async getSystemSettings(): Promise<SystemSettings | null> {
    const list = await repo.list('system_settings', { limit: 1 });
    return list[0] ?? null;
  },

  async updateSystemSettings(
    patch: Partial<SystemSettings>
  ): Promise<SystemSettings> {
    const current = await this.getSystemSettings();
    if (!current) {
      throw new Error('Pengaturan sistem belum terinisialisasi');
    }
    return repo.update('system_settings', current.id, patch);
  },

  async getLembagaSettings(): Promise<LembagaSettings | null> {
    const list = await repo.list('lembaga_settings', { limit: 1 });
    return list[0] ?? null;
  },

  async updateLembagaSettings(
    patch: Partial<LembagaSettings>
  ): Promise<LembagaSettings> {
    const current = await this.getLembagaSettings();
    if (!current) {
      throw new Error('Data lembaga belum terinisialisasi');
    }
    return repo.update('lembaga_settings', current.id, {
      ...patch,
      updated_at: toISOJakarta(),
    });
  },

  async getActiveTahunAjaran(): Promise<TahunAjaran | null> {
    const list = await repo.list('tahun_ajaran', {
      where: [{ field: 'is_aktif', op: '==', value: true }],
      limit: 1,
    });
    return list[0] ?? null;
  },

  async listTahunAjaran(): Promise<TahunAjaran[]> {
    return repo.list('tahun_ajaran', {
      orderBy: { field: 'nama', direction: 'desc' },
    });
  },

  async setActiveTahunAjaran(id: string): Promise<void> {
    const all = await repo.list('tahun_ajaran');
    await repo.batchWrite(
      all.map((ta) => ({
        type: 'update',
        collection: 'tahun_ajaran',
        id: ta.id,
        patch: { is_aktif: ta.id === id },
      }))
    );
    const selected = all.find((t) => t.id === id);
    if (selected) {
      await this.updateSystemSettings({
        tahun_ajaran_aktif: selected.id,
        semester_aktif: selected.semester_aktif,
      });
    }
  },
};
