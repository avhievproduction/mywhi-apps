import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  ConfirmModal,
  DataTable,
  EmptyState,
  FilterBar,
  ImportExcelModal,
  Input,
  Modal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
} from '@/components/shared';
import { validateWaField } from '@/config/validation.rules';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { masterService } from '@/services/master.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Gender, Guru, Kelas, Pembelajaran, Pengurus } from '@/types';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import { getHariLabel } from '@/utils/formatters';

const GURU_TEMPLATE: ExcelTemplateConfig = {
  fileName: 'Template_Impor_Guru_MyWHI.xlsx',
  sheetName: 'Guru',
  columns: [
    { key: 'nama', header: 'Nama Guru', kind: 'upper_name', required: true, example: 'UST. ABDUL QODIR', description: 'Otomatis dikonversi ke HURUF KAPITAL' },
    { key: 'gender', header: 'Gender', kind: 'enum', required: true, enumValues: ['L', 'P'], example: 'L', description: 'L atau P' },
    { key: 'no_wa', header: 'No WA', kind: 'wa', required: true, example: '081357900099', description: 'Minimal 10 digit angka' },
    { key: 'bidang_keahlian', header: 'Bidang Keahlian', kind: 'string', required: false, example: 'Nahwu & Shorof' },
  ],
};

const GURU_SCHEMA: ExcelImportSchema = {
  columns: GURU_TEMPLATE.columns,
};

