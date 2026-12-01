import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  ConfirmModal,
  DataTable,
  FilterBar,
  ImportExcelModal,
  Input,
  Modal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { validateWaField } from '@/config/validation.rules';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { masterService } from '@/services/master.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Gender, Pengurus, User } from '@/types';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import { normalizeWA, toUpperName } from '@/utils/formatters';

const PENGURUS_TEMPLATE: ExcelTemplateConfig = {
  fileName: 'Template_Impor_Pengurus_MyWHI.xlsx',
  sheetName: 'Pengurus',
  columns: [
    { key: 'nama', header: 'Nama Lengkap', kind: 'upper_name', required: true, example: 'UST. AHMAD DAHLAN', description: 'Otomatis dikonversi ke HURUF KAPITAL' },
    { key: 'jabatan', header: 'Jabatan', kind: 'string', required: true, example: 'Staf Kesantrian' },
    { key: 'divisi', header: 'Divisi', kind: 'string', required: true, example: 'Keamanan' },
    { key: 'gender', header: 'Gender', kind: 'enum', required: true, enumValues: ['L', 'P'], example: 'L', description: 'L atau P' },
    { key: 'no_wa', header: 'No WA', kind: 'wa', required: true, example: '081234567890', description: 'Minimal 10 digit angka' },
    { key: 'alamat', header: 'Alamat', kind: 'string', required: false, example: 'Kunir Kidul, Lumajang' },
  ],
};

const PENGURUS_SCHEMA: ExcelImportSchema = {
  columns: PENGURUS_TEMPLATE.columns,
  uniqueKeys: ['no_wa'],
};

