import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import type {
  AdminSession,
  AmbangPembinaanKeamanan,
  AturanDendaKeamanan,
  KategoriIzin,
  KeamananDenda,
  KeamananPelanggaran,
  KeamananPerizinan,
  MasterJenisPelanggaran,
  Notifikasi,
  Santri,
  TingkatPelanggaran,
} from '@/types';
import {
  generateNextDocNumber,
  generateUUID,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';

export const DEFAULT_ATURAN_DENDA: AturanDendaKeamanan = {
  toleransi_keluar_menit: 15,
  denda_keluar_per_jam: 5000,
  denda_pulang_per_hari: 25000,
};

export const DEFAULT_AMBANG_PEMBINAAN: AmbangPembinaanKeamanan = {
  max_poin: 50,
  max_pelanggaran_berat: 2,
};

export const DEFAULT_MASTER_PELANGGARAN: MasterJenisPelanggaran[] = [
  {
    id: 'mjp-1',
    nama: 'Terlambat Jamaah Sholat',
    tingkat: 'RINGAN',
    sanksi_default: "Membaca Surat Al-Waqi'ah & membersihkan serambi masjid",
    poin_default: 5,
    denda_default: 0,
  },
  {
    id: 'mjp-2',
    nama: 'Tidak Mengikuti Pengajian Kitab Tanpa Izin',
    tingkat: 'RINGAN',
    sanksi_default: 'Menulis nadzom 1 halaman',
    poin_default: 10,
    denda_default: 0,
  },
  {
    id: 'mjp-3',
    nama: 'Keluar Pondok Tanpa Surat Izin Resmi',
    tingkat: 'SEDANG',
    sanksi_default: 'Takzir kebersihan lingkungan & pembinaan keamanan',
    poin_default: 25,
    denda_default: 20000,
  },
  {
    id: 'mjp-4',
    nama: 'Membawa Alat Elektronik / HP Tanpa Izin',
    tingkat: 'BERAT',
    sanksi_default: 'Penyitaan sementara & pemanggilan wali santri',
    poin_default: 40,
    denda_default: 50000,
  },
  {
    id: 'mjp-5',
    nama: 'Merusak Fasilitas / Sarpras Pondok',
    tingkat: 'SEDANG',
    sanksi_default: 'Ganti rugi perbaikan & surat pernyataan',
    poin_default: 30,
    denda_default: 35000,
  },
];

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

/**
 * Menghitung durasi keterlambatan dan nominal denda sesuai Blueprint & Prompt 6:
 * - Keterlambatan dihitung SETELAH toleransi (toleransi_keluar_menit).
 * - IZIN_KELUAR dibulatkan ke atas per jam (Math.ceil(menit / 60)).
 * - IZIN_PULANG dibulatkan ke atas per hari (Math.ceil(menit / 1440)).
 */
export function hitungDenda(
  kategoriIzin: KategoriIzin,
  batasKembaliISO: string,
  waktuAktualISO: string,
  aturan: AturanDendaKeamanan
): {
  isLate: boolean;
  durasiTerlambatMenit: number;
  nominalDenda: number;
} {
  const batasMs = new Date(batasKembaliISO).getTime();
  const aktualMs = new Date(waktuAktualISO).getTime();
  if (Number.isNaN(batasMs) || Number.isNaN(aktualMs)) {
    return { isLate: false, durasiTerlambatMenit: 0, nominalDenda: 0 };
  }

  const diffMenit = Math.floor((aktualMs - batasMs) / 60_000);
  if (diffMenit <= aturan.toleransi_keluar_menit) {
    return { isLate: false, durasiTerlambatMenit: 0, nominalDenda: 0 };
  }

  const durasiSetelahToleransi = diffMenit - aturan.toleransi_keluar_menit;
  let nominal = 0;

  if (kategoriIzin === 'IZIN_KELUAR') {
    const jamDibulatkan = Math.max(1, Math.ceil(durasiSetelahToleransi / 60));
    nominal = jamDibulatkan * aturan.denda_keluar_per_jam;
  } else {
    const hariDibulatkan = Math.max(
      1,
      Math.ceil(durasiSetelahToleransi / (60 * 24))
    );
    nominal = hariDibulatkan * aturan.denda_pulang_per_hari;
  }

  return {
    isLate: true,
    durasiTerlambatMenit: diffMenit,
    nominalDenda: nominal,
  };
}

export const keamananService = {
  async getAturanDenda(): Promise<AturanDendaKeamanan> {
    const sys = await settingsService.getSystemSettings();
    return sys?.aturan_denda_keamanan ?? DEFAULT_ATURAN_DENDA;
  },

  async getMasterJenisPelanggaran(): Promise<MasterJenisPelanggaran[]> {
    const sys = await settingsService.getSystemSettings();
    return sys?.master_jenis_pelanggaran && sys.master_jenis_pelanggaran.length > 0
      ? sys.master_jenis_pelanggaran
      : DEFAULT_MASTER_PELANGGARAN;
  },

  async getAmbangPembinaan(): Promise<AmbangPembinaanKeamanan> {
    const sys = await settingsService.getSystemSettings();
    return sys?.ambang_pembinaan_keamanan ?? DEFAULT_AMBANG_PEMBINAAN;
  },

  async approveIzin(
    izinId: string,
    session: AdminSession | null
  ): Promise<KeamananPerizinan> {
    const izin = await repo.get('keamanan_perizinan', izinId);
    if (!izin) throw new Error('Data perizinan tidak ditemukan.');
    const santri = await repo.get('santri', izin.santri_id);
    const now = toISOJakarta();

    const updated = await repo.update('keamanan_perizinan', izinId, {
      status: 'SEDANG_IZIN',
      approved_by: session?.user_id ?? 'admin',
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: izin.santri_id,
      judul: 'Pengajuan Izin Disetujui',
      isi: `Izin ${izin.kategori_izin === 'IZIN_KELUAR' ? 'Keluar' : 'Pulang'} untuk ${
        santri?.nama ?? 'Santri'
      } telah disetujui.`,
      tautan: '/portal/perizinan',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'SETUJUI_IZIN',
      detail: `Menyetujui izin ${santri?.nama ?? izin.santri_id} (${izin.kategori_izin}).`,
    });

    return updated;
  },

  async rejectIzin(
    izinId: string,
    alasanTolak: string,
    session: AdminSession | null
  ): Promise<KeamananPerizinan> {
    const izin = await repo.get('keamanan_perizinan', izinId);
    if (!izin) throw new Error('Data perizinan tidak ditemukan.');
    const santri = await repo.get('santri', izin.santri_id);
    const now = toISOJakarta();

    const updated = await repo.update('keamanan_perizinan', izinId, {
      status: 'DITOLAK',
      alasan_tolak: alasanTolak.trim(),
      approved_by: session?.user_id ?? 'admin',
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: izin.santri_id,
      judul: 'Pengajuan Izin Ditolak',
      isi: `Pengajuan izin untuk ${santri?.nama ?? 'Santri'} ditolak: ${alasanTolak.trim()}`,
      tautan: '/portal/perizinan',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'TOLAK_IZIN',
      detail: `Menolak izin ${santri?.nama ?? izin.santri_id}. Alasan: ${alasanTolak.trim()}`,
    });

    return updated;
  },

  async createIzinLangsung(
    params: {
      santri: Santri;
      kategori_izin: KategoriIzin;
      waktu_keluar: string;
      batas_kembali: string;
      keperluan: string;
      penjemput: string;
    },
    session: AdminSession | null
  ): Promise<KeamananPerizinan> {
    const now = toISOJakarta();
    const record: KeamananPerizinan = {
      id: generateUUID(),
      santri_id: params.santri.id,
      unit_gender: params.santri.unit_gender,
      kategori_izin: params.kategori_izin,
      sumber_pengajuan: 'INPUT_ADMIN',
      waktu_keluar: params.waktu_keluar,
      batas_kembali: params.batas_kembali,
      waktu_kembali_aktual: null,
      keperluan: params.keperluan.trim(),
      penjemput: toUpperName(params.penjemput),
      status: 'SEDANG_IZIN',
      alasan_tolak: null,
      durasi_terlambat_menit: 0,
      denda_id: null,
      approved_by: session?.user_id ?? 'admin',
      created_at: now,
    };

    const created = await repo.create('keamanan_perizinan', record);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'INPUT_IZIN_LANGSUNG',
      detail: `Mencatat izin ${params.kategori_izin} untuk ${params.santri.nama} (${params.santri.nis}).`,
    });
    return created;
  },

  async konfirmasiKembali(
    izinId: string,
    waktuAktualISO: string,
    session: AdminSession | null
  ): Promise<{
    izin: KeamananPerizinan;
    denda: KeamananDenda | null;
  }> {
    const [izin, aturan] = await Promise.all([
      repo.get('keamanan_perizinan', izinId),
      this.getAturanDenda(),
    ]);
    if (!izin) throw new Error('Data perizinan tidak ditemukan.');
    const santri = await repo.get('santri', izin.santri_id);

    const calc = hitungDenda(
      izin.kategori_izin,
      izin.batas_kembali,
      waktuAktualISO,
      aturan
    );

    let createdDenda: KeamananDenda | null = null;
    if (calc.isLate && calc.nominalDenda > 0) {
      const noKwitansi = await generateNextDocNumber(
        'DND',
        (key) => repo.nextSequence(key),
        new Date(waktuAktualISO)
      );
      createdDenda = {
        id: generateUUID(),
        no_kwitansi_denda: noKwitansi,
        santri_id: izin.santri_id,
        unit_gender: izin.unit_gender,
        sumber_tipe: 'KETERLAMBATAN_IZIN',
        sumber_id: izin.id,
        keterangan: `Terlambat kembali ${
          izin.kategori_izin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'
        } (${calc.durasiTerlambatMenit} menit)`,
        nominal_awal: calc.nominalDenda,
        nominal_potongan: 0,
        nominal_akhir: calc.nominalDenda,
        status: 'BELUM_LUNAS',
        alasan_keringanan: null,
        alasan_void: null,
        paid_at: null,
        petugas_id: session?.user_id ?? null,
        created_at: toISOJakarta(),
      };
      await repo.create('keamanan_denda', createdDenda);
    }

    const updatedIzin = await repo.update('keamanan_perizinan', izin.id, {
      waktu_kembali_aktual: waktuAktualISO,
      status: calc.isLate ? 'TERLAMBAT' : 'KEMBALI_TEPAT_WAKTU',
      durasi_terlambat_menit: calc.durasiTerlambatMenit,
      denda_id: createdDenda?.id ?? izin.denda_id,
    });

    if (calc.isLate) {
      await repo.create('notifikasi', {
        id: generateUUID(),
        penerima_tipe: 'WALI',
        penerima_id: izin.santri_id,
        judul: 'Santri Kembali Terlambat',
        isi: `${santri?.nama ?? 'Santri'} kembali terlambat ${
          calc.durasiTerlambatMenit
        } menit.${
          createdDenda
            ? ` Tagihan denda ${createdDenda.no_kwitansi_denda} diterbitkan.`
            : ''
        }`,
        tautan: '/portal/perizinan',
        dibaca: false,
        created_at: toISOJakarta(),
      } as Notifikasi);
    }

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'KONFIRMASI_KEMBALI',
      detail: `Konfirmasi kembali ${santri?.nama ?? izin.santri_id}: ${
        calc.isLate
          ? `TERLAMBAT ${calc.durasiTerlambatMenit} menit (Denda ${calc.nominalDenda})`
          : 'TEPAT WAKTU'
      }.`,
    });

    return { izin: updatedIzin, denda: createdDenda };
  },

  /**
   * Pemeriksa keterlambatan 60 detik:
   * Menandai izin SEDANG_IZIN yang melewati batas_kembali + toleransi menjadi TERLAMBAT
   * (sementara waktu_kembali_aktual masih null -> santri masih di luar).
   */
  async scanOverdueIzin(nowDate: Date = new Date()): Promise<number> {
    const [izinList, aturan] = await Promise.all([
      repo.list('keamanan_perizinan', {
        where: [{ field: 'status', op: '==', value: 'SEDANG_IZIN' }],
      }),
      this.getAturanDenda(),
    ]);

    const nowMs = nowDate.getTime();
    const updates: Array<{
      type: 'update';
      collection: 'keamanan_perizinan';
      id: string;
      patch: Partial<KeamananPerizinan>;
    }> = [];

    for (const izin of izinList) {
      if (izin.waktu_kembali_aktual) continue;
      const batasMs = new Date(izin.batas_kembali).getTime();
      const diffMenit = Math.floor((nowMs - batasMs) / 60_000);
      if (diffMenit > aturan.toleransi_keluar_menit) {
        updates.push({
          type: 'update',
          collection: 'keamanan_perizinan',
          id: izin.id,
          patch: {
            status: 'TERLAMBAT',
            durasi_terlambat_menit: diffMenit,
          },
        });
      }
    }

    if (updates.length > 0) {
      await repo.batchWrite(updates);
    }
    return updates.length;
  },

  // ======================================================
  // PELANGGARAN & DENDA
  // ======================================================
  async createPelanggaran(
    params: {
      santri: Santri;
      tanggal_kejadian: string;
      jenis_pelanggaran: string;
      tingkat: TingkatPelanggaran;
      uraian: string;
      sanksi_takzir: string;
      poin: number;
      denda_nominal: number;
    },
    session: AdminSession | null
  ): Promise<{ pelanggaran: KeamananPelanggaran; denda: KeamananDenda | null }> {
    const now = toISOJakarta();
    const plgId = generateUUID();
    let createdDenda: KeamananDenda | null = null;

    if (params.denda_nominal > 0) {
      const noKwitansi = await generateNextDocNumber(
        'DND',
        (key) => repo.nextSequence(key)
      );
      createdDenda = {
        id: generateUUID(),
        no_kwitansi_denda: noKwitansi,
        santri_id: params.santri.id,
        unit_gender: params.santri.unit_gender,
        sumber_tipe: 'PELANGGARAN',
        sumber_id: plgId,
        keterangan: `Denda Pelanggaran: ${params.jenis_pelanggaran}`,
        nominal_awal: params.denda_nominal,
        nominal_potongan: 0,
        nominal_akhir: params.denda_nominal,
        status: 'BELUM_LUNAS',
        alasan_keringanan: null,
        alasan_void: null,
        paid_at: null,
        petugas_id: session?.user_id ?? null,
        created_at: now,
      };
      await repo.create('keamanan_denda', createdDenda);
    }

    const pelanggaran: KeamananPelanggaran = {
      id: plgId,
      santri_id: params.santri.id,
      unit_gender: params.santri.unit_gender,
      tanggal_kejadian: params.tanggal_kejadian,
      jenis_pelanggaran: params.jenis_pelanggaran.trim(),
      tingkat: params.tingkat,
      uraian: params.uraian.trim(),
      sanksi_takzir: params.sanksi_takzir.trim(),
      poin: Math.max(0, Number(params.poin) || 0),
      denda_id: createdDenda?.id ?? null,
      petugas_id: session?.user_id ?? 'admin',
      created_at: now,
    };

    await repo.create('keamanan_pelanggaran', pelanggaran);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'CATAT_PELANGGARAN',
      detail: `Mencatat pelanggaran "${pelanggaran.jenis_pelanggaran}" untuk ${params.santri.nama} (${pelanggaran.poin} poin, denda Rp ${params.denda_nominal}).`,
    });

    return { pelanggaran, denda: createdDenda };
  },

  async bayarDenda(
    dendaId: string,
    session: AdminSession | null
  ): Promise<KeamananDenda> {
    const denda = await repo.get('keamanan_denda', dendaId);
    if (!denda) throw new Error('Tagihan denda tidak ditemukan.');
    if (denda.status !== 'BELUM_LUNAS') {
      throw new Error('Hanya tagihan berstatus BELUM LUNAS yang dapat dibayar.');
    }

    const updated = await repo.update('keamanan_denda', dendaId, {
      status: 'LUNAS',
      paid_at: toISOJakarta(),
      petugas_id: session?.user_id ?? 'admin',
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'BAYAR_DENDA',
      detail: `Menerima pelunasan denda ${denda.no_kwitansi_denda} sebesar Rp ${denda.nominal_akhir}.`,
    });

    return updated;
  },

  async keringananDenda(
    dendaId: string,
    nominalPotongan: number,
    alasan: string,
    session: AdminSession | null
  ): Promise<KeamananDenda> {
    const denda = await repo.get('keamanan_denda', dendaId);
    if (!denda) throw new Error('Tagihan denda tidak ditemukan.');
    if (!alasan.trim()) throw new Error('Alasan keringanan wajib diisi.');

    const potongan = Math.min(
      denda.nominal_awal,
      Math.max(0, Math.round(nominalPotongan))
    );
    const akhir = Math.max(0, denda.nominal_awal - potongan);
    const nextStatus = akhir === 0 ? 'DIBEBASKAN' : denda.status;

    const updated = await repo.update('keamanan_denda', dendaId, {
      nominal_potongan: potongan,
      nominal_akhir: akhir,
      status: nextStatus,
      alasan_keringanan: alasan.trim(),
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: akhir === 0 ? 'BEBASKAN_DENDA' : 'KERINGANAN_DENDA',
      detail: `${akhir === 0 ? 'Membebaskan' : 'Memberi keringanan'} denda ${
        denda.no_kwitansi_denda
      } (potongan Rp ${potongan}, akhir Rp ${akhir}). Alasan: ${alasan.trim()}`,
    });

    return updated;
  },

  async voidDenda(
    dendaId: string,
    alasanVoid: string,
    session: AdminSession | null
  ): Promise<KeamananDenda> {
    const denda = await repo.get('keamanan_denda', dendaId);
    if (!denda) throw new Error('Tagihan denda tidak ditemukan.');
    if (!alasanVoid.trim()) throw new Error('Alasan void wajib diisi.');

    const updated = await repo.update('keamanan_denda', dendaId, {
      status: 'VOID',
      alasan_void: alasanVoid.trim(),
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'VOID_DENDA',
      detail: `Void tagihan denda ${denda.no_kwitansi_denda}. Alasan: ${alasanVoid.trim()}`,
    });

    return updated;
  },

  async hardDeleteVoidDenda(
    dendaId: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string }> {
    if (session?.role !== 'SUPER_ADMIN') {
      return {
        ok: false,
        error: 'Hanya Super Admin yang berhak menghapus permanen data Void.',
      };
    }
    const denda = await repo.get('keamanan_denda', dendaId);
    if (!denda || denda.status !== 'VOID') {
      return {
        ok: false,
        error: 'Hanya transaksi denda berstatus VOID yang boleh dihapus permanen.',
      };
    }
    await repo.delete('keamanan_denda', dendaId);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'KEAMANAN',
      aksi: 'HAPUS_PERMANEN_VOID_DENDA',
      detail: `Menghapus permanen denda VOID ${denda.no_kwitansi_denda}.`,
    });
    return { ok: true };
  },
};
