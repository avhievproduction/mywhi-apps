import { isFirebaseConfigured } from '@/config/firebase.config';
import {
  FirebaseAdapter,
  LocalStorageAdapter,
  repo,
  uploadDataUrlToStorage,
} from '@/repositories';
import { ALL_MODULE_CATEGORIES, sistemService } from '@/services/sistem.service';
import type { AdminSession, CollectionName } from '@/types';

export const ALL_MIGRATION_COLLECTIONS: CollectionName[] = [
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
  'counters',
  'notifikasi',
];

function escapeSqlValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'object') {
    const json = JSON.stringify(val).replace(/\\/g, '\\\\').replace(/'/g, "''");
    return `'${json}'`;
  }
  const str = String(val).replace(/\\/g, '\\\\').replace(/'/g, "''");
  return `'${str}'`;
}

export interface CollectionPreviewCount {
  collection: CollectionName;
  count: number;
}

export const migrasiService = {
  async previewLocalCounts(): Promise<CollectionPreviewCount[]> {
    const local = new LocalStorageAdapter();
    await local.init();
    const exported = await local.exportCollections(ALL_MIGRATION_COLLECTIONS);
    return ALL_MIGRATION_COLLECTIONS.map((col) => ({
      collection: col,
      count: Array.isArray(exported[col]) ? exported[col]!.length : 0,
    }));
  },

  async migrateLocalToFirebase(params: {
    session: AdminSession | null;
    onProgress?: (percent: number, message: string) => void;
  }): Promise<{
    restorePointId: string;
    totalMigrated: number;
    storageUploaded: number;
  }> {
    if (!isFirebaseConfigured()) {
      throw new Error(
        'Konfigurasi Firebase (VITE_FIREBASE_*) belum lengkap di environment.'
      );
    }

    const { session, onProgress } = params;
    onProgress?.(5, 'Membuat Restore Point & backup lokal...');
    const restorePoint = await sistemService.createRestorePoint({
      label: 'Auto sebelum Migrasi ke Firebase',
      tipe: 'AUTO_PRE_RESTORE',
      categories: ALL_MODULE_CATEGORIES,
      session,
    });

    const local = new LocalStorageAdapter();
    await local.init();
    const firebase = new FirebaseAdapter();
    await firebase.init();

    const rawExport = await local.exportCollections(ALL_MIGRATION_COLLECTIONS);
    let totalMigrated = 0;
    let storageUploaded = 0;

    const totalCols = ALL_MIGRATION_COLLECTIONS.length;
    for (let idx = 0; idx < totalCols; idx++) {
      const col = ALL_MIGRATION_COLLECTIONS[idx]!;
      const rows = (rawExport[col] ?? []) as Array<Record<string, unknown>>;
      const pct = Math.round(((idx + 1) / totalCols) * 90) + 10;
      onProgress?.(pct, `Menyalin ${col} (${rows.length} dokumen)...`);

      if (rows.length === 0) continue;

      const sanitizedRows: Record<string, unknown>[] = [];
      for (const row of rows) {
        const copy = { ...row };

        // Jangan kirim password_hash ke Firestore klien (sandi dikelola Firebase Auth)
        if (col === 'users' && 'password_hash' in copy) {
          delete copy.password_hash;
        }

        // Pindahkan data URL gambar ke Firebase Storage
        for (const field of ['bukti_url', 'gambar_url', 'file_url', 'foto_url', 'logo_url']) {
          const val = copy[field];
          if (typeof val === 'string' && val.startsWith('data:image/')) {
            const id = String(copy.id ?? Date.now());
            const url = await uploadDataUrlToStorage(
              `migrated/${col}/${id}_${field}.jpg`,
              val
            );
            copy[field] = url;
            storageUploaded++;
          }
        }

        sanitizedRows.push(copy);
      }

      const res = await firebase.importCollections(
        { [col]: sanitizedRows },
        'merge'
      );
      totalMigrated += res.imported;
    }

    onProgress?.(100, 'Migrasi ke Firebase selesai!');
    return {
      restorePointId: restorePoint.id,
      totalMigrated,
      storageUploaded,
    };
  },

  async generateMySQLInsertScript(
    collections: CollectionName[] = ALL_MIGRATION_COLLECTIONS
  ): Promise<{ sql: string; rowCount: number }> {
    await repo.init();
    const data = await repo.exportCollections(collections);
    const lines: string[] = [
      '-- =========================================================',
      '-- MyWHI MySQL Export Script',
      `-- Generated at: ${new Date().toISOString()}`,
      '-- =========================================================',
      'SET FOREIGN_KEY_CHECKS = 0;',
      '',
    ];

    let rowCount = 0;
    for (const col of collections) {
      const rows = (data[col] ?? []) as Array<Record<string, unknown>>;
      if (rows.length === 0) continue;

      lines.push(`-- Tabel: ${col} (${rows.length} baris)`);
      for (const row of rows) {
        const cleanRow = { ...row };
        if (col === 'users' && 'password_hash' in cleanRow) {
          delete cleanRow.password_hash;
        }
        const cols = Object.keys(cleanRow);
        if (cols.length === 0) continue;
        const colSql = cols.map((c) => `\`${c}\``).join(', ');
        const valSql = cols.map((c) => escapeSqlValue(cleanRow[c])).join(', ');
        lines.push(`INSERT INTO \`${col}\` (${colSql}) VALUES (${valSql});`);
        rowCount++;
      }
      lines.push('');
    }

    lines.push('SET FOREIGN_KEY_CHECKS = 1;');
    return {
      sql: lines.join('\n'),
      rowCount,
    };
  },
};
