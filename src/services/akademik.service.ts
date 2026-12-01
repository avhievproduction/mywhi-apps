import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type {
  AdminRole,
  AdminSession,
  KeamananDenda,
  NilaiRapor,
  NilaiRaporItem,
  Pembelajaran,
  PredikatScale,
  Santri,
  SemesterType,
  SesiJam,
  TagihanSantri,
  UjianPersyaratan,
  UjianSyaratMaster,
} from '@/types';
import { generateUUID, toISOJakarta } from '@/utils/formatters';

export const DEFAULT_PREDIKAT_SCALE: PredikatScale = {
  A: 90,
  B: 80,
  C: 70,
  D: 60,
};

export const BIDANG_AKADEMIK_DEFAULTS = [
  'Nahwu & Shorof',
  'Fiqih / Ushul Fiqih',
  'Akhlaq & Tasawuf',
  'Tarikh Islam / Sejarah',
  'Bahasa Arab & Lughah',
  'Tauhid / Akidah',
  'Al-Qur\'an & Tafsir',
  'Hadits',
];

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

export function filterSantriForAkademikRole(
  santriList: Santri[],
  role: AdminRole
): Santri[] {
  if (role === 'AKADEMIK_PUTRA') {
    return santriList.filter((s) => s.unit_gender === 'PUTRA');
  }
  if (role === 'AKADEMIK_PUTRI') {
    return santriList.filter((s) => s.unit_gender === 'PUTRI');
  }
  return santriList;
}

export function countMapelByGuru(
  pembelajaranList: Pembelajaran[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of pembelajaranList) {
    map.set(p.guru_id, (map.get(p.guru_id) ?? 0) + 1);
  }
  return map;
}

export function detectScheduleConflict(
  candidate: Omit<Pembelajaran, 'id'> & { id?: string },
  existingList: Pembelajaran[]
): {
  kelasConflict: Pembelajaran | null;
  guruConflict: Pembelajaran | null;
} {
  const sameSlot = existingList.filter(
    (p) =>
      p.id !== candidate.id &&
      p.tahun_ajaran_id === candidate.tahun_ajaran_id &&
      p.hari === candidate.hari &&
      p.sesi_jam === candidate.sesi_jam
  );

  const kelasConflict =
    sameSlot.find((p) => p.kelas_id === candidate.kelas_id) ?? null;
  const guruConflict =
    sameSlot.find((p) => p.guru_id === candidate.guru_id) ?? null;

  return { kelasConflict, guruConflict };
}

export function getPredikatFromNilai(
  nilai: number,
  scale: PredikatScale = DEFAULT_PREDIKAT_SCALE
): string {
  if (nilai >= scale.A) return 'A';
  if (nilai >= scale.B) return 'B';
  if (nilai >= scale.C) return 'C';
  if (nilai >= scale.D) return 'D';
  return 'E';
}

/**
 * Menghitung rata-rata dan peringkat kelas menggunakan aturan Competition Ranking (1, 1, 3):
 * Santri dengan nilai rata-rata yang persis sama memperoleh peringkat yang sama,
 * sedangkan peringkat santri berikutnya melompat sesuai jumlah santri di atasnya.
 */
export function computeClassRanking(
  raporList: NilaiRapor[]
): NilaiRapor[] {
  const withAvg = raporList.map((r) => {
    const validScores = r.daftar_nilai.filter(
      (n) => typeof n.nilai_angka === 'number' && !Number.isNaN(n.nilai_angka)
    );
    const avg =
      validScores.length > 0
        ? Number(
            (
              validScores.reduce((sum, n) => sum + n.nilai_angka, 0) /
              validScores.length
            ).toFixed(2)
          )
        : 0;
    return { ...r, rata_rata: avg };
  });

  const sorted = [...withAvg].sort((a, b) => b.rata_rata - a.rata_rata);
  const rankById = new Map<string, number>();

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i]!;
    if (cur.daftar_nilai.length === 0) {
      rankById.set(cur.id, i + 1);
      continue;
    }
    if (i > 0 && sorted[i - 1]!.rata_rata === cur.rata_rata) {
      rankById.set(cur.id, rankById.get(sorted[i - 1]!.id) ?? i + 1);
    } else {
      rankById.set(cur.id, i + 1);
    }
  }

  return withAvg.map((r) => ({
    ...r,
    peringkat: r.daftar_nilai.length > 0 ? (rankById.get(r.id) ?? null) : null,
  }));
}

export interface EvaluatedSyaratDetail {
  syaratId: string;
  nama: string;
  tipe: UjianSyaratMaster['tipe'];
  wajib: boolean;
  terpenuhi: boolean;
  sumberInfo: string;
}

