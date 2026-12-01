import {
  evaluateSantriResidu,
  validateKkField,
  validateNikField,
  validateNisField,
  validateNisnField,
  validateWaField,
} from '@/config/validation.rules';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type {
  AdminSession,
  Gender,
  JenjangFormal,
  Notifikasi,
  Santri,
  SantriVerifikasiData,
  UnitGender,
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

/**
 * Daftar kriteria kelengkapan biodata santri (total 16 kriteria, bobot sama = 100%).
 * Status "VALID (100%)" hanya tercapai jika seluruh kriteria ini terpenuhi & lolos validasi digit.
 */
export interface SantriCompletenessResult {
  percent: number;
  isValid100: boolean;
  missingOrInvalid: string[];
}

export function deriveUnitGender(gender: Gender): UnitGender {
  return gender === 'L' ? 'PUTRA' : 'PUTRI';
}

export function validateSantriRecord(
  santri: Santri,
  allSantri: Pick<Santri, 'id' | 'nis'>[]
): Santri {
  const normalized: Santri = {
    ...santri,
    nis: (santri.nis ?? '').trim(),
    nama: toUpperName(santri.nama),
    tempat_lahir: toUpperName(santri.tempat_lahir),
    unit_gender: deriveUnitGender(santri.gender),
    nik: (santri.nik ?? '').trim(),
    no_kk: (santri.no_kk ?? '').trim(),
    nisn: (santri.nisn ?? '').trim(),
    nama_ayah: toUpperName(santri.nama_ayah),
    nama_ibu: toUpperName(santri.nama_ibu),
    nama_wali: toUpperName(santri.nama_wali),
    no_wa_wali: normalizeWA(santri.no_wa_wali),
  };

  const evalRes = evaluateSantriResidu(normalized, allSantri);
  normalized.is_valid = evalRes.is_valid;
  normalized.residu_notes = evalRes.residu_notes;
  return normalized;
}

export function computeSantriCompleteness(
  santri: Partial<Santri>,
  allSantri: Pick<Santri, 'id' | 'nis'>[] = []
): SantriCompletenessResult {
  const jenjang: JenjangFormal = santri.jenjang_formal ?? 'NON_FORMAL';
  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: validateNisField(santri.nis ?? '', allSantri, santri.id).valid, label: 'NIS (8 digit unik)' },
    { ok: Boolean(santri.nama?.trim()), label: 'Nama Lengkap' },
    { ok: Boolean(santri.tempat_lahir?.trim()), label: 'Tempat Lahir' },
    { ok: Boolean(santri.tanggal_lahir?.trim()), label: 'Tanggal Lahir' },
    { ok: validateNikField(santri.nik ?? '').valid, label: 'NIK (16 digit valid)' },
    { ok: validateKkField(santri.no_kk ?? '').valid, label: 'No. KK (16 digit valid)' },
    { ok: Boolean(santri.tanggal_masuk?.trim()), label: 'Tanggal Masuk' },
    { ok: Boolean(santri.kelas_id), label: 'Kelas Diniyah' },
    { ok: Boolean(santri.asrama_id), label: 'Asrama' },
    { ok: validateNisnField(santri.nisn ?? '', jenjang).valid, label: jenjang === 'NON_FORMAL' ? 'NISN (valid jika diisi)' : 'NISN (10 digit wajib SMP/SMK)' },
    { ok: Boolean(santri.alamat_jalan?.trim()), label: 'Alamat Jalan/Dusun' },
    { ok: Boolean(santri.desa_kelurahan?.trim()), label: 'Desa/Kelurahan' },
    { ok: Boolean(santri.nama_ayah?.trim()), label: 'Nama Ayah' },
    { ok: Boolean(santri.nama_ibu?.trim()), label: 'Nama Ibu' },
    { ok: Boolean(santri.nama_wali?.trim()), label: 'Nama Wali' },
    { ok: validateWaField(santri.no_wa_wali ?? '').valid, label: 'No. WA Wali (≥10 digit)' },
  ];

  const missingOrInvalid = checks.filter((c) => !c.ok).map((c) => c.label);
  const passed = checks.length - missingOrInvalid.length;
  const percent = Math.round((passed / checks.length) * 100);

  return {
    percent,
    isValid100: missingOrInvalid.length === 0,
    missingOrInvalid,
  };
}

export type MassActionType = 'PINDAH_KELAS' | 'MUTASI' | 'LULUS';

