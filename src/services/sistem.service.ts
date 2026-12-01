import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import type {
  AdminRole,
  AdminSession,
  CollectionName,
  ModuleCategory,
  RestorePoint,
  Santri,
  User,
} from '@/types';
import {
  generateUUID,
  sha256Hex,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

export const MODULE_COLLECTION_MAP: Record<ModuleCategory, CollectionName[]> = {
  DATA_MASTER: [
    'lembaga_settings',
    'sarpras_ruangan',
    'pengurus',
    'guru',
    'kelas',
    'santri',
    'santri_verifikasi_data',
  ],
  AKADEMIK: [
    'tahun_ajaran',
    'sesi_jam',
    'pembelajaran',
    'ujian_syarat_master',
    'ujian_persyaratan',
    'nilai_rapor',
  ],
  KEAMANAN: ['keamanan_perizinan', 'keamanan_pelanggaran', 'keamanan_denda'],
  PEMBAYARAN: [
    'master_biaya',
    'tarif_khusus_biaya',
    'paket_biaya',
    'tagihan_santri',
    'pembayaran_transaksi',
    'pembayaran_transaksi_item',
    'pembayaran_verifikasi_wali',
    'beasiswa',
    'alokasi_setoran',
  ],
  TABUNGAN: [
    'tabungan_rekening',
    'tabungan_mutasi',
    'tabungan_pengajuan_setor',
  ],
  INFORMASI: [
    'berita',
    'pengumuman',
    'kalender_agenda',
    'pengaduan_saran',
    'doa_harian',
  ],
  SISTEM: [
    'users',
    'activity_logs',
    'system_settings',
    'counters',
    'notifikasi',
  ],
};

export const ALL_MODULE_CATEGORIES: ModuleCategory[] = [
  'DATA_MASTER',
  'AKADEMIK',
  'KEAMANAN',
  'PEMBAYARAN',
  'TABUNGAN',
  'INFORMASI',
  'SISTEM',
];

export interface MyWhiBackupPayload {
  schema_version: string;
  exported_at: string;
  exported_by: string;
  kategori_modul: ModuleCategory[];
  counts: Partial<Record<CollectionName, number>>;
  checksum_sha256: string;
  collections: Partial<Record<CollectionName, unknown[]>>;
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'WHI-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)] ?? 'X';
  }
  return out;
}

