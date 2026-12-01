import { evaluateSantriResidu } from '@/config/validation.rules';
import { normalizeWA, sha256Hex, toUpperName } from '@/utils/formatters';
import type {
  ActivityLog,
  AdminRole,
  Berita,
  CollectionEntityMap,
  Counter,
  DoaHarian,
  Guru,
  KalenderAgenda,
  KeamananDenda,
  KeamananPelanggaran,
  KeamananPerizinan,
  Kelas,
  LembagaSettings,
  MasterBiaya,
  PaketBiaya,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Pembelajaran,
  Pengumuman,
  Pengurus,
  Santri,
  SarprasRuangan,
  SesiJam,
  SystemSettings,
  TabunganMutasi,
  TabunganRekening,
  TagihanSantri,
  TahunAjaran,
  UjianSyaratMaster,
  User,
} from '@/types';

export const DEMO_ADMIN_PASSWORD = 'whi2026';

const ROLE_DEMO_PROFILES: Array<{
  role: AdminRole;
  username: string;
  nama: string;
  pengurus_id: string | null;
}> = [
  { role: 'SUPER_ADMIN', username: 'superadmin', nama: 'KH. AHMAD FAUZI (SUPER ADMIN)', pengurus_id: 'pgr-01' },
  { role: 'ADMIN_DATA_MASTER', username: 'datamaster', nama: 'UST. ABDULLAH SYAFI\'I', pengurus_id: 'pgr-02' },
  { role: 'ADMIN_INFORMASI', username: 'informasi', nama: 'UST. ZAINAL ABIDIN', pengurus_id: 'pgr-03' },
  { role: 'AKADEMIK_UMUM', username: 'akademik_umum', nama: 'UST. M. RIDWAN HAKIM', pengurus_id: 'pgr-04' },
  { role: 'AKADEMIK_PUTRA', username: 'akademik_pa', nama: 'UST. HENDRA WIJAYA', pengurus_id: 'pgr-05' },
  { role: 'AKADEMIK_PUTRI', username: 'akademik_pi', nama: 'USTZ. SITI FATIMAH', pengurus_id: 'pgr-06' },
  { role: 'KEAMANAN_UMUM', username: 'keamanan_umum', nama: 'UST. SYAMSUL ARIFIN', pengurus_id: 'pgr-07' },
  { role: 'KEAMANAN_PUTRA', username: 'keamanan_pa', nama: 'UST. FATHUR ROHMAN', pengurus_id: 'pgr-08' },
  { role: 'KEAMANAN_PUTRI', username: 'keamanan_pi', nama: 'USTZ. NURUL HIDAYAH', pengurus_id: 'pgr-09' },
  { role: 'PEMBAYARAN_UMUM', username: 'pembayaran_umum', nama: 'UST. AHMAD MUZAKKI', pengurus_id: 'pgr-10' },
  { role: 'PEMBAYARAN_PUTRA', username: 'pembayaran_pa', nama: 'UST. LUTFI HAKIM', pengurus_id: null },
  { role: 'PEMBAYARAN_PUTRI', username: 'pembayaran_pi', nama: 'USTZ. RINA KUSUMA', pengurus_id: null },
  { role: 'TABUNGAN_UMUM', username: 'tabungan_umum', nama: 'UST. IMAM GHOZALI', pengurus_id: null },
  { role: 'TABUNGAN_PUTRA', username: 'tabungan_pa', nama: 'UST. ANAS FAUZAN', pengurus_id: null },
  { role: 'TABUNGAN_PUTRI', username: 'tabungan_pi', nama: 'USTZ. DEWI AMINAH', pengurus_id: null },
];

const NAMA_PUTRA = [
  'AHMAD ZAKI MUBAROK', 'MUHAMMAD FAIZ AL-FARUQ', 'ABDURRAHMAN WAHID', 'MUHAMMAD ILHAM FIRDAUS',
  'M. SYAIFUL ANWAR', 'AHMAD HABIBULLAH', 'DIMAS PRASETYO UTOMO', 'MUHAMMAD RIZQI RAMADHAN',
  'M. HASAN BASRI', 'FAQIH ABDULLAH', 'M. NAUFAL HAKIM', 'SAIFUL BAHRI',
  'AHMAD SHOLIHUDDIN', 'M. LUTHFI ASY\'ARI', 'BAGUS SATRIA NUGROHO', 'MUHAMMAD ALWI SHIHAB',
  'WILDAN FATHONI', 'M. BAYU KURNIAWAN', 'ZAINUL MUSTOFA', 'M. IHSAN MAULANA',
  'RAFLI AKBAR PRATAMA', 'M. HANIFUDDIN', 'AGUS SALIM HIDAYAT', 'M. FAHMI IDRIS',
  'DANANG WIJANARKO', 'M. KHOIRUL ANAM', 'ARIF BUDI SANTOSO', 'M. HUSAIN AL-ATAS',
  'TSABIT QODRI', 'M. RIDHO MAHFUDZ',
];

const NAMA_PUTRI = [
  'SITI AISYAH PUTRI', 'FATIMAH AZ-ZAHRA', 'NAJWA SALSABILA', 'KHODIJAH AL-KUBRO',
  'NABILATUL MUNA', 'RIZKA AMALIA HUSNA', 'DEWI MASITOH', 'AULIA RAHMAWATI',
  'ZAHROTUN NISA', 'ALFINA DAMAYANTI', 'HAFSHAH MAULIDIYAH', 'PUTRI ANGGRAINI',
  'SHOFIA NUR AINI', 'MIFTAHUL JANNAH', 'SALMA AZIZAH', 'LULU\'ATUL FUADAH',
  'INDAH PERMATASARI', 'ROHMATUL UMMAH', 'QURROTA A\'YUN', 'NAFISAH KHOIRIYAH',
  'TIARA KUSUMADEWI', 'HANIFAH ZULFA', 'MAR\'ATUS SHOLIHAH', 'YASMIN AZZAHRA',
  'NURUL FADHILAH', 'INTAN CAHYANI', 'BALQIS HUMAIROH', 'SYIFAUN NAFSIYAH',
  'LAILATUL MUKARROMAH', 'MAWADDAH WAROHMAH',
];

const NAMA_ORTU_AYAH = [
  'H. SUPRIYADI', 'SLAMET RIYADI', 'AHMAD MUHAJIR', 'KHOIRUL HUDA', 'SUWARNO',
  'M. SHOLEH', 'BAMBANG HERMAWAN', 'ABDUL MAJID', 'HASYIM ASY\'ARI', 'SUNARYO',
  'JOKO SUSILO', 'FATHURROZI', 'SYAMSUDDIN', 'HARIS MUNANDAR', 'AGUS SETIAWAN',
];

