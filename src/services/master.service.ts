import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type {
  AdminSession,
  Guru,
  KategoriGenderKelas,
  Kelas,
  Pengurus,
  Santri,
  SarprasRuangan,
} from '@/types';
import { generateUUID, normalizeWA, toISOJakarta, toUpperName } from '@/utils/formatters';

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

export function isGenderCompatibleWithKelas(
  santriGender: 'L' | 'P',
  kategori: KategoriGenderKelas
): boolean {
  if (kategori === 'PUTRA_PUTRI') return true;
  if (kategori === 'PUTRA_SAJA') return santriGender === 'L';
  return santriGender === 'P';
}

export const masterService = {
  // ======================================================
  // SARPRAS RUANGAN
  // ======================================================
  async saveRuangan(
    input: Omit<SarprasRuangan, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<SarprasRuangan> {
    const clean: SarprasRuangan = {
      id: input.id ?? generateUUID(),
      kode_ruang: input.kode_ruang.trim().toUpperCase(),
      nama_ruang: input.nama_ruang.trim(),
      jenis: input.jenis,
      unit_gender: input.unit_gender,
      kapasitas: Math.max(0, Number(input.kapasitas) || 0),
      kondisi: input.kondisi.trim() || 'BAIK',
    };

    const existing = input.id ? await repo.get('sarpras_ruangan', input.id) : null;
    const saved = existing
      ? await repo.update('sarpras_ruangan', clean.id, clean)
      : await repo.create('sarpras_ruangan', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: existing ? 'UBAH_RUANGAN' : 'TAMBAH_RUANGAN',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} ruangan ${clean.kode_ruang} - ${clean.nama_ruang} (${clean.jenis}).`,
    });

    return saved;
  },

  async deleteRuangan(
    id: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string }> {
    const [ruang, kelasList, santriList] = await Promise.all([
      repo.get('sarpras_ruangan', id),
      repo.list('kelas'),
      repo.list('santri'),
    ]);
    if (!ruang) return { ok: false, error: 'Data ruangan tidak ditemukan.' };

    const usedByKelas = kelasList.filter((k) => k.ruang_id === id);
    if (usedByKelas.length > 0) {
      return {
        ok: false,
        error: `Ruangan masih dipakai oleh kelas: ${usedByKelas
          .map((k) => k.nama_kelas)
          .join(', ')}.`,
      };
    }

    const usedBySantri = santriList.filter(
      (s) => s.asrama_id === id && s.status_santri === 'AKTIF'
    );
    if (usedBySantri.length > 0) {
      return {
        ok: false,
        error: `Asrama masih dihuni oleh ${usedBySantri.length} santri aktif (contoh: ${usedBySantri[0]?.nama}).`,
      };
    }

    await repo.delete('sarpras_ruangan', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'HAPUS_RUANGAN',
      detail: `Menghapus ruangan ${ruang.kode_ruang} - ${ruang.nama_ruang}.`,
    });

    return { ok: true };
  },

  // ======================================================
  // PENGURUS
  // ======================================================
  async savePengurus(
    input: Omit<Pengurus, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<Pengurus> {
    const clean: Pengurus = {
      id: input.id ?? generateUUID(),
      nama: toUpperName(input.nama),
      jabatan: input.jabatan.trim(),
      divisi: input.divisi.trim(),
      gender: input.gender,
      no_wa: normalizeWA(input.no_wa),
      alamat: input.alamat.trim(),
      user_id: input.user_id ?? null,
      aktif: input.aktif,
    };

    const existing = input.id ? await repo.get('pengurus', input.id) : null;
    const saved = existing
      ? await repo.update('pengurus', clean.id, clean)
      : await repo.create('pengurus', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: existing ? 'UBAH_PENGURUS' : 'TAMBAH_PENGURUS',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} pengurus ${clean.nama} (${clean.jabatan}).`,
    });

    return saved;
  },

  async deletePengurus(
    id: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string; suggestDeactivate?: boolean }> {
    const [pgr, guruList, kelasList, usersList] = await Promise.all([
      repo.get('pengurus', id),
      repo.list('guru'),
      repo.list('kelas'),
      repo.list('users'),
    ]);
    if (!pgr) return { ok: false, error: 'Data pengurus tidak ditemukan.' };

    const linkedGuru = guruList.find((g) => g.pengurus_id === id);
    if (linkedGuru) {
      return {
        ok: false,
        suggestDeactivate: true,
        error: `Pengurus ${pgr.nama} masih terdaftar di Data Guru. Nonaktifkan pengurus saja sebagai pengganti hapus.`,
      };
    }

    const linkedKelas = kelasList.find(
      (k) => k.wali_kelas_id === id && k.wali_kelas_tipe === 'PENGURUS'
    );
    if (linkedKelas) {
      return {
        ok: false,
        suggestDeactivate: true,
        error: `Pengurus ${pgr.nama} masih menjadi Wali Kelas ${linkedKelas.nama_kelas}.`,
      };
    }

    const linkedUser = usersList.find(
      (u) => u.pengurus_id === id || u.id === pgr.user_id
    );
    if (linkedUser) {
      return {
        ok: false,
        suggestDeactivate: true,
        error: `Pengurus ${pgr.nama} masih terhubung ke akun login (${linkedUser.username}). Nonaktifkan saja agar log audit aman.`,
      };
    }

    await repo.delete('pengurus', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'HAPUS_PENGURUS',
      detail: `Menghapus pengurus ${pgr.nama}.`,
    });

    return { ok: true };
  },

  // ======================================================
  // GURU
  // ======================================================
  async saveGuru(
    input: Omit<Guru, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<Guru> {
    const clean: Guru = {
      id: input.id ?? generateUUID(),
      nama: toUpperName(input.nama),
      gender: input.gender,
      no_wa: normalizeWA(input.no_wa),
      bidang_keahlian: input.bidang_keahlian.trim(),
      pengurus_id: input.pengurus_id ?? null,
      aktif: input.aktif,
    };

    const existing = input.id ? await repo.get('guru', input.id) : null;
    const saved = existing
      ? await repo.update('guru', clean.id, clean)
      : await repo.create('guru', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: existing ? 'UBAH_GURU' : 'TAMBAH_GURU',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} guru ${clean.nama}.`,
    });

    return saved;
  },

  async pullGuruFromPengurus(
    pengurusIds: string[],
    session: AdminSession | null
  ): Promise<Guru[]> {
    const [allPengurus, existingGuru] = await Promise.all([
      repo.list('pengurus'),
      repo.list('guru'),
    ]);
    const existingPgrIds = new Set(
      existingGuru.map((g) => g.pengurus_id).filter(Boolean)
    );

    const created: Guru[] = [];
    for (const pid of pengurusIds) {
      if (existingPgrIds.has(pid)) continue;
      const p = allPengurus.find((item) => item.id === pid);
      if (!p) continue;
      const newGuru: Guru = {
        id: generateUUID(),
        nama: toUpperName(p.nama),
        gender: p.gender,
        no_wa: normalizeWA(p.no_wa),
        bidang_keahlian: p.divisi || p.jabatan || 'Pengampu Diniyah',
        pengurus_id: p.id,
        aktif: true,
      };
      created.push(newGuru);
    }

    if (created.length > 0) {
      await repo.batchWrite(
        created.map((g) => ({ type: 'create', collection: 'guru', data: g }))
      );
      await auditService.logActivity({
        ...actorMeta(session),
        modul: 'DATA_MASTER',
        aksi: 'TARIK_GURU_DARI_PENGURUS',
        detail: `Menarik ${created.length} pengurus menjadi guru: ${created
          .map((g) => g.nama)
          .join(', ')}.`,
      });
    }

    return created;
  },

  async deleteGuru(
    id: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string; suggestDeactivate?: boolean }> {
    const [guru, pbmList, kelasList] = await Promise.all([
      repo.get('guru', id),
      repo.list('pembelajaran'),
      repo.list('kelas'),
    ]);
    if (!guru) return { ok: false, error: 'Data guru tidak ditemukan.' };

    const activePbm = pbmList.filter((p) => p.guru_id === id);
    if (activePbm.length > 0) {
      return {
        ok: false,
        suggestDeactivate: true,
        error: `Guru ${guru.nama} masih mengampu ${activePbm.length} mata pelajaran/kitab. Silakan nonaktifkan saja.`,
      };
    }

    const waliKelas = kelasList.find(
      (k) => k.wali_kelas_id === id && k.wali_kelas_tipe === 'GURU'
    );
    if (waliKelas) {
      return {
        ok: false,
        suggestDeactivate: true,
        error: `Guru ${guru.nama} masih menjadi Wali Kelas ${waliKelas.nama_kelas}. Silakan nonaktifkan atau ganti wali kelas terlebih dahulu.`,
      };
    }

    await repo.delete('guru', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'HAPUS_GURU',
      detail: `Menghapus guru ${guru.nama}.`,
    });

    return { ok: true };
  },

  // ======================================================
  // KELAS & URUTAN & RINCIAN SANTRI
  // ======================================================
  async normalizeKelasOrder(): Promise<Kelas[]> {
    const list = await repo.list('kelas', {
      orderBy: { field: 'urutan', direction: 'asc' },
    });
    const updates: Array<{
      type: 'update';
      collection: 'kelas';
      id: string;
      patch: Partial<Kelas>;
    }> = [];
    const normalized = list.map((k, idx) => {
      const targetOrder = idx + 1;
      if (k.urutan !== targetOrder) {
        updates.push({
          type: 'update',
          collection: 'kelas',
          id: k.id,
          patch: { urutan: targetOrder },
        });
      }
      return { ...k, urutan: targetOrder };
    });
    if (updates.length > 0) {
      await repo.batchWrite(updates);
    }
    return normalized;
  },

  async saveKelas(
    input: Omit<Kelas, 'id' | 'urutan'> & { id?: string; urutan?: number },
    session: AdminSession | null
  ): Promise<{ ok: boolean; data?: Kelas; error?: string }> {
    const allKelas = await repo.list('kelas', {
      orderBy: { field: 'urutan', direction: 'asc' },
    });
    const existing = input.id
      ? allKelas.find((k) => k.id === input.id) ?? null
      : null;

    if (existing && existing.kategori_gender !== input.kategori_gender) {
      const santriAktif = await repo.list('santri', {
        where: [
          { field: 'kelas_id', op: '==', value: existing.id },
          { field: 'status_santri', op: '==', value: 'AKTIF' },
        ],
      });
      const incompatible = santriAktif.filter(
        (s) => !isGenderCompatibleWithKelas(s.gender, input.kategori_gender)
      );
      if (incompatible.length > 0) {
        return {
          ok: false,
          error: `Tidak dapat mengubah kategori menjadi ${input.kategori_gender} karena masih ada ${incompatible.length} santri lawan jenis di kelas ini (contoh: ${incompatible[0]?.nama}).`,
        };
      }
    }

    const maxUrutan = allKelas.reduce((m, k) => Math.max(m, k.urutan), 0);
    const clean: Kelas = {
      id: input.id ?? generateUUID(),
      urutan: existing ? existing.urutan : input.urutan ?? maxUrutan + 1,
      nama_kelas: toUpperName(input.nama_kelas),
      kategori_gender: input.kategori_gender,
      wali_kelas_id: input.wali_kelas_id ?? null,
      wali_kelas_tipe: input.wali_kelas_tipe ?? null,
      wali_kelas_nama: input.wali_kelas_nama
        ? toUpperName(input.wali_kelas_nama)
        : null,
      ruang_id: input.ruang_id ?? null,
    };

    const saved = existing
      ? await repo.update('kelas', clean.id, clean)
      : await repo.create('kelas', clean);

    await this.normalizeKelasOrder();

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: existing ? 'UBAH_KELAS' : 'TAMBAH_KELAS',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} kelas ${clean.nama_kelas} (${clean.kategori_gender}).`,
    });

    return { ok: true, data: saved };
  },

  async moveKelasOrder(
    kelasId: string,
    direction: 'up' | 'down',
    session: AdminSession | null
  ): Promise<Kelas[]> {
    const ordered = await this.normalizeKelasOrder();
    const idx = ordered.findIndex((k) => k.id === kelasId);
    if (idx < 0) return ordered;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= ordered.length) return ordered;

    const current = ordered[idx]!;
    const neighbor = ordered[swapIdx]!;

    await repo.batchWrite([
      {
        type: 'update',
        collection: 'kelas',
        id: current.id,
        patch: { urutan: neighbor.urutan },
      },
      {
        type: 'update',
        collection: 'kelas',
        id: neighbor.id,
        patch: { urutan: current.urutan },
      },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'URUTKAN_KELAS',
      detail: `Menggeser urutan kelas ${current.nama_kelas} ke posisi ${neighbor.urutan}.`,
    });

    return this.normalizeKelasOrder();
  },

  async deleteKelas(
    id: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string }> {
    const [kls, santriInKelas, pbmInKelas] = await Promise.all([
      repo.get('kelas', id),
      repo.list('santri', {
        where: [
          { field: 'kelas_id', op: '==', value: id },
          { field: 'status_santri', op: '==', value: 'AKTIF' },
        ],
      }),
      repo.list('pembelajaran', {
        where: [{ field: 'kelas_id', op: '==', value: id }],
      }),
    ]);

    if (!kls) return { ok: false, error: 'Data kelas tidak ditemukan.' };

    if (santriInKelas.length > 0) {
      return {
        ok: false,
        error: `Kelas ${kls.nama_kelas} masih berisi ${santriInKelas.length} santri aktif. Pindahkan atau keluarkan santri terlebih dahulu.`,
      };
    }

    if (pbmInKelas.length > 0) {
      return {
        ok: false,
        error: `Kelas ${kls.nama_kelas} masih memiliki ${pbmInKelas.length} jadwal pembelajaran aktif.`,
      };
    }

    await repo.delete('kelas', id);
    await this.normalizeKelasOrder();

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'HAPUS_KELAS',
      detail: `Menghapus kelas ${kls.nama_kelas}.`,
    });

    return { ok: true };
  },

  async assignSantriToKelas(
    kelasId: string,
    santriIds: string[],
    session: AdminSession | null
  ): Promise<{ ok: boolean; updatedCount: number; error?: string }> {
    const kls = await repo.get('kelas', kelasId);
    if (!kls) return { ok: false, updatedCount: 0, error: 'Kelas tidak ditemukan.' };

    const allSantri = await repo.list('santri');
    const targets = allSantri.filter((s) => santriIds.includes(s.id));
    const incompatible = targets.filter(
      (s) => !isGenderCompatibleWithKelas(s.gender, kls.kategori_gender)
    );
    if (incompatible.length > 0) {
      return {
        ok: false,
        updatedCount: 0,
        error: `Santri ${incompatible[0]?.nama} (${incompatible[0]?.unit_gender}) tidak sesuai dengan kategori kelas ${kls.kategori_gender}.`,
      };
    }

    const now = toISOJakarta();
    await repo.batchWrite(
      targets.map((s) => ({
        type: 'update',
        collection: 'santri',
        id: s.id,
        patch: { kelas_id: kelasId, updated_at: now } as Partial<Santri>,
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'MASUKKAN_SANTRI_KELAS',
      detail: `Menempatkan ${targets.length} santri ke kelas ${kls.nama_kelas}.`,
    });

    return { ok: true, updatedCount: targets.length };
  },

  async removeSantriFromKelas(
    kelasId: string,
    santriIds: string[],
    session: AdminSession | null
  ): Promise<number> {
    if (santriIds.length === 0) return 0;
    const kls = await repo.get('kelas', kelasId);
    const now = toISOJakarta();
    await repo.batchWrite(
      santriIds.map((id) => ({
        type: 'update',
        collection: 'santri',
        id,
        patch: { kelas_id: null, updated_at: now } as Partial<Santri>,
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'KELUARKAN_SANTRI_KELAS',
      detail: `Mengeluarkan ${santriIds.length} santri dari kelas ${kls?.nama_kelas ?? kelasId}.`,
    });

    return santriIds.length;
  },
};
