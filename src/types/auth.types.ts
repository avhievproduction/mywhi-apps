export type AdminRole =
  | 'SUPER_ADMIN'
  | 'ADMIN_DATA_MASTER'
  | 'ADMIN_INFORMASI'
  | 'AKADEMIK_UMUM'
  | 'AKADEMIK_PUTRA'
  | 'AKADEMIK_PUTRI'
  | 'KEAMANAN_UMUM'
  | 'KEAMANAN_PUTRA'
  | 'KEAMANAN_PUTRI'
  | 'PEMBAYARAN_UMUM'
  | 'PEMBAYARAN_PUTRA'
  | 'PEMBAYARAN_PUTRI'
  | 'TABUNGAN_UMUM'
  | 'TABUNGAN_PUTRA'
  | 'TABUNGAN_PUTRI';

export type AppRole = AdminRole | 'WALI_SANTRI';

export type UnitGender = 'PUTRA' | 'PUTRI';
export type Gender = 'L' | 'P';
export type SemesterType = 'GANJIL' | 'GENAP';

export type ModuleCategory =
  | 'DATA_MASTER'
  | 'AKADEMIK'
  | 'KEAMANAN'
  | 'PEMBAYARAN'
  | 'TABUNGAN'
  | 'INFORMASI'
  | 'SISTEM';

export interface User {
  id: string;
  username: string;
  password_hash: string;
  nama_tampil: string;
  role: AdminRole;
  pengurus_id: string | null;
  is_active: boolean;
  must_change_password?: boolean;
  last_login_at: string | null;
  created_at?: string;
}

export interface ActivityLog {
  id: string;
  kategori_actor: 'ADMIN_PENGURUS' | 'WALI_SANTRI';
  role: AppRole | string;
  actor_id: string;
  actor_nama: string;
  modul: string;
  aksi: string;
  detail: string;
  created_at: string;
}

export interface TahunAjaran {
  id: string;
  nama: string; // e.g. "2026/2027"
  semester_aktif: SemesterType;
  tanggal_mulai: string;
  tanggal_selesai: string;
  is_aktif: boolean;
}

export interface Counter {
  id: string; // e.g. "TRX-202612", "INV-202612", "DND-202612", "TX"
  nilai_terakhir: number;
}

export interface Notifikasi {
  id: string;
  penerima_tipe: 'WALI' | 'ADMIN';
  penerima_id: string;
  judul: string;
  isi: string;
  tautan: string;
  dibaca: boolean;
  created_at: string;
}

export interface RekeningQrisConfig {
  nama_bank: string;
  no_rekening: string;
  atas_nama: string;
  qris_url?: string;
}

export interface AturanDendaKeamanan {
  toleransi_keluar_menit: number;
  denda_keluar_per_jam: number;
  denda_pulang_per_hari: number;
}

export interface PrinterThermalConfig {
  device_name: string;
  paper_width_mm: number;
  chars_per_line: number;
}

export interface PredikatScale {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface MasterJenisPelanggaran {
  id: string;
  nama: string;
  tingkat: 'RINGAN' | 'SEDANG' | 'BERAT';
  sanksi_default: string;
  poin_default: number;
  denda_default: number;
}

export interface AmbangPembinaanKeamanan {
  max_poin: number;
  max_pelanggaran_berat: number;
}

export interface SystemSettings {
  id: string;
  tahun_ajaran_aktif: string;
  semester_aktif: SemesterType;
  tarif_admin_tabungan: number;
  saldo_endap_minimum_tabungan?: number;
  batas_tarik_harian_tabungan?: number;
  aturan_denda_keamanan: AturanDendaKeamanan;
  rekening_qris_pembayaran_putra: RekeningQrisConfig;
  rekening_qris_pembayaran_putri: RekeningQrisConfig;
  rekening_qris_tabungan_putra: RekeningQrisConfig;
  rekening_qris_tabungan_putri: RekeningQrisConfig;
  printer_thermal_config: PrinterThermalConfig;
  wa_templates?: Record<string, string>;
  nilai_predikat_scale?: PredikatScale;
  locked_rapor_keys?: string[];
  master_jenis_pelanggaran?: MasterJenisPelanggaran[];
  ambang_pembinaan_keamanan?: AmbangPembinaanKeamanan;
  hijri_offset_days?: number;
  kota_jadwal_sholat?: string;
  koordinat_sholat?: { lat: number; lng: number };
  koreksi_sholat_menit?: {
    subuh: number;
    dzuhur: number;
    ashar: number;
    maghrib: number;
    isya: number;
  };
  max_restore_points?: number;
}

export interface RestorePoint {
  id: string;
  label: string;
  tipe: 'AUTO_PRE_RESTORE' | 'MANUAL_BACKUP';
  kategori_modul: ModuleCategory[];
  payload_json: string;
  created_by: string;
  created_at: string;
}

export interface AdminSession {
  user_id: string;
  username: string;
  nama_tampil: string;
  role: AdminRole;
  pengurus_id: string | null;
  must_change_password: boolean;
  login_at: string;
  last_activity_at: string;
}

export interface WaliSession {
  santri_id: string;
  nis: string;
  nama: string;
  kelas_id: string;
  unit_gender: UnitGender;
  login_at: string;
}
