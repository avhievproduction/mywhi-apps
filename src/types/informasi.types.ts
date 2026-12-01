import type { UnitGender } from './auth.types';

export type StatusBerita = 'DRAF' | 'TAYANG';

export interface Berita {
  id: string;
  judul: string;
  gambar_url: string;
  konten: string;
  penulis: string;
  tanggal_terbit: string; // YYYY-MM-DD
  status: StatusBerita;
}

export interface Pengumuman {
  id: string;
  judul: string;
  isi_ringkas: string;
  tanggal_tayang: string; // YYYY-MM-DD
  tanggal_berakhir?: string | null; // YYYY-MM-DD opsional
  is_pinned: boolean;
}

export type TipeKalenderAgenda = 'KALENDER_DOKUMEN' | 'AGENDA_JADWAL';
export type JenisAgenda = 'UJIAN' | 'LIBUR' | 'KEGIATAN' | 'RAPAT';
export type SasaranAgenda = 'SEMUA' | 'PUTRA' | 'PUTRI';

export interface KalenderAgenda {
  id: string;
  tipe: TipeKalenderAgenda;
  judul: string;
  file_url: string;
  tanggal_mulai: string; // YYYY-MM-DD
  tanggal_selesai: string; // YYYY-MM-DD
  jenis_agenda?: JenisAgenda;
  sasaran?: SasaranAgenda;
  keterangan: string;
}

export type StatusPengaduan = 'MENUNGGU' | 'DIPROSES' | 'SELESAI';

export interface PengaduanSaran {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  kategori?: string;
  judul: string;
  isi_pesan: string;
  status: StatusPengaduan;
  balasan_admin: string | null;
  catatan_internal?: string | null;
  replied_by: string | null;
  replied_at: string | null;
  created_at: string;
}

export interface DoaHarian {
  id: string;
  judul: string;
  arab: string;
  latin: string;
  arti: string;
  kategori: string;
  urutan: number;
}