export const DataPengurusPage: React.FC = () => {
  const navigate = useNavigate();
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [pengurusList, setPengurusList] = useState<Pengurus[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterDivisi, setFilterDivisi] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [divisi, setDivisi] = useState('');
  const [gender, setGender] = useState<Gender>('L');
  const [noWa, setNoWa] = useState('');
  const [alamat, setAlamat] = useState('');
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Pengurus | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<{
    pengurus: Pengurus;
    reason: string;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [pgr, usr] = await Promise.all([
      repo.list('pengurus', { orderBy: { field: 'nama', direction: 'asc' } }),
      repo.list('users'),
    ]);
    setPengurusList(pgr);
    setUsersList(usr);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const userByPengurusId = useMemo(() => {
    const map = new Map<string, User>();
    for (const u of usersList) {
      if (u.pengurus_id) map.set(u.pengurus_id, u);
    }
    return map;
  }, [usersList]);

  const divisiOptions = useMemo(() => {
    const set = new Set(pengurusList.map((p) => p.divisi).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [pengurusList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pengurusList.filter((p) => {
      if (filterDivisi !== 'ALL' && p.divisi !== filterDivisi) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q) ||
        p.divisi.toLowerCase().includes(q) ||
        p.no_wa.includes(q)
      );
    });
  }, [pengurusList, search, filterDivisi]);

  const withoutAccountCount = useMemo(
    () =>
      pengurusList.filter((p) => !p.user_id && !userByPengurusId.has(p.id))
        .length,
    [pengurusList, userByPengurusId]
  );

  const waCheck = validateWaField(noWa);
  const duplicateWarning = useMemo(() => {
    const cleanName = toUpperName(nama);
    const cleanWa = normalizeWA(noWa);
    if (!cleanName || !cleanWa) return false;
    return pengurusList.some(
      (p) => p.id !== editingId && p.nama === cleanName && p.no_wa === cleanWa
    );
  }, [nama, noWa, pengurusList, editingId]);

  const openAdd = () => {
    setEditingId(null);
    setNama('');
    setJabatan('');
    setDivisi('');
    setGender('L');
    setNoWa('');
    setAlamat('');
    setAktif(true);
    setModalOpen(true);
  };

  const openEdit = (p: Pengurus) => {
    setEditingId(p.id);
    setNama(p.nama);
    setJabatan(p.jabatan);
    setDivisi(p.divisi);
    setGender(p.gender);
    setNoWa(p.no_wa);
    setAlamat(p.alamat);
    setAktif(p.aktif);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim() || !jabatan.trim() || !waCheck.valid) return;
    setSaving(true);
    try {
      const existing = editingId
        ? pengurusList.find((x) => x.id === editingId)
        : undefined;
      await masterService.savePengurus(
        {
          id: editingId ?? undefined,
          nama,
          jabatan,
          divisi,
          gender,
          no_wa: noWa,
          alamat,
          user_id: existing?.user_id ?? null,
          aktif,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingId ? 'Pengurus Diperbarui' : 'Pengurus Ditambahkan',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await masterService.deletePengurus(deleteTarget.id, adminSession);
    if (!res.ok) {
      if (res.suggestDeactivate) {
        setDeactivateTarget({
          pengurus: deleteTarget,
          reason: res.error ?? 'Pengurus terkait data lain.',
        });
      } else {
        showToast({ type: 'error', title: 'Gagal Menghapus', description: res.error });
      }
    } else {
      showToast({ type: 'success', title: 'Pengurus Dihapus' });
      await loadData();
    }
    setDeleteTarget(null);
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    await masterService.savePengurus(
      { ...deactivateTarget.pengurus, aktif: false },
      adminSession
    );
    showToast({
      type: 'info',
      title: 'Pengurus Dinonaktifkan',
      description: `${deactivateTarget.pengurus.nama} ditandai non-aktif.`,
    });
    setDeactivateTarget(null);
    await loadData();
  };

  const handleImportRows = async (
    rows: Array<{
      nama: string;
      jabatan: string;
      divisi: string;
      gender: Gender;
      no_wa: string;
      alamat: string;
    }>
  ) => {
    for (const r of rows) {
      await masterService.savePengurus(
        {
          nama: r.nama,
          jabatan: r.jabatan,
          divisi: r.divisi,
          gender: r.gender,
          no_wa: r.no_wa,
          alamat: r.alamat || '',
          user_id: null,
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
      aksi: 'IMPOR_EXCEL_PENGURUS',
      detail: `Mengimpor ${rows.length} pengurus via Excel.`,
    });
    showToast({
      type: 'success',
      title: 'Impor Pengurus Selesai',
      description: `${rows.length} data pengurus berhasil ditambahkan.`,
    });
    await loadData();
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Data Pengurus Pesantren"
        description={`${pengurusList.length} pengurus • ${withoutAccountCount} belum punya akun login admin.`}
        action={
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openAdd}
          >
            Tambah Pengurus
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
              onClick={() => generateTemplate(PENGURUS_TEMPLATE)}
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
                  fileName: 'Data_Pengurus_MyWHI.xlsx',
                  sheetName: 'Pengurus',
                  columns: [
                    { key: 'nama', header: 'Nama Lengkap', width: 28 },
                    { key: 'jabatan', header: 'Jabatan', width: 22 },
                    { key: 'divisi', header: 'Divisi', width: 16 },
                    { key: 'gender', header: 'L/P', width: 8 },
                    { key: 'no_wa', header: 'No WA', width: 16 },
                    { key: 'alamat', header: 'Alamat', width: 28 },
                  ],
                  rows: filtered,
                });
                showToast({ type: 'success', title: 'Ekspor Pengurus Selesai' });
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
          placeholder="Cari nama pengurus, jabatan, WA..."
          className="w-full sm:w-64"
        />
        <div className="w-48">
          <Select
            value={filterDivisi}
            onChange={(e) => setFilterDivisi(e.target.value)}
            options={divisiOptions.map((d) => ({
              value: d,
              label: d === 'ALL' ? 'Semua Divisi' : d,
            }))}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      <DataTable
        data={filtered}
        loading={loading}
        columns={[
          {
            key: 'nama',
            header: 'Nama Lengkap',
            sortable: true,
            render: (p) => (
              <div>
                <p className="font-bold text-ink">{p.nama}</p>
                {!p.aktif && <StatusBadge status="NON_AKTIF" />}
              </div>
            ),
          },
          {
            key: 'jabatan',
            header: 'Jabatan / Divisi',
            sortable: true,
            render: (p) => (
              <div>
                <p className="font-semibold text-ink">{p.jabatan}</p>
                <p className="text-xs text-muted">{p.divisi || '-'}</p>
              </div>
            ),
          },
          {
            key: 'gender',
            header: 'L/P',
            align: 'center',
            render: (p) => (
              <span className="font-bold">{p.gender === 'L' ? 'L' : 'P'}</span>
            ),
          },
          {
            key: 'no_wa',
            header: 'No. WA',
            render: (p) => <span className="font-mono text-xs">{p.no_wa}</span>,
          },
          {
            key: 'user_id',
            header: 'Status Akun',
            render: (p) => {
              const linked = p.user_id || userByPengurusId.has(p.id);
              return linked ? (
                <StatusBadge status="AKTIF" label="Punya Akun" />
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status="DRAF" label="Belum Ada Akun" />
                  <button
                    type="button"
                    onClick={() =>
                      navigate('/admin/sistem/manajemen-user', {
                        state: { prefillPengurus: p },
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                  >
                    <UserPlus className="h-3 w-3" />
                    Buat Akun
                  </button>
                </div>
              );
            },
          },
        ]}
        rowActions={(p) => (
          <>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={() => openEdit(p)}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="danger"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setDeleteTarget(p)}
            >
              Hapus
            </Button>
          </>
        )}
      />

      {/* Modal Tambah / Edit */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Pengurus' : 'Tambah Pengurus Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={!nama.trim() || !jabatan.trim() || !waCheck.valid}
              onClick={handleSave}
            >
              Simpan Pengurus
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {duplicateWarning && (
            <div className="flex items-start gap-2 rounded-base border border-warning/30 bg-warning-bg p-3 text-xs font-semibold text-warning-text">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Peringatan Duplikat: Pengurus dengan nama dan nomor WA yang sama
                sudah terdaftar.
              </span>
            </div>
          )}

          <Input
            label="Nama Lengkap (Otomatis KAPITAL)"
            requiredMark
            autoUppercase
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: UST. AHMAD DAHLAN"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Jabatan"
              requiredMark
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              placeholder="Contoh: Kepala Keamanan"
            />
            <Input
              label="Divisi"
              value={divisi}
              onChange={(e) => setDivisi(e.target.value)}
              placeholder="Contoh: Keamanan"
            />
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
              placeholder="0812..."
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

          <Textarea
            label="Alamat"
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />

          <Checkbox
            label="Pengurus masih aktif bertugas"
            checked={aktif}
            onChange={(e) => setAktif(e.target.checked)}
          />
        </form>
      </Modal>

      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Data Pengurus dari Excel"
        templateConfig={PENGURUS_TEMPLATE}
        importSchema={PENGURUS_SCHEMA}
        onConfirmImport={(rows) =>
          handleImportRows(
            rows as Array<{
              nama: string;
              jabatan: string;
              divisi: string;
              gender: Gender;
              no_wa: string;
              alamat: string;
            }>
          )
        }
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Hapus Pengurus"
        description={`Yakin ingin menghapus pengurus ${deleteTarget?.nama}?`}
      />

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => void handleDeactivate()}
        title="Tidak Bisa Dihapus — Nonaktifkan Pengurus?"
        description={`${deactivateTarget?.reason ?? ''} Apakah Anda ingin menonaktifkan pengurus ini sebagai gantinya?`}
        confirmLabel="Ya, Nonaktifkan"
        variant="primary"
      />
    </div>
  );
};