const NAMA_ORTU_IBU = [
  'SITI AMINAH', 'SRI WAHYUNI', 'MUSLIMAH', 'NUR HAYATI', 'SUMIYATI',
  'HALIMAH SA\'DIYAH', 'ENDANG LESTARI', 'CHOTIMAH', 'ROHMAWATI', 'MARIYAM',
  'UMI KULSUM', 'SUSILOWATI', 'JUWARIYAH', 'ASMAUL HUSNA', 'NINGSIH',
];

const DESA_LUMAJANG = [
  'KUNIR KIDUL', 'KUNIR LOR', 'SUKOREJO', 'JATIGONO', 'KARANGBENDO',
  'TEMPEH LOR', 'PASIRIAN', 'YOSOWILANGUN', 'SENDURO', 'TEKUNG',
];

const KITAB_LIST: Array<{ kitab: string; mapel: string; bidang: string }> = [
  { kitab: 'Matan Al-Jurumiyyah', mapel: 'Nahwu Dasar', bidang: 'Alat Bahasa Arab' },
  { kitab: 'Al-Amtsilah At-Tashrifiyyah', mapel: 'Shorof Dasar', bidang: 'Alat Bahasa Arab' },
  { kitab: "Mabadi' Fiqih Juz 2", mapel: 'Fiqih Ibadah', bidang: 'Fiqih' },
  { kitab: 'Safinatun Najah', mapel: 'Fiqih Syafi\'i', bidang: 'Fiqih' },
  { kitab: 'Aqidatul Awam', mapel: 'Tauhid Dasar', bidang: 'Aqidah' },
  { kitab: "Ta'limul Muta'allim", mapel: 'Akhlaq Santri', bidang: 'Akhlaq' },
  { kitab: 'Fathul Qorib', mapel: 'Fiqih Muamalah', bidang: 'Fiqih' },
  { kitab: 'Alfiyah Ibnu Malik', mapel: 'Nahwu Lanjutan', bidang: 'Alat Bahasa Arab' },
  { kitab: 'Riyadhus Shalihin', mapel: 'Hadits Pilihan', bidang: 'Hadits' },
  { kitab: 'Tafsir Jalalain', mapel: 'Tafsir Al-Qur\'an', bidang: 'Al-Qur\'an' },
  { kitab: 'Bulughul Maram', mapel: 'Hadits Hukum', bidang: 'Hadits' },
  { kitab: 'Washoya Al-Abaa Lil Abnaa', mapel: 'Adab Harian', bidang: 'Akhlaq' },
];

export async function generateSeedDatabase(): Promise<
  Partial<{ [K in keyof CollectionEntityMap]: CollectionEntityMap[K][] }>
