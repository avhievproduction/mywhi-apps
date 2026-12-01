import type { Gender, UnitGender } from './auth.types';

export interface LembagaSettings {
  id: string;
  nama_pesantren: string;
  alamat: string;
  telp_wa: string;
  email: string;
  website: string;
  nama_pengasuh: string;
  logo_url: string;
  kop_surat_url: string;
  kota_jadwal_sholat: string;
  updated_at: string;
}

export type JenisRuangan = 'ASRAMA' | 'KELAS' | 'FASILITAS';
export type RuanganUnitGender = UnitGender | 'UMUM';

export interface SarprasRuangan {
  id: string;
  kode_ruang: string;
  nama_ruang: string;
  jenis: JenisRuangan;
  unit_gender: RuanganUnitGender;
  kapasitas: number;
  kondisi: string;
}

export interface Pengurus {
  id: string;
  nama: string; // ALL CAPS
  jabatan: string;
  divisi: string;
  gender: Gender;
  no_wa: string;
  alamat: string;
  user_id: string | null;
  aktif: boolean;
}

export interface Guru {
  id: string;
  nama: string; // ALL CAPS
  gender: Gender;
  no_wa: string;
  bidang_keahlian: string;
  pengurus_id: string | null;
  aktif: boolean;
}

export type KategoriGenderKelas = 'PUTRA_SAJA' | 'PUTRI_SAJA' | 'PUTRA_PUTRI';
export type WaliKelasTipe = 'GURU' | 'PENGURUS';

export interface Kelas {
  id: string;
  urutan: number;
  nama_kelas: string;
  kategori_gender: KategoriGenderKelas;
  wali_kelas_id: string | null;
  wali_kelas_tipe: WaliKelasTipe | null;
  wali_kelas_nama: string | null;
  ruang_id: string | null;
}

export type JenjangFormal = 'SMP' | 'SMK' | 'NON_FORMAL';
export type StatusSantri = 'AKTIF' | 'MUTASI' | 'LULUS';

export interface Santri {
  id: string;
  nis: string; // 8 digits unique
  nama: string; // ALL CAPS
  tempat_lahir: string;
  tanggal_lahir: string; // YYYY-MM-DD
  gender: Gender;
  unit_gender: UnitGender;
  anak_ke: number | null;
  jumlah_saudara: number | null;
  nik: string; // 16 digits
  no_kk: string; // 16 digits
  tanggal_masuk: string; // YYYY-MM-DD
  kelas_id: string | null;
  asrama_id: string | null;
  asal_sekolah: string;
  npsn_asal: string;
  alamat_sekolah_asal: string;
  jenjang_formal: JenjangFormal;
  nisn: string; // 10 digits conditional
  kelas_formal: string;
  alamat_jalan: string;
  rt_rw: string;
  desa_kelurahan: string;
  kecamatan: string;
  kabupaten_kota: string;
  provinsi: string;
  nama_ayah: string; // ALL CAPS
  nama_ibu: string; // ALL CAPS
  nama_wali: string; // ALL CAPS
  pekerjaan_wali: string;
  penghasilan_wali: string;
  no_wa_wali: string; // normalized 628...
  catatan_lainnya: string;
  foto_url?: string;
  status_santri: StatusSantri;
  tanggal_mutasi_lulus: string | null;
  alasan_mutasi: string | null;
  tahun_lulus: string | null;
  is_valid: boolean;
  residu_notes: string[];
  portal_blocked?: boolean;
  portal_block_reason?: string | null;
  portal_last_login_at?: string | null;
  portal_locked_until?: string | null;
  created_at: string;
  updated_at: string;
}

export type StatusVerifikasiData = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';

export interface SantriVerifikasiData {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  data_lama: Partial<Santri>;
  data_usulan: Partial<Santri>;
  status: StatusVerifikasiData;
  alasan_tolak: string | null;
  created_at: string;
  verified_by: string | null;
  verified_at: string | null;
}
