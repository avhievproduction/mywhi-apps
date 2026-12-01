export * from './auth.types';
export * from './master.types';
export * from './akademik.types';
export * from './keamanan.types';
export * from './pembayaran.types';
export * from './tabungan.types';
export * from './informasi.types';

import type {
  ActivityLog,
  Counter,
  Notifikasi,
  RestorePoint,
  SystemSettings,
  TahunAjaran,
  User,
} from './auth.types';
import type {
  Guru,
  Kelas,
  LembagaSettings,
  Pengurus,
  Santri,
  SantriVerifikasiData,
  SarprasRuangan,
} from './master.types';
import type {
  NilaiRapor,
  Pembelajaran,
  SesiJam,
  UjianPersyaratan,
  UjianSyaratMaster,
} from './akademik.types';
import type {
  KeamananDenda,
  KeamananPelanggaran,
  KeamananPerizinan,
} from './keamanan.types';
import type {
  AlokasiSetoran,
  Beasiswa,
  MasterBiaya,
  PaketBiaya,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  PembayaranVerifikasiWali,
  TagihanSantri,
  TarifKhususBiaya,
} from './pembayaran.types';
import type {
  TabunganMutasi,
  TabunganPengajuanSetor,
  TabunganRekening,
} from './tabungan.types';
import type {
  Berita,
  DoaHarian,
  KalenderAgenda,
  PengaduanSaran,
  Pengumuman,
} from './informasi.types';

export interface CollectionEntityMap {
  lembaga_settings: LembagaSettings;
  sarpras_ruangan: SarprasRuangan;
  pengurus: Pengurus;
  guru: Guru;
  kelas: Kelas;
  santri: Santri;
  santri_verifikasi_data: SantriVerifikasiData;
  tahun_ajaran: TahunAjaran;
  sesi_jam: SesiJam;
  pembelajaran: Pembelajaran;
  ujian_syarat_master: UjianSyaratMaster;
  ujian_persyaratan: UjianPersyaratan;
  nilai_rapor: NilaiRapor;
  keamanan_perizinan: KeamananPerizinan;
  keamanan_pelanggaran: KeamananPelanggaran;
  keamanan_denda: KeamananDenda;
  master_biaya: MasterBiaya;
  tarif_khusus_biaya: TarifKhususBiaya;
  paket_biaya: PaketBiaya;
  tagihan_santri: TagihanSantri;
  pembayaran_transaksi: PembayaranTransaksi;
  pembayaran_transaksi_item: PembayaranTransaksiItem;
  pembayaran_verifikasi_wali: PembayaranVerifikasiWali;
  beasiswa: Beasiswa;
  alokasi_setoran: AlokasiSetoran;
  tabungan_rekening: TabunganRekening;
  tabungan_mutasi: TabunganMutasi;
  tabungan_pengajuan_setor: TabunganPengajuanSetor;
  berita: Berita;
  pengumuman: Pengumuman;
  kalender_agenda: KalenderAgenda;
  pengaduan_saran: PengaduanSaran;
  doa_harian: DoaHarian;
  users: User;
  activity_logs: ActivityLog;
  system_settings: SystemSettings;
  restore_points: RestorePoint;
  counters: Counter;
  notifikasi: Notifikasi;
}

export type CollectionName = keyof CollectionEntityMap;
