import {
  validateKkField,
  validateNikField,
  validateNisnField,
  validateWaField,
} from '@/config/validation.rules';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { tabunganService } from '@/services/tabungan.service';
import type {
  KategoriIzin,
  KeamananPerizinan,
  MetodeTransferWali,
  PembayaranVerifikasiWali,
  Santri,
  SantriVerifikasiData,
  TabunganPengajuanSetor,
  TabunganRekening,
} from '@/types';
import {
  generateUUID,
  normalizeWA,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';

function waliActor(santri: Santri) {
  return {
    kategori_actor: 'WALI_SANTRI' as const,
    role: 'WALI_SANTRI',
    actor_id: santri.id,
    actor_nama: `Wali ${toUpperName(santri.nama)} (${santri.nis})`,
  };
}

export const waliPortalService = {
  async ajukanPembayaranMandiri(params: {
    santri: Santri;
    tagihanIds: string[];
    metodeTransfer: MetodeTransferWali;
    buktiUrl: string;
    catatanWali?: string;
  }): Promise<PembayaranVerifikasiWali> {
    const { santri, tagihanIds, metodeTransfer, buktiUrl, catatanWali } = params;
    if (tagihanIds.length === 0) {
      throw new Error('Pilih minimal satu tagihan yang akan dibayar.');
    }
    if (!buktiUrl.trim()) {
      throw new Error('Unggah bukti transfer/QRIS terlebih dahulu.');
    }

    const [allTagihan, pendingVerif] = await Promise.all([
      repo.list('tagihan_santri', {
        where: [{ field: 'santri_id', op: '==', value: santri.id }],
      }),
      repo.list('pembayaran_verifikasi_wali', {
        where: [
          { field: 'santri_id', op: '==', value: santri.id },
          { field: 'status', op: '==', value: 'MENUNGGU' },
        ],
      }),
    ]);

    const lockedIds = new Set(pendingVerif.flatMap((v) => v.tagihan_ids));
    const selected = allTagihan.filter((t) => tagihanIds.includes(t.id));
    if (selected.length !== tagihanIds.length) {
      throw new Error('Sebagian tagihan tidak valid untuk santri ini.');
    }

    for (const t of selected) {
      if (lockedIds.has(t.id)) {
        throw new Error(
          `Tagihan ${t.no_tagihan} sedang menunggu verifikasi bendahara.`
        );
      }
      if (t.status !== 'BELUM_BAYAR' && t.status !== 'SEBAGIAN') {
        throw new Error(
          `Tagihan ${t.no_tagihan} sudah tidak memiliki tanggungan.`
        );
      }
    }

    const totalNominal = selected.reduce((sum, t) => sum + t.sisa, 0);
    if (totalNominal <= 0) {
      throw new Error('Total nominal pembayaran harus lebih dari Rp 0.');
    }

    const now = toISOJakarta();
    const record: PembayaranVerifikasiWali = {
      id: generateUUID(),
      santri_id: santri.id,
      unit_gender: santri.unit_gender,
      tagihan_ids: selected.map((t) => t.id),
      total_nominal: totalNominal,
      metode_transfer: metodeTransfer,
      bukti_url: buktiUrl,
      catatan_wali: catatanWali?.trim() || null,
      status: 'MENUNGGU',
      alasan_tolak: null,
      transaksi_id: null,
      verified_by: null,
      verified_at: null,
      created_at: now,
    };

    await repo.create('pembayaran_verifikasi_wali', record);

    const targetRole =
      santri.unit_gender === 'PUTRA' ? 'PEMBAYARAN_PUTRA' : 'PEMBAYARAN_PUTRI';
    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'ADMIN',
      penerima_id: targetRole,
      judul: 'Pengajuan Verifikasi Pembayaran Wali',
      isi: `Wali ${toUpperName(santri.nama)} (${santri.nis}) mengunggah bukti ${metodeTransfer} sebesar Rp ${totalNominal.toLocaleString('id-ID')}.`,
      tautan: '/admin/pembayaran/verifikasi',
      dibaca: false,
      created_at: now,
    });

    await auditService.logActivity({
      ...waliActor(santri),
      modul: 'PEMBAYARAN',
      aksi: 'AJUKAN_PEMBAYARAN_MANDIRI',
      detail: `Wali ${santri.nis} mengajukan verifikasi ${selected.length} tagihan (${metodeTransfer}) Rp ${totalNominal.toLocaleString('id-ID')}`,
    });

    return record;
  },

  async ajukanBukaBukuWali(santri: Santri): Promise<TabunganRekening> {
    const rek = await tabunganService.ajukanBukaBuku(santri);
    const now = toISOJakarta();
    const targetRole =
      santri.unit_gender === 'PUTRA' ? 'TABUNGAN_PUTRA' : 'TABUNGAN_PUTRI';

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'ADMIN',
      penerima_id: targetRole,
      judul: 'Pengajuan Buka Buku Tabungan',
      isi: `Wali ${toUpperName(santri.nama)} (${santri.nis}) mengajukan pembukaan buku tabungan.`,
      tautan: '/admin/tabungan/nasabah',
      dibaca: false,
      created_at: now,
    });

    await auditService.logActivity({
      ...waliActor(santri),
      modul: 'TABUNGAN',
      aksi: 'AJUKAN_BUKA_BUKU',
      detail: `Wali ${santri.nis} mengajukan buka buku tabungan`,
    });

    return rek;
  },

  async ajukanSetorTabunganWali(params: {
    santri: Santri;
    rekeningId: string;
    nominal: number;
    buktiUrl: string;
    catatan?: string;
  }): Promise<TabunganPengajuanSetor> {
    const { santri, rekeningId, nominal, buktiUrl, catatan } = params;
    const rek = await repo.get('tabungan_rekening', rekeningId);
    if (!rek || rek.santri_id !== santri.id || rek.status !== 'AKTIF') {
      throw new Error('Rekening tabungan belum aktif atau tidak valid.');
    }
    if (!Number.isFinite(nominal) || nominal <= 0) {
      throw new Error('Nominal setor harus lebih dari Rp 0.');
    }
    if (!buktiUrl.trim()) {
      throw new Error('Unggah bukti transfer tabungan terlebih dahulu.');
    }

    const now = toISOJakarta();
    const record: TabunganPengajuanSetor = {
      id: generateUUID(),
      rekening_id: rek.id,
      santri_id: santri.id,
      unit_gender: santri.unit_gender,
      nominal: Math.round(nominal),
      bukti_url: buktiUrl,
      catatan: catatan?.trim() || null,
      status: 'MENUNGGU',
      alasan_tolak: null,
      mutasi_id: null,
      verified_by: null,
      verified_at: null,
      created_at: now,
    };

    await repo.create('tabungan_pengajuan_setor', record);

    const targetRole =
      santri.unit_gender === 'PUTRA' ? 'TABUNGAN_PUTRA' : 'TABUNGAN_PUTRI';
    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'ADMIN',
      penerima_id: targetRole,
      judul: 'Pengajuan Setor Tabungan Wali',
      isi: `Wali ${toUpperName(santri.nama)} (${santri.nis}) mengajukan setor tabungan Rp ${record.nominal.toLocaleString('id-ID')}.`,
      tautan: '/admin/tabungan/mutasi',
      dibaca: false,
      created_at: now,
    });

    await auditService.logActivity({
      ...waliActor(santri),
      modul: 'TABUNGAN',
      aksi: 'AJUKAN_SETOR_TABUNGAN',
      detail: `Wali ${santri.nis} mengajukan setor tabungan Rp ${record.nominal.toLocaleString('id-ID')}`,
    });

    return record;
  },

  async ajukanIzinWali(params: {
    santri: Santri;
    kategoriIzin: KategoriIzin;
    waktuKeluarISO: string;
    batasKembaliISO: string;
    keperluan: string;
    penjemput: string;
  }): Promise<KeamananPerizinan> {
    const {
      santri,
      kategoriIzin,
      waktuKeluarISO,
      batasKembaliISO,
      keperluan,
      penjemput,
    } = params;

    const existing = await repo.list('keamanan_perizinan', {
      where: [{ field: 'santri_id', op: '==', value: santri.id }],
    });
    const blocking = existing.find(
      (i) =>
        i.status === 'MENUNGGU_PERSETUJUAN' ||
        i.status === 'SEDANG_IZIN' ||
        i.status === 'TERLAMBAT'
    );
    if (blocking) {
      throw new Error(
        'Santri masih memiliki pengajuan izin menunggu atau izin yang sedang berjalan.'
      );
    }

    const startMs = new Date(waktuKeluarISO).getTime();
    const endMs = new Date(batasKembaliISO).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      throw new Error('Tanggal dan jam berangkat/kembali tidak valid.');
    }
    if (endMs <= startMs) {
      throw new Error('Rencana kembali harus setelah waktu berangkat.');
    }

    const diffHours = (endMs - startMs) / (1000 * 60 * 60);
    if (kategoriIzin === 'IZIN_KELUAR' && diffHours > 24) {
      throw new Error('Izin Keluar (tidak menginap) maksimal 24 jam.');
    }
    if (kategoriIzin === 'IZIN_PULANG' && diffHours <= 24) {
      throw new Error('Izin Pulang (menginap) minimal lebih dari 24 jam.');
    }
    if (!keperluan.trim()) {
      throw new Error('Alasan / keperluan izin wajib diisi.');
    }
    if (!penjemput.trim()) {
      throw new Error('Nama penjemput wajib diisi.');
    }

    const now = toISOJakarta();
    const record: KeamananPerizinan = {
      id: generateUUID(),
      santri_id: santri.id,
      unit_gender: santri.unit_gender,
      kategori_izin: kategoriIzin,
      sumber_pengajuan: 'PORTAL_WALI',
      waktu_keluar: waktuKeluarISO,
      batas_kembali: batasKembaliISO,
      waktu_kembali_aktual: null,
      keperluan: keperluan.trim(),
      penjemput: toUpperName(penjemput),
      status: 'MENUNGGU_PERSETUJUAN',
      alasan_tolak: null,
      durasi_terlambat_menit: 0,
      denda_id: null,
      approved_by: null,
      created_at: now,
    };

    await repo.create('keamanan_perizinan', record);

    const targetRole =
      santri.unit_gender === 'PUTRA' ? 'KEAMANAN_PUTRA' : 'KEAMANAN_PUTRI';
    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'ADMIN',
      penerima_id: targetRole,
      judul: 'Pengajuan Perizinan Santri',
      isi: `Wali ${toUpperName(santri.nama)} (${santri.nis}) mengajukan ${kategoriIzin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'}.`,
      tautan: '/admin/keamanan/perizinan',
      dibaca: false,
      created_at: now,
    });

    await auditService.logActivity({
      ...waliActor(santri),
      modul: 'KEAMANAN',
      aksi: 'AJUKAN_PERIZINAN',
      detail: `Wali ${santri.nis} mengajukan ${kategoriIzin}: ${record.keperluan}`,
    });

    return record;
  },

  async ajukanPerbaikanDataWali(params: {
    santri: Santri;
    dataUsulan: Partial<Santri>;
  }): Promise<SantriVerifikasiData> {
    const { santri, dataUsulan } = params;

    const existing = await repo.list('santri_verifikasi_data', {
      where: [
        { field: 'santri_id', op: '==', value: santri.id },
        { field: 'status', op: '==', value: 'MENUNGGU' },
      ],
    });
    if (existing.length > 0) {
      throw new Error(
        'Masih ada pengajuan perbaikan data yang sedang menunggu verifikasi admin.'
      );
    }

    const editableUpperFields: Array<keyof Santri> = [
      'nama',
      'tempat_lahir',
      'nama_ayah',
      'nama_ibu',
      'nama_wali',
    ];
    const editablePlainFields: Array<keyof Santri> = [
      'tanggal_lahir',
      'nik',
      'no_kk',
      'nisn',
      'jenjang_formal',
      'asal_sekolah',
      'kelas_formal',
      'alamat_jalan',
      'rt_rw',
      'desa_kelurahan',
      'kecamatan',
      'kabupaten_kota',
      'provinsi',
      'pekerjaan_wali',
      'penghasilan_wali',
      'no_wa_wali',
      'catatan_lainnya',
    ];

    const data_lama: Partial<Santri> = {};
    const data_usulan: Partial<Santri> = {};

    for (const key of editableUpperFields) {
      if (dataUsulan[key] === undefined) continue;
      const nextVal = toUpperName(String(dataUsulan[key] ?? ''));
      const prevVal = toUpperName(String(santri[key] ?? ''));
      if (nextVal !== prevVal) {
        (data_lama as Record<string, unknown>)[key] = prevVal;
        (data_usulan as Record<string, unknown>)[key] = nextVal;
      }
    }

    for (const key of editablePlainFields) {
      if (dataUsulan[key] === undefined) continue;
      const rawNext = String(dataUsulan[key] ?? '').trim();
      const nextVal = key === 'no_wa_wali' ? normalizeWA(rawNext) : rawNext;
      const prevVal = String(santri[key] ?? '').trim();
      if (nextVal !== prevVal) {
        (data_lama as Record<string, unknown>)[key] = prevVal;
        (data_usulan as Record<string, unknown>)[key] = nextVal;
      }
    }

    if (Object.keys(data_usulan).length === 0) {
      throw new Error('Tidak ada perubahan data yang diajukan.');
    }

    if (data_usulan.nik !== undefined) {
      const res = validateNikField(data_usulan.nik);
      if (!res.valid) throw new Error(res.message ?? 'NIK tidak valid.');
    }
    if (data_usulan.no_kk !== undefined) {
      const res = validateKkField(data_usulan.no_kk);
      if (!res.valid) throw new Error(res.message ?? 'No. KK tidak valid.');
    }
    const targetJenjang = data_usulan.jenjang_formal ?? santri.jenjang_formal;
    if (data_usulan.nisn !== undefined || data_usulan.jenjang_formal !== undefined) {
      const res = validateNisnField(
        data_usulan.nisn ?? santri.nisn,
        targetJenjang
      );
      if (!res.valid) throw new Error(res.message ?? 'NISN tidak valid.');
    }
    if (data_usulan.no_wa_wali !== undefined) {
      const res = validateWaField(data_usulan.no_wa_wali);
      if (!res.valid) throw new Error(res.message ?? 'No. WA Wali tidak valid.');
    }

    const now = toISOJakarta();
    const record: SantriVerifikasiData = {
      id: generateUUID(),
      santri_id: santri.id,
      unit_gender: santri.unit_gender,
      data_lama,
      data_usulan,
      status: 'MENUNGGU',
      alasan_tolak: null,
      created_at: now,
      verified_by: null,
      verified_at: null,
    };

    await repo.create('santri_verifikasi_data', record);

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'ADMIN',
      penerima_id: 'DATA_INDUK_UMUM',
      judul: 'Pengajuan Perbaikan Data Santri',
      isi: `Wali ${toUpperName(santri.nama)} (${santri.nis}) mengajukan perbaikan ${Object.keys(data_usulan).length} kolom biodata.`,
      tautan: '/admin/master/verifikasi-data',
      dibaca: false,
      created_at: now,
    });

    await auditService.logActivity({
      ...waliActor(santri),
      modul: 'DATA_INDUK',
      aksi: 'AJUKAN_PERBAIKAN_DATA',
      detail: `Wali ${santri.nis} mengajukan perbaikan data (${Object.keys(data_usulan).join(', ')})`,
    });

    return record;
  },
};
