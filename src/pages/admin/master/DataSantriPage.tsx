import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  IdCard,
  Plus,
  QrCode,
  RotateCcw,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  Wrench,
} from 'lucide-react';
import { KartuEIDPreview } from '@/components/print';
import {
  Button,
  Card,
  ConfirmModal,
  DataTable,
  FilterBar,
  FilterChip,
  GenderBadge,
  ImportExcelModal,
  Modal,
  ReasonModal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import { repo } from '@/repositories';
import { isGenderCompatibleWithKelas } from '@/services/master.service';
import { santriService } from '@/services/santri.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Kelas,
  LembagaSettings,
  Santri,
  SantriVerifikasiData,
  SarprasRuangan,
} from '@/types';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import { formatTanggalID } from '@/utils/formatters';
import { generateKartuEIDMassalPDF } from '@/utils/pdf.generator';
import { SantriDetailModal } from './santri/SantriDetailModal';
import { SantriFormModal } from './santri/SantriFormModal';
import { SantriMassActionModal } from './santri/SantriMassActionModal';
import { VerifikasiDataTab } from './santri/VerifikasiDataTab';

type SantriTabId = 'aktif' | 'mutasi' | 'lulusan' | 'residu' | 'verifikasi';

const SANTRI_EXCEL_TEMPLATE: ExcelTemplateConfig = {
  fileName: 'Template_Impor_Santri_Lengkap_MyWHI.xlsx',
  sheetName: 'Santri',
  columns: [
    { key: 'nis', header: 'NIS', kind: 'digits', required: true, exactDigits: 8, example: '26270101', description: 'Wajib 8 digit angka unik' },
    { key: 'nama', header: 'Nama Lengkap', kind: 'upper_name', required: true, example: 'MUHAMMAD ZIDAN', description: 'Otomatis dikonversi ke HURUF KAPITAL' },
    { key: 'gender', header: 'Gender', kind: 'enum', required: true, enumValues: ['L', 'P'], example: 'L', description: 'L atau P' },
    { key: 'tempat_lahir', header: 'Tempat Lahir', kind: 'upper_name', required: false, example: 'LUMAJANG' },
    { key: 'tanggal_lahir', header: 'Tanggal Lahir', kind: 'date_id', required: false, example: '12/04/2010', description: 'Format dd/mm/yyyy' },
    { key: 'nik', header: 'NIK', kind: 'string', required: false, example: '3508121204100001', description: '16 digit (jika kurang masuk Residu)' },
    { key: 'no_kk', header: 'No KK', kind: 'string', required: false, example: '3508121204100002', description: '16 digit (jika kurang masuk Residu)' },
    { key: 'jenjang_formal', header: 'Jenjang Formal', kind: 'enum', required: false, enumValues: ['SMP', 'SMK', 'NON_FORMAL'], example: 'SMP', description: 'SMP / SMK / NON_FORMAL' },
    { key: 'nisn', header: 'NISN', kind: 'string', required: false, example: '0081000101', description: '10 digit (wajib untuk SMP/SMK)' },
    { key: 'desa_kelurahan', header: 'Desa/Kelurahan', kind: 'upper_name', required: false, example: 'KUNIR KIDUL' },
    { key: 'nama_ayah', header: 'Nama Ayah', kind: 'upper_name', required: false, example: 'H. SUPRIYADI' },
    { key: 'nama_ibu', header: 'Nama Ibu', kind: 'upper_name', required: false, example: 'SITI AMINAH' },
    { key: 'nama_wali', header: 'Nama Wali', kind: 'upper_name', required: false, example: 'H. SUPRIYADI' },
    { key: 'no_wa_wali', header: 'No WA Wali', kind: 'string', required: false, example: '081234567890', description: 'Minimal 10 digit (otomatis 628...)' },
  ],
};

// Pada impor santri, hanya NIS & Nama yang wajib di parser agar baris yang kurang NIK/KK/NISN/WA TETAP masuk sebagai Residu!
const SANTRI_IMPORT_SCHEMA: ExcelImportSchema = {
  columns: SANTRI_EXCEL_TEMPLATE.columns.map((c) =>
    c.key === 'nis' || c.key === 'nama' || c.key === 'gender'
      ? c
      : { ...c, required: false }
  ),
};

