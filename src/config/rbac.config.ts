import type { AdminRole, KategoriGenderKelas, UnitGender } from '@/types';

export type SidebarGroupId =
  | 'BERANDA'
  | 'DATA_MASTER'
  | 'AKADEMIK'
  | 'KEAMANAN'
  | 'PEMBAYARAN'
  | 'TABUNGAN'
  | 'INFORMASI'
  | 'SISTEM';

export interface MenuItemDef {
  id: string;
  label: string;
  path: string;
  group: SidebarGroupId;
  iconName: string;
  todoStage?: string;
}

export interface RoleConfig {
  role: AdminRole;
  label: string;
  shortLabel: string;
  division: string;
  genderScope: UnitGender | 'SEMUA';
  needsUnitSwitcher: boolean;
  usesThermalPrinter: boolean;
  canApproveBeasiswa: boolean;
  canHardDeleteVoid: boolean;
  allowedGroups: SidebarGroupId[];
}

export const SIDEBAR_GROUP_LABELS: Record<SidebarGroupId, string> = {
  BERANDA: 'Utama',
  DATA_MASTER: 'Data Master',
  AKADEMIK: 'Akademik',
  KEAMANAN: 'Keamanan & Ketertiban',
  PEMBAYARAN: 'Pembayaran',
  TABUNGAN: 'Tabungan Santri',
  INFORMASI: 'Informasi & Layanan',
  SISTEM: 'Sistem & Audit',
};

