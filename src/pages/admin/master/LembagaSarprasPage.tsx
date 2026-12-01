import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  FileDown,
  Plus,
  Save,
  Trash2,
  Warehouse,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  DataTable,
  FilterBar,
  GenderBadge,
  ImageUploader,
  Input,
  Modal,
  ProgressBar,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { masterService } from '@/services/master.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  JenisRuangan,
  LembagaSettings,
  RuanganUnitGender,
  Santri,
  SarprasRuangan,
} from '@/types';
import { normalizeWA, toUpperName } from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';

export const LembagaSarprasPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<'identitas' | 'sarpras'>('identitas');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [savingLembaga, setSavingLembaga] = useState(false);

  // Sarpras state
  const [ruanganList, setRuanganList] = useState<SarprasRuangan[]>([]);
  const [santriAktif, setSantriAktif] = useState<Santri[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [filterGender, setFilterGender] = useState<string>('ALL');

  // Modal Ruangan
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kodeRuang, setKodeRuang] = useState('');
  const [namaRuang, setNamaRuang] = useState('');
  const [jenis, setJenis] = useState<JenisRuangan>('ASRAMA');
  const [unitGender, setUnitGender] = useState<RuanganUnitGender>('PUTRA');
  const [kapasitas, setKapasitas] = useState(25);
  const [kondisi, setKondisi] = useState('BAIK');
  const [savingRuang, setSavingRuang] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SarprasRuangan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, rng, snt] = await Promise.all([
      settingsService.getLembagaSettings(),
      repo.list('sarpras_ruangan', { orderBy: { field: 'kode_ruang', direction: 'asc' } }),
      repo.list('santri', { where: [{ field: 'status_santri', op: '==', value: 'AKTIF' }] }),
    ]);
    if (lem) setLembaga(lem);
    setRuanganList(rng);
    setSantriAktif(snt);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  // Occupancy map for ASRAMA
  const asramaOccupancy = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of santriAktif) {
      if (s.asrama_id) {
        map.set(s.asrama_id, (map.get(s.asrama_id) ?? 0) + 1);
      }
    }
    return map;
  }, [santriAktif]);

  const filteredRuangan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ruanganList.filter((r) => {
      if (filterJenis !== 'ALL' && r.jenis !== filterJenis) return false;
      if (filterGender !== 'ALL' && r.unit_gender !== filterGender) return false;
      if (!q) return true;
      return (
        r.kode_ruang.toLowerCase().includes(q) ||
        r.nama_ruang.toLowerCase().includes(q)
      );
    });
  }, [ruanganList, search, filterJenis, filterGender]);

  const handleSaveLembaga = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lembaga) return;
    setSavingLembaga(true);
    try {
      const updated = await settingsService.updateLembagaSettings({
        nama_pesantren: lembaga.nama_pesantren.trim(),
        alamat: lembaga.alamat.trim(),
        telp_wa: normalizeWA(lembaga.telp_wa),
        email: lembaga.email.trim(),
        website: lembaga.website.trim(),
        nama_pengasuh: toUpperName(lembaga.nama_pengasuh),
        kota_jadwal_sholat: lembaga.kota_jadwal_sholat.trim() || 'Lumajang',
        logo_url: lembaga.logo_url || '/logo-mywhi.png',
        kop_surat_url: lembaga.kop_surat_url || lembaga.logo_url || '/logo-mywhi.png',
      });
      setLembaga(updated);
      await auditService.logActivity({
        kategori_actor: 'ADMIN_PENGURUS',
        role: adminSession?.role ?? 'SUPER_ADMIN',
        actor_id: adminSession?.user_id ?? 'system',
        actor_nama: adminSession?.nama_tampil ?? 'SYSTEM',
        modul: 'DATA_MASTER',
        aksi: 'UBAH_IDENTITAS_LEMBAGA',
        detail: `Memperbarui profil lembaga ${updated.nama_pesantren}.`,
      });
      showToast({
        type: 'success',
        title: 'Identitas Lembaga Disimpan',
        description: 'Logo & kop baru langsung aktif di header dan dokumen PDF/Struk.',
      });
    } finally {
      setSavingLembaga(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setKodeRuang('');
    setNamaRuang('');
    setJenis('ASRAMA');
    setUnitGender('PUTRA');
    setKapasitas(25);
    setKondisi('BAIK');
    setModalOpen(true);
  };

  const openEditModal = (r: SarprasRuangan) => {
    setEditingId(r.id);
    setKodeRuang(r.kode_ruang);
    setNamaRuang(r.nama_ruang);
    setJenis(r.jenis);
    setUnitGender(r.unit_gender);
    setKapasitas(r.kapasitas);
    setKondisi(r.kondisi);
    setModalOpen(true);
  };

  const handleSaveRuangan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeRuang.trim() || !namaRuang.trim()) return;
    setSavingRuang(true);
    try {
      await masterService.saveRuangan(
        {
          id: editingId ?? undefined,
          kode_ruang: kodeRuang,
          nama_ruang: namaRuang,
          jenis,
          unit_gender: unitGender,
          kapasitas,
          kondisi,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingId ? 'Ruangan Diperbarui' : 'Ruangan Ditambahkan',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSavingRuang(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await masterService.deleteRuangan(deleteTarget.id, adminSession);
      if (!res.ok) {
        showToast({
          type: 'error',
          title: 'Penghapusan Ditolak',
          description: res.error,
        });
      } else {
        showToast({ type: 'success', title: 'Ruangan Dihapus' });
        await loadData();
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Lembaga & Sarana Prasarana"
        description={`${ruanganList.length} ruangan terdaftar (${ruanganList.filter((r) => r.jenis === 'ASRAMA').length} asrama, ${ruanganList.filter((r) => r.jenis === 'KELAS').length} kelas).`}
      />

      <Tabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as 'identitas' | 'sarpras')}
        items={[
          {
            id: 'identitas',
            label: 'Identitas Lembaga & Kop',
            icon: <Building2 className="h-4 w-4" />,
          },
          {
            id: 'sarpras',
            label: 'Sarana Prasarana',
            badge: ruanganList.length,
            icon: <Warehouse className="h-4 w-4" />,
          },
        ]}
      />

      {activeTab === 'identitas' && lembaga && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <Card className="lg:col-span-7">
            <form onSubmit={handleSaveLembaga} className="space-y-4">
              <SectionHeader title="Profil Resmi Pesantren" />
              <Input
                label="Nama Pesantren"
                requiredMark
                value={lembaga.nama_pesantren}
                onChange={(e) =>
                  setLembaga({ ...lembaga, nama_pesantren: e.target.value })
                }
              />
              <Textarea
                label="Alamat Lengkap"
                requiredMark
                value={lembaga.alamat}
                onChange={(e) =>
                  setLembaga({ ...lembaga, alamat: e.target.value })
                }
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Telepon / WA Resmi"
                  value={lembaga.telp_wa}
                  onChange={(e) =>
                    setLembaga({ ...lembaga, telp_wa: e.target.value })
                  }
                />
                <Input
                  label="Email"
                  type="email"
                  value={lembaga.email}
                  onChange={(e) =>
                    setLembaga({ ...lembaga, email: e.target.value })
                  }
                />
                <Input
                  label="Website"
                  value={lembaga.website}
                  onChange={(e) =>
                    setLembaga({ ...lembaga, website: e.target.value })
                  }
                />
                <Input
                  label="Kota Jadwal Sholat"
                  value={lembaga.kota_jadwal_sholat}
                  onChange={(e) =>
                    setLembaga({ ...lembaga, kota_jadwal_sholat: e.target.value })
                  }
                />
              </div>
              <Input
                label="Nama Pengasuh / Pimpinan (KAPITAL)"
                autoUppercase
                value={lembaga.nama_pengasuh}
                onChange={(e) =>
                  setLembaga({ ...lembaga, nama_pengasuh: e.target.value })
                }
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ImageUploader
                  label="Logo Pesantren"
                  value={lembaga.logo_url}
                  onChange={(url) =>
                    setLembaga({ ...lembaga, logo_url: url || '/logo-mywhi.png' })
                  }
                />
                <ImageUploader
                  label="Gambar Kop Surat / Kwitansi"
                  value={lembaga.kop_surat_url}
                  onChange={(url) =>
                    setLembaga({
                      ...lembaga,
                      kop_surat_url: url || lembaga.logo_url || '/logo-mywhi.png',
                    })
                  }
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  loading={savingLembaga}
                  leftIcon={<Save className="h-4 w-4" />}
                >
                  Simpan Identitas Lembaga
                </Button>
              </div>
            </form>
          </Card>

          {/* Pratinjau Langsung Kop Surat */}
          <Card className="lg:col-span-5 space-y-4">
            <SectionHeader
              title="Pratinjau Langsung Kop Dokumen"
              description="Otomatis dipakai di Header, Kwitansi A5, Struk 58mm, Formulir & Rapor PDF."
            />
            <div className="rounded-card border border-line bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3.5 border-b-2 border-primary pb-3">
                <img
                  src={lembaga.logo_url || '/logo-mywhi.png'}
                  alt="Logo Kop"
                  className="h-14 w-14 rounded-xl object-cover border border-line shrink-0"
                />
                <div className="min-w-0">
                  <h4 className="text-sm font-extrabold text-tertiary uppercase">
                    {lembaga.nama_pesantren}
                  </h4>
                  <p className="mt-0.5 text-[11px] text-muted leading-snug">
                    {lembaga.alamat}
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium text-primary">
                    WA: {lembaga.telp_wa || '-'} • {lembaga.email || '-'}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                <span>Pengasuh: {toUpperName(lembaga.nama_pengasuh)}</span>
                <span>Kota Sholat: {lembaga.kota_jadwal_sholat}</span>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              fullWidth
              leftIcon={<FileDown className="h-4 w-4" />}
              onClick={() =>
                void generateLaporanTablePDF({
                  lembaga,
                  title: 'Contoh Dokumen Kop Resmi Pesantren',
                  subtitle: `Pengasuh: ${toUpperName(lembaga.nama_pengasuh)}`,
                  headers: ['Kode', 'Nama Ruangan', 'Jenis', 'Unit'],
                  rows: ruanganList
                    .slice(0, 8)
                    .map((r) => [r.kode_ruang, r.nama_ruang, r.jenis, r.unit_gender]),
                  fileName: 'Tes_Kop_Lembaga_WHI.pdf',
                })
              }
            >
              Unduh Contoh PDF dengan Kop Ini
            </Button>
          </Card>
        </div>
      )}

      {activeTab === 'sarpras' && (
        <div className="space-y-4">
          <FilterBar
            actions={
              <Button
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openAddModal}
              >
                Tambah Ruangan
              </Button>
            }
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari kode atau nama ruangan..."
              className="w-full sm:w-64"
            />
            <div className="w-40">
              <Select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Jenis' },
                  { value: 'ASRAMA', label: 'Asrama' },
                  { value: 'KELAS', label: 'Ruang Kelas' },
                  { value: 'FASILITAS', label: 'Fasilitas' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-40">
              <Select
                value={filterGender}
                onChange={(e) => setFilterGender(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Unit' },
                  { value: 'PUTRA', label: 'Putra' },
                  { value: 'PUTRI', label: 'Putri' },
                  { value: 'UMUM', label: 'Umum' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
          </FilterBar>

          <DataTable
            data={filteredRuangan}
            loading={loading}
            columns={[
              {
                key: 'kode_ruang',
                header: 'Kode',
                sortable: true,
                render: (r) => (
                  <span className="font-mono font-bold text-primary">
                    {r.kode_ruang}
                  </span>
                ),
              },
              {
                key: 'nama_ruang',
                header: 'Nama Ruangan',
                sortable: true,
                render: (r) => <span className="font-bold">{r.nama_ruang}</span>,
              },
              {
                key: 'jenis',
                header: 'Jenis',
                sortable: true,
                render: (r) => (
                  <StatusBadge
                    status={r.jenis === 'ASRAMA' ? 'AKTIF' : 'DIPROSES'}
                    label={r.jenis}
                  />
                ),
              },
              {
                key: 'unit_gender',
                header: 'Unit',
                render: (r) => <GenderBadge kategori={r.unit_gender} />,
              },
              {
                key: 'kapasitas',
                header: 'Kapasitas / Penghuni',
                render: (r) => {
                  if (r.jenis !== 'ASRAMA') {
                    return <span>{r.kapasitas} orang</span>;
                  }
                  const occupied = asramaOccupancy.get(r.id) ?? 0;
                  const pct =
                    r.kapasitas > 0
                      ? Math.min(100, Math.round((occupied / r.kapasitas) * 100))
                      : 0;
                  const isFull = r.kapasitas > 0 && occupied >= r.kapasitas;
                  return (
                    <div className="min-w-[150px] space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">
                          {occupied} / {r.kapasitas} santri
                        </span>
                        {isFull && (
                          <StatusBadge status="RESIDU" label="Penuh" />
                        )}
                      </div>
                      <ProgressBar value={pct} showPercent={false} />
                    </div>
                  );
                },
              },
              {
                key: 'kondisi',
                header: 'Kondisi',
                render: (r) => <StatusBadge status="VALID" label={r.kondisi} />,
              },
            ]}
            rowActions={(r) => (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => openEditModal(r)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setDeleteTarget(r)}
                >
                  Hapus
                </Button>
              </>
            )}
          />
        </div>
      )}

      {/* Modal Tambah / Edit Ruangan */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Data Ruangan' : 'Tambah Ruangan Baru'}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={savingRuang}
              disabled={!kodeRuang.trim() || !namaRuang.trim()}
              onClick={handleSaveRuangan}
            >
              Simpan Ruangan
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveRuangan} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Kode Ruang"
              requiredMark
              autoUppercase
              placeholder="Contoh: ASR-PA-03"
              value={kodeRuang}
              onChange={(e) => setKodeRuang(e.target.value)}
            />
            <Input
              label="Nama Ruangan"
              requiredMark
              placeholder="Contoh: Asrama Al-Farabi"
              value={namaRuang}
              onChange={(e) => setNamaRuang(e.target.value)}
            />
            <Select
              label="Jenis Ruangan"
              requiredMark
              value={jenis}
              onChange={(e) => setJenis(e.target.value as JenisRuangan)}
              options={[
                { value: 'ASRAMA', label: 'ASRAMA (pilihan asrama santri)' },
                { value: 'KELAS', label: 'KELAS (pilihan ruang di Data Kelas)' },
                { value: 'FASILITAS', label: 'FASILITAS UMUM' },
              ]}
            />
            <Select
              label="Unit Gender"
              requiredMark
              value={unitGender}
              onChange={(e) => setUnitGender(e.target.value as RuanganUnitGender)}
              options={[
                { value: 'PUTRA', label: 'PUTRA' },
                { value: 'PUTRI', label: 'PUTRI' },
                { value: 'UMUM', label: 'UMUM' },
              ]}
            />
            <Input
              label="Kapasitas (Orang)"
              type="number"
              min={0}
              value={String(kapasitas)}
              onChange={(e) => setKapasitas(Number(e.target.value) || 0)}
            />
            <Select
              label="Kondisi"
              value={kondisi}
              onChange={(e) => setKondisi(e.target.value)}
              options={[
                { value: 'BAIK', label: 'BAIK' },
                { value: 'PERLU PERBAIKAN', label: 'PERLU PERBAIKAN' },
                { value: 'RUSAK RINGAN', label: 'RUSAK RINGAN' },
              ]}
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="Hapus Ruangan"
        description={`Yakin ingin menghapus ruangan "${deleteTarget?.nama_ruang}" (${deleteTarget?.kode_ruang})? Ruangan yang masih dipakai oleh kelas atau dihuni santri akan otomatis ditolak.`}
      />
    </div>
  );
};