function detectResiduCategory(
  notes: string[],
  cat: 'NIK' | 'KK' | 'NISN' | 'WA' | 'NIS'
): boolean {
  const joined = notes.join(' ').toUpperCase();
  if (cat === 'KK') return joined.includes('NO. KK') || joined.includes('KK');
  if (cat === 'WA') return joined.includes('WA');
  if (cat === 'NISN') return joined.includes('NISN');
  if (cat === 'NIK') return joined.includes('NIK');
  return /\bNIS\b/.test(joined);
}

export const DataSantriPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<SantriTabId>('aktif');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [allSantri, setAllSantri] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [asramaList, setAsramaList] = useState<SarprasRuangan[]>([]);
  const [verifikasiList, setVerifikasiList] = useState<SantriVerifikasiData[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  // Filters: Santri Aktif
  const [search, setSearch] = useState('');
  const [filterGender, setFilterGender] = useState('ALL');
  const [filterKelasId, setFilterKelasId] = useState('ALL');
  const [filterValidasi, setFilterValidasi] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Filters: Lulusan & Residu
  const [filterTahunLulus, setFilterTahunLulus] = useState('ALL');
  const [filterResiduType, setFilterResiduType] = useState<
    'ALL' | 'NIK' | 'KK' | 'NISN' | 'WA' | 'NIS'
  >('ALL');

  // Modals
  const [detailTarget, setDetailTarget] = useState<Santri | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSantri, setEditingSantri] = useState<Santri | null>(null);
  const [focusField, setFocusField] = useState<
    'nis' | 'nik' | 'no_kk' | 'nisn' | 'no_wa_wali' | null
  >(null);
  const [massActionOpen, setMassActionOpen] = useState(false);
  const [eidTarget, setEidTarget] = useState<Santri | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Santri | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<Santri | null>(null);

  // Naik Kelas Massal & E-ID Massal modals
  const [naikKelasOpen, setNaikKelasOpen] = useState(false);
  const [sourceKelasId, setSourceKelasId] = useState('');
  const [destKelasId, setDestKelasId] = useState('');
  const [eidMassalOpen, setEidMassalOpen] = useState(false);
  const [eidMassalKelasId, setEidMassalKelasId] = useState('');

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, snt, kls, rng, ver] = await Promise.all([
      settingsService.getLembagaSettings(),
      repo.list('santri', { orderBy: { field: 'nama', direction: 'asc' } }),
      repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
      repo.list('sarpras_ruangan', {
        where: [{ field: 'jenis', op: '==', value: 'ASRAMA' }],
        orderBy: { field: 'kode_ruang', direction: 'asc' },
      }),
      repo.list('santri_verifikasi_data', {
        orderBy: { field: 'created_at', direction: 'desc' },
      }),
    ]);
    setLembaga(lem);
    setAllSantri(snt);
    setKelasList(kls);
    setAsramaList(rng);
    setVerifikasiList(ver);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );
  const asramaMap = useMemo(
    () => new Map(asramaList.map((a) => [a.id, a.nama_ruang])),
    [asramaList]
  );
  const santriMap = useMemo(
    () => new Map(allSantri.map((s) => [s.id, s])),
    [allSantri]
  );

  // Partition lists
  const santriAktif = useMemo(
    () => allSantri.filter((s) => s.status_santri === 'AKTIF'),
    [allSantri]
  );
  const santriMutasi = useMemo(
    () => allSantri.filter((s) => s.status_santri === 'MUTASI'),
    [allSantri]
  );
  const santriLulusan = useMemo(
    () => allSantri.filter((s) => s.status_santri === 'LULUS'),
    [allSantri]
  );
  const santriResidu = useMemo(
    () => santriAktif.filter((s) => !s.is_valid),
    [santriAktif]
  );
  const pendingVerifikasiCount = useMemo(
    () => verifikasiList.filter((v) => v.status === 'MENUNGGU').length,
    [verifikasiList]
  );

  const filteredAktif = useMemo(() => {
    const q = search.trim().toLowerCase();
    return santriAktif.filter((s) => {
      if (filterGender !== 'ALL' && s.gender !== filterGender) return false;
      if (filterKelasId !== 'ALL' && s.kelas_id !== filterKelasId) return false;
      if (filterValidasi === 'VALID' && !s.is_valid) return false;
      if (filterValidasi === 'RESIDU' && s.is_valid) return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nis.includes(q) ||
        s.nik.includes(q)
      );
    });
  }, [santriAktif, search, filterGender, filterKelasId, filterValidasi]);

  const tahunLulusOptions = useMemo(() => {
    const set = new Set(
      santriLulusan.map((s) => s.tahun_lulus).filter(Boolean) as string[]
    );
    return ['ALL', ...Array.from(set).sort().reverse()];
  }, [santriLulusan]);

  const filteredLulusan = useMemo(() => {
    if (filterTahunLulus === 'ALL') return santriLulusan;
    return santriLulusan.filter((s) => s.tahun_lulus === filterTahunLulus);
  }, [santriLulusan, filterTahunLulus]);

  const residuIssueCounts = useMemo(() => {
    const counts = { NIK: 0, KK: 0, NISN: 0, WA: 0, NIS: 0 };
    for (const s of santriResidu) {
      if (detectResiduCategory(s.residu_notes, 'NIK')) counts.NIK++;
      if (detectResiduCategory(s.residu_notes, 'KK')) counts.KK++;
      if (detectResiduCategory(s.residu_notes, 'NISN')) counts.NISN++;
      if (detectResiduCategory(s.residu_notes, 'WA')) counts.WA++;
      if (detectResiduCategory(s.residu_notes, 'NIS')) counts.NIS++;
    }
    return counts;
  }, [santriResidu]);

  const filteredResidu = useMemo(() => {
    if (filterResiduType === 'ALL') return santriResidu;
    return santriResidu.filter((s) =>
      detectResiduCategory(s.residu_notes, filterResiduType)
    );
  }, [santriResidu, filterResiduType]);

  const selectedSantriObjects = useMemo(
    () => santriAktif.filter((s) => selectedIds.includes(s.id)),
    [santriAktif, selectedIds]
  );

  const openAddSantri = () => {
    setEditingSantri(null);
    setFocusField(null);
    setFormOpen(true);
  };

  const openEditSantri = (
    s: Santri,
    fieldFocus: 'nis' | 'nik' | 'no_kk' | 'nisn' | 'no_wa_wali' | null = null
  ) => {
    setEditingSantri(s);
    setFocusField(fieldFocus);
    setFormOpen(true);
  };

  const handleDeleteSantri = async () => {
    if (!deleteTarget) return;
    const res = await santriService.deleteSantri(deleteTarget.id, adminSession);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: 'Penghapusan Ditolak',
        description: res.error,
      });
    } else {
      showToast({ type: 'success', title: 'Data Santri Dihapus' });
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      await loadData();
    }
    setDeleteTarget(null);
  };

  const handleReactivate = async (alasan: string) => {
    if (!reactivateTarget) return;
    await santriService.reactivateSantri(
      reactivateTarget.id,
      alasan,
      adminSession
    );
    showToast({
      type: 'success',
      title: 'Santri Diaktifkan Kembali',
      description: `${reactivateTarget.nama} kini kembali ke daftar Santri Aktif.`,
    });
    setReactivateTarget(null);
    await loadData();
  };

  const handleImportSantri = async (rows: Array<Partial<Santri>>) => {
    const res = await santriService.importSantriBatch(rows, adminSession);
    showToast({
      type: res.rejected.length > 0 ? 'warning' : 'success',
      title: 'Hasil Impor Excel Santri',
      description: `${res.inserted} baru, ${res.updated} diperbarui, ${res.residuCount} Residu, ${res.rejected.length} ditolak.`,
    });
    await loadData();
  };

  // Naik kelas massal helpers
  const sourceSantriForNaik = useMemo(
    () => santriAktif.filter((s) => s.kelas_id === sourceKelasId),
    [santriAktif, sourceKelasId]
  );
  const compatibleDestKelas = useMemo(
    () =>
      kelasList.filter(
        (k) =>
          k.id !== sourceKelasId &&
          sourceSantriForNaik.every((s) =>
            isGenderCompatibleWithKelas(s.gender, k.kategori_gender)
          )
      ),
    [kelasList, sourceKelasId, sourceSantriForNaik]
  );

  const handleNaikKelasConfirm = async () => {
    if (!sourceKelasId || !destKelasId || sourceSantriForNaik.length === 0) return;
    const res = await santriService.executeMassPindahKelas(
      sourceSantriForNaik.map((s) => s.id),
      destKelasId,
      adminSession
    );
    if (!res.ok) {
      showToast({ type: 'error', title: 'Gagal Naik Kelas', description: res.error });
      return;
    }
    showToast({
      type: 'success',
      title: 'Naik Kelas Massal Berhasil',
      description: `${res.count} santri dipindahkan ke ${kelasMap.get(destKelasId) ?? ''}.`,
    });
    setNaikKelasOpen(false);
    await loadData();
  };

  const handlePrintEidMassal = async () => {
    if (!lembaga || !eidMassalKelasId) return;
    const list = santriAktif.filter((s) => s.kelas_id === eidMassalKelasId);
    if (list.length === 0) {
      showToast({
        type: 'warning',
        title: 'Kelas Kosong',
        description: 'Tidak ada santri aktif di kelas yang dipilih.',
      });
      return;
    }
    const klsName = kelasMap.get(eidMassalKelasId) ?? '-';
    await generateKartuEIDMassalPDF({
      lembaga,
      items: list.map((s) => ({
        santri: s,
        kelasNama: klsName,
        asramaNama: asramaMap.get(s.asrama_id ?? '') ?? '-',
      })),
      fileName: `EID_Massal_${klsName.replace(/\s+/g, '_')}.pdf`,
    });
    showToast({
      type: 'success',
      title: 'PDF Kartu E-ID Massal Diunduh',
      description: `${list.length} kartu disusun 8 kartu/halaman A4 dengan garis potong.`,
    });
    setEidMassalOpen(false);
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Data Induk Santri (Putra & Putri)"
        description={`${santriAktif.length} santri aktif • ${santriResidu.length} Residu • ${pendingVerifikasiCount} pengajuan verifikasi menunggu.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<ArrowRightLeft className="h-4 w-4" />}
              onClick={() => {
                setSourceKelasId('');
                setDestKelasId('');
                setNaikKelasOpen(true);
              }}
            >
              Naik Kelas Massal
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<IdCard className="h-4 w-4" />}
              onClick={() => {
                setEidMassalKelasId(kelasList[0]?.id ?? '');
                setEidMassalOpen(true);
              }}
            >
              Cetak E-ID Massal
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openAddSantri}
            >
              Tambah Santri
            </Button>
          </div>
        }
      />

      <Tabs
        activeId={activeTab}
        onChange={(id) => {
          setActiveTab(id as SantriTabId);
          setSelectedIds([]);
        }}
        items={[
          {
            id: 'aktif',
            label: 'Santri Aktif',
            badge: santriAktif.length,
            icon: <Users className="h-4 w-4" />,
          },
          {
            id: 'mutasi',
            label: 'Santri Mutasi',
            badge: santriMutasi.length,
            icon: <UserX className="h-4 w-4" />,
          },
          {
            id: 'lulusan',
            label: 'Lulusan',
            badge: santriLulusan.length,
            icon: <GraduationCap className="h-4 w-4" />,
          },
          {
            id: 'residu',
            label: 'Residu',
            badge: santriResidu.length,
            icon: <AlertTriangle className="h-4 w-4 text-warning" />,
          },
          {
            id: 'verifikasi',
            label: 'Verifikasi Data',
            badge: pendingVerifikasiCount,
            icon: <UserCheck className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: SANTRI AKTIF */}
      {activeTab === 'aktif' && (
        <div className="space-y-4">
          <FilterBar
            actions={
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => generateTemplate(SANTRI_EXCEL_TEMPLATE)}
                >
                  Template Excel
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Upload className="h-4 w-4" />}
                  onClick={() => setImportOpen(true)}
                >
                  Impor Excel
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                  onClick={() => {
                    exportToExcel({
                      fileName: 'Data_Santri_Aktif_MyWHI.xlsx',
                      sheetName: 'Santri Aktif',
                      columns: [
                        { key: 'nis', header: 'NIS', width: 12 },
                        { key: 'nama', header: 'Nama Santri', width: 28 },
                        { key: 'gender', header: 'L/P', width: 6 },
                        {
                          key: 'kelas',
                          header: 'Kelas Diniyah',
                          width: 22,
                          formatter: (s) => kelasMap.get(s.kelas_id ?? '') ?? '-',
                        },
                        { key: 'nik', header: 'NIK', width: 20 },
                        { key: 'no_kk', header: 'No KK', width: 20 },
                        { key: 'no_wa_wali', header: 'No WA Wali', width: 16 },
                        {
                          key: 'valid',
                          header: 'Status Data',
                          width: 12,
                          formatter: (s) => (s.is_valid ? 'VALID' : 'RESIDU'),
                        },
                      ],
                      rows: filteredAktif,
                    });
                    showToast({ type: 'success', title: 'Ekspor Excel Selesai' });
                  }}
                >
                  Ekspor Excel
                </Button>
              </>
            }
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari Nama, NIS, atau NIK..."
              className="w-full sm:w-64"
            />
            <div className="w-36">
              <Select
                value={filterGender}
                onChange={(e) => setFilterGender(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua L/P' },
                  { value: 'L', label: 'Putra (L)' },
                  { value: 'P', label: 'Putri (P)' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-48">
              <Select
                value={filterKelasId}
                onChange={(e) => setFilterKelasId(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Kelas' },
                  ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-40">
              <Select
                value={filterValidasi}
                onChange={(e) => setFilterValidasi(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Status' },
                  { value: 'VALID', label: 'Valid (100%)' },
                  { value: 'RESIDU', label: 'Residu' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
          </FilterBar>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary/35 bg-hover/70 px-4 py-3">
              <span className="text-xs font-extrabold text-tertiary">
                {selectedIds.length} santri dipilih untuk aksi massal
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                >
                  Batal Pilih
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setMassActionOpen(true)}
                >
                  Aksi Massal (Pindah / Mutasi / Luluskan)
                </Button>
              </div>
            </div>
          )}

          <DataTable
            data={filteredAktif}
            loading={loading}
            selectable
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            columns={[
              {
                key: 'nis',
                header: 'NIS',
                sortable: true,
                render: (s) => (
                  <span className="font-mono font-bold text-primary">
                    {s.nis}
                  </span>
                ),
              },
              {
                key: 'nama',
                header: 'Nama Lengkap',
                sortable: true,
                render: (s) => (
                  <div>
                    <p className="font-bold text-ink">{s.nama}</p>
                    <p className="text-[11px] text-muted">
                      Wali: {s.nama_wali || '-'} • {s.no_wa_wali || '-'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'unit_gender',
                header: 'Unit',
                render: (s) => <GenderBadge kategori={s.unit_gender} />,
              },
              {
                key: 'kelas_id',
                header: 'Kelas & Asrama',
                render: (s) => (
                  <div className="text-xs">
                    <p className="font-semibold text-ink">
                      {kelasMap.get(s.kelas_id ?? '') ?? 'Belum berkelas'}
                    </p>
                    <p className="text-muted">
                      {asramaMap.get(s.asrama_id ?? '') ?? '-'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'is_valid',
                header: 'Validasi',
                sortable: true,
                sortValue: (s) => (s.is_valid ? 1 : 0),
                render: (s) => (
                  <StatusBadge status={s.is_valid ? 'VALID' : 'RESIDU'} />
                ),
              },
            ]}
            rowActions={(s) => (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => setDetailTarget(s)}
                >
                  Detail
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<QrCode className="h-3.5 w-3.5" />}
                  onClick={() => setEidTarget(s)}
                >
                  E-ID
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => openEditSantri(s)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setDeleteTarget(s)}
                >
                  Hapus
                </Button>
              </>
            )}
          />
        </div>
      )}

      {/* TAB 2: SANTRI MUTASI */}
      {activeTab === 'mutasi' && (
        <DataTable
          data={santriMutasi}
          emptyTitle="Belum ada santri mutasi"
          emptyDescription="Santri yang dimutasikan melalui aksi massal akan tercatat di sini."
          columns={[
            {
              key: 'nis',
              header: 'NIS',
              render: (s) => <span className="font-mono font-bold">{s.nis}</span>,
            },
            {
              key: 'nama',
              header: 'Nama Santri',
              render: (s) => <span className="font-bold">{s.nama}</span>,
            },
            {
              key: 'unit_gender',
              header: 'Unit',
              render: (s) => <GenderBadge kategori={s.unit_gender} />,
            },
            {
              key: 'tanggal_mutasi_lulus',
              header: 'Tanggal Mutasi',
              render: (s) => (
                <span>
                  {s.tanggal_mutasi_lulus
                    ? formatTanggalID(s.tanggal_mutasi_lulus)
                    : '-'}
                </span>
              ),
            },
            {
              key: 'alasan_mutasi',
              header: 'Alasan Mutasi',
              render: (s) => <span className="text-xs">{s.alasan_mutasi || '-'}</span>,
            },
          ]}
          rowActions={(s) => (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDetailTarget(s)}
              >
                Detail
              </Button>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => setReactivateTarget(s)}
              >
                Aktifkan Kembali
              </Button>
            </>
          )}
        />
      )}

      {/* TAB 3: LULUSAN */}
      {activeTab === 'lulusan' && (
        <div className="space-y-4">
          <FilterBar>
            <div className="w-52">
              <Select
                value={filterTahunLulus}
                onChange={(e) => setFilterTahunLulus(e.target.value)}
                options={tahunLulusOptions.map((y) => ({
                  value: y,
                  label: y === 'ALL' ? 'Semua Tahun Kelulusan' : `Angkatan ${y}`,
                }))}
                className="!min-h-[40px]"
              />
            </div>
          </FilterBar>

          <DataTable
            data={filteredLulusan}
            emptyTitle="Belum ada data santri lulusan"
            emptyDescription="Santri yang diluluskan melalui aksi massal akan tampil di sini."
            columns={[
              {
                key: 'nis',
                header: 'NIS',
                render: (s) => <span className="font-mono font-bold">{s.nis}</span>,
              },
              {
                key: 'nama',
                header: 'Nama Lulusan',
                render: (s) => <span className="font-bold">{s.nama}</span>,
              },
              {
                key: 'unit_gender',
                header: 'Unit',
                render: (s) => <GenderBadge kategori={s.unit_gender} />,
              },
              {
                key: 'tahun_lulus',
                header: 'Tahun Lulus',
                render: (s) => (
                  <StatusBadge status="LULUS" label={s.tahun_lulus || '-'} />
                ),
              },
              {
                key: 'tanggal_mutasi_lulus',
                header: 'Tanggal Lulus',
                render: (s) => (
                  <span>
                    {s.tanggal_mutasi_lulus
                      ? formatTanggalID(s.tanggal_mutasi_lulus)
                      : '-'}
                  </span>
                ),
              },
            ]}
            rowActions={(s) => (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDetailTarget(s)}
                >
                  Detail
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => setReactivateTarget(s)}
                >
                  Aktifkan Kembali
                </Button>
              </>
            )}
          />
        </div>
      )}

      {/* TAB 4: RESIDU */}
      {activeTab === 'residu' && (
        <div className="space-y-4">
          <FilterBar
            actions={
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={() => {
                  exportToExcel({
                    fileName: 'Daftar_Santri_Residu_MyWHI.xlsx',
                    sheetName: 'Residu',
                    columns: [
                      { key: 'nis', header: 'NIS', width: 12 },
                      { key: 'nama', header: 'Nama Santri', width: 28 },
                      {
                        key: 'kelas',
                        header: 'Kelas',
                        width: 20,
                        formatter: (s) => kelasMap.get(s.kelas_id ?? '') ?? '-',
                      },
                      {
                        key: 'kendala',
                        header: 'Keterangan Kolom Bermasalah',
                        width: 50,
                        formatter: (s) => s.residu_notes.join('; '),
                      },
                    ],
                    rows: filteredResidu,
                  });
                  showToast({ type: 'success', title: 'Ekspor Residu Selesai' });
                }}
              >
                Ekspor Daftar Residu
              </Button>
            }
          >
            <FilterChip
              label="Semua Residu"
              active={filterResiduType === 'ALL'}
              count={santriResidu.length}
              onClick={() => setFilterResiduType('ALL')}
            />
            <FilterChip
              label="Masalah NIK"
              active={filterResiduType === 'NIK'}
              count={residuIssueCounts.NIK}
              onClick={() => setFilterResiduType('NIK')}
            />
            <FilterChip
              label="Masalah No. KK"
              active={filterResiduType === 'KK'}
              count={residuIssueCounts.KK}
              onClick={() => setFilterResiduType('KK')}
            />
            <FilterChip
              label="Masalah NISN"
              active={filterResiduType === 'NISN'}
              count={residuIssueCounts.NISN}
              onClick={() => setFilterResiduType('NISN')}
            />
            <FilterChip
              label="Masalah No. WA"
              active={filterResiduType === 'WA'}
              count={residuIssueCounts.WA}
              onClick={() => setFilterResiduType('WA')}
            />
          </FilterBar>

          <DataTable
            data={filteredResidu}
            emptyTitle="Tidak ada santri berstatus Residu!"
            emptyDescription="Seluruh data santri aktif sudah memenuhi standar validasi 100%."
            columns={[
              {
                key: 'nis',
                header: 'NIS',
                render: (s) => <span className="font-mono font-bold">{s.nis}</span>,
              },
              {
                key: 'nama',
                header: 'Nama Santri',
                render: (s) => (
                  <div>
                    <p className="font-bold text-ink">{s.nama}</p>
                    <p className="text-[11px] text-muted">
                      {kelasMap.get(s.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'residu_notes',
                header: 'Keterangan Kolom Bermasalah',
                render: (s) => (
                  <div className="flex flex-wrap gap-1.5">
                    {s.residu_notes.map((note, idx) => (
                      <StatusBadge key={idx} status="RESIDU" label={note} />
                    ))}
                  </div>
                ),
              },
            ]}
            rowActions={(s) => (
              <Button
                size="sm"
                variant="accent"
                leftIcon={<Wrench className="h-3.5 w-3.5" />}
                onClick={() => {
                  const first = s.residu_notes.join(' ').toUpperCase();
                  const targetField = first.includes('NIK')
                    ? 'nik'
                    : first.includes('KK')
                      ? 'no_kk'
                      : first.includes('NISN')
                        ? 'nisn'
                        : first.includes('WA')
                          ? 'no_wa_wali'
                          : 'nis';
                  openEditSantri(s, targetField);
                }}
              >
                Perbaiki
              </Button>
            )}
          />
        </div>
      )}

      {/* TAB 5: VERIFIKASI DATA */}
      {activeTab === 'verifikasi' && (
        <VerifikasiDataTab
          requests={verifikasiList}
          santriMap={santriMap}
          onUpdated={loadData}
        />
      )}

      {/* Modals */}
      <SantriDetailModal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        santri={detailTarget}
        allSantri={allSantri}
        lembaga={lembaga}
        kelasNama={kelasMap.get(detailTarget?.kelas_id ?? '') ?? 'Belum berkelas'}
        asramaNama={asramaMap.get(detailTarget?.asrama_id ?? '') ?? '-'}
        onEdit={(s) => openEditSantri(s)}
        onOpenEid={(s) => setEidTarget(s)}
      />

      <SantriFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialSantri={editingSantri}
        allSantri={allSantri}
        kelasList={kelasList}
        asramaList={asramaList}
        focusField={focusField}
        onSaved={() => loadData()}
      />

      <SantriMassActionModal
        open={massActionOpen}
        onClose={() => setMassActionOpen(false)}
        selectedSantri={selectedSantriObjects}
        kelasList={kelasList}
        onFixResidu={(s) => openEditSantri(s, 'nik')}
        onCompleted={async () => {
          setSelectedIds([]);
          await loadData();
        }}
      />

      {/* Modal Kartu E-ID Tunggal */}
      <Modal
        open={Boolean(eidTarget)}
        onClose={() => setEidTarget(null)}
        title={`Kartu Identitas Digital (E-ID) — ${eidTarget?.nama ?? ''}`}
        subtitle="QR Code berisi NIS 8 digit untuk scan cepat di Kasir, Tabungan, & Pos Keamanan"
        size="md"
        footer={
          <Button size="sm" onClick={() => setEidTarget(null)}>
            Tutup
          </Button>
        }
      >
        {lembaga && eidTarget && (
          <KartuEIDPreview
            lembaga={lembaga}
            santri={eidTarget}
            kelasNama={kelasMap.get(eidTarget.kelas_id ?? '') ?? '-'}
            asramaNama={asramaMap.get(eidTarget.asrama_id ?? '') ?? '-'}
          />
        )}
      </Modal>

      {/* Modal Naik Kelas Massal */}
      <Modal
        open={naikKelasOpen}
        onClose={() => setNaikKelasOpen(false)}
        title="Naik Kelas Massal (Pergantian Tahun Ajaran)"
        subtitle="Pindahkan seluruh santri aktif dari kelas asal ke kelas tujuan (santri Residu tetap diizinkan)"
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setNaikKelasOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              disabled={!sourceKelasId || !destKelasId || sourceSantriForNaik.length === 0}
              onClick={() => void handleNaikKelasConfirm()}
            >
              Pindahkan {sourceSantriForNaik.length} Santri
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="1. Kelas Asal"
            placeholder="-- Pilih Kelas Asal --"
            value={sourceKelasId}
            onChange={(e) => {
              setSourceKelasId(e.target.value);
              setDestKelasId('');
            }}
            options={kelasList.map((k) => ({
              value: k.id,
              label: `${k.nama_kelas} (${
                santriAktif.filter((s) => s.kelas_id === k.id).length
              } santri)`,
            }))}
          />
          <Select
            label="2. Kelas Tujuan"
            placeholder="-- Pilih Kelas Tujuan --"
            disabled={!sourceKelasId}
            value={destKelasId}
            onChange={(e) => setDestKelasId(e.target.value)}
            options={compatibleDestKelas.map((k) => ({
              value: k.id,
              label: `${k.nama_kelas} (${k.kategori_gender})`,
            }))}
          />
          {sourceKelasId && (
            <Card className="bg-canvas p-3 text-xs space-y-1">
              <p className="font-bold text-ink">
                Pratinjau: {sourceSantriForNaik.length} santri akan dipindahkan.
              </p>
              <p className="text-muted">
                Termasuk{' '}
                {sourceSantriForNaik.filter((s) => !s.is_valid).length} santri
                berstatus Residu (diizinkan pindah/naik kelas).
              </p>
            </Card>
          )}
        </div>
      </Modal>

      {/* Modal Cetak E-ID Massal per Kelas */}
      <Modal
        open={eidMassalOpen}
        onClose={() => setEidMassalOpen(false)}
        title="Cetak Kartu E-ID Massal per Kelas"
        subtitle="Menghasilkan PDF A4 berisi 8 kartu E-ID per halaman dengan garis potong"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setEidMassalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              disabled={!eidMassalKelasId}
              onClick={() => void handlePrintEidMassal()}
            >
              Unduh PDF E-ID Massal
            </Button>
          </>
        }
      >
        <Select
          label="Pilih Kelas"
          value={eidMassalKelasId}
          onChange={(e) => setEidMassalKelasId(e.target.value)}
          options={kelasList.map((k) => ({
            value: k.id,
            label: `${k.nama_kelas} (${
              santriAktif.filter((s) => s.kelas_id === k.id).length
            } santri)`,
          }))}
        />
      </Modal>

      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Data Santri Massal (.xlsx)"
        templateConfig={SANTRI_EXCEL_TEMPLATE}
        importSchema={SANTRI_IMPORT_SCHEMA}
        onConfirmImport={(rows) => handleImportSantri(rows as Array<Partial<Santri>>)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteSantri()}
        title="Hapus Data Santri Permanen"
        description={`Yakin ingin menghapus santri ${deleteTarget?.nama} (NIS ${deleteTarget?.nis})? Santri yang sudah memiliki riwayat transaksi atau izin tidak dapat dihapus permanen.`}
      />

      <ReasonModal
        open={Boolean(reactivateTarget)}
        onClose={() => setReactivateTarget(null)}
        onConfirm={(alasan) => void handleReactivate(alasan)}
        variant="primary"
        title={`Aktifkan Kembali — ${reactivateTarget?.nama ?? ''}`}
        description="Santri akan dikembalikan ke daftar Santri Aktif dan keputusan ini tercatat dalam log audit."
        label="Alasan Pengaktifan Kembali"
        confirmLabel="Ya, Aktifkan Kembali"
      />
    </div>
  );
};