export const ADMIN_MENU_ITEMS: MenuItemDef[] = [
  { id: 'beranda', label: 'Beranda Admin', path: '/admin', group: 'BERANDA', iconName: 'LayoutDashboard' },

  // DATA MASTER
  { id: 'master-lembaga', label: 'Lembaga & Sarpras', path: '/admin/master/lembaga', group: 'DATA_MASTER', iconName: 'Building2' },
  { id: 'master-pengurus', label: 'Data Pengurus', path: '/admin/master/pengurus', group: 'DATA_MASTER', iconName: 'UserCheck' },
  { id: 'master-guru', label: 'Data Guru', path: '/admin/master/guru', group: 'DATA_MASTER', iconName: 'GraduationCap' },
  { id: 'master-kelas', label: 'Data Kelas', path: '/admin/master/kelas', group: 'DATA_MASTER', iconName: 'School' },
  { id: 'master-santri', label: 'Data Santri', path: '/admin/master/santri', group: 'DATA_MASTER', iconName: 'Users' },

  // AKADEMIK
  { id: 'aka-pembelajaran', label: 'Pembelajaran & Jadwal', path: '/admin/akademik/pembelajaran', group: 'AKADEMIK', iconName: 'BookOpen' },
  { id: 'aka-syarat', label: 'Persyaratan Ujian', path: '/admin/akademik/persyaratan-ujian', group: 'AKADEMIK', iconName: 'ClipboardCheck' },
  { id: 'aka-nilai', label: 'Nilai & Rapor', path: '/admin/akademik/nilai-rapor', group: 'AKADEMIK', iconName: 'Award' },

  // KEAMANAN
  { id: 'kea-perizinan', label: 'Perizinan Santri', path: '/admin/keamanan/perizinan', group: 'KEAMANAN', iconName: 'DoorOpen' },
  { id: 'kea-pelanggaran', label: 'Pelanggaran & Takzir', path: '/admin/keamanan/pelanggaran', group: 'KEAMANAN', iconName: 'ShieldAlert' },
  { id: 'kea-aturan', label: 'Aturan Denda', path: '/admin/keamanan/aturan-denda', group: 'KEAMANAN', iconName: 'Scale' },
  { id: 'kea-kas', label: 'Kas & Laporan Denda', path: '/admin/keamanan/kas-laporan', group: 'KEAMANAN', iconName: 'Wallet' },

  // PEMBAYARAN
  { id: 'byr-kasir', label: 'Loket Kasir & Verifikasi', path: '/admin/pembayaran/kasir', group: 'PEMBAYARAN', iconName: 'Banknote' },
  { id: 'byr-massal', label: 'Tagihan Massal', path: '/admin/pembayaran/tagihan-massal', group: 'PEMBAYARAN', iconName: 'FileSpreadsheet' },
  { id: 'byr-biaya', label: 'Master Biaya', path: '/admin/pembayaran/master-biaya', group: 'PEMBAYARAN', iconName: 'Tags' },
  { id: 'byr-beasiswa', label: 'Beasiswa & Potongan', path: '/admin/pembayaran/beasiswa', group: 'PEMBAYARAN', iconName: 'BadgePercent' },
  { id: 'byr-setoran', label: 'Alokasi & Setoran', path: '/admin/pembayaran/setoran', group: 'PEMBAYARAN', iconName: 'ArrowRightLeft' },
  { id: 'byr-laporan', label: 'Laporan Keuangan', path: '/admin/pembayaran/laporan', group: 'PEMBAYARAN', iconName: 'BarChart3' },

  // TABUNGAN
  { id: 'tab-nasabah', label: 'Nasabah & Buku Tabungan', path: '/admin/tabungan/nasabah', group: 'TABUNGAN', iconName: 'PiggyBank' },
  { id: 'tab-mutasi', label: 'Mutasi Kas Harian', path: '/admin/tabungan/mutasi', group: 'TABUNGAN', iconName: 'Receipt' },
  { id: 'tab-laporan', label: 'Laporan & Biaya Admin', path: '/admin/tabungan/laporan', group: 'TABUNGAN', iconName: 'FileBarChart' },

  // INFORMASI
  { id: 'inf-berita', label: 'Berita & Artikel', path: '/admin/informasi/berita', group: 'INFORMASI', iconName: 'Newspaper' },
  { id: 'inf-pengumuman', label: 'Pengumuman Singkat', path: '/admin/informasi/pengumuman', group: 'INFORMASI', iconName: 'Megaphone' },
  { id: 'inf-kalender', label: 'Kalender & Agenda', path: '/admin/informasi/kalender', group: 'INFORMASI', iconName: 'CalendarDays' },
  { id: 'inf-pengaduan', label: 'Pengaduan & Saran', path: '/admin/informasi/pengaduan', group: 'INFORMASI', iconName: 'MessageSquareText' },

  // SISTEM
  { id: 'sys-log', label: 'Log Aktivitas', path: '/admin/sistem/log-aktivitas', group: 'SISTEM', iconName: 'History' },
  { id: 'sys-users', label: 'Manajemen Pengguna', path: '/admin/sistem/manajemen-user', group: 'SISTEM', iconName: 'UserCog' },
  { id: 'sys-backup', label: 'Backup & Restore', path: '/admin/sistem/backup-restore', group: 'SISTEM', iconName: 'DatabaseBackup' },
  { id: 'sys-migrasi', label: 'Migrasi & Ekspor MySQL', path: '/admin/sistem/migrasi', group: 'SISTEM', iconName: 'CloudUpload' },
  { id: 'sys-integritas', label: 'Cek Integritas Data', path: '/admin/sistem/cek-integritas', group: 'SISTEM', iconName: 'ShieldCheck' },
  { id: 'sys-pengaturan', label: 'Pengaturan Sistem', path: '/admin/sistem/pengaturan', group: 'SISTEM', iconName: 'Settings' },
  { id: 'sys-tentang', label: 'Tentang Aplikasi', path: '/admin/sistem/tentang-aplikasi', group: 'SISTEM', iconName: 'Info' },
  { id: 'dev-komponen', label: 'Galeri Komponen UI', path: '/admin/dev/komponen', group: 'SISTEM', iconName: 'Palette' },
  { id: 'dev-perangkat', label: 'Hardware Lab', path: '/admin/dev/perangkat', group: 'SISTEM', iconName: 'Printer' },
];

