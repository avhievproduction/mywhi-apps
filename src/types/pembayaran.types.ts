import type { UnitGender } from './auth.types';

export type KategoriBiaya = 'SPP' | 'SEMESTER' | 'TAHUNAN' | 'CUSTOM';
export type PolaBiaya = 'BULANAN' | 'PER_SEMESTER' | 'TAHUNAN' | 'INSIDENTAL';
export type AutoGenerateBiaya = 'TIDAK' | 'TIAP_BULAN' | 'AKHIR_SEMESTER';

export interface MasterBiaya {
  id: string;
  kode: string;
  nama_biaya: string;
  kategori: KategoriBiaya;
  pola: PolaBiaya;
  tarif_putra: number;
  tarif_putri: number;
  boleh_cicil: boolean;
  auto_generate: AutoGenerateBiaya;
  tgl_jatuh_tempo_default: number; // 1..31
  aktif: boolean;
}

export type TargetTipeTarifKhusus = 'KELAS' | 'KELOMPOK' | 'SANTRI';

export interface TarifKhususBiaya {
  id: string;
  biaya_id: string;
  target_tipe: TargetTipeTarifKhusus;
  target_id: string;
  nominal: number;
  aktif: boolean;
}

export interface PaketBiaya {
  id: string;
  nama_paket: string;
  biaya_ids: string[];
  aktif: boolean;
}

export type StatusTagihan =
  | 'BELUM_BAYAR'
  | 'SEBAGIAN'
  | 'LUNAS'
  | 'DIBEBASKAN'
  | 'DIBATALKAN';

export interface TagihanSantri {
  id: string;
  no_tagihan: string; // INV-YYYYMM-XXXX
  idempotency_key: string; // `${santri_id}_${biaya_id}_${periode_key}`
  santri_id: string;
  unit_gender: UnitGender;
  biaya_id: string;
  nama_tagihan_lengkap: string;
  tahun_ajaran_id: string;
  periode_key: string; // e.g. "2026-12"
  jatuh_tempo: string; // YYYY-MM-DD
  nominal_awal: number;
  potongan_beasiswa: number;
  nominal_tagihan: number;
  terbayar: number;
  sisa: number;
  status: StatusTagihan;
  created_at: string;
}

export type MetodePembayaran = 'TUNAI' | 'TRANSFER_BANK' | 'QRIS_DIGITAL';
export type StatusTransaksi = 'VALID' | 'VOID';

export interface PembayaranTransaksi {
  id: string;
  no_transaksi: string; // TRX-YYYYMM-XXXX
  santri_id: string;
  unit_gender: UnitGender;
  waktu_bayar: string; // ISO-8601
  is_backdate: boolean;
  metode: MetodePembayaran;
  total_nominal: number;
  catatan: string | null;
  status: StatusTransaksi;
  alasan_void: string | null;
  void_by: string | null;
  void_at: string | null;
  petugas_id: string;
  petugas_nama: string;
}

export interface PembayaranTransaksiItem {
  id: string;
  transaksi_id: string;
  tagihan_id: string;
  biaya_id: string;
  santri_id: string;
  unit_gender: UnitGender;
  nominal_alokasi: number;
  is_disetor: boolean;
  setoran_id: string | null;
  status: StatusTransaksi;
}

export type MetodeTransferWali = 'TRANSFER_BANK' | 'QRIS_STATIS';
export type StatusVerifikasiWali = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';

export interface PembayaranVerifikasiWali {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  tagihan_ids: string[];
  total_nominal: number;
  metode_transfer: MetodeTransferWali;
  bukti_url: string;
  catatan_wali: string | null;
  status: StatusVerifikasiWali;
  alasan_tolak: string | null;
  transaksi_id: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
}

export type TipePotonganBeasiswa = 'BEBAS_PENUH' | 'PERSENTASE' | 'NOMINAL';
export type MasaBerlakuBeasiswa = 'PERMANEN' | 'TAHUN_AJARAN';
export type StatusBeasiswa =
  | 'MENUNGGU_PERSETUJUAN'
  | 'AKTIF'
  | 'DITOLAK'
  | 'DICABUT';

export interface Beasiswa {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  tipe_potongan: TipePotonganBeasiswa;
  nilai_potongan: number;
  cakupan_biaya_ids: string[];
  alasan: string;
  no_sk: string;
  masa_berlaku: MasaBerlakuBeasiswa;
  status: StatusBeasiswa;
  diajukan_oleh: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface AlokasiSetoran {
  id: string;
  unit_gender: UnitGender;
  biaya_id: string;
  waktu_setor: string;
  disetorkan_kepada: string;
  nominal_disetorkan: number;
  jumlah_santri: number;
  transaksi_item_ids: string[];
  catatan: string | null;
  petugas_id: string;
  petugas_nama: string;
}
