import type { SemesterType, UnitGender } from './auth.types';

export type HariBelajar =
  | 'AHAD'
  | 'SENIN'
  | 'SELASA'
  | 'RABU'
  | 'KAMIS'
  | 'JUMAT'
  | 'SABTU';

export interface SesiJam {
  id: string;
  urutan: number;
  label: string; // e.g. "Jam Ke 1"
  jam_mulai: string; // e.g. "15.30"
  jam_selesai: string; // e.g. "16.30"
}

export interface Pembelajaran {
  id: string;
  tahun_ajaran_id: string;
  kelas_id: string;
  kitab: string;
  mapel: string;
  bidang: string;
  guru_id: string;
  hari: HariBelajar;
  sesi_jam: string;
}

export type TipeSyaratUjian = 'MANUAL' | 'AUTO_PEMBAYARAN' | 'AUTO_KEAMANAN';

export interface UjianSyaratMaster {
  id: string;
  tahun_ajaran_id: string;
  semester: SemesterType;
  nama_syarat: string;
  tipe: TipeSyaratUjian;
  parameter: Record<string, unknown>;
  wajib: boolean;
}

export type StatusLayakUjian = 'MEMENUHI' | 'BELUM_MEMENUHI';

export interface UjianPersyaratan {
  id: string;
  tahun_ajaran_id: string;
  semester: SemesterType;
  santri_id: string;
  kelas_id: string;
  unit_gender: UnitGender;
  status_layak: StatusLayakUjian;
  catatan_kekurangan: string | null;
  checklist_manual?: Record<string, boolean>;
  updated_by: string | null;
  updated_at: string;
}

export interface NilaiRaporItem {
  pembelajaran_id: string;
  kitab: string;
  mapel: string;
  nilai_angka: number;
  predikat: string;
}

export interface NilaiRapor {
  id: string;
  tahun_ajaran_id: string;
  semester: SemesterType;
  santri_id: string;
  kelas_id: string;
  unit_gender: UnitGender;
  daftar_nilai: NilaiRaporItem[];
  rata_rata: number;
  peringkat: number | null;
  sakit: number;
  izin: number;
  alfa: number;
  catatan_wali_kelas: string | null;
  is_published_portal: boolean;
  published_at: string | null;
  published_by: string | null;
}