export const ROLE_CONFIGS: Record<AdminRole, RoleConfig> = {
  SUPER_ADMIN: {
    role: 'SUPER_ADMIN',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    division: 'Pimpinan & Sistem',
    genderScope: 'SEMUA',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: true,
    canHardDeleteVoid: true,
    allowedGroups: [
      'BERANDA',
      'DATA_MASTER',
      'AKADEMIK',
      'KEAMANAN',
      'PEMBAYARAN',
      'TABUNGAN',
      'INFORMASI',
      'SISTEM',
    ],
  },
  ADMIN_DATA_MASTER: {
    role: 'ADMIN_DATA_MASTER',
    label: 'Admin Data Master',
    shortLabel: 'Data Master',
    division: 'Data Master',
    genderScope: 'SEMUA',
    needsUnitSwitcher: false,
    usesThermalPrinter: false,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'DATA_MASTER'],
  },
  ADMIN_INFORMASI: {
    role: 'ADMIN_INFORMASI',
    label: 'Admin Informasi & Layanan',
    shortLabel: 'Informasi',
    division: 'Informasi',
    genderScope: 'SEMUA',
    needsUnitSwitcher: false,
    usesThermalPrinter: false,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'INFORMASI'],
  },
  AKADEMIK_UMUM: {
    role: 'AKADEMIK_UMUM',
    label: 'Akademik Umum',
    shortLabel: 'Akademik Umum',
    division: 'Akademik',
    genderScope: 'SEMUA',
    needsUnitSwitcher: false,
    usesThermalPrinter: false,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'AKADEMIK'],
  },
  AKADEMIK_PUTRA: {
    role: 'AKADEMIK_PUTRA',
    label: 'Akademik Putra',
    shortLabel: 'Akademik PA',
    division: 'Akademik',
    genderScope: 'PUTRA',
    needsUnitSwitcher: false,
    usesThermalPrinter: false,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'AKADEMIK'],
  },
  AKADEMIK_PUTRI: {
    role: 'AKADEMIK_PUTRI',
    label: 'Akademik Putri',
    shortLabel: 'Akademik PI',
    division: 'Akademik',
    genderScope: 'PUTRI',
    needsUnitSwitcher: false,
    usesThermalPrinter: false,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'AKADEMIK'],
  },
  KEAMANAN_UMUM: {
    role: 'KEAMANAN_UMUM',
    label: 'Keamanan Umum',
    shortLabel: 'Keamanan Umum',
    division: 'Keamanan',
    genderScope: 'SEMUA',
    needsUnitSwitcher: true,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'KEAMANAN'],
  },
  KEAMANAN_PUTRA: {
    role: 'KEAMANAN_PUTRA',
    label: 'Keamanan Putra',
    shortLabel: 'Keamanan PA',
    division: 'Keamanan',
    genderScope: 'PUTRA',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'KEAMANAN'],
  },
  KEAMANAN_PUTRI: {
    role: 'KEAMANAN_PUTRI',
    label: 'Keamanan Putri',
    shortLabel: 'Keamanan PI',
    division: 'Keamanan',
    genderScope: 'PUTRI',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'KEAMANAN'],
  },
  PEMBAYARAN_UMUM: {
    role: 'PEMBAYARAN_UMUM',
    label: 'Pembayaran Umum',
    shortLabel: 'Pembayaran Umum',
    division: 'Pembayaran',
    genderScope: 'SEMUA',
    needsUnitSwitcher: true,
    usesThermalPrinter: true,
    canApproveBeasiswa: true,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'PEMBAYARAN'],
  },
  PEMBAYARAN_PUTRA: {
    role: 'PEMBAYARAN_PUTRA',
    label: 'Pembayaran Putra',
    shortLabel: 'Pembayaran PA',
    division: 'Pembayaran',
    genderScope: 'PUTRA',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'PEMBAYARAN'],
  },
  PEMBAYARAN_PUTRI: {
    role: 'PEMBAYARAN_PUTRI',
    label: 'Pembayaran Putri',
    shortLabel: 'Pembayaran PI',
    division: 'Pembayaran',
    genderScope: 'PUTRI',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'PEMBAYARAN'],
  },
  TABUNGAN_UMUM: {
    role: 'TABUNGAN_UMUM',
    label: 'Tabungan Umum',
    shortLabel: 'Tabungan Umum',
    division: 'Tabungan',
    genderScope: 'SEMUA',
    needsUnitSwitcher: true,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'TABUNGAN'],
  },
  TABUNGAN_PUTRA: {
    role: 'TABUNGAN_PUTRA',
    label: 'Tabungan Putra',
    shortLabel: 'Tabungan PA',
    division: 'Tabungan',
    genderScope: 'PUTRA',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'TABUNGAN'],
  },
  TABUNGAN_PUTRI: {
    role: 'TABUNGAN_PUTRI',
    label: 'Tabungan Putri',
    shortLabel: 'Tabungan PI',
    division: 'Tabungan',
    genderScope: 'PUTRI',
    needsUnitSwitcher: false,
    usesThermalPrinter: true,
    canApproveBeasiswa: false,
    canHardDeleteVoid: false,
    allowedGroups: ['BERANDA', 'TABUNGAN'],
  },
};