export const DataGuruPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [pengurusList, setPengurusList] = useState<Pengurus[]>([]);
  const [pbmList, setPbmList] = useState<Pembelajaran[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [gender, setGender] = useState<Gender>('L');
  const [noWa, setNoWa] = useState('');
  const [bidang, setBidang] = useState('');
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);

  // Pull from Pengurus Modal
  const [pullOpen, setPullOpen] = useState(false);
  const [selectedPengurusIds, setSelectedPengurusIds] = useState<string[]>([]);
  const [pulling, setPulling] = useState(false);

  // Mapel Detail Modal (read-only)
  const [mapelTargetGuru, setMapelTargetGuru] = useState<Guru | null>(null);

  // Import & Delete
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Guru | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<{
    guru: Guru;
    reason: string;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [gru, pgr, pbm, kls] = await Promise.all([
      repo.list('guru', { orderBy: { field: 'nama', direction: 'asc' } }),
      repo.list('pengurus', { orderBy: { field: 'nama', direction: 'asc' } }),
      repo.list('pembelajaran'),
      repo.list('kelas'),
    ]);
    setGuruList(gru);
    setPengurusList(pgr);
    setPbmList(pbm);
    setKelasList(kls);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );

  const pbmByGuru = useMemo(() => {
    const map = new Map<string, Pembelajaran[]>();
    for (const p of pbmList) {
      const list = map.get(p.guru_id) ?? [];
      list.push(p);
      map.set(p.guru_id, list);
    }
    return map;
  }, [pbmList]);

  const availablePengurus = useMemo(() => {
    const usedIds = new Set(guruList.map((g) => g.pengurus_id).filter(Boolean));
    return pengurusList.filter((p) => p.aktif && !usedIds.has(p.id));
  }, [pengurusList, guruList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guruList.filter((g) => {
      if (!q) return true;
      return (
        g.nama.toLowerCase().includes(q) ||
        g.bidang_keahlian.toLowerCase().includes(q) ||
        g.no_wa.includes(q)
      );
    });
  }, [guruList, search]);

  const waCheck = validateWaField(noWa);

  const openAdd = () => {
    setEditingId(null);
    setNama('');
    setGender('L');
    setNoWa('');
    setBidang('');
    setAktif(true);
    setModalOpen(true);
  };

  const openEdit = (g: Guru) => {
    setEditingId(g.id);
    setNama(g.nama);
    setGender(g.gender);
    setNoWa(g.no_wa);
    setBidang(g.bidang_keahlian);
    setAktif(g.aktif);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim() || !waCheck.valid) return;
    setSaving(true);
    try {
      const existing = editingId
        ? guruList.find((x) => x.id === editingId)
        : undefined;
      await masterService.saveGuru(
        {
          id: editingId ?? undefined,
          nama,
          gender,
          no_wa: noWa,
          bidang_keahlian: bidang,
          pengurus_id: existing?.pengurus_id ?? null,
          aktif,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingId ? 'Data Guru Diperbarui' : 'Guru Ditambahkan',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handlePullConfirm = async () => {
    if (selectedPengurusIds.length === 0) return;
    setPulling(true);
    try {
      const created = await masterService.pullGuruFromPengurus(
        selectedPengurusIds,
        adminSession
      );
      showToast({
        type: 'success',
        title: 'Berhasil Tarik dari Pengurus',
        description: `${created.length} pengurus ditambahkan sebagai guru.`,
      });
      setPullOpen(false);
      setSelectedPengurusIds([]);
      await loadData();
    } finally {
      setPulling(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await masterService.deleteGuru(deleteTarget.id, adminSession);
    if (!res.ok) {
      if (res.suggestDeactivate) {
        setDeactivateTarget({
          guru: deleteTarget,
          reason: res.error ?? 'Guru masih terkait pembelajaran/kelas.',
        });
      } else {
        showToast({ type: 'error', title: 'Gagal Menghapus', description: res.error });
      }
    } else {
      showToast({ type: 'success', title: 'Data Guru Dihapus' });
      await loadData();
    }
    setDeleteTarget(null);
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    await masterService.saveGuru(
      { ...deactivateTarget.guru, aktif: false },
      adminSession
    );
    showToast({
      type: 'info',
      title: 'Guru Dinonaktifkan',
      description: `${deactivateTarget.guru.nama} ditandai non-aktif.`,
    });
    setDeactivateTarget(null);
    await loadData();
  };

  const handleImportRows = async (
    rows: Array<{
      nama: string;
      gender: Gender;
      no_wa: string;
      bidang_keahlian: string;
    }>
  ) => {
    for (const r of rows) {
      await masterService.saveGuru(
        {
          nama: r.nama,
          gender: r.gender,
          no_wa: r.no_wa,
          bidang_keahlian: r.bidang_keahlian || 'Diniyah Umum',
          pengurus_id: null,
          aktif: true,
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
      aksi: 'IMPOR_EXCEL_GURU',
      detail: `Mengimpor ${rows.length} guru via Excel.`,
    });
    showToast({
      type: 'success',
      title: 'Impor Guru Selesai',
      description: `${rows.length} guru berhasil ditambahkan.`,
    });
    await loadData();
  };

  const targetMapelList = mapelTargetGuru
    ? pbmByGuru.get(mapelTargetGuru.id) ?? []
    : [];

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Data Guru & Pengampu Kitab"
        description={`${guruList.filter((g) => g.aktif).length} guru aktif • ${pbmList.length} total jadwal mapel diampu.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="accent"
              leftIcon={<UserPlus className="h-4 w-4" />}
              onClick={() => {
                setSelectedPengurusIds([]);
                setPullOpen(true);
              }}
            >
              Ambil dari Pengurus
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openAdd}
            >
              Tambah Guru
            </Button>
          </div>
        }
      />

      <FilterBar
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => generateTemplate(GURU_TEMPLATE)}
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
                  fileName: 'Data_Guru_MyWHI.xlsx',
                  sheetName: 'Guru',
                  columns: [
                    { key: 'nama', header: 'Nama Guru', width: 28 },
                    { key: 'gender', header: 'L/P', width: 8 },
                    { key: 'no_wa', header: 'No WA', width: 16 },
                    { key: 'bidang_keahlian', header: 'Bidang Keahlian', width: 26 },
                    {
                      key: 'mapel_count',
                      header: 'Jumlah Mapel',
                      width: 14,
                      formatter: (g) => (pbmByGuru.get(g.id) ?? []).length,
                    },
                  ],
                  rows: filtered,
                });
                showToast({ type: 'success', title: 'Ekspor Guru Selesai' });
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
          placeholder="Cari nama guru, bidang keahlian, atau WA..."
          className="w-full sm:w-72"
        />
      </FilterBar>

      <DataTable
        data={filtered}
        loading={loading}
        columns={[
          {
            key: 'nama',
            header: 'Nama Guru',
            sortable: true,
            render: (g) => (
              <div className="space-y-0.5">
                <p className="font-bold text-ink">{g.nama}</p>
                <div className="flex flex-wrap gap-1">
                  {g.pengurus_id && (
                    <StatusBadge status="DIPROSES" label="Dari Pengurus" />
                  )}
                  {!g.aktif && <StatusBadge status="NON_AKTIF" />}
                </div>
              </div>
            ),
          },
          {
            key: 'gender',
            header: 'L/P',
            align: 'center',
            render: (g) => <span className="font-bold">{g.gender}</span>,
          },
          {
            key: 'no_wa',
            header: 'No. WA',
            render: (g) => <span className="font-mono text-xs">{g.no_wa}</span>,
          },
          {
            key: 'bidang_keahlian',
            header: 'Bidang Keahlian',
            render: (g) => <span>{g.bidang_keahlian || '-'}</span>,
          },
          {
            key: 'mapel',
            header: 'Jumlah Mapel',
            align: 'center',
            sortable: true,
            sortValue: (g) => (pbmByGuru.get(g.id) ?? []).length,
            render: (g) => {
              const count = (pbmByGuru.get(g.id) ?? []).length;
              return (
                <button
                  type="button"
                  onClick={() => setMapelTargetGuru(g)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-hover px-3 py-1 text-xs font-bold text-primary hover:bg-primary hover:text-white transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>{count} Mapel</span>
                </button>
              );
            },
          },
        ]}
        rowActions={(g) => (
          <>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={() => openEdit(g)}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="danger"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteTarget(g)}
            >
              Hapus
            </Button>
          </>
        )}
      />

      {/* Modal Tambah / Edit Guru */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Guru' : 'Tambah Guru Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={!nama.trim() || !waCheck.valid}
              onClick={handleSave}
            >
              Simpan Guru
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Nama Lengkap Guru (Otomatis KAPITAL)"
            requiredMark
            autoUppercase
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Jenis Kelamin"
              requiredMark
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              options={[
                { value: 'L', label: 'Laki-laki (L)' },
                { value: 'P', label: 'Perempuan (P)' },
              ]}
            />
            <Input
              label="No. WhatsApp Aktif"
              requiredMark
              value={noWa}
              onChange={(e) => setNoWa(e.target.value)}
              validationState={
                noWa.length === 0
                  ? 'neutral'
                  : waCheck.valid
                    ? 'valid'
                    : 'invalid'
              }
              validationMessage={
                noWa.length === 0 ? undefined : waCheck.message
              }
            />
          </div>
          <Input
            label="Bidang Keahlian / Spesialisasi Kitab"
            value={bidang}
            onChange={(e) => setBidang(e.target.value)}
            placeholder="Contoh: Nahwu Shorof / Fiqih"
          />
          <Checkbox
            label="Guru aktif mengajar"
            checked={aktif}
            onChange={(e) => setAktif(e.target.checked)}
          />
        </form>
      </Modal>

      {/* Modal Ambil dari Pengurus */}
      <Modal
        open={pullOpen}
        onClose={() => setPullOpen(false)}
        title="Ambil Guru dari Daftar Pengurus"
        subtitle="Multi-pilih pengurus aktif yang belum terdaftar sebagai guru (menyimpan pengurus_id)"
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setPullOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={pulling}
              disabled={selectedPengurusIds.length === 0}
              onClick={() => void handlePullConfirm()}
            >
              Tarik {selectedPengurusIds.length} Pengurus Menjadi Guru
            </Button>
          </>
        }
      >
        {availablePengurus.length === 0 ? (
          <EmptyState
            title="Semua pengurus aktif sudah terdaftar sebagai guru"
            description="Tidak ada pengurus yang tersisa untuk ditarik."
          />
        ) : (
          <div className="divide-y divide-hover rounded-card border border-line max-h-80 overflow-y-auto">
            {availablePengurus.map((p) => {
              const checked = selectedPengurusIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 hover:bg-hover/60"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPengurusIds((prev) =>
                          checked
                            ? prev.filter((id) => id !== p.id)
                            : [...prev, p.id]
                        )
                      }
                      className="h-4 w-4 accent-primary rounded"
                    />
                    <div>
                      <p className="text-sm font-bold text-ink">{p.nama}</p>
                      <p className="text-xs text-muted">
                        {p.jabatan} ({p.divisi}) • {p.no_wa}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    status="AKTIF"
                    label={p.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                  />
                </label>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Modal Daftar Mapel Diampu (Read-Only) */}
      <Modal
        open={Boolean(mapelTargetGuru)}
        onClose={() => setMapelTargetGuru(null)}
        title={`Daftar Mapel Diampu — ${mapelTargetGuru?.nama ?? ''}`}
        subtitle="Dihitung otomatis dari jadwal pembelajaran aktif"
        size="lg"
        footer={
          <Button size="sm" onClick={() => setMapelTargetGuru(null)}>
            Tutup
          </Button>
        }
      >
        {targetMapelList.length === 0 ? (
          <EmptyState
            title="Belum mengampu mata pelajaran"
            description="Jadwal pembelajaran untuk guru ini belum ditambahkan."
          />
        ) : (
          <div className="overflow-x-auto rounded-card border border-line">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-canvas border-b border-line">
                <tr>
                  <th className="px-3 py-2 font-bold text-muted">Kelas</th>
                  <th className="px-3 py-2 font-bold text-muted">Kitab</th>
                  <th className="px-3 py-2 font-bold text-muted">Mata Pelajaran</th>
                  <th className="px-3 py-2 font-bold text-muted">Jadwal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hover">
                {targetMapelList.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-bold">
                      {kelasMap.get(m.kelas_id) ?? '-'}
                    </td>
                    <td className="px-3 py-2">{m.kitab}</td>
                    <td className="px-3 py-2">{m.mapel}</td>
                    <td className="px-3 py-2 text-muted">
                      {getHariLabel(m.hari)} • {m.sesi_jam}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Data Guru dari Excel"
        templateConfig={GURU_TEMPLATE}
        importSchema={GURU_SCHEMA}
        onConfirmImport={(rows) =>
          handleImportRows(
            rows as Array<{
              nama: string;
              gender: Gender;
              no_wa: string;
              bidang_keahlian: string;
            }>
          )
        }
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Hapus Data Guru"
        description={`Yakin ingin menghapus guru ${deleteTarget?.nama}?`}
      />

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => void handleDeactivate()}
        title="Tidak Bisa Dihapus — Nonaktifkan Guru?"
        description={`${deactivateTarget?.reason ?? ''} Apakah Anda ingin menonaktifkan guru ini saja?`}
        confirmLabel="Ya, Nonaktifkan"
        variant="primary"
      />
    </div>
  );
};
