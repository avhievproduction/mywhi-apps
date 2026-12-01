import type { UnitGender } from './auth.types';
import type { StatusTransaksi, StatusVerifikasiWali } from './pembayaran.types';

export type StatusRekeningTabungan = 'MENUNGGU_PERSETUJUAN' | 'AKTIF' | 'DITOLAK';

export interface TabunganRekening {
  id: string;
  santri_id: string;
  unit_gender: UnitGender;
  status: StatusRekeningTabungan;
  alasan_tolak: string | null;
  saldo_terkini: number;
  last_printed_line?: number;
  requested_at: string;
  approved_by: string | null;
  approved_at: string | null;
}

export type JenisAliranTabungan = 'SETOR' | 'TARIK';
export type MetodeTabungan = 'TUNAI' | 'TRANSFER';

export interface TabunganMutasi {
  id: string;
  kode_transaksi: string; // TX-0000105
  rekening_id: string;
  santri_id: string;
  unit_gender: UnitGender;
  waktu_transaksi: string;
  jenis_aliran: JenisAliranTabungan;
  metode: MetodeTabungan;
  nominal_kotor: number;
  biaya_admin: number;
  net_jumlah: number;
  saldo_sesudah: number;
  keterangan: string | null;
  status: StatusTransaksi;
  alasan_void: string | null;
  petugas_id: string;
  petugas_nama: string;
}

export interface TabunganPengajuanSetor {
  id: string;
  rekening_id: string;
  santri_id: string;
  unit_gender: UnitGender;
  nominal: number;
  bukti_url: string;
  catatan: string | null;
  status: StatusVerifikasiWali;
  alasan_tolak: string | null;
  mutasi_id: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
}
