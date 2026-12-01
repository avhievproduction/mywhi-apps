import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileDown,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  Button,
  ConfirmModal,
  DataTable,
  EmptyState,
  FilterBar,
  GenderBadge,
  ImportExcelModal,
  Input,
  Modal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import {
  isGenderCompatibleWithKelas,
  masterService,
} from '@/services/master.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Guru,
  KategoriGenderKelas,
  Kelas,
  LembagaSettings,
  Pengurus,
  Santri,
  SarprasRuangan,
  WaliKelasTipe,
} from '@/types';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import { formatTanggalID } from '@/utils/formatters';
import {
  generateDaftarAbsensiPDF,
  generateLaporanTablePDF,
} from '@/utils/pdf.generator';

const KELAS_TEMPLATE: ExcelTemplateConfig = {
  fileName: 'Template_Impor_Kelas_MyWHI.xlsx',
  sheetName: 'Kelas',
  columns: [
    { key: 'nama_kelas', header: 'Nama Kelas', kind: 'upper_name', required: true, example: '3 TSANAWIYAH (PA)', description: 'Nama kelas (otomatis KAPITAL)' },
    { key: 'kategori_gender', header: 'Kategori Gender', kind: 'enum', required: true, enumValues: ['PUTRA_SAJA', 'PUTRI_SAJA', 'PUTRA_PUTRI'], example: 'PUTRA_SAJA', description: 'PUTRA_SAJA, PUTRI_SAJA, atau PUTRA_PUTRI' },
  ],
};

const KELAS_SCHEMA: ExcelImportSchema = {
  columns: KELAS_TEMPLATE.columns,
  uniqueKeys: ['nama_kelas'],
};