export const sistemService = {
  // ==================== MANAJEMEN PENGGUNA (ADMIN & WALI) ====================

  async createAdminUser(
    params: {
      username: string;
      nama_tampil: string;
      role: AdminRole;
      pengurus_id?: string | null;
      password: string;
    },
    session: AdminSession | null
  ): Promise<User> {
    const cleanUser = params.username.trim().toLowerCase();
    if (!cleanUser || !params.nama_tampil.trim()) {
      throw new Error('Username dan nama tampil wajib diisi.');
    }
    if (params.password.length < 6) {
      throw new Error('Kata sandi minimal 6 karakter.');
    }

    const allUsers = await repo.list('users');
    if (allUsers.some((u) => u.username.toLowerCase() === cleanUser)) {
      throw new Error(`Username "${cleanUser}" sudah terdaftar.`);
    }
    if (
      params.pengurus_id &&
      allUsers.some((u) => u.pengurus_id === params.pengurus_id)
    ) {
      throw new Error('Pengurus terpilih sudah memiliki akun admin.');
    }

    const passwordHash = await sha256Hex(params.password);
    const created = await repo.create('users', {
      id: generateUUID(),
      username: cleanUser,
      password_hash: passwordHash,
      nama_tampil: toUpperName(params.nama_tampil),
      role: params.role,
      pengurus_id: params.pengurus_id ?? null,
      is_active: true,
      must_change_password: true,
      last_login_at: null,
      created_at: toISOJakarta(),
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'BUAT_USER_ADMIN',
      detail: `Membuat akun admin "${created.username}" (${created.role}).`,
    });

    return created;
  },

  async updateAdminUserRoleOrStatus(
    userId: string,
    patch: { role?: AdminRole; is_active?: boolean; nama_tampil?: string },
    session: AdminSession | null
  ): Promise<User> {
    const allUsers = await repo.list('users');
    const target = allUsers.find((u) => u.id === userId);
    if (!target) throw new Error('Akun pengguna tidak ditemukan.');

    // Lindungi Super Admin aktif terakhir
    const activeSuperAdmins = allUsers.filter(
      (u) => u.role === 'SUPER_ADMIN' && u.is_active
    );
    const isLosingSuperAdmin =
      target.role === 'SUPER_ADMIN' &&
      target.is_active &&
      ((patch.is_active === false) ||
        (patch.role !== undefined && patch.role !== 'SUPER_ADMIN'));

    if (isLosingSuperAdmin && activeSuperAdmins.length <= 1) {
      throw new Error(
        'Super Admin aktif terakhir tidak boleh dinonaktifkan atau diturunkan rolenya.'
      );
    }

    const updated = await repo.update('users', userId, {
      ...patch,
      nama_tampil: patch.nama_tampil
        ? toUpperName(patch.nama_tampil)
        : target.nama_tampil,
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'UBAH_USER_ADMIN',
      detail: `Memperbarui akun "${target.username}": ${target.role}(${
        target.is_active ? 'AKTIF' : 'NONAKTIF'
      }) -> ${updated.role}(${updated.is_active ? 'AKTIF' : 'NONAKTIF'}).`,
    });

    return updated;
  },

  async resetAdminPassword(
    userId: string,
    session: AdminSession | null
  ): Promise<{ user: User; tempPassword: string }> {
    const target = await repo.get('users', userId);
    if (!target) throw new Error('Akun pengguna tidak ditemukan.');
    const tempPassword = generateTempPassword();
    const passwordHash = await sha256Hex(tempPassword);
    const updated = await repo.update('users', userId, {
      password_hash: passwordHash,
      must_change_password: true,
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'RESET_PASSWORD_ADMIN',
      detail: `Mereset sandi sementara untuk "${target.username}" (wajib ganti saat login).`,
    });

    return { user: updated, tempPassword };
  },

  async setWaliPortalBlock(
    santriId: string,
    blocked: boolean,
    alasan: string,
    session: AdminSession | null
  ): Promise<Santri> {
    if (alasan.trim().length < 3) {
      throw new Error('Alasan perubahan akses portal wali wajib diisi.');
    }
    const santri = await repo.get('santri', santriId);
    if (!santri) throw new Error('Data santri tidak ditemukan.');

    const updated = await repo.update('santri', santriId, {
      portal_blocked: blocked,
      portal_block_reason: blocked ? alasan.trim() : null,
      updated_at: toISOJakarta(),
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: blocked ? 'BLOKIR_PORTAL_WALI' : 'BUKA_BLOKIR_PORTAL_WALI',
      detail: `${blocked ? 'Memblokir' : 'Membuka blokir'} akses portal wali ${toUpperName(
        santri.nama
      )} (${santri.nis}). Alasan: ${alasan.trim()}`,
    });

    return updated;
  },

  async unlockWaliLockout(
    santriId: string,
    session: AdminSession | null
  ): Promise<Santri> {
    const santri = await repo.get('santri', santriId);
    if (!santri) throw new Error('Data santri tidak ditemukan.');
    const updated = await repo.update('santri', santriId, {
      portal_locked_until: null,
      updated_at: toISOJakarta(),
    });
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'BUKA_KUNCI_WALI',
      detail: `Membuka kunci lockout login Portal Wali untuk ${toUpperName(
        santri.nama
      )} (${santri.nis}).`,
    });
    return updated;
  },

  // ==================== BACKUP & RESTORE JSON MODULAR + RESTORE POINT ====================

  resolveCollectionsForModules(categories: ModuleCategory[]): CollectionName[] {
    const cols = new Set<CollectionName>();
    for (const cat of categories) {
      for (const c of MODULE_COLLECTION_MAP[cat] ?? []) {
        cols.add(c);
      }
    }
    return Array.from(cols);
  },

  async createBackupPayload(
    categories: ModuleCategory[],
    session: AdminSession | null
  ): Promise<MyWhiBackupPayload> {
    const targetCols = this.resolveCollectionsForModules(categories);
    const collections = await repo.exportCollections(targetCols);
    const counts: Partial<Record<CollectionName, number>> = {};
    for (const col of targetCols) {
      counts[col] = (collections[col] ?? []).length;
    }

    const serializedData = JSON.stringify(collections);
    const checksum = await sha256Hex(serializedData);

    const payload: MyWhiBackupPayload = {
      schema_version: '1.0',
      exported_at: toISOJakarta(),
      exported_by: session?.nama_tampil ?? 'SUPER ADMIN',
      kategori_modul: categories,
      counts,
      checksum_sha256: checksum,
      collections,
    };

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'BACKUP_JSON',
      detail: `Mengekspor backup modular (${categories.join(', ')}) dengan checksum ${checksum.slice(
        0,
        12
      )}.`,
    });

    return payload;
  },

  async validateBackupJson(rawText: string): Promise<MyWhiBackupPayload> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('Berkas bukan JSON yang valid.');
    }

    const obj = parsed as Partial<MyWhiBackupPayload>;
    if (
      !obj ||
      typeof obj !== 'object' ||
      !obj.schema_version ||
      !obj.checksum_sha256 ||
      !obj.collections ||
      typeof obj.collections !== 'object'
    ) {
      throw new Error(
        'Struktur file backup MyWHI tidak lengkap (field wajib hilang).'
      );
    }

    const expectedChecksum = await sha256Hex(JSON.stringify(obj.collections));
    if (expectedChecksum !== obj.checksum_sha256) {
      throw new Error(
        'Checksum tidak cocok! Berkas backup rusak atau telah dimodifikasi.'
      );
    }

    return obj as MyWhiBackupPayload;
  },

  async createRestorePoint(params: {
    label: string;
    tipe: RestorePoint['tipe'];
    categories: ModuleCategory[];
    session: AdminSession | null;
  }): Promise<RestorePoint> {
    const targetCols = this.resolveCollectionsForModules(params.categories);
    const exported = await repo.exportCollections(targetCols);
    const sys = await settingsService.getSystemSettings();
    const maxPoints = Math.max(3, sys?.max_restore_points ?? 10);

    const rp: RestorePoint = {
      id: generateUUID(),
      label: params.label,
      tipe: params.tipe,
      kategori_modul: params.categories,
      payload_json: JSON.stringify(exported),
      created_by: params.session?.nama_tampil ?? 'SYSTEM',
      created_at: toISOJakarta(),
    };
    await repo.create('restore_points', rp);

    // Trim restore points melebihi batas terbaru
    const allRp = await repo.list('restore_points', {
      orderBy: { field: 'created_at', direction: 'desc' },
    });
    if (allRp.length > maxPoints) {
      const toDelete = allRp.slice(maxPoints);
      await repo.batchWrite(
        toDelete.map((d) => ({
          type: 'delete',
          collection: 'restore_points',
          id: d.id,
        }))
      );
    }

    return rp;
  },

  async executeRestoreBackup(params: {
    payload: MyWhiBackupPayload;
    mode: 'replace' | 'merge';
    session: AdminSession | null;
  }): Promise<{ imported: number; restorePointId: string }> {
    const categories =
      params.payload.kategori_modul.length > 0
        ? params.payload.kategori_modul
        : ALL_MODULE_CATEGORIES;

    // Wajib buat Restore Point otomatis sebelum menimpa/menggabung data
    const rp = await this.createRestorePoint({
      label: `Auto sebelum Restore (${params.mode.toUpperCase()})`,
      tipe: 'AUTO_PRE_RESTORE',
      categories,
      session: params.session,
    });

    const res = await repo.importCollections(
      params.payload.collections,
      params.mode
    );

    await auditService.logActivity({
      ...actorMeta(params.session),
      modul: 'SISTEM',
      aksi: 'RESTORE_JSON',
      detail: `Memulihkan ${res.imported} dokumen (mode: ${params.mode}). Restore Point: ${rp.id}.`,
    });

    return { imported: res.imported, restorePointId: rp.id };
  },

  async restoreFromRestorePoint(
    restorePointId: string,
    session: AdminSession | null
  ): Promise<{ imported: number }> {
    const rp = await repo.get('restore_points', restorePointId);
    if (!rp) throw new Error('Restore Point tidak ditemukan.');
    const collections = JSON.parse(rp.payload_json) as Partial<
      Record<CollectionName, unknown[]>
    >;

    // Buat snapshot keamanan juga sebelum rollback
    await this.createRestorePoint({
      label: `Auto sebelum Rollback ke "${rp.label}"`,
      tipe: 'AUTO_PRE_RESTORE',
      categories: rp.kategori_modul,
      session,
    });

    const res = await repo.importCollections(collections, 'replace');
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'PULIHKAN_RESTORE_POINT',
      detail: `Memulihkan data ke Restore Point "${rp.label}" (${res.imported} dokumen).`,
    });
    return res;
  },

  // ==================== ZONA BAHAYA (RESET DEMO / KOSONGKAN) ====================

  async resetToDemoData(session: AdminSession | null): Promise<void> {
    if (session?.role !== 'SUPER_ADMIN') {
      throw new Error('Hanya Super Admin yang dapat melakukan Reset Data Demo.');
    }
    await this.createRestorePoint({
      label: 'Auto sebelum Reset ke Data Demo',
      tipe: 'AUTO_PRE_RESTORE',
      categories: ALL_MODULE_CATEGORIES,
      session,
    });
    await repo.resetToSeed();
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'RESET_DATA_DEMO',
      detail: 'Mereset seluruh basis data ke data demo awal.',
    });
  },

  async emptyAllNonAuthData(session: AdminSession | null): Promise<void> {
    if (session?.role !== 'SUPER_ADMIN') {
      throw new Error('Hanya Super Admin yang dapat mengosongkan data.');
    }
    await this.createRestorePoint({
      label: 'Auto sebelum Kosongkan Semua Data',
      tipe: 'AUTO_PRE_RESTORE',
      categories: ALL_MODULE_CATEGORIES,
      session,
    });

    // Kosongkan data operasional sambil mempertahankan akun admin & system_settings agar tidak terkunci
    const colsToClear = this.resolveCollectionsForModules([
      'DATA_MASTER',
      'AKADEMIK',
      'KEAMANAN',
      'PEMBAYARAN',
      'TABUNGAN',
      'INFORMASI',
    ]).filter((c) => c !== 'lembaga_settings');

    const emptyMap: Partial<Record<CollectionName, unknown[]>> = {};
    for (const c of colsToClear) {
      emptyMap[c] = [];
    }
    await repo.importCollections(emptyMap, 'replace');

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'SISTEM',
      aksi: 'KOSONGKAN_DATA',
      detail:
        'Mengosongkan seluruh data operasional (akun admin & pengaturan tetap dipertahankan).',
    });
  },
};
