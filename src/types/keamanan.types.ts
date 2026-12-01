import type { UnitGender } from './auth.types';

export type KategoriIzin = 'IZIN_KELUAR' | 'IZIN_PULANG';
export type SumberPengajuanIzin = 'PORTAL_WALI' | 'INPUT_ADMIN';
export type StatusPerizinan =
  | 'MENUNGGU_PERSETUJUAN'
  | 'DITOLAK'
  | 'SEDANG_IZIN'
  | 'KEMBALI_TEPAT_WAKTU'
  | 'TERLAMBAT';

export interface KeamananPerizinan {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  kategori_izin: KategoriIzin;
  sumber_pengajuan: SumberPengajuanIzin;
  waktu_keluar: string; // ISO-8601
  batas_kembali: string; // ISO-8601
  waktu_kembali_aktual: string | null;
  keperluan: string;
  penjemput: string;
  status: StatusPerizinan;
  alasan_tolak: string | null;
  durasi_terlambat_menit: number;
  denda_id: string | null;
  approved_by: string | null;
  created_at: string;
}

export type TingkatPelanggaran = 'RINGAN' | 'SEDANG' | 'BERAT';

export interface KeamananPelanggaran {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  tanggal_kejadian: string; // YYYY-MM-DD
  jenis_pelanggaran: string;
  tingkat: TingkatPelanggaran;
  uraian: string;
  sanksi_takzir: string;
  poin: number;
  denda_id: string | null;
  petugas_id: string;
  created_at: string;
}

export type SumberDendaTipe = 'KETERLAMBATAN_IZIN' | 'PELANGGARAN';
export type StatusDenda = 'BELUM_LUNAS' | 'LUNAS' | 'DIBEBASKAN' | 'VOID';

export interface KeamananDenda {
  id: string;
  no_kwitansi_denda: string; // DND-YYYYMM-XXXX
  santri_id: string;
  unit_gender: UnitGender;
  sumber_tipe: SumberDendaTipe;
  sumber_id: string;
  keterangan: string;
  nominal_awal: number;
  nominal_potongan: number;
  nominal_akhir: number;
  status: StatusDenda;
  alasan_keringanan: string | null;
  alasan_void: string | null;
  paid_at: string | null;
  petugas_id: string | null;
  created_at: string;
}