export const DataKelasPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [pengurusList, setPengurusList] = useState<Pengurus[]>([]);
  const [ruangKelasList, setRuangKelasList] = useState<SarprasRuangan[]>([]);
  const [santriAktif, setSantriAktif] = useState<Santri[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterGender, setFilterGender] = useState('ALL');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaKelas, setNamaKelas] = useState('');
  const [kategoriGender, setKategoriGender] =
    useState<KategoriGenderKelas>('PUTRA_PUTRI');
  const [waliValue, setWaliValue] = useState(''); // e.g. "GURU:gru-01" or "PENGURUS:pgr-02"
  const [ruangId, setRuangId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Rincian Kelas Modal
  const [detailKelas, setDetailKelas] = useState<Kelas | null>(null);
  const [detailSelectedIds, setDetailSelectedIds] = useState<string[]>([]);
  const [addSantriModalOpen, setAddSantriModalOpen] = useState(false);
  const [addSantriSearch, setAddSantriSearch] = useState('');
  const [pickedSantriIds, setPickedSantriIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  // Import & Delete
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Kelas | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, kls, gru, pgr, rng, snt] = await Promise.all([
      settingsService.getLembagaSettings(),
      masterService.normalizeKelasOrder(),
      repo.list('guru', {
        where: [{ field: 'aktif', op: '==', value: true }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
      repo.list('pengurus', {
        where: [{ field: 'aktif', op: '==', value: true }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
      repo.list('sarpras_ruangan', {
        where: [{ field: 'jenis', op: '==', value: 'KELAS' }],
        orderBy: { field: 'kode_ruang', direction: 'asc' },
      }),
      repo.list('santri', {
        where: [{ field: 'status_santri', op: '==', value: 'AKTIF' }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
    ]);
    setLembaga(lem);
    setKelasList(kls);
    setGuruList(gru);
    setPengurusList(pgr);
    setRuangKelasList(rng);
    setSantriAktif(snt);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const ruangMap = useMemo(
    () => new Map(ruangKelasList.map((r) => [r.id, r])),
    [ruangKelasList]
  );

  const countsByKelas = useMemo(() => {
    const map = new Map<string, { total: number; pa: number; pi: number }>();
    for (const s of santriAktif) {
      if (!s.kelas_id) continue;
      const cur = map.get(s.kelas_id) ?? { total: 0, pa: 0, pi: 0 };
      cur.total++;
      if (s.gender === 'L') cur.pa++;
      else cur.pi++;
      map.set(s.kelas_id, cur);
    }
    return map;
  }, [santriAktif]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kelasList.filter((k) => {
      if (filterGender !== 'ALL' && k.kategori_gender !== filterGender) return false;
      if (!q) return true;
      const rName = ruangMap.get(k.ruang_id ?? '')?.nama_ruang ?? '';
      return (
        k.nama_kelas.toLowerCase().includes(q) ||
        (k.wali_kelas_nama ?? '').toLowerCase().includes(q) ||
        rName.toLowerCase().includes(q)
      );
    });
  }, [kelasList, search, filterGender, ruangMap]);

  const detailSantriList = useMemo(() => {
    if (!detailKelas) return [];
    return santriAktif.filter((s) => s.kelas_id === detailKelas.id);
  }, [detailKelas, santriAktif]);

  const candidateSantriForAdd = useMemo(() => {
    if (!detailKelas) return [];
    const q = addSantriSearch.trim().toLowerCase();
    return santriAktif.filter((s) => {
      if (s.kelas_id === detailKelas.id) return false;
      if (!isGenderCompatibleWithKelas(s.gender, detailKelas.kategori_gender)) {
        return false;
      }
      if (!q) return true;
      return s.nama.toLowerCase().includes(q) || s.nis.includes(q);
    });
  }, [detailKelas, santriAktif, addSantriSearch]);

  const openAdd = () => {
    setEditingId(null);
    setNamaKelas('');
    setKategoriGender('PUTRA_PUTRI');
    setWaliValue('');
    setRuangId('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (k: Kelas) => {
    setEditingId(k.id);
    setNamaKelas(k.nama_kelas);
    setKategoriGender(k.kategori_gender);
    setWaliValue(
      k.wali_kelas_id && k.wali_kelas_tipe
        ? `${k.wali_kelas_tipe}:${k.wali_kelas_id}`
        : ''
    );
    setRuangId(k.ruang_id ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaKelas.trim()) return;
    setFormError(null);

    let waliId: string | null = null;
    let waliTipe: WaliKelasTipe | null = null;
    let waliNama: string | null = null;
    if (waliValue) {
      const [tipe, id] = waliValue.split(':') as [WaliKelasTipe, string];
      waliTipe = tipe;
      waliId = id;
      if (tipe === 'GURU') {
        waliNama = guruList.find((g) => g.id === id)?.nama ?? null;
      } else {
        waliNama = pengurusList.find((p) => p.id === id)?.nama ?? null;
      }
    }

    setSaving(true);
    try {
      const res = await masterService.saveKelas(
        {
          id: editingId ?? undefined,
          nama_kelas: namaKelas,
          kategori_gender: kategoriGender,
          wali_kelas_id: waliId,
          wali_kelas_tipe: waliTipe,
          wali_kelas_nama: waliNama,
          ruang_id: ruangId || null,
        },
        adminSession
      );
      if (!res.ok) {
        setFormError(res.error ?? 'Gagal menyimpan kelas.');
        return;
      }
      showToast({
        type: 'success',
        title: editingId ? 'Kelas Diperbarui' : 'Kelas Ditambahkan',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (kelasId: string, dir: 'up' | 'down') => {
    const updated = await masterService.moveKelasOrder(kelasId, dir, adminSession);
    setKelasList(updated);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await masterService.deleteKelas(deleteTarget.id, adminSession);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: 'Penghapusan Kelas Ditolak',
        description: res.error,
      });
    } else {
      showToast({ type: 'success', title: 'Kelas Dihapus' });
      await loadData();
    }
    setDeleteTarget(null);
  };

  const handleAssignSantri = async () => {
    if (!detailKelas || pickedSantriIds.length === 0) return;
    setAssigning(true);
    try {
      const res = await masterService.assignSantriToKelas(
        detailKelas.id,
        pickedSantriIds,
        adminSession
      );
      if (!res.ok) {
        showToast({ type: 'error', title: 'Gagal Memasukkan Santri', description: res.error });
        return;
      }
      showToast({
        type: 'success',
        title: 'Santri Ditambahkan ke Kelas',
        description: `${res.updatedCount} santri berhasil ditempatkan di ${detailKelas.nama_kelas}.`,
      });
      setAddSantriModalOpen(false);
      setPickedSantriIds([]);
      await loadData();
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveSelectedFromKelas = async () => {
    if (!detailKelas || detailSelectedIds.length === 0) return;
    const count = await masterService.removeSantriFromKelas(
      detailKelas.id,
      detailSelectedIds,
      adminSession
    );
    showToast({
      type: 'info',
      title: 'Santri Dikeluarkan dari Kelas',
      description: `${count} santri kini belum memiliki kelas.`,
    });
    setDetailSelectedIds([]);
    await loadData();
  };

  const handleImportRows = async (
    rows: Array<{ nama_kelas: string; kategori_gender: KategoriGenderKelas }>
  ) => {
    for (const r of rows) {
      await masterService.saveKelas(
        {
          nama_kelas: r.nama_kelas,
          kategori_gender: r.kategori_gender,
          wali_kelas_id: null,
          wali_kelas_tipe: null,
          wali_kelas_nama: null,
          ruang_id: null,
        },
        adminSession
      );
    }
    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: adminSession?.role ?? 'SUPER_ADMIN',
      actor_id: adminSession?.user_id ?? 'system',
      actor_nama: adminSession?.nama_tampil ?? 'SYSTEM',
      modul: 'DATA_MASTER',
      aksi: 'IMPOR_EXCEL_KELAS',
      detail: `Mengimpor ${rows.length} kelas via Excel.`,
    });
    showToast({
      type: 'success',
      title: 'Impor Kelas Selesai',
      description: `${rows.length} kelas berhasil ditambahkan.`,
    });
    await loadData();
  };

  const detailCounts = detailKelas
    ? countsByKelas.get(detailKelas.id) ?? { total: 0, pa: 0, pi: 0 }
    : { total: 0, pa: 0, pi: 0 };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Data Kelas Diniyah"
        description={`${kelasList.length} kelas terdaftar • Urutan panah di tabel ini otomatis mengatur urutan dropdown Pilih Kelas di Portal Wali.`}
        action={
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openAdd}
          >
            Tambah Kelas
          </Button>
        }
      />

      <FilterBar
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => generateTemplate(KELAS_TEMPLATE)}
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
                  fileName: 'Data_Kelas_MyWHI.xlsx',
                  sheetName: 'Kelas',
                  columns: [
                    { key: 'urutan', header: 'Urutan', width: 10 },
                    { key: 'nama_kelas', header: 'Nama Kelas', width: 24 },
                    { key: 'kategori_gender', header: 'Kategori Gender', width: 18 },
                    { key: 'wali_kelas_nama', header: 'Wali Kelas', width: 26 },
                    {
                      key: 'ruang',
                      header: 'Ruang',
                      width: 22,
                      formatter: (k) => ruangMap.get(k.ruang_id ?? '')?.nama_ruang ?? '-',
                    },
                    {
                      key: 'jumlah_santri',
                      header: 'Jumlah Santri',
                      width: 14,
                      formatter: (k) => countsByKelas.get(k.id)?.total ?? 0,
                    },
                  ],
                  rows: filtered,
                });
                showToast({ type: 'success', title: 'Ekspor Kelas Selesai' });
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
          placeholder="Cari nama kelas, wali kelas, atau ruangan..."
          className="w-full sm:w-72"
        />
        <div className="w-48">
          <Select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Kategori' },
              { value: 'PUTRA_SAJA', label: 'Putra Saja' },
              { value: 'PUTRI_SAJA', label: 'Putri Saja' },
              { value: 'PUTRA_PUTRI', label: 'Putra & Putri' },
            ]}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      <DataTable
        data={filtered}
        loading={loading}
        columns={[
          {
            key: 'urutan',
            header: 'Urutan',
            sortable: true,
            render: (k) => {
              const isFirst = k.urutan <= 1;
              const isLast = k.urutan >= kelasList.length;
              return (
                <div className="inline-flex items-center gap-1">
                  <span className="w-6 text-center font-mono font-extrabold text-tertiary">
                    {k.urutan}
                  </span>
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => void handleMove(k.id, 'up')}
                    aria-label={`Naikkan urutan ${k.nama_kelas}`}
                    className="rounded border border-line bg-card p-1 text-muted hover:bg-hover hover:text-primary disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => void handleMove(k.id, 'down')}
                    aria-label={`Turunkan urutan ${k.nama_kelas}`}
                    className="rounded border border-line bg-card p-1 text-muted hover:bg-hover hover:text-primary disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            },
          },
          {
            key: 'nama_kelas',
            header: 'Nama Kelas',
            sortable: true,
            render: (k) => (
              <span className="font-extrabold text-tertiary">
                {k.nama_kelas}
              </span>
            ),
          },
          {
            key: 'kategori_gender',
            header: 'Kategori',
            render: (k) => <GenderBadge kategori={k.kategori_gender} />,
          },
          {
            key: 'wali_kelas_nama',
            header: 'Wali Kelas',
            render: (k) => (
              <div>
                <p className="font-semibold text-ink">
                  {k.wali_kelas_nama || '-'}
                </p>
                {k.wali_kelas_tipe && (
                  <p className="text-[11px] text-muted">{k.wali_kelas_tipe}</p>
                )}
              </div>
            ),
          },
          {
            key: 'ruang_id',
            header: 'Ruang',
            render: (k) => {
              const r = ruangMap.get(k.ruang_id ?? '');
              return r ? (
                <span className="text-xs font-medium">
                  {r.kode_ruang} — {r.nama_ruang}
                </span>
              ) : (
                <span className="text-xs text-muted">-</span>
              );
            },
          },
          {
            key: 'jumlah',
            header: 'Jumlah Santri',
            sortable: true,
            sortValue: (k) => countsByKelas.get(k.id)?.total ?? 0,
            render: (k) => {
              const c = countsByKelas.get(k.id) ?? { total: 0, pa: 0, pi: 0 };
              return (
                <div>
                  <p className="font-bold text-primary">{c.total} Santri</p>
                  <p className="text-[11px] text-muted">
                    PA: {c.pa} | PI: {c.pi}
                  </p>
                </div>
              );
            },
          },
        ]}
        rowActions={(k) => (
          <>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => {
                setDetailSelectedIds([]);
                setDetailKelas(k);
              }}
            >
              Rincian
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={() => openEdit(k)}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="danger"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteTarget(k)}
            >
              Hapus
            </Button>
          </>
        )}
      />

      {/* Modal Tambah / Edit Kelas */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={!namaKelas.trim()}
              onClick={handleSave}
            >
              Simpan Kelas
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-base border border-critical/30 bg-critical-bg p-3 text-xs font-semibold text-critical-text">
              {formError}
            </div>
          )}

          <Input
            label="Nama Kelas (Otomatis KAPITAL)"
            requiredMark
            autoUppercase
            placeholder="Contoh: 1 ALIYAH"
            value={namaKelas}
            onChange={(e) => setNamaKelas(e.target.value)}
          />

          <Select
            label="Kategori Gender Kelas"
            requiredMark
            value={kategoriGender}
            onChange={(e) =>
              setKategoriGender(e.target.value as KategoriGenderKelas)
            }
            options={[
              { value: 'PUTRA_SAJA', label: 'PUTRA SAJA' },
              { value: 'PUTRI_SAJA', label: 'PUTRI SAJA' },
              { value: 'PUTRA_PUTRI', label: 'PUTRA & PUTRI (Campuran)' },
            ]}
          />

          <div className="w-full">
            <label className="mb-1.5 block text-sm font-semibold text-ink">
              Wali Kelas (Guru atau Pengurus)
            </label>
            <select
              value={waliValue}
              onChange={(e) => setWaliValue(e.target.value)}
              className="min-h-[44px] w-full rounded-base border-[1.5px] border-line bg-card px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:shadow-focus"
            >
              <option value="">-- Pilih Wali Kelas --</option>
              <optgroup label="Daftar Guru">
                {guruList.map((g) => (
                  <option key={g.id} value={`GURU:${g.id}`}>
                    [GURU] {g.nama}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Daftar Pengurus">
                {pengurusList.map((p) => (
                  <option key={p.id} value={`PENGURUS:${p.id}`}>
                    [PENGURUS] {p.nama} ({p.jabatan})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <Select
            label="Ruang Kelas (dari Sarpras jenis KELAS)"
            placeholder="-- Pilih Ruangan --"
            value={ruangId}
            onChange={(e) => setRuangId(e.target.value)}
            options={ruangKelasList.map((r) => ({
              value: r.id,
              label: `${r.kode_ruang} — ${r.nama_ruang} (${r.unit_gender})`,
            }))}
          />
        </form>
      </Modal>

      {/* Modal Rincian Kelas */}
      <Modal
        open={Boolean(detailKelas)}
        onClose={() => setDetailKelas(null)}
        title={`Rincian Kelas: ${detailKelas?.nama_kelas ?? ''}`}
        subtitle={`Wali Kelas: ${detailKelas?.wali_kelas_nama ?? '-'} • Ruang: ${
          ruangMap.get(detailKelas?.ruang_id ?? '')?.nama_ruang ?? '-'
        }`}
        size="xl"
        footer={
          <Button size="sm" onClick={() => setDetailKelas(null)}>
            Tutup Rincian
          </Button>
        }
      >
        {detailKelas && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <GenderBadge kategori={detailKelas.kategori_gender} />
                <StatusBadge
                  status="AKTIF"
                  label={`${detailCounts.total} Santri (PA: ${detailCounts.pa} | PI: ${detailCounts.pi})`}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<UserPlus className="h-4 w-4" />}
                  onClick={() => {
                    setPickedSantriIds([]);
                    setAddSantriSearch('');
                    setAddSantriModalOpen(true);
                  }}
                >
                  Tambah Santri ke Kelas
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                  onClick={() =>
                    exportToExcel({
                      fileName: `Santri_Kelas_${detailKelas.nama_kelas.replace(/\s+/g, '_')}.xlsx`,
                      sheetName: 'Santri Kelas',
                      columns: [
                        { key: 'nis', header: 'NIS', width: 12 },
                        { key: 'nik', header: 'NIK', width: 20 },
                        { key: 'nama', header: 'Nama Santri', width: 28 },
                        { key: 'gender', header: 'L/P', width: 8 },
                        { key: 'desa_kelurahan', header: 'Desa/Kelurahan', width: 20 },
                      ],
                      rows: detailSantriList,
                    })
                  }
                >
                  Download Excel
                </Button>
                {lembaga && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<FileDown className="h-4 w-4" />}
                      onClick={() =>
                        void generateLaporanTablePDF({
                          lembaga,
                          title: `Daftar Santri Kelas ${detailKelas.nama_kelas}`,
                          subtitle: `Wali Kelas: ${detailKelas.wali_kelas_nama ?? '-'} • Total: ${detailSantriList.length} Santri`,
                          headers: ['No', 'NIS', 'NIK', 'Nama Santri', 'L/P', 'Desa'],
                          rows: detailSantriList.map((s, i) => [
                            i + 1,
                            s.nis,
                            s.nik,
                            s.nama,
                            s.gender,
                            s.desa_kelurahan,
                          ]),
                          fileName: `Daftar_Santri_${detailKelas.nama_kelas.replace(/\s+/g, '_')}.pdf`,
                        })
                      }
                    >
                      Cetak / PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<ClipboardList className="h-4 w-4" />}
                      onClick={() =>
                        void generateDaftarAbsensiPDF({
                          lembaga,
                          judul: `Daftar Hadir & Tanda Tangan — ${detailKelas.nama_kelas}`,
                          kelasNama: detailKelas.nama_kelas,
                          santriList: detailSantriList.map((s) => ({
                            nis: s.nis,
                            nama: s.nama,
                          })),
                        })
                      }
                    >
                      Cetak Daftar Hadir/TTD
                    </Button>
                  </>
                )}
              </div>
            </div>

            {detailSelectedIds.length > 0 && (
              <div className="flex items-center justify-between rounded-base border border-warning/30 bg-warning-bg px-4 py-2.5 text-xs">
                <span className="font-bold text-warning-text">
                  {detailSelectedIds.length} santri dipilih
                </span>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<UserMinus className="h-3.5 w-3.5" />}
                  onClick={() => void handleRemoveSelectedFromKelas()}
                >
                  Keluarkan dari Kelas
                </Button>
              </div>
            )}

            <DataTable
              data={detailSantriList}
              selectable
              selectedIds={detailSelectedIds}
              onSelectionChange={setDetailSelectedIds}
              emptyTitle="Belum ada santri di kelas ini"
              emptyDescription="Klik '+ Tambah Santri ke Kelas' untuk menempatkan santri."
              columns={[
                {
                  key: 'nis',
                  header: 'NIS',
                  sortable: true,
                  render: (s) => <span className="font-mono font-bold">{s.nis}</span>,
                },
                {
                  key: 'nik',
                  header: 'NIK',
                  render: (s) => <span className="font-mono text-xs">{s.nik}</span>,
                },
                {
                  key: 'nama',
                  header: 'Nama Santri',
                  sortable: true,
                  render: (s) => <span className="font-bold">{s.nama}</span>,
                },
                {
                  key: 'ttl',
                  header: 'Tempat/Tgl Lahir',
                  render: (s) => (
                    <span className="text-xs">
                      {s.tempat_lahir}, {formatTanggalID(s.tanggal_lahir)}
                    </span>
                  ),
                },
                {
                  key: 'gender',
                  header: 'L/P',
                  align: 'center',
                  render: (s) => <span className="font-bold">{s.gender}</span>,
                },
                {
                  key: 'desa_kelurahan',
                  header: 'Alamat / Desa',
                  render: (s) => <span className="text-xs">{s.desa_kelurahan}</span>,
                },
              ]}
            />
          </div>
        )}
      </Modal>

      {/* Sub-modal Tambah Santri ke Kelas */}
      <Modal
        open={addSantriModalOpen}
        onClose={() => setAddSantriModalOpen(false)}
        title={`Masukkan Santri ke ${detailKelas?.nama_kelas ?? ''}`}
        subtitle="Hanya santri yang gendernya sesuai kategori kelas yang ditampilkan"
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAddSantriModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              size="sm"
              loading={assigning}
              disabled={pickedSantriIds.length === 0}
              onClick={() => void handleAssignSantri()}
            >
              Tempatkan {pickedSantriIds.length} Santri
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <SearchInput
            value={addSantriSearch}
            onChange={setAddSantriSearch}
            placeholder="Cari nama atau NIS santri..."
          />

          {candidateSantriForAdd.length === 0 ? (
            <EmptyState
              title="Tidak ada santri kandidat"
              description="Semua santri yang kompatibel sudah berada di kelas ini."
            />
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-hover rounded-card border border-line">
              {candidateSantriForAdd.map((s) => {
                const checked = pickedSantriIds.includes(s.id);
                const prevKelas = kelasList.find((k) => k.id === s.kelas_id);
                return (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 hover:bg-hover/60"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPickedSantriIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== s.id)
                              : [...prev, s.id]
                          )
                        }
                        className="h-4 w-4 accent-primary rounded"
                      />
                      <div>
                        <p className="text-sm font-bold text-ink">{s.nama}</p>
                        <p className="text-xs text-muted">
                          NIS {s.nis} • Kelas saat ini:{' '}
                          {prevKelas ? prevKelas.nama_kelas : 'Belum berkelas'}
                        </p>
                      </div>
                    </div>
                    <GenderBadge kategori={s.unit_gender} />
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Data Kelas dari Excel"
        templateConfig={KELAS_TEMPLATE}
        importSchema={KELAS_SCHEMA}
        onConfirmImport={(rows) =>
          handleImportRows(
            rows as Array<{
              nama_kelas: string;
              kategori_gender: KategoriGenderKelas;
            }>
          )
        }
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Hapus Data Kelas"
        description={`Yakin ingin menghapus kelas ${deleteTarget?.nama_kelas}? Kelas yang masih berisi santri aktif akan ditolak.`}
      />
    </div>
  );
};