export function guardMassAction(
  selected: Santri[],
  aksi: MassActionType
): { ok: boolean; residuSantri: Santri[]; message?: string } {
  if (selected.length === 0) {
    return { ok: false, residuSantri: [], message: 'Pilih minimal 1 santri.' };
  }
  if (aksi === 'PINDAH_KELAS') {
    return { ok: true, residuSantri: [] };
  }
  const residuSantri = selected.filter((s) => !s.is_valid);
  if (residuSantri.length > 0) {
    return {
      ok: false,
      residuSantri,
      message: `${residuSantri.length} santri terpilih masih berstatus RESIDU dan mengunci aksi ${
        aksi === 'MUTASI' ? 'Mutasi' : 'Kelulusan'
      }. Perbaiki data terlebih dahulu.`,
    };
  }
  return { ok: true, residuSantri: [] };
}

export interface SaveSantriResult {
  ok: boolean;
  data?: Santri;
  error?: string;
}

export const santriService = {
  async saveSantri(
    input: Partial<Santri> & { nis: string; nama: string; gender: Gender },
    session: AdminSession | null
  ): Promise<SaveSantriResult> {
    const allSantri = await repo.list('santri');
    const existing = input.id ? allSantri.find((s) => s.id === input.id) : null;

    // NIS wajib 8 digit dan unik walaupun data lain Residu
    const nisCheck = validateNisField(input.nis, allSantri, input.id);
    if (!nisCheck.valid) {
      return { ok: false, error: nisCheck.message };
    }

    const now = toISOJakarta();
    const base: Santri = {
      id: existing?.id ?? input.id ?? generateUUID(),
      nis: input.nis.trim(),
      nama: toUpperName(input.nama),
      tempat_lahir: toUpperName(input.tempat_lahir ?? ''),
      tanggal_lahir: input.tanggal_lahir ?? '',
      gender: input.gender,
      unit_gender: deriveUnitGender(input.gender),
      anak_ke: input.anak_ke ?? null,
      jumlah_saudara: input.jumlah_saudara ?? null,
      nik: (input.nik ?? '').trim(),
      no_kk: (input.no_kk ?? '').trim(),
      tanggal_masuk: input.tanggal_masuk ?? now.slice(0, 10),
      kelas_id: input.kelas_id ?? null,
      asrama_id: input.asrama_id ?? null,
      asal_sekolah: input.asal_sekolah ?? '',
      npsn_asal: input.npsn_asal ?? '',
      alamat_sekolah_asal: input.alamat_sekolah_asal ?? '',
      jenjang_formal: input.jenjang_formal ?? 'NON_FORMAL',
      nisn: (input.nisn ?? '').trim(),
      kelas_formal: input.kelas_formal ?? '',
      alamat_jalan: input.alamat_jalan ?? '',
      rt_rw: input.rt_rw ?? '',
      desa_kelurahan: input.desa_kelurahan ?? '',
      kecamatan: input.kecamatan ?? '',
      kabupaten_kota: input.kabupaten_kota ?? '',
      provinsi: input.provinsi ?? '',
      nama_ayah: toUpperName(input.nama_ayah ?? ''),
      nama_ibu: toUpperName(input.nama_ibu ?? ''),
      nama_wali: toUpperName(input.nama_wali ?? ''),
      pekerjaan_wali: input.pekerjaan_wali ?? '',
      penghasilan_wali: input.penghasilan_wali ?? '',
      no_wa_wali: normalizeWA(input.no_wa_wali ?? ''),
      catatan_lainnya: input.catatan_lainnya ?? '',
      foto_url: input.foto_url,
      status_santri: input.status_santri ?? existing?.status_santri ?? 'AKTIF',
      tanggal_mutasi_lulus: input.tanggal_mutasi_lulus ?? existing?.tanggal_mutasi_lulus ?? null,
      alasan_mutasi: input.alasan_mutasi ?? existing?.alasan_mutasi ?? null,
      tahun_lulus: input.tahun_lulus ?? existing?.tahun_lulus ?? null,
      is_valid: false,
      residu_notes: [],
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };

    const validated = validateSantriRecord(base, allSantri);
    const saved = existing
      ? await repo.update('santri', validated.id, validated)
      : await repo.create('santri', validated);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: existing ? 'UBAH_SANTRI' : 'TAMBAH_SANTRI',
      detail: `${existing ? 'Memperbarui' : 'Menambah'} santri ${saved.nama} (NIS ${saved.nis}) — status ${
        saved.is_valid ? 'VALID' : 'RESIDU'
      }.`,
    });

    return { ok: true, data: saved };
  },

  async deleteSantri(
    id: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string }> {
    const s = await repo.get('santri', id);
    if (!s) return { ok: false, error: 'Data santri tidak ditemukan.' };

    const [tagihan, trx, rek, izin, denda] = await Promise.all([
      repo.list('tagihan_santri', { where: [{ field: 'santri_id', op: '==', value: id }] }),
      repo.list('pembayaran_transaksi', { where: [{ field: 'santri_id', op: '==', value: id }] }),
      repo.list('tabungan_rekening', { where: [{ field: 'santri_id', op: '==', value: id }] }),
      repo.list('keamanan_perizinan', { where: [{ field: 'santri_id', op: '==', value: id }] }),
      repo.list('keamanan_denda', { where: [{ field: 'santri_id', op: '==', value: id }] }),
    ]);

    const historyCount =
      tagihan.length + trx.length + rek.length + izin.length + denda.length;
    if (historyCount > 0) {
      return {
        ok: false,
        error: `Santri ${s.nama} sudah memiliki ${historyCount} riwayat transaksi/tabungan/keamanan dan tidak boleh dihapus permanen. Gunakan aksi Mutasi.`,
      };
    }

    await repo.delete('santri', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'HAPUS_SANTRI',
      detail: `Menghapus permanen santri ${s.nama} (NIS ${s.nis}).`,
    });
    return { ok: true };
  },

  async executeMassPindahKelas(
    santriIds: string[],
    targetKelasId: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    const targetKelas = await repo.get('kelas', targetKelasId);
    if (!targetKelas) return { ok: false, count: 0, error: 'Kelas tujuan tidak ditemukan.' };

    const all = await repo.list('santri');
    const selected = all.filter((s) => santriIds.includes(s.id));

    const incompatible = selected.find((s) => {
      if (targetKelas.kategori_gender === 'PUTRA_SAJA') return s.gender !== 'L';
      if (targetKelas.kategori_gender === 'PUTRI_SAJA') return s.gender !== 'P';
      return false;
    });
    if (incompatible) {
      return {
        ok: false,
        count: 0,
        error: `Santri ${incompatible.nama} (${incompatible.unit_gender}) tidak cocok dengan kategori kelas tujuan ${targetKelas.kategori_gender}.`,
      };
    }

    const now = toISOJakarta();
    await repo.batchWrite(
      selected.map((s) => ({
        type: 'update',
        collection: 'santri',
        id: s.id,
        patch: { kelas_id: targetKelasId, updated_at: now },
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'PINDAH_KELAS_MASSAL',
      detail: `Memindahkan ${selected.length} santri ke kelas ${targetKelas.nama_kelas}.`,
    });

    return { ok: true, count: selected.length };
  },

  async executeMassMutasi(
    santriIds: string[],
    tanggalMutasi: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    const all = await repo.list('santri');
    const selected = all.filter((s) => santriIds.includes(s.id));
    const guard = guardMassAction(selected, 'MUTASI');
    if (!guard.ok) return { ok: false, count: 0, error: guard.message };

    const now = toISOJakarta();
    await repo.batchWrite(
      selected.map((s) => ({
        type: 'update',
        collection: 'santri',
        id: s.id,
        patch: {
          status_santri: 'MUTASI',
          tanggal_mutasi_lulus: tanggalMutasi,
          alasan_mutasi: alasan.trim(),
          updated_at: now,
        },
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'MUTASI_SANTRI_MASSAL',
      detail: `Memutasikan ${selected.length} santri (${alasan.trim()}).`,
    });

    return { ok: true, count: selected.length };
  },

  async executeMassLulus(
    santriIds: string[],
    tahunLulus: string,
    tanggalLulus: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    const all = await repo.list('santri');
    const selected = all.filter((s) => santriIds.includes(s.id));
    const guard = guardMassAction(selected, 'LULUS');
    if (!guard.ok) return { ok: false, count: 0, error: guard.message };

    const now = toISOJakarta();
    await repo.batchWrite(
      selected.map((s) => ({
        type: 'update',
        collection: 'santri',
        id: s.id,
        patch: {
          status_santri: 'LULUS',
          tahun_lulus: tahunLulus.trim(),
          tanggal_mutasi_lulus: tanggalLulus,
          updated_at: now,
        },
      }))
    );

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'LULUSKAN_SANTRI_MASSAL',
      detail: `Meluluskan ${selected.length} santri angkatan ${tahunLulus}.`,
    });

    return { ok: true, count: selected.length };
  },

  async reactivateSantri(
    santriId: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<Santri> {
    const s = await repo.get('santri', santriId);
    if (!s) throw new Error('Santri tidak ditemukan.');
    const now = toISOJakarta();
    const updated = await repo.update('santri', santriId, {
      status_santri: 'AKTIF',
      alasan_mutasi: null,
      tanggal_mutasi_lulus: null,
      tahun_lulus: null,
      updated_at: now,
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'AKTIFKAN_KEMBALI_SANTRI',
      detail: `Mengaktifkan kembali santri ${s.nama} (NIS ${s.nis}). Alasan: ${alasan.trim()}.`,
    });

    return updated;
  },

  async importSantriBatch(
    rows: Array<Partial<Santri>>,
    session: AdminSession | null
  ): Promise<{
    inserted: number;
    updated: number;
    residuCount: number;
    rejected: Array<{ nis: string; nama: string; alasan: string }>;
  }> {
    const existingList = await repo.list('santri');
    const byNis = new Map(existingList.map((s) => [s.nis, s]));
    const seenInImport = new Set<string>();
    const now = toISOJakarta();

    let inserted = 0;
    let updated = 0;
    let residuCount = 0;
    const rejected: Array<{ nis: string; nama: string; alasan: string }> = [];

    const workingAll = [...existingList];

    for (const r of rows) {
      const nis = String(r.nis ?? '').trim();
      const nama = toUpperName(String(r.nama ?? ''));
      if (!/^\d{8}$/.test(nis)) {
        rejected.push({ nis: nis || '(kosong)', nama, alasan: 'NIS wajib 8 digit angka' });
        continue;
      }
      if (seenInImport.has(nis)) {
        rejected.push({ nis, nama, alasan: 'NIS duplikat di dalam berkas impor' });
        continue;
      }
      seenInImport.add(nis);

      const existing = byNis.get(nis);
      const gender: Gender = r.gender === 'P' ? 'P' : 'L';
      const candidate: Santri = {
        id: existing?.id ?? generateUUID(),
        nis,
        nama: nama || existing?.nama || 'TANPA NAMA',
        tempat_lahir: toUpperName(r.tempat_lahir ?? existing?.tempat_lahir ?? ''),
        tanggal_lahir: r.tanggal_lahir ?? existing?.tanggal_lahir ?? '',
        gender,
        unit_gender: deriveUnitGender(gender),
        anak_ke: r.anak_ke ?? existing?.anak_ke ?? null,
        jumlah_saudara: r.jumlah_saudara ?? existing?.jumlah_saudara ?? null,
        nik: String(r.nik ?? existing?.nik ?? '').trim(),
        no_kk: String(r.no_kk ?? existing?.no_kk ?? '').trim(),
        tanggal_masuk: r.tanggal_masuk ?? existing?.tanggal_masuk ?? now.slice(0, 10),
        kelas_id: r.kelas_id ?? existing?.kelas_id ?? null,
        asrama_id: r.asrama_id ?? existing?.asrama_id ?? null,
        asal_sekolah: r.asal_sekolah ?? existing?.asal_sekolah ?? '',
        npsn_asal: r.npsn_asal ?? existing?.npsn_asal ?? '',
        alamat_sekolah_asal: r.alamat_sekolah_asal ?? existing?.alamat_sekolah_asal ?? '',
        jenjang_formal: r.jenjang_formal ?? existing?.jenjang_formal ?? 'NON_FORMAL',
        nisn: String(r.nisn ?? existing?.nisn ?? '').trim(),
        kelas_formal: r.kelas_formal ?? existing?.kelas_formal ?? '',
        alamat_jalan: r.alamat_jalan ?? existing?.alamat_jalan ?? '',
        rt_rw: r.rt_rw ?? existing?.rt_rw ?? '',
        desa_kelurahan: r.desa_kelurahan ?? existing?.desa_kelurahan ?? '',
        kecamatan: r.kecamatan ?? existing?.kecamatan ?? '',
        kabupaten_kota: r.kabupaten_kota ?? existing?.kabupaten_kota ?? '',
        provinsi: r.provinsi ?? existing?.provinsi ?? '',
        nama_ayah: toUpperName(r.nama_ayah ?? existing?.nama_ayah ?? ''),
        nama_ibu: toUpperName(r.nama_ibu ?? existing?.nama_ibu ?? ''),
        nama_wali: toUpperName(r.nama_wali ?? existing?.nama_wali ?? ''),
        pekerjaan_wali: r.pekerjaan_wali ?? existing?.pekerjaan_wali ?? '',
        penghasilan_wali: r.penghasilan_wali ?? existing?.penghasilan_wali ?? '',
        no_wa_wali: normalizeWA(r.no_wa_wali ?? existing?.no_wa_wali ?? ''),
        catatan_lainnya: r.catatan_lainnya ?? existing?.catatan_lainnya ?? '',
        status_santri: existing?.status_santri ?? 'AKTIF',
        tanggal_mutasi_lulus: existing?.tanggal_mutasi_lulus ?? null,
        alasan_mutasi: existing?.alasan_mutasi ?? null,
        tahun_lulus: existing?.tahun_lulus ?? null,
        is_valid: false,
        residu_notes: [],
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };

      const validated = validateSantriRecord(candidate, workingAll);
      if (!validated.is_valid) residuCount++;

      if (existing) {
        await repo.update('santri', validated.id, validated);
        updated++;
      } else {
        await repo.create('santri', validated);
        workingAll.push(validated);
        inserted++;
      }
    }

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'IMPOR_EXCEL_SANTRI',
      detail: `Impor Excel santri: ${inserted} baru, ${updated} diperbarui, ${residuCount} Residu, ${rejected.length} ditolak.`,
    });

    return { inserted, updated, residuCount, rejected };
  },

  async approveVerifikasiData(
    verifikasiId: string,
    session: AdminSession | null
  ): Promise<Santri> {
    const req = await repo.get('santri_verifikasi_data', verifikasiId);
    if (!req) throw new Error('Pengajuan verifikasi tidak ditemukan.');

    const [santri, allSantri] = await Promise.all([
      repo.get('santri', req.santri_id),
      repo.list('santri'),
    ]);
    if (!santri) throw new Error('Data santri terkait tidak ditemukan.');

    const now = toISOJakarta();
    const merged: Santri = {
      ...santri,
      ...req.data_usulan,
      updated_at: now,
    };
    const validated = validateSantriRecord(merged, allSantri);

    await repo.batchWrite([
      { type: 'update', collection: 'santri', id: santri.id, patch: validated },
      {
        type: 'update',
        collection: 'santri_verifikasi_data',
        id: verifikasiId,
        patch: {
          status: 'DISETUJUI',
          verified_by: session?.user_id ?? 'system',
          verified_at: now,
        } as Partial<SantriVerifikasiData>,
      },
      {
        type: 'create',
        collection: 'notifikasi',
        data: {
          id: generateUUID(),
          penerima_tipe: 'WALI',
          penerima_id: santri.id,
          judul: 'Perubahan Biodata Disetujui',
          isi: `Usulan pembaruan biodata santri ${validated.nama} telah disetujui oleh Admin Data Master.`,
          tautan: '/portal/akun',
          dibaca: false,
          created_at: now,
        } as Notifikasi,
      },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'SETUJUI_VERIFIKASI_DATA',
      detail: `Menyetujui perbaikan biodata ${validated.nama} (NIS ${validated.nis}). Status baru: ${
        validated.is_valid ? 'VALID' : 'RESIDU'
      }.`,
    });

    return validated;
  },

  async rejectVerifikasiData(
    verifikasiId: string,
    alasanTolak: string,
    session: AdminSession | null
  ): Promise<void> {
    const req = await repo.get('santri_verifikasi_data', verifikasiId);
    if (!req) throw new Error('Pengajuan verifikasi tidak ditemukan.');
    const santri = await repo.get('santri', req.santri_id);
    const now = toISOJakarta();

    await repo.batchWrite([
      {
        type: 'update',
        collection: 'santri_verifikasi_data',
        id: verifikasiId,
        patch: {
          status: 'DITOLAK',
          alasan_tolak: alasanTolak.trim(),
          verified_by: session?.user_id ?? 'system',
          verified_at: now,
        } as Partial<SantriVerifikasiData>,
      },
      {
        type: 'create',
        collection: 'notifikasi',
        data: {
          id: generateUUID(),
          penerima_tipe: 'WALI',
          penerima_id: req.santri_id,
          judul: 'Perubahan Biodata Ditolak',
          isi: `Pengajuan perbaikan biodata ditolak dengan alasan: ${alasanTolak.trim()}`,
          tautan: '/portal/akun',
          dibaca: false,
          created_at: now,
        } as Notifikasi,
      },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'DATA_MASTER',
      aksi: 'TOLAK_VERIFIKASI_DATA',
      detail: `Menolak perbaikan biodata santri ${santri?.nama ?? req.santri_id}. Alasan: ${alasanTolak.trim()}.`,
    });
  },
};