export function getRoleConfig(role: AdminRole): RoleConfig {
  return ROLE_CONFIGS[role];
}

export function getMenuForRole(role: AdminRole): MenuItemDef[] {
  const cfg = ROLE_CONFIGS[role];
  return ADMIN_MENU_ITEMS.filter((item) => cfg.allowedGroups.includes(item.group));
}

export function canAccessGroup(role: AdminRole, group: SidebarGroupId): boolean {
  return ROLE_CONFIGS[role].allowedGroups.includes(group);
}

export function canAccessPath(role: AdminRole, pathname: string): boolean {
  if (pathname === '/admin' || pathname === '/admin/') return true;
  if (pathname === '/admin/ubah-sandi') return true;
  const matched = ADMIN_MENU_ITEMS.find(
    (m) => m.path !== '/admin' && (pathname === m.path || pathname.startsWith(`${m.path}/`))
  );
  if (!matched) return false;
  return canAccessGroup(role, matched.group);
}

/**
 * Isolates data by Putra/Putri according to Blueprint 4.2.
 * - Role *_PUTRA -> only PUTRA
 * - Role *_PUTRI -> only PUTRI
 * - Role *_UMUM (Keamanan/Pembayaran/Tabungan) -> strictly uses activeUnitGender
 *   so Putra and Putri ledgers are never mixed.
 */
export function filterByRoleScope<T extends { unit_gender: UnitGender }>(
  items: T[],
  role: AdminRole,
  activeUnitGender: UnitGender = 'PUTRA'
): T[] {
  const cfg = ROLE_CONFIGS[role];
  if (cfg.genderScope === 'PUTRA') {
    return items.filter((item) => item.unit_gender === 'PUTRA');
  }
  if (cfg.genderScope === 'PUTRI') {
    return items.filter((item) => item.unit_gender === 'PUTRI');
  }
  if (cfg.needsUnitSwitcher) {
    return items.filter((item) => item.unit_gender === activeUnitGender);
  }
  return items;
}

/**
 * Filter classes for Akademik module:
 * AKADEMIK_PUTRA can access PUTRA_SAJA and PUTRA_PUTRI;
 * AKADEMIK_PUTRI can access PUTRI_SAJA and PUTRA_PUTRI.
 */
export function filterKelasByAkademikRole<
  T extends { kategori_gender: KategoriGenderKelas }
>(kelasList: T[], role: AdminRole): T[] {
  if (role === 'AKADEMIK_PUTRA') {
    return kelasList.filter(
      (k) => k.kategori_gender === 'PUTRA_SAJA' || k.kategori_gender === 'PUTRA_PUTRI'
    );
  }
  if (role === 'AKADEMIK_PUTRI') {
    return kelasList.filter(
      (k) => k.kategori_gender === 'PUTRI_SAJA' || k.kategori_gender === 'PUTRA_PUTRI'
    );
  }
  return kelasList;
}