> {
  const passwordHash = await sha256Hex(DEMO_ADMIN_PASSWORD);
  const nowIso = '2026-12-01T08:00:00+07:00';

  const lembaga_settings: LembagaSettings[] = [
    {
      id: 'lembaga-whi',
      nama_pesantren: 'Pondok Pesantren Wahyu Hidayatul Islam',
      alamat: 'Jl. KH. Wahyu Hidayat No. 17, Kec. Kunir, Kab. Lumajang, Jawa Timur 67383',
      telp_wa: '6281234567890',
      email: 'sekretariat@whi-lumajang.ponpes.id',
      website: 'https://whi-lumajang.ponpes.id',
      nama_pengasuh: 'KH. AHMAD FAUZI HIDAYAT',
      logo_url: '/logo-mywhi.png',
      kop_surat_url: '/logo-mywhi.png',
      kota_jadwal_sholat: 'Lumajang',
      updated_at: nowIso,
    },
  ];

  const tahun_ajaran: TahunAjaran[] = [
    {
      id: 'ta-2026-2027',
      nama: '2026/2027',
      semester_aktif: 'GANJIL',
      tanggal_mulai: '2026-07-13',
      tanggal_selesai: '2027-06-20',
      is_aktif: true,
    },
  ];

  const sesi_jam: SesiJam[] = [
    { id: 'sesi-1', urutan: 1, label: 'Jam Ke 1', jam_mulai: '15.30', jam_selesai: '16.30' },
    { id: 'sesi-2', urutan: 2, label: 'Jam Ke 2', jam_mulai: '16.30', jam_selesai: '17.20' },
    { id: 'sesi-3', urutan: 3, label: 'Jam Ke 3', jam_mulai: '18.30', jam_selesai: '19.30' },
    { id: 'sesi-4', urutan: 4, label: 'Jam Ke 4', jam_mulai: '19.30', jam_selesai: '20.30' },
    { id: 'sesi-5', urutan: 5, label: 'Jam Ke 5', jam_mulai: '20.30', jam_selesai: '21.30' },
  ];

  const sarpras_ruangan: SarprasRuangan[] = [
    { id: 'ruang-asr-pa-1', kode_ruang: 'ASR-PA-01', nama_ruang: 'Asrama Al-Ghazali', jenis: 'ASRAMA', unit_gender: 'PUTRA', kapasitas: 25, kondisi: 'BAIK' },
    { id: 'ruang-asr-pa-2', kode_ruang: 'ASR-PA-02', nama_ruang: 'Asrama Al-Bukhari', jenis: 'ASRAMA', unit_gender: 'PUTRA', kapasitas: 25, kondisi: 'BAIK' },
    { id: 'ruang-asr-pi-1', kode_ruang: 'ASR-PI-01', nama_ruang: 'Asrama Khadijah', jenis: 'ASRAMA', unit_gender: 'PUTRI', kapasitas: 25, kondisi: 'BAIK' },
    { id: 'ruang-asr-pi-2', kode_ruang: 'ASR-PI-02', nama_ruang: 'Asrama Aisyah', jenis: 'ASRAMA', unit_gender: 'PUTRI', kapasitas: 25, kondisi: 'BAIK' },
    { id: 'ruang-kls-01', kode_ruang: 'KLS-01', nama_ruang: 'Gedung Madin A-01', jenis: 'KELAS', unit_gender: 'PUTRA', kapasitas: 30, kondisi: 'BAIK' },
    { id: 'ruang-kls-02', kode_ruang: 'KLS-02', nama_ruang: 'Gedung Madin B-01', jenis: 'KELAS', unit_gender: 'PUTRI', kapasitas: 30, kondisi: 'BAIK' },
    { id: 'ruang-kls-03', kode_ruang: 'KLS-03', nama_ruang: 'Gedung Madin A-02', jenis: 'KELAS', unit_gender: 'PUTRA', kapasitas: 30, kondisi: 'BAIK' },
    { id: 'ruang-kls-04', kode_ruang: 'KLS-04', nama_ruang: 'Gedung Madin B-02', jenis: 'KELAS', unit_gender: 'PUTRI', kapasitas: 30, kondisi: 'BAIK' },
    { id: 'ruang-kls-05', kode_ruang: 'KLS-05', nama_ruang: 'Ruang Aliyah 01', jenis: 'KELAS', unit_gender: 'UMUM', kapasitas: 35, kondisi: 'BAIK' },
    { id: 'ruang-kls-06', kode_ruang: 'KLS-06', nama_ruang: 'Ruang Aliyah 02', jenis: 'KELAS', unit_gender: 'UMUM', kapasitas: 35, kondisi: 'BAIK' },
    { id: 'ruang-fas-01', kode_ruang: 'FAS-01', nama_ruang: "Masjid Jami' WHI", jenis: 'FASILITAS', unit_gender: 'UMUM', kapasitas: 400, kondisi: 'BAIK' },
    { id: 'ruang-fas-02', kode_ruang: 'FAS-02', nama_ruang: 'Aula Utama Pesantren', jenis: 'FASILITAS', unit_gender: 'UMUM', kapasitas: 250, kondisi: 'BAIK' },
  ];

  const pengurus: Pengurus[] = [
    { id: 'pgr-01', nama: 'KH. AHMAD FAUZI HIDAYAT', jabatan: 'Pengasuh Pesantren', divisi: 'Pimpinan', gender: 'L', no_wa: '6281234567801', alamat: 'Kompleks Ndalem WHI', user_id: 'usr-01', aktif: true },
    { id: 'pgr-02', nama: "UST. ABDULLAH SYAFI'I", jabatan: 'Kepala Sekretariat', divisi: 'Data Master', gender: 'L', no_wa: '6281234567802', alamat: 'Kunir Kidul, Lumajang', user_id: 'usr-02', aktif: true },
    { id: 'pgr-03', nama: 'UST. ZAINAL ABIDIN', jabatan: 'Koordinator Humas & Media', divisi: 'Informasi', gender: 'L', no_wa: '6281234567803', alamat: 'Tempeh, Lumajang', user_id: 'usr-03', aktif: true },
    { id: 'pgr-04', nama: 'UST. M. RIDWAN HAKIM', jabatan: 'Kepala Madrasah Diniyah', divisi: 'Akademik', gender: 'L', no_wa: '6281234567804', alamat: 'Kunir Lor, Lumajang', user_id: 'usr-04', aktif: true },
    { id: 'pgr-05', nama: 'UST. HENDRA WIJAYA', jabatan: 'Waka Kurikulum Putra', divisi: 'Akademik', gender: 'L', no_wa: '6281234567805', alamat: 'Jatigono, Lumajang', user_id: 'usr-05', aktif: true },
    { id: 'pgr-06', nama: 'USTZ. SITI FATIMAH', jabatan: 'Waka Kurikulum Putri', divisi: 'Akademik', gender: 'P', no_wa: '6281234567806', alamat: 'Karangbendo, Lumajang', user_id: 'usr-06', aktif: true },
    { id: 'pgr-07', nama: 'UST. SYAMSUL ARIFIN', jabatan: 'Koordinator Keamanan', divisi: 'Keamanan', gender: 'L', no_wa: '6281234567807', alamat: 'Sukorejo, Lumajang', user_id: 'usr-07', aktif: true },
    { id: 'pgr-08', nama: 'UST. FATHUR ROHMAN', jabatan: 'Kepala Keamanan Putra', divisi: 'Keamanan', gender: 'L', no_wa: '6281234567808', alamat: 'Yosowilangun, Lumajang', user_id: 'usr-08', aktif: true },
    { id: 'pgr-09', nama: 'USTZ. NURUL HIDAYAH', jabatan: 'Kepala Keamanan Putri', divisi: 'Keamanan', gender: 'P', no_wa: '6281234567809', alamat: 'Kunir Kidul, Lumajang', user_id: 'usr-09', aktif: true },
    { id: 'pgr-10', nama: 'UST. AHMAD MUZAKKI', jabatan: 'Bendahara Utama', divisi: 'Pembayaran', gender: 'L', no_wa: '6281234567810', alamat: 'Lumajang Kota', user_id: 'usr-10', aktif: true },
  ];

  const guru: Guru[] = [
    { id: 'gru-01', nama: 'UST. M. RIDWAN HAKIM', gender: 'L', no_wa: '6281234567804', bidang_keahlian: 'Fiqih & Ushul Fiqih', pengurus_id: 'pgr-04', aktif: true },
    { id: 'gru-02', nama: 'UST. HENDRA WIJAYA', gender: 'L', no_wa: '6281234567805', bidang_keahlian: 'Nahwu Shorof', pengurus_id: 'pgr-05', aktif: true },
    { id: 'gru-03', nama: 'USTZ. SITI FATIMAH', gender: 'P', no_wa: '6281234567806', bidang_keahlian: 'Fiqih Wanita & Akhlaq', pengurus_id: 'pgr-06', aktif: true },
    { id: 'gru-04', nama: "UST. ABDULLAH SYAFI'I", gender: 'L', no_wa: '6281234567802', bidang_keahlian: 'Tauhid & Aqidah', pengurus_id: 'pgr-02', aktif: true },
    { id: 'gru-05', nama: 'UST. BADRUS ZAMAN', gender: 'L', no_wa: '6281357900001', bidang_keahlian: 'Tafsir & Ulumul Qur\'an', pengurus_id: null, aktif: true },
    { id: 'gru-06', nama: 'UST. MUHAMMAD SHOLIH', gender: 'L', no_wa: '6281357900002', bidang_keahlian: 'Hadits & Musthalah', pengurus_id: null, aktif: true },
    { id: 'gru-07', nama: 'UST. SYAFIQUL ANAM', gender: 'L', no_wa: '6281357900003', bidang_keahlian: 'Nahwu Lanjutan', pengurus_id: null, aktif: true },
    { id: 'gru-08', nama: 'UST. KHOLISUL FUAD', gender: 'L', no_wa: '6281357900004', bidang_keahlian: 'Balaghah & Mantiq', pengurus_id: null, aktif: true },
    { id: 'gru-09', nama: 'USTZ. UMI KULSUM', gender: 'P', no_wa: '6281357900005', bidang_keahlian: 'Tajwid & Qira\'ah', pengurus_id: null, aktif: true },
    { id: 'gru-10', nama: 'USTZ. LAILATUL FITRIYAH', gender: 'P', no_wa: '6281357900006', bidang_keahlian: 'Akhlaq & Adab', pengurus_id: null, aktif: true },
    { id: 'gru-11', nama: 'USTZ. NUR AZIZAH', gender: 'P', no_wa: '6281357900007', bidang_keahlian: 'Shorof Dasar', pengurus_id: null, aktif: true },
    { id: 'gru-12', nama: 'UST. ABDUL HALIM', gender: 'L', no_wa: '6281357900008', bidang_keahlian: 'Tarikh Islam', pengurus_id: null, aktif: true },
    { id: 'gru-13', nama: 'UST. FAUZAN HAKIM', gender: 'L', no_wa: '6281357900009', bidang_keahlian: 'Bahasa Arab', pengurus_id: null, aktif: true },
    { id: 'gru-14', nama: 'USTZ. MAHFUDZOH', gender: 'P', no_wa: '6281357900010', bidang_keahlian: 'Hadits Arba\'in', pengurus_id: null, aktif: true },
    { id: 'gru-15', nama: 'UST. MIFTAHUL ULUM', gender: 'L', no_wa: '6281357900011', bidang_keahlian: 'Qawaid Fiqhiyyah', pengurus_id: null, aktif: true },
  ];

  const kelas: Kelas[] = [
    { id: 'kls-01', urutan: 1, nama_kelas: '1 TSANAWIYAH (PA)', kategori_gender: 'PUTRA_SAJA', wali_kelas_id: 'gru-02', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. HENDRA WIJAYA', ruang_id: 'ruang-kls-01' },
    { id: 'kls-02', urutan: 2, nama_kelas: '1 TSANAWIYAH (PI)', kategori_gender: 'PUTRI_SAJA', wali_kelas_id: 'gru-03', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'USTZ. SITI FATIMAH', ruang_id: 'ruang-kls-02' },
    { id: 'kls-03', urutan: 3, nama_kelas: '2 TSANAWIYAH (PA)', kategori_gender: 'PUTRA_SAJA', wali_kelas_id: 'gru-06', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. MUHAMMAD SHOLIH', ruang_id: 'ruang-kls-03' },
    { id: 'kls-04', urutan: 4, nama_kelas: '2 TSANAWIYAH (PI)', kategori_gender: 'PUTRI_SAJA', wali_kelas_id: 'gru-09', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'USTZ. UMI KULSUM', ruang_id: 'ruang-kls-04' },
    { id: 'kls-05', urutan: 5, nama_kelas: '3 TSANAWIYAH', kategori_gender: 'PUTRA_PUTRI', wali_kelas_id: 'gru-01', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. M. RIDWAN HAKIM', ruang_id: 'ruang-kls-05' },
    { id: 'kls-06', urutan: 6, nama_kelas: '1 ALIYAH', kategori_gender: 'PUTRA_PUTRI', wali_kelas_id: 'gru-05', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. BADRUS ZAMAN', ruang_id: 'ruang-kls-05' },
    { id: 'kls-07', urutan: 7, nama_kelas: '2 ALIYAH', kategori_gender: 'PUTRA_PUTRI', wali_kelas_id: 'gru-07', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. SYAFIQUL ANAM', ruang_id: 'ruang-kls-06' },
    { id: 'kls-08', urutan: 8, nama_kelas: '3 ALIYAH - A', kategori_gender: 'PUTRA_PUTRI', wali_kelas_id: 'gru-08', wali_kelas_tipe: 'GURU', wali_kelas_nama: 'UST. KHOLISUL FUAD', ruang_id: 'ruang-kls-06' },
  ];

  // Build 60 realistic santri (30 Putra + 30 Putri, with ~8 intentionally RESIDU)
  const santriRaw: Santri[] = [];
  for (let i = 0; i < 60; i++) {
    const isPutra = i < 30;
    const idx = isPutra ? i : i - 30;
    const nis = `2627${String(i + 1).padStart(4, '0')}`;
    const nama = toUpperName(isPutra ? NAMA_PUTRA[idx]! : NAMA_PUTRI[idx]!);
    const ayah = toUpperName(NAMA_ORTU_AYAH[i % NAMA_ORTU_AYAH.length]!);
    const ibu = toUpperName(NAMA_ORTU_IBU[i % NAMA_ORTU_IBU.length]!);
    const desa = DESA_LUMAJANG[i % DESA_LUMAJANG.length]!;

    // Distribute across classes compatibly
    let kelasId: string;
    if (idx < 8) {
      kelasId = isPutra ? 'kls-01' : 'kls-02';
    } else if (idx < 16) {
      kelasId = isPutra ? 'kls-03' : 'kls-04';
    } else if (idx < 20) {
      kelasId = 'kls-05';
    } else if (idx < 24) {
      kelasId = 'kls-06';
    } else if (idx < 27) {
      kelasId = 'kls-07';
    } else {
      kelasId = 'kls-08';
    }

    const asramaId = isPutra
      ? idx % 2 === 0
        ? 'ruang-asr-pa-1'
        : 'ruang-asr-pa-2'
      : idx % 2 === 0
        ? 'ruang-asr-pi-1'
        : 'ruang-asr-pi-2';

    const jenjangFormal = idx < 16 ? 'SMP' : idx < 25 ? 'SMK' : 'NON_FORMAL';
    let nik = `350812${String(100108 + i).padStart(6, '0')}${String(1001 + i).padStart(4, '0')}`;
    let noKk = `350812${String(200201 + i).padStart(6, '0')}${String(2001 + i).padStart(4, '0')}`;
    let nisn = jenjangFormal === 'NON_FORMAL' ? '' : `008${String(1000001 + i).padStart(7, '0')}`;
    let noWa = normalizeWA(`081358${String(100000 + i * 73)}`);

    // Deliberately make 8 records RESIDU for testing
    if (i === 4 || i === 34) nik = '3508121001'; // NIK < 16 digit
    if (i === 9 || i === 39) noKk = '0000000000000000'; // KK all zeros
    if (i === 14 || i === 44) nisn = ''; // SMP/SMK without NISN
    if (i === 21 || i === 51) noWa = '62812345'; // WA < 10 digit

    const base: Santri = {
      id: `snt-${String(i + 1).padStart(3, '0')}`,
      nis,
      nama,
      tempat_lahir: 'LUMAJANG',
      tanggal_lahir: `${2008 + (i % 6)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      gender: isPutra ? 'L' : 'P',
      unit_gender: isPutra ? 'PUTRA' : 'PUTRI',
      anak_ke: (i % 3) + 1,
      jumlah_saudara: (i % 4) + 1,
      nik,
      no_kk: noKk,
      tanggal_masuk: '2026-07-13',
      kelas_id: kelasId,
      asrama_id: asramaId,
      asal_sekolah: jenjangFormal === 'SMP' ? 'SDN KUNIR KIDUL 01' : 'SMPN 1 KUNIR',
      npsn_asal: `2052${String(1000 + i).padStart(4, '0')}`,
      alamat_sekolah_asal: `Kec. Kunir, Kab. Lumajang`,
      jenjang_formal: jenjangFormal,
      nisn,
      kelas_formal: jenjangFormal === 'NON_FORMAL' ? '-' : `${7 + (i % 3)}`,
      alamat_jalan: `Dusun Krajan RT 0${(i % 4) + 1}`,
      rt_rw: `00${(i % 4) + 1}/002`,
      desa_kelurahan: desa,
      kecamatan: 'KUNIR',
      kabupaten_kota: 'LUMAJANG',
      provinsi: 'JAWA TIMUR',
      nama_ayah: ayah,
      nama_ibu: ibu,
      nama_wali: ayah,
      pekerjaan_wali: i % 2 === 0 ? 'Wiraswasta' : 'Petani',
      penghasilan_wali: 'Rp 2.000.000 - Rp 3.500.000',
      no_wa_wali: noWa,
      catatan_lainnya: '',
      status_santri: 'AKTIF',
      tanggal_mutasi_lulus: null,
      alasan_mutasi: null,
      tahun_lulus: null,
      is_valid: true,
      residu_notes: [],
      created_at: nowIso,
      updated_at: nowIso,
    };

    const check = evaluateSantriResidu(base, []);
    base.is_valid = check.is_valid;
    base.residu_notes = check.residu_notes;
    santriRaw.push(base);
  }

  // ±25 pembelajaran
  const pembelajaran: Pembelajaran[] = [];
  const hariCycle = ['AHAD', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'SABTU'] as const;
  for (let i = 0; i < 25; i++) {
    const kls = kelas[i % kelas.length]!;
    const ktb = KITAB_LIST[i % KITAB_LIST.length]!;
    const gru = guru[i % guru.length]!;
    const sesi = sesi_jam[i % sesi_jam.length]!;
    pembelajaran.push({
      id: `pbm-${String(i + 1).padStart(2, '0')}`,
      tahun_ajaran_id: 'ta-2026-2027',
      kelas_id: kls.id,
      kitab: ktb.kitab,
      mapel: ktb.mapel,
      bidang: ktb.bidang,
      guru_id: gru.id,
      hari: hariCycle[i % hariCycle.length]!,
      sesi_jam: `${sesi.label} (${sesi.jam_mulai} - ${sesi.jam_selesai})`,
    });
  }

  const ujian_syarat_master: UjianSyaratMaster[] = [
    { id: 'usm-01', tahun_ajaran_id: 'ta-2026-2027', semester: 'GANJIL', nama_syarat: 'Lunas SPP s/d Bulan Berjalan', tipe: 'AUTO_PEMBAYARAN', parameter: { kode_biaya: 'SPP' }, wajib: true },
    { id: 'usm-02', tahun_ajaran_id: 'ta-2026-2027', semester: 'GANJIL', nama_syarat: 'Bebas Tanggungan Denda Keamanan', tipe: 'AUTO_KEAMANAN', parameter: {}, wajib: true },
    { id: 'usm-03', tahun_ajaran_id: 'ta-2026-2027', semester: 'GANJIL', nama_syarat: 'Setoran Hafalan Nadzom Minimal 50 Bait', tipe: 'MANUAL', parameter: {}, wajib: true },
  ];

  const master_biaya: MasterBiaya[] = [
    { id: 'bia-spp', kode: 'SPP', nama_biaya: 'SPP Bulanan Pesantren', kategori: 'SPP', pola: 'BULANAN', tarif_putra: 350000, tarif_putri: 350000, boleh_cicil: false, auto_generate: 'TIAP_BULAN', tgl_jatuh_tempo_default: 10, aktif: true },
    { id: 'bia-jahit', kode: 'JAHIT', nama_biaya: 'Seragam & Ongkos Jahit', kategori: 'CUSTOM', pola: 'INSIDENTAL', tarif_putra: 250000, tarif_putri: 275000, boleh_cicil: true, auto_generate: 'TIDAK', tgl_jatuh_tempo_default: 20, aktif: true },
    { id: 'bia-dpp', kode: 'DPP', nama_biaya: 'Dana Pengembangan Pendidikan (DPP)', kategori: 'TAHUNAN', pola: 'TAHUNAN', tarif_putra: 1200000, tarif_putri: 1200000, boleh_cicil: true, auto_generate: 'TIDAK', tgl_jatuh_tempo_default: 15, aktif: true },
    { id: 'bia-kitab', kode: 'KITAB', nama_biaya: 'Paket Kitab Diniyah Semester', kategori: 'SEMESTER', pola: 'PER_SEMESTER', tarif_putra: 180000, tarif_putri: 180000, boleh_cicil: false, auto_generate: 'AKHIR_SEMESTER', tgl_jatuh_tempo_default: 15, aktif: true },
    { id: 'bia-keg', kode: 'KEGIATAN', nama_biaya: 'Biaya Kegiatan & Ujian Semester', kategori: 'SEMESTER', pola: 'PER_SEMESTER', tarif_putra: 150000, tarif_putri: 150000, boleh_cicil: false, auto_generate: 'AKHIR_SEMESTER', tgl_jatuh_tempo_default: 15, aktif: true },
  ];

  const paket_biaya: PaketBiaya[] = [
    { id: 'pkt-awal', nama_paket: 'Paket Santri Baru (SPP + DPP + Seragam + Kitab)', biaya_ids: ['bia-spp', 'bia-dpp', 'bia-jahit', 'bia-kitab'], aktif: true },
  ];

  // Tagihan & Transaksi sampel (Putra & Putri terpisah)
  const tagihan_santri: TagihanSantri[] = [
    {
      id: 'tag-001',
      no_tagihan: 'INV-202612-0001',
      idempotency_key: 'snt-001_bia-spp_2026-12',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      biaya_id: 'bia-spp',
      nama_tagihan_lengkap: 'SPP Bulanan Pesantren — Desember 2026',
      tahun_ajaran_id: 'ta-2026-2027',
      periode_key: '2026-12',
      jatuh_tempo: '2026-12-10',
      nominal_awal: 350000,
      potongan_beasiswa: 0,
      nominal_tagihan: 350000,
      terbayar: 350000,
      sisa: 0,
      status: 'LUNAS',
      created_at: nowIso,
    },
    {
      id: 'tag-002',
      no_tagihan: 'INV-202612-0002',
      idempotency_key: 'snt-002_bia-spp_2026-12',
      santri_id: 'snt-002',
      unit_gender: 'PUTRA',
      biaya_id: 'bia-spp',
      nama_tagihan_lengkap: 'SPP Bulanan Pesantren — Desember 2026',
      tahun_ajaran_id: 'ta-2026-2027',
      periode_key: '2026-12',
      jatuh_tempo: '2026-12-10',
      nominal_awal: 350000,
      potongan_beasiswa: 0,
      nominal_tagihan: 350000,
      terbayar: 0,
      sisa: 350000,
      status: 'BELUM_BAYAR',
      created_at: nowIso,
    },
    {
      id: 'tag-003',
      no_tagihan: 'INV-202612-0003',
      idempotency_key: 'snt-031_bia-spp_2026-12',
      santri_id: 'snt-031',
      unit_gender: 'PUTRI',
      biaya_id: 'bia-spp',
      nama_tagihan_lengkap: 'SPP Bulanan Pesantren — Desember 2026',
      tahun_ajaran_id: 'ta-2026-2027',
      periode_key: '2026-12',
      jatuh_tempo: '2026-12-10',
      nominal_awal: 350000,
      potongan_beasiswa: 0,
      nominal_tagihan: 350000,
      terbayar: 350000,
      sisa: 0,
      status: 'LUNAS',
      created_at: nowIso,
    },
    {
      id: 'tag-004',
      no_tagihan: 'INV-202612-0004',
      idempotency_key: 'snt-032_bia-spp_2026-12',
      santri_id: 'snt-032',
      unit_gender: 'PUTRI',
      biaya_id: 'bia-spp',
      nama_tagihan_lengkap: 'SPP Bulanan Pesantren — Desember 2026',
      tahun_ajaran_id: 'ta-2026-2027',
      periode_key: '2026-12',
      jatuh_tempo: '2026-12-10',
      nominal_awal: 350000,
      potongan_beasiswa: 0,
      nominal_tagihan: 350000,
      terbayar: 0,
      sisa: 350000,
      status: 'BELUM_BAYAR',
      created_at: nowIso,
    },
  ];

  const pembayaran_transaksi: PembayaranTransaksi[] = [
    {
      id: 'trx-001',
      no_transaksi: 'TRX-202612-0001',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      waktu_bayar: '2026-12-01T09:15:00+07:00',
      is_backdate: false,
      metode: 'TUNAI',
      total_nominal: 350000,
      catatan: 'Pembayaran SPP Desember 2026',
      status: 'VALID',
      alasan_void: null,
      void_by: null,
      void_at: null,
      petugas_id: 'usr-11',
      petugas_nama: 'UST. LUTFI HAKIM',
    },
    {
      id: 'trx-002',
      no_transaksi: 'TRX-202612-0002',
      santri_id: 'snt-031',
      unit_gender: 'PUTRI',
      waktu_bayar: '2026-12-01T10:05:00+07:00',
      is_backdate: false,
      metode: 'TRANSFER_BANK',
      total_nominal: 350000,
      catatan: 'Pembayaran SPP Desember 2026',
      status: 'VALID',
      alasan_void: null,
      void_by: null,
      void_at: null,
      petugas_id: 'usr-12',
      petugas_nama: 'USTZ. RINA KUSUMA',
    },
  ];

  const pembayaran_transaksi_item: PembayaranTransaksiItem[] = [
    {
      id: 'trxi-001',
      transaksi_id: 'trx-001',
      tagihan_id: 'tag-001',
      biaya_id: 'bia-spp',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      nominal_alokasi: 350000,
      is_disetor: false,
      setoran_id: null,
      status: 'VALID',
    },
    {
      id: 'trxi-002',
      transaksi_id: 'trx-002',
      tagihan_id: 'tag-003',
      biaya_id: 'bia-spp',
      santri_id: 'snt-031',
      unit_gender: 'PUTRI',
      nominal_alokasi: 350000,
      is_disetor: false,
      setoran_id: null,
      status: 'VALID',
    },
  ];

  const tabungan_rekening: TabunganRekening[] = [
    {
      id: 'rek-001',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      status: 'AKTIF',
      alasan_tolak: null,
      saldo_terkini: 250000,
      requested_at: '2026-11-15T09:00:00+07:00',
      approved_by: 'usr-14',
      approved_at: '2026-11-15T10:00:00+07:00',
    },
    {
      id: 'rek-002',
      santri_id: 'snt-031',
      unit_gender: 'PUTRI',
      status: 'AKTIF',
      alasan_tolak: null,
      saldo_terkini: 300000,
      requested_at: '2026-11-16T09:00:00+07:00',
      approved_by: 'usr-15',
      approved_at: '2026-11-16T10:00:00+07:00',
    },
  ];

  const tabungan_mutasi: TabunganMutasi[] = [
    {
      id: 'mut-001',
      kode_transaksi: 'TX-0000001',
      rekening_id: 'rek-001',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      waktu_transaksi: '2026-11-20T10:00:00+07:00',
      jenis_aliran: 'SETOR',
      metode: 'TUNAI',
      nominal_kotor: 250000,
      biaya_admin: 0,
      net_jumlah: 250000,
      saldo_sesudah: 250000,
      keterangan: 'Setoran awal buku tabungan',
      status: 'VALID',
      alasan_void: null,
      petugas_id: 'usr-14',
      petugas_nama: 'UST. ANAS FAUZAN',
    },
    {
      id: 'mut-002',
      kode_transaksi: 'TX-0000002',
      rekening_id: 'rek-002',
      santri_id: 'snt-031',
      unit_gender: 'PUTRI',
      waktu_transaksi: '2026-11-21T11:00:00+07:00',
      jenis_aliran: 'SETOR',
      metode: 'TRANSFER',
      nominal_kotor: 300000,
      biaya_admin: 0,
      net_jumlah: 300000,
      saldo_sesudah: 300000,
      keterangan: 'Setoran awal tabungan santri',
      status: 'VALID',
      alasan_void: null,
      petugas_id: 'usr-15',
      petugas_nama: 'USTZ. DEWI AMINAH',
    },
  ];

  const keamanan_perizinan: KeamananPerizinan[] = [
    {
      id: 'izn-001',
      santri_id: 'snt-003',
      unit_gender: 'PUTRA',
      kategori_izin: 'IZIN_KELUAR',
      sumber_pengajuan: 'INPUT_ADMIN',
      waktu_keluar: '2026-12-01T13:00:00+07:00',
      batas_kembali: '2026-12-01T17:00:00+07:00',
      waktu_kembali_aktual: null,
      keperluan: 'Periksa gigi ke klinik Kunir',
      penjemput: 'UST. FATHUR ROHMAN',
      status: 'SEDANG_IZIN',
      alasan_tolak: null,
      durasi_terlambat_menit: 0,
      denda_id: null,
      approved_by: 'usr-08',
      created_at: '2026-12-01T12:50:00+07:00',
    },
    {
      id: 'izn-002',
      santri_id: 'snt-033',
      unit_gender: 'PUTRI',
      kategori_izin: 'IZIN_PULANG',
      sumber_pengajuan: 'PORTAL_WALI',
      waktu_keluar: '2026-12-02T08:00:00+07:00',
      batas_kembali: '2026-12-04T17:00:00+07:00',
      waktu_kembali_aktual: null,
      keperluan: 'Menghadiri pernikahan kakak kandung',
      penjemput: 'H. SUPRIYADI',
      status: 'MENUNGGU_PERSETUJUAN',
      alasan_tolak: null,
      durasi_terlambat_menit: 0,
      denda_id: null,
      approved_by: null,
      created_at: '2026-12-01T15:00:00+07:00',
    },
  ];

  const keamanan_pelanggaran: KeamananPelanggaran[] = [
    {
      id: 'plg-001',
      santri_id: 'snt-005',
      unit_gender: 'PUTRA',
      tanggal_kejadian: '2026-11-28',
      jenis_pelanggaran: 'Terlambat Jamaah Subuh',
      tingkat: 'RINGAN',
      uraian: 'Terlambat mengikuti sholat subuh berjamaah di masjid.',
      sanksi_takzir: "Membaca Surat Al-Waqi'ah & membersihkan serambi masjid",
      poin: 5,
      denda_id: null,
      petugas_id: 'usr-08',
      created_at: '2026-11-28T05:30:00+07:00',
    },
  ];

  const keamanan_denda: KeamananDenda[] = [
    {
      id: 'dnd-001',
      no_kwitansi_denda: 'DND-202612-0001',
      santri_id: 'snt-006',
      unit_gender: 'PUTRA',
      sumber_tipe: 'KETERLAMBATAN_IZIN',
      sumber_id: 'izn-prev-001',
      keterangan: 'Terlambat kembali izin keluar 2 jam',
      nominal_awal: 10000,
      nominal_potongan: 0,
      nominal_akhir: 10000,
      status: 'BELUM_LUNAS',
      alasan_keringanan: null,
      alasan_void: null,
      paid_at: null,
      petugas_id: 'usr-08',
      created_at: '2026-12-01T19:00:00+07:00',
    },
  ];

  const berita: Berita[] = [
    {
      id: 'brt-001',
      judul: 'Pembukaan Musabaqah Qiraatul Kutub (MQK) Semester Ganjil 2026/2027',
      gambar_url: '/logo-mywhi.png',
      konten:
        'Pondok Pesantren Wahyu Hidayatul Islam menyelenggarakan Musabaqah Qiraatul Kutub tahunan guna meningkatkan semangat muthalaah kitab kuning para santri Putra dan Putri.',
      penulis: 'Redaksi Media WHI',
      tanggal_terbit: '2026-11-28',
      status: 'TAYANG',
    },
    {
      id: 'brt-002',
      judul: 'Peluncuran Layanan Portal Wali Santri Digital MyWHI',
      gambar_url: '/logo-mywhi.png',
      konten:
        'Kini wali santri dapat memantau jadwal belajar, nilai rapor, perizinan, serta tagihan pendidikan secara transparan dan aman melalui Portal Wali MyWHI.',
      penulis: 'Sekretariat WHI',
      tanggal_terbit: '2026-12-01',
      status: 'TAYANG',
    },
  ];

  const pengumuman: Pengumuman[] = [
    {
      id: 'png-001',
      judul: 'Batas Akhir Pembayaran SPP Bulan Desember 2026',
      isi_ringkas:
        'Mohon kepada Bapak/Ibu Wali Santri untuk menyelesaikan pembayaran SPP bulan Desember paling lambat tanggal 10 Desember 2026.',
      tanggal_tayang: '2026-12-01',
      is_pinned: true,
    },
    {
      id: 'png-002',
      judul: 'Jadwal Persiapan Ujian Akhir Semester Ganjil',
      isi_ringkas:
        'Ujian lisan (Muhafadzoh) dimulai tanggal 14 Desember 2026. Pastikan persyaratan ujian telah terpenuhi.',
      tanggal_tayang: '2026-12-01',
      is_pinned: false,
    },
  ];

  const kalender_agenda: KalenderAgenda[] = [
    {
      id: 'agd-001',
      tipe: 'AGENDA_JADWAL',
      judul: 'Pengajian Rutin Ahad Pahing & Istighotsah Wali Santri',
      file_url: '',
      tanggal_mulai: '2026-12-06',
      tanggal_selesai: '2026-12-06',
      keterangan: "Bertempat di Masjid Jami' WHI pukul 08.00 - 11.00 WIB.",
    },
    {
      id: 'agd-002',
      tipe: 'AGENDA_JADWAL',
      judul: 'Pelaksanaan Ujian Akhir Semester Ganjil Madrasah Diniyah',
      file_url: '',
      tanggal_mulai: '2026-12-14',
      tanggal_selesai: '2026-12-21',
      keterangan: 'Ujian tulis dan ujian lisan hafalan kitab sesuai kelas masing-masing.',
    },
  ];

  const doa_harian: DoaHarian[] = [
    {
      id: 'doa-01',
      judul: 'Doa Sebelum Belajar',
      arab: 'رَضِيْتُ بِاللهِ رَبًّا وَبِالْإِسْلَامِ دِيْنًا وَبِمُحَمَّدٍ نَبِيًّا وَرَسُوْلًا رَبِّ زِدْنِي عِلْمًا وَارْزُقْنِي فَهْمًا',
      latin: 'Rodhiitu billaahi robbaa, wa bil-islaami diinaa, wa bi-muhammadin nabiyyaa wa rosuulaa. Robbi zidnii ‘ilmaa warzuqnii fahmaa.',
      arti: 'Aku ridha Allah sebagai Tuhanku, Islam sebagai agamaku, dan Muhammad sebagai nabi dan rasul. Ya Allah, tambahkanlah ilmu kepadaku dan berilah aku pemahaman.',
      kategori: 'Belajar',
      urutan: 1,
    },
    {
      id: 'doa-02',
      judul: 'Doa Memohon Ilmu yang Bermanfaat',
      arab: 'اَللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا وَرِزْقًا طَيِّبًا وَعَمَلًا مُتَقَبَّلًا',
      latin: 'Alloohumma innii as-aluka ‘ilman naafi‘an, wa rizqon thoyyiban, wa ‘amalan mutaqobbalan.',
      arti: 'Ya Allah, sungguh aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang halal lagi baik, serta amal yang diterima.',
      kategori: 'Belajar',
      urutan: 2,
    },
    {
      id: 'doa-03',
      judul: 'Doa Kedua Orang Tua',
      arab: 'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيْرًا',
      latin: 'Robbighfir lii wa liwaalidayya warhamhumaa kamaa robbayaanii shoghiiroo.',
      arti: 'Ya Tuhanku, ampunilah dosaku dan dosa kedua orang tuaku, serta kasihanilah keduanya sebagaimana mereka mendidikku di waktu kecil.',
      kategori: 'Harian',
      urutan: 3,
    },
    {
      id: 'doa-04',
      judul: 'Doa Masuk Masjid',
      arab: 'اَللّٰهُمَّ افْتَحْ لِيْ أَبْوَابَ رَحْمَتِكَ',
      latin: 'Alloohummaftah lii abwaaba rohmatik.',
      arti: 'Ya Allah, bukakanlah untukku pintu-pintu rahmat-Mu.',
      kategori: 'Ibadah',
      urutan: 4,
    },
    {
      id: 'doa-05',
      judul: 'Doa Keluar Masjid',
      arab: 'اَللّٰهُمَّ إِنِّيْ أَسْأَلُكَ مِنْ فَضْلِكَ',
      latin: 'Alloohumma innii as-aluka min fadhlik.',
      arti: 'Ya Allah, sesungguhnya aku memohon kepada-Mu sebagian dari karunia-Mu.',
      kategori: 'Ibadah',
      urutan: 5,
    },
    {
      id: 'doa-06',
      judul: 'Doa Sebelum Makan',
      arab: 'اَللّٰهُمَّ بَارِكْ لَنَا فِيْمَا رَزَقْتَنَا وَقِنَا عَذَابَ النَّارِ',
      latin: 'Alloohumma baarik lanaa fiimaa rozaqtanaa wa qinaa ‘adzaaban-naar.',
      arti: 'Ya Allah, berkahilah kami dalam rezeki yang telah Engkau berikan kepada kami dan peliharalah kami dari siksa api neraka.',
      kategori: 'Makan & Minum',
      urutan: 6,
    },
    {
      id: 'doa-07',
      judul: 'Doa Sesudah Makan',
      arab: 'اَلْحَمْدُ لِلّٰهِ الَّذِيْ أَطْعَمَنَا وَسَقَانَا وَجَعَلَنَا مِنَ الْمُسْلِمِيْنَ',
      latin: 'Alhamdulillaahilladzii ath‘amanaa wa saqoonaa wa ja‘alanaa minal-muslimiin.',
      arti: 'Segala puji bagi Allah yang telah memberi kami makan dan minum serta menjadikan kami termasuk golongan orang-orang muslim.',
      kategori: 'Makan & Minum',
      urutan: 7,
    },
    {
      id: 'doa-08',
      judul: 'Doa Sebelum Tidur',
      arab: 'بِاسْمِكَ اللّٰهُمَّ أَحْيَا وَبِاسْمِكَ أَمُوْتُ',
      latin: 'Bismikalloohumma ahyaa wa bismika amuut.',
      arti: 'Dengan menyebut nama-Mu ya Allah, aku hidup dan dengan menyebut nama-Mu aku mati.',
      kategori: 'Tidur',
      urutan: 8,
    },
    {
      id: 'doa-09',
      judul: 'Doa Bangun Tidur',
      arab: 'اَلْحَمْدُ لِلّٰهِ الَّذِيْ أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُوْرُ',
      latin: 'Alhamdulillaahilladzii ahyaanaa ba‘da maa amaatanaa wa ilaihin-nusyuur.',
      arti: 'Segala puji bagi Allah yang telah menghidupkan kami setelah mematikan kami dan hanya kepada-Nya kami kembali.',
      kategori: 'Tidur',
      urutan: 9,
    },
    {
      id: 'doa-10',
      judul: 'Doa Kebaikan Dunia & Akhirat',
      arab: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
      latin: 'Robbanaa aatinaa fid-dunyaa hasanah wa fil-aakhiroti hasanah wa qinaa ‘adzaaban-naar.',
      arti: 'Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat serta peliharalah kami dari siksa api neraka.',
      kategori: 'Harian',
      urutan: 10,
    },
  ];

  const users: User[] = ROLE_DEMO_PROFILES.map((p, index) => ({
    id: `usr-${String(index + 1).padStart(2, '0')}`,
    username: p.username,
    password_hash: passwordHash,
    nama_tampil: p.nama,
    role: p.role,
    pengurus_id: p.pengurus_id,
    is_active: true,
    must_change_password: false,
    last_login_at: null,
    created_at: nowIso,
  }));

  const system_settings: SystemSettings[] = [
    {
      id: 'sys-default',
      tahun_ajaran_aktif: 'ta-2026-2027',
      semester_aktif: 'GANJIL',
      tarif_admin_tabungan: 2000,
      aturan_denda_keamanan: {
        toleransi_keluar_menit: 15,
        denda_keluar_per_jam: 5000,
        denda_pulang_per_hari: 25000,
      },
      rekening_qris_pembayaran_putra: {
        nama_bank: 'Bank Syariah Indonesia (BSI)',
        no_rekening: '7123456781',
        atas_nama: 'BENDAHARA PUTRA PP WHI',
      },
      rekening_qris_pembayaran_putri: {
        nama_bank: 'Bank Syariah Indonesia (BSI)',
        no_rekening: '7123456782',
        atas_nama: 'BENDAHARA PUTRI PP WHI',
      },
      rekening_qris_tabungan_putra: {
        nama_bank: 'BRI Syariah / BSI',
        no_rekening: '7123456791',
        atas_nama: 'TABUNGAN SANTRI PUTRA WHI',
      },
      rekening_qris_tabungan_putri: {
        nama_bank: 'BRI Syariah / BSI',
        no_rekening: '7123456792',
        atas_nama: 'TABUNGAN SANTRI PUTRI WHI',
      },
      printer_thermal_config: {
        device_name: 'Thermal-58mm',
        paper_width_mm: 58,
        chars_per_line: 32,
      },
    },
  ];

  const counters: Counter[] = [
    { id: 'TRX-202612', nilai_terakhir: 2 },
    { id: 'INV-202612', nilai_terakhir: 4 },
    { id: 'DND-202612', nilai_terakhir: 1 },
    { id: 'TX', nilai_terakhir: 2 },
  ];

  const activity_logs: ActivityLog[] = [
    {
      id: 'log-001',
      kategori_actor: 'ADMIN_PENGURUS',
      role: 'SUPER_ADMIN',
      actor_id: 'usr-01',
      actor_nama: 'KH. AHMAD FAUZI (SUPER ADMIN)',
      modul: 'SISTEM',
      aksi: 'INISIALISASI_DATA',
      detail: 'Basis data awal MyWHI siap digunakan (60 santri, 8 kelas, 15 role).',
      created_at: nowIso,
    },
  ];

  return {
    lembaga_settings,
    tahun_ajaran,
    sesi_jam,
    sarpras_ruangan,
    pengurus,
    guru,
    kelas,
    santri: santriRaw,
    santri_verifikasi_data: [],
    pembelajaran,
    ujian_syarat_master,
    ujian_persyaratan: [],
    nilai_rapor: [],
    keamanan_perizinan,
    keamanan_pelanggaran,
    keamanan_denda,
    master_biaya,
    tarif_khusus_biaya: [],
    paket_biaya,
    tagihan_santri,
    pembayaran_transaksi,
    pembayaran_transaksi_item,
    pembayaran_verifikasi_wali: [],
    beasiswa: [],
    alokasi_setoran: [],
    tabungan_rekening,
    tabungan_mutasi,
    tabungan_pengajuan_setor: [],
    berita,
    pengumuman,
    kalender_agenda,
    pengaduan_saran: [],
    doa_harian,
    users,
    activity_logs,
    system_settings,
    restore_points: [],
    counters,
    notifikasi: [],
  };
}