export function evaluateSyaratForSantri(params: {
  santriId: string;
  syaratList: UjianSyaratMaster[];
  manualChecklist: Record<string, boolean>;
  tagihanSantri: TagihanSantri[];
  dendaSantri: KeamananDenda[];
}): {
  status_layak: 'MEMENUHI' | 'BELUM_MEMENUHI';
  details: EvaluatedSyaratDetail[];
  catatan_kekurangan: string;
} {
  const { syaratList, manualChecklist, tagihanSantri, dendaSantri } = params;

  const openTagihan = tagihanSantri.filter(
    (t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN'
  );
  const openDenda = dendaSantri.filter((d) => d.status === 'BELUM_LUNAS');

  const details: EvaluatedSyaratDetail[] = syaratList.map((sy) => {
    if (sy.tipe === 'AUTO_PEMBAYARAN') {
      const targetKode = String(
        (sy.parameter as { kode_biaya?: string })?.kode_biaya ?? ''
      ).trim();
      const matchingOpen = targetKode
        ? openTagihan.filter((t) =>
            t.nama_tagihan_lengkap.toUpperCase().includes(targetKode.toUpperCase())
          )
        : openTagihan;
      const ok = matchingOpen.length === 0;
      return {
        syaratId: sy.id,
        nama: sy.nama_syarat,
        tipe: sy.tipe,
        wajib: sy.wajib,
        terpenuhi: manualChecklist[sy.id] ?? ok,
        sumberInfo: ok
          ? 'Auto Pembayaran: Lunas'
          : `Auto Pembayaran: ${matchingOpen.length} tagihan terbuka`,
      };
    }

    if (sy.tipe === 'AUTO_KEAMANAN') {
      const ok = openDenda.length === 0;
      return {
        syaratId: sy.id,
        nama: sy.nama_syarat,
        tipe: sy.tipe,
        wajib: sy.wajib,
        terpenuhi: manualChecklist[sy.id] ?? ok,
        sumberInfo: ok
          ? 'Auto Keamanan: Bebas Denda'
          : `Auto Keamanan: ${openDenda.length} denda belum lunas`,
      };
    }

    const checked = Boolean(manualChecklist[sy.id]);
    return {
      syaratId: sy.id,
      nama: sy.nama_syarat,
      tipe: sy.tipe,
      wajib: sy.wajib,
      terpenuhi: checked,
      sumberInfo: checked ? 'Manual: Terpenuhi' : 'Manual: Belum dicentang',
    };
  });

  const lacking = details.filter((d) => d.wajib && !d.terpenuhi);
  return {
    status_layak: lacking.length === 0 ? 'MEMENUHI' : 'BELUM_MEMENUHI',
    details,
    catatan_kekurangan: lacking.map((l) => l.nama).join('; '),
  };
}

export const akademikService = {
  // ======================================================
  // SESI JAM & PEMBELAJARAN
  // ======================================================
  async saveSesiJam(
    input: Omit<SesiJam, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<SesiJam> {
    const clean: SesiJam = {
      id: input.id ?? generateUUID(),
      urutan: Number(input.urutan) || 1,
      label: input.label.trim(),
      jam_mulai: input.jam_mulai.trim(),
      jam_selesai: input.jam_selesai.trim(),
    };
    const existing = input.id ? await repo.get('sesi_jam', input.id) : null;
    const saved = existing
      ? await repo.update('sesi_jam', clean.id, clean)
      : await repo.create('sesi_jam', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: existing ? 'UBAH_SESI_JAM' : 'TAMBAH_SESI_JAM',
      detail: `${clean.label} (${clean.jam_mulai} - ${clean.jam_selesai}).`,
    });
    return saved;
  },

  async deleteSesiJam(id: string, session: AdminSession | null): Promise<void> {
    const s = await repo.get('sesi_jam', id);
    await repo.delete('sesi_jam', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: 'HAPUS_SESI_JAM',
      detail: `Menghapus sesi jam ${s?.label ?? id}.`,
    });
  },

  async savePembelajaran(
    input: Omit<Pembelajaran, 'id'> & { id?: string },
    allowGuruConflict: boolean,
    session: AdminSession | null
  ): Promise<{
    ok: boolean;
    data?: Pembelajaran;
    conflictType?: 'KELAS' | 'GURU';
    error?: string;
  }> {
    const all = await repo.list('pembelajaran');
    const conflicts = detectScheduleConflict(input, all);

    if (conflicts.kelasConflict) {
      return {
        ok: false,
        conflictType: 'KELAS',
        error: `Bentrok Jadwal Kelas: Kelas ini sudah memiliki pembelajaran "${conflicts.kelasConflict.kitab}" pada hari ${input.hari} (${input.sesi_jam}).`,
      };
    }

    if (conflicts.guruConflict && !allowGuruConflict) {
      return {
        ok: false,
        conflictType: 'GURU',
        error: `Peringatan Bentrok Guru: Guru pengampu sudah dijadwalkan mengajar "${conflicts.guruConflict.kitab}" di kelas lain pada waktu yang sama.`,
      };
    }

    const clean: Pembelajaran = {
      id: input.id ?? generateUUID(),
      tahun_ajaran_id: input.tahun_ajaran_id,
      kelas_id: input.kelas_id,
      kitab: input.kitab.trim(),
      mapel: input.mapel.trim(),
      bidang: input.bidang.trim(),
      guru_id: input.guru_id,
      hari: input.hari,
      sesi_jam: input.sesi_jam,
    };

    const existing = input.id ? await repo.get('pembelajaran', input.id) : null;
    const saved = existing
      ? await repo.update('pembelajaran', clean.id, clean)
      : await repo.create('pembelajaran', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: existing ? 'UBAH_PEMBELAJARAN' : 'TAMBAH_PEMBELAJARAN',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} jadwal ${clean.kitab} (${clean.mapel}) pada ${clean.hari} ${clean.sesi_jam}.`,
    });

    return { ok: true, data: saved };
  },

  async deletePembelajaran(
    id: string,
    session: AdminSession | null
  ): Promise<void> {
    const p = await repo.get('pembelajaran', id);
    await repo.delete('pembelajaran', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: 'HAPUS_PEMBELAJARAN',
      detail: `Menghapus jadwal ${p?.kitab ?? id}.`,
    });
  },

  async copyJadwalTahunSebelumnya(
    fromTahunAjaranId: string,
    toTahunAjaranId: string,
    session: AdminSession | null
  ): Promise<number> {
    const all = await repo.list('pembelajaran');
    const source = all.filter((p) => p.tahun_ajaran_id === fromTahunAjaranId);
    const existingDest = all.filter((p) => p.tahun_ajaran_id === toTahunAjaranId);

    const toCreate: Pembelajaran[] = [];
    for (const s of source) {
      const dup = existingDest.some(
        (d) =>
          d.kelas_id === s.kelas_id &&
          d.hari === s.hari &&
          d.sesi_jam === s.sesi_jam
      );
      if (!dup) {
        toCreate.push({
          ...s,
          id: generateUUID(),
          tahun_ajaran_id: toTahunAjaranId,
        });
      }
    }

    if (toCreate.length > 0) {
      await repo.batchWrite(
        toCreate.map((d) => ({
          type: 'create',
          collection: 'pembelajaran',
          data: d,
        }))
      );
      await auditService.logActivity({
        ...actorMeta(session),
        modul: 'AKADEMIK',
        aksi: 'SALIN_JADWAL_TAHUN_AJARAN',
        detail: `Menyalin ${toCreate.length} jadwal pembelajaran ke tahun ajaran aktif.`,
      });
    }

    return toCreate.length;
  },

  // ======================================================
  // PERSYARATAN UJIAN
  // ======================================================
  async saveSyaratMaster(
    input: Omit<UjianSyaratMaster, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<UjianSyaratMaster> {
    const clean: UjianSyaratMaster = {
      id: input.id ?? generateUUID(),
      tahun_ajaran_id: input.tahun_ajaran_id,
      semester: input.semester,
      nama_syarat: input.nama_syarat.trim(),
      tipe: input.tipe,
      parameter: input.parameter ?? {},
      wajib: input.wajib,
    };
    const existing = input.id
      ? await repo.get('ujian_syarat_master', input.id)
      : null;
    const saved = existing
      ? await repo.update('ujian_syarat_master', clean.id, clean)
      : await repo.create('ujian_syarat_master', clean);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: existing ? 'UBAH_SYARAT_UJIAN' : 'TAMBAH_SYARAT_UJIAN',
      detail: `Master syarat ujian: ${clean.nama_syarat} (${clean.tipe}).`,
    });
    return saved;
  },

  async savePersyaratanSantri(
    record: Omit<UjianPersyaratan, 'id' | 'updated_at'> & { id?: string },
    overrideReason: string | null,
    session: AdminSession | null
  ): Promise<UjianPersyaratan> {
    const all = await repo.list('ujian_persyaratan', {
      where: [
        { field: 'tahun_ajaran_id', op: '==', value: record.tahun_ajaran_id },
        { field: 'semester', op: '==', value: record.semester },
        { field: 'santri_id', op: '==', value: record.santri_id },
      ],
    });
    const existing = all[0];
    const now = toISOJakarta();
    const payload: UjianPersyaratan = {
      ...record,
      id: existing?.id ?? record.id ?? generateUUID(),
      updated_by: session?.nama_tampil ?? 'ADMIN',
      updated_at: now,
    };

    const saved = existing
      ? await repo.update('ujian_persyaratan', payload.id, payload)
      : await repo.create('ujian_persyaratan', payload);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: overrideReason ? 'OVERRIDE_SYARAT_UJIAN' : 'UPDATE_SYARAT_UJIAN',
      detail: `Status syarat ujian santri ${record.santri_id}: ${record.status_layak}${
        overrideReason ? ` (Override: ${overrideReason})` : ''
      }.`,
    });

    return saved;
  },

  // ======================================================
  // NILAI & RAPOR
  // ======================================================
  async saveNilaiRaporBatch(params: {
    tahunAjaranId: string;
    semester: SemesterType;
    kelasId: string;
    updates: Array<{
      santri: Santri;
      daftar_nilai: NilaiRaporItem[];
      sakit: number;
      izin: number;
      alfa: number;
      catatan_wali_kelas: string | null;
      autoPublish?: boolean;
    }>;
    session: AdminSession | null;
  }): Promise<NilaiRapor[]> {
    const existingAll = await repo.list('nilai_rapor', {
      where: [
        { field: 'tahun_ajaran_id', op: '==', value: params.tahunAjaranId },
        { field: 'semester', op: '==', value: params.semester },
        { field: 'kelas_id', op: '==', value: params.kelasId },
      ],
    });
    const existingBySantri = new Map(existingAll.map((r) => [r.santri_id, r]));
    const now = toISOJakarta();

    const mergedMap = new Map<string, NilaiRapor>();
    for (const ex of existingAll) {
      mergedMap.set(ex.santri_id, ex);
    }

    for (const u of params.updates) {
      const prev = existingBySantri.get(u.santri.id);
      const shouldPublish = u.autoPublish ?? prev?.is_published_portal ?? false;
      const next: NilaiRapor = {
        id: prev?.id ?? generateUUID(),
        tahun_ajaran_id: params.tahunAjaranId,
        semester: params.semester,
        santri_id: u.santri.id,
        kelas_id: params.kelasId,
        unit_gender: u.santri.unit_gender,
        daftar_nilai: u.daftar_nilai,
        rata_rata: 0,
        peringkat: null,
        sakit: Math.max(0, u.sakit),
        izin: Math.max(0, u.izin),
        alfa: Math.max(0, u.alfa),
        catatan_wali_kelas: u.catatan_wali_kelas,
        is_published_portal: shouldPublish,
        published_at: shouldPublish ? prev?.published_at ?? now : null,
        published_by: shouldPublish
          ? prev?.published_by ?? params.session?.nama_tampil ?? 'ADMIN'
          : null,
      };
      mergedMap.set(u.santri.id, next);
    }

    const ranked = computeClassRanking(Array.from(mergedMap.values()));

    await repo.batchWrite(
      ranked.map((r) => ({
        type: existingBySantri.has(r.santri_id) ? 'update' : 'create',
        collection: 'nilai_rapor',
        ...(existingBySantri.has(r.santri_id)
          ? { id: r.id, patch: r }
          : { data: r }),
      })) as Parameters<typeof repo.batchWrite>[0]
    );

    await auditService.logActivity({
      ...actorMeta(params.session),
      modul: 'AKADEMIK',
      aksi: 'SIMPAN_NILAI_RAPOR',
      detail: `Menyimpan & menghitung peringkat nilai rapor kelas ${params.kelasId} (${params.updates.length} santri).`,
    });

    return ranked;
  },

  async setPublishPortal(
    raporIds: string[],
    publish: boolean,
    session: AdminSession | null
  ): Promise<void> {
    if (raporIds.length === 0) return;
    const now = toISOJakarta();
    await repo.batchWrite(
      raporIds.map((id) => ({
        type: 'update',
        collection: 'nilai_rapor',
        id,
        patch: {
          is_published_portal: publish,
          published_at: publish ? now : null,
          published_by: publish ? session?.nama_tampil ?? 'ADMIN' : null,
        },
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'AKADEMIK',
      aksi: publish ? 'TAYANG_RAPOR_PORTAL' : 'TARIK_RAPOR_PORTAL',
      detail: `${publish ? 'Menayangkan' : 'Menarik kembali'} ${raporIds.length} rapor di Portal Wali.`,
    });
  },
};
