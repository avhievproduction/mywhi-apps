import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarRange,
  Clock,
  Copy,
  Edit3,
  FileDown,
  LayoutGrid,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  Avatar,
  Button,
  Card,
  ConfirmModal,
  DataTable,
  FilterBar,
  GenderBadge,
  Input,
  Modal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
} from '@/components/shared';
import { filterKelasByAkademikRole } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  akademikService,
  BIDANG_AKADEMIK_DEFAULTS,
} from '@/services/akademik.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Guru,
  HariBelajar,
  Kelas,
  LembagaSettings,
  Pembelajaran,
  SesiJam,
  TahunAjaran,
} from '@/types';
import { getHariLabel, HARI_BELAJAR_LIST } from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';

export const PembelajaranPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [tahunAjaranList, setTahunAjaranList] = useState<TahunAjaran[]>([]);
  const [activeTaId, setActiveTaId] = useState('ta-2026-2027');
  const [pbmList, setPbmList] = useState<Pembelajaran[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [guruList, setGuruList] = useState<Guru[]>([]);
  const [sesiList, setSesiList] = useState<SesiJam[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [filterHari, setFilterHari] = useState('ALL');
  const [filterBidang, setFilterBidang] = useState('ALL');
  const [filterGuru, setFilterGuru] = useState('ALL');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kelasId, setKelasId] = useState('');
  const [kitab, setKitab] = useState('');
  const [mapel, setMapel] = useState('');
  const [bidang, setBidang] = useState(BIDANG_AKADEMIK_DEFAULTS[0]!);
  const [guruId, setGuruId] = useState('');
  const [hari, setHari] = useState<HariBelajar>('AHAD');
  const [sesiJam, setSesiJam] = useState('');
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [conflictType, setConflictType] = useState<'KELAS' | 'GURU' | null>(null);
  const [saving, setSaving] = useState(false);

  // Sesi Jam Modal
  const [sesiModalOpen, setSesiModalOpen] = useState(false);
  const [newSesiLabel, setNewSesiLabel] = useState('');
  const [newSesiStart, setNewSesiStart] = useState('15.30');
  const [newSesiEnd, setNewSesiEnd] = useState('16.30');

  // Copy Schedule Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyFromTaId, setCopyFromTaId] = useState('');

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<Pembelajaran | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, tas, activeTa, pbm, kls, gru, sesi] = await Promise.all([
      settingsService.getLembagaSettings(),
      settingsService.listTahunAjaran(),
      settingsService.getActiveTahunAjaran(),
      repo.list('pembelajaran'),
      repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
      repo.list('guru', {
        where: [{ field: 'aktif', op: '==', value: true }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
      repo.list('sesi_jam', { orderBy: { field: 'urutan', direction: 'asc' } }),
    ]);

    setLembaga(lem);
    setTahunAjaranList(tas);
    if (activeTa) setActiveTaId(activeTa.id);
    setPbmList(pbm);
    setKelasList(kls);
    setGuruList(gru);
    setSesiList(sesi);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const scopedKelas = useMemo(() => {
    if (!adminSession) return kelasList;
    return filterKelasByAkademikRole(kelasList, adminSession.role);
  }, [kelasList, adminSession]);

  const scopedKelasIds = useMemo(
    () => new Set(scopedKelas.map((k) => k.id)),
    [scopedKelas]
  );

  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k])),
    [kelasList]
  );
  const guruMap = useMemo(
    () => new Map(guruList.map((g) => [g.id, g])),
    [guruList]
  );

  const sesiLabels = useMemo(
    () => sesiList.map((s) => `${s.label} (${s.jam_mulai} - ${s.jam_selesai})`),
    [sesiList]
  );

  const bidangOptions = useMemo(() => {
    const set = new Set([
      ...BIDANG_AKADEMIK_DEFAULTS,
      ...pbmList.map((p) => p.bidang).filter(Boolean),
    ]);
    return Array.from(set);
  }, [pbmList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pbmList.filter((p) => {
      if (p.tahun_ajaran_id !== activeTaId) return false;
      if (!scopedKelasIds.has(p.kelas_id)) return false;
      if (filterKelas !== 'ALL' && p.kelas_id !== filterKelas) return false;
      if (filterHari !== 'ALL' && p.hari !== filterHari) return false;
      if (filterBidang !== 'ALL' && p.bidang !== filterBidang) return false;
      if (filterGuru !== 'ALL' && p.guru_id !== filterGuru) return false;
      if (!q) return true;
      const gName = guruMap.get(p.guru_id)?.nama ?? '';
      return (
        p.kitab.toLowerCase().includes(q) ||
        p.mapel.toLowerCase().includes(q) ||
        gName.toLowerCase().includes(q)
      );
    });
  }, [
    pbmList,
    activeTaId,
    scopedKelasIds,
    filterKelas,
    filterHari,
    filterBidang,
    filterGuru,
    search,
    guruMap,
  ]);

  const openAdd = () => {
    setEditingId(null);
    setKelasId(scopedKelas[0]?.id ?? '');
    setKitab('');
    setMapel('');
    setBidang(BIDANG_AKADEMIK_DEFAULTS[0]!);
    setGuruId(guruList[0]?.id ?? '');
    setHari('AHAD');
    setSesiJam(sesiLabels[0] ?? '');
    setConflictMsg(null);
    setConflictType(null);
    setModalOpen(true);
  };

  const openEdit = (p: Pembelajaran) => {
    setEditingId(p.id);
    setKelasId(p.kelas_id);
    setKitab(p.kitab);
    setMapel(p.mapel);
    setBidang(p.bidang);
    setGuruId(p.guru_id);
    setHari(p.hari);
    setSesiJam(p.sesi_jam);
    setConflictMsg(null);
    setConflictType(null);
    setModalOpen(true);
  };

  const handleSave = async (allowGuruConflict = false) => {
    if (!kelasId || !kitab.trim() || !mapel.trim() || !guruId || !sesiJam) return;
    setConflictMsg(null);
    setConflictType(null);
    setSaving(true);
    try {
      const res = await akademikService.savePembelajaran(
        {
          id: editingId ?? undefined,
          tahun_ajaran_id: activeTaId,
          kelas_id: kelasId,
          kitab,
          mapel,
          bidang,
          guru_id: guruId,
          hari,
          sesi_jam: sesiJam,
        },
        allowGuruConflict,
        adminSession
      );
      if (!res.ok) {
        setConflictType(res.conflictType ?? null);
        setConflictMsg(res.error ?? 'Bentrok jadwal terdeteksi.');
        return;
      }
      showToast({
        type: 'success',
        title: editingId ? 'Jadwal Diperbarui' : 'Pembelajaran Ditambahkan',
        description: 'Jumlah mapel guru pengampu ikut tersinkron otomatis.',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await akademikService.deletePembelajaran(deleteTarget.id, adminSession);
    showToast({ type: 'success', title: 'Jadwal Pembelajaran Dihapus' });
    setDeleteTarget(null);
    await loadData();
  };

  const handleAddSesi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSesiLabel.trim()) return;
    await akademikService.saveSesiJam(
      {
        urutan: sesiList.length + 1,
        label: newSesiLabel.trim(),
        jam_mulai: newSesiStart.trim(),
        jam_selesai: newSesiEnd.trim(),
      },
      adminSession
    );
    setNewSesiLabel('');
    await loadData();
  };

  const handlePrintJadwalPdf = async () => {
    if (!lembaga) return;
    const klsName =
      filterKelas === 'ALL'
        ? 'Semua Kelas'
        : kelasMap.get(filterKelas)?.nama_kelas ?? '-';
    await generateLaporanTablePDF({
      lembaga,
      title: `JADWAL PEMBELAJARAN — ${klsName}`,
      subtitle: `Tahun Ajaran: ${
        tahunAjaranList.find((t) => t.id === activeTaId)?.nama ?? activeTaId
      }`,
      orientation: 'landscape',
      headers: ['Hari', 'Sesi Jam', 'Kelas', 'Kitab', 'Mata Pelajaran', 'Bidang', 'Guru Pengampu'],
      rows: filtered.map((p) => [
        getHariLabel(p.hari),
        p.sesi_jam,
        kelasMap.get(p.kelas_id)?.nama_kelas ?? '-',
        p.kitab,
        p.mapel,
        p.bidang,
        guruMap.get(p.guru_id)?.nama ?? '-',
      ]),
      fileName: `Jadwal_Pembelajaran_${klsName.replace(/\s+/g, '_')}.pdf`,
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Pembelajaran, Kitab & Jadwal Mingguan"
        description={`${filtered.length} jadwal mapel ditampilkan (${scopedKelas.length} kelas dalam cakupan Anda).`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Clock className="h-4 w-4" />}
              onClick={() => setSesiModalOpen(true)}
            >
              Atur Sesi Jam
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Copy className="h-4 w-4" />}
              onClick={() => {
                setCopyFromTaId(tahunAjaranList[0]?.id ?? activeTaId);
                setCopyModalOpen(true);
              }}
            >
              Salin Jadwal
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileDown className="h-4 w-4" />}
              onClick={() => void handlePrintJadwalPdf()}
            >
              Cetak PDF
            </Button>
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openAdd}
            >
              Tambah Pembelajaran
            </Button>
          </div>
        }
      />

      <FilterBar
        actions={
          <div className="inline-flex rounded-base border border-line bg-canvas p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-bold ${
                viewMode === 'table'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-bold ${
                viewMode === 'grid'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Grid Mingguan
            </button>
          </div>
        }
      >
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari kitab, mapel, atau guru..."
          className="w-full sm:w-56"
        />
        <div className="w-44">
          <Select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Kelas' },
              ...scopedKelas.map((k) => ({ value: k.id, label: k.nama_kelas })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-36">
          <Select
            value={filterHari}
            onChange={(e) => setFilterHari(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Hari' },
              ...HARI_BELAJAR_LIST.map((h) => ({
                value: h,
                label: getHariLabel(h),
              })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-44">
          <Select
            value={filterBidang}
            onChange={(e) => setFilterBidang(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Bidang' },
              ...bidangOptions.map((b) => ({ value: b, label: b })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-44">
          <Select
            value={filterGuru}
            onChange={(e) => setFilterGuru(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Guru' },
              ...guruList.map((g) => ({ value: g.id, label: g.nama })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      {viewMode === 'table' ? (
        <DataTable
          data={filtered}
          loading={loading}
          emptyTitle="Belum ada jadwal pembelajaran"
          emptyDescription="Tambahkan jadwal kitab dan guru pengampu untuk kelas ini."
          columns={[
            {
              key: 'kelas_id',
              header: 'Kelas',
              sortable: true,
              render: (p) => {
                const k = kelasMap.get(p.kelas_id);
                return (
                  <div className="space-y-1">
                    <p className="font-bold text-tertiary">
                      {k?.nama_kelas ?? '-'}
                    </p>
                    {k && <GenderBadge kategori={k.kategori_gender} />}
                  </div>
                );
              },
            },
            {
              key: 'kitab',
              header: 'Kitab & Mata Pelajaran',
              sortable: true,
              render: (p) => (
                <div className="flex items-start gap-2">
                  <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-bold text-ink">{p.kitab}</p>
                    <p className="text-xs text-muted">{p.mapel}</p>
                  </div>
                </div>
              ),
            },
            {
              key: 'bidang',
              header: 'Bidang',
              render: (p) => <StatusBadge status="AKTIF" label={p.bidang} />,
            },
            {
              key: 'guru_id',
              header: 'Guru Pengampu',
              render: (p) => {
                const gName = guruMap.get(p.guru_id)?.nama ?? '-';
                return (
                  <div className="flex items-center gap-2">
                    <Avatar name={gName} size="sm" />
                    <span className="text-xs font-bold text-ink">{gName}</span>
                  </div>
                );
              },
            },
            {
              key: 'hari',
              header: 'Hari & Waktu',
              sortable: true,
              render: (p) => (
                <div className="text-xs">
                  <p className="font-bold text-primary">
                    {getHariLabel(p.hari)}
                  </p>
                  <p className="text-muted">{p.sesi_jam}</p>
                </div>
              ),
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
      ) : (
        /* Grid Mingguan Ahad–Sabtu x Sesi Jam */
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th className="w-40 px-3 py-3 font-extrabold text-tertiary">
                  Sesi Jam
                </th>
                {HARI_BELAJAR_LIST.map((h) => (
                  <th
                    key={h}
                    className="px-3 py-3 font-extrabold text-tertiary text-center border-l border-line"
                  >
                    {getHariLabel(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sesiLabels.map((sesiStr) => (
                <tr key={sesiStr} className="align-top">
                  <td className="bg-canvas/60 px-3 py-3 font-bold text-primary">
                    {sesiStr}
                  </td>
                  {HARI_BELAJAR_LIST.map((h) => {
                    const cells = filtered.filter(
                      (p) => p.hari === h && p.sesi_jam === sesiStr
                    );
                    return (
                      <td
                        key={h}
                        className="border-l border-line p-2 space-y-1.5 min-w-[130px]"
                      >
                        {cells.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => openEdit(c)}
                            className="w-full rounded-base border border-primary/20 bg-hover/60 p-2 text-left hover:border-primary transition-colors"
                          >
                            <p className="font-extrabold text-tertiary truncate">
                              {kelasMap.get(c.kelas_id)?.nama_kelas ?? '-'}
                            </p>
                            <p className="font-bold text-ink truncate">{c.kitab}</p>
                            <p className="text-[10px] text-muted truncate">
                              {guruMap.get(c.guru_id)?.nama ?? '-'}
                            </p>
                          </button>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Modal Tambah / Edit Pembelajaran */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Jadwal Pembelajaran' : 'Tambah Pembelajaran Baru'}
        subtitle="Sistem mendeteksi bentrok kelas dan bentrok guru secara otomatis"
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            {conflictType === 'GURU' && (
              <Button
                size="sm"
                variant="accent"
                loading={saving}
                onClick={() => void handleSave(true)}
              >
                Tetap Simpan (Abaikan Bentrok Guru)
              </Button>
            )}
            <Button
              size="sm"
              loading={saving}
              disabled={!kelasId || !kitab.trim() || !mapel.trim() || !guruId}
              onClick={() => void handleSave(false)}
            >
              Simpan Jadwal
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {conflictMsg && (
            <div
              className={`flex items-start gap-2 rounded-base border p-3 text-xs font-semibold ${
                conflictType === 'KELAS'
                  ? 'border-critical/30 bg-critical-bg text-critical-text'
                  : 'border-warning/40 bg-warning-bg text-warning-text'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{conflictMsg}</span>
            </div>
          )}

          <Select
            label="Kelas Diniyah"
            requiredMark
            value={kelasId}
            onChange={(e) => setKelasId(e.target.value)}
            options={scopedKelas.map((k) => ({
              value: k.id,
              label: `${k.nama_kelas} (${k.kategori_gender})`,
            }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nama Kitab"
              requiredMark
              placeholder="Contoh: Matan Al-Jurumiyyah"
              value={kitab}
              onChange={(e) => setKitab(e.target.value)}
            />
            <Input
              label="Mata Pelajaran"
              requiredMark
              placeholder="Contoh: Nahwu Dasar"
              value={mapel}
              onChange={(e) => setMapel(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Bidang Ilmu"
              value={bidang}
              onChange={(e) => setBidang(e.target.value)}
              options={bidangOptions.map((b) => ({ value: b, label: b }))}
            />
            <Select
              label="Guru Pengampu"
              requiredMark
              value={guruId}
              onChange={(e) => setGuruId(e.target.value)}
              options={guruList.map((g) => ({ value: g.id, label: g.nama }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Hari"
              requiredMark
              value={hari}
              onChange={(e) => setHari(e.target.value as HariBelajar)}
              options={HARI_BELAJAR_LIST.map((h) => ({
                value: h,
                label: getHariLabel(h),
              }))}
            />
            <Select
              label="Sesi Jam Pelajaran"
              requiredMark
              value={sesiJam}
              onChange={(e) => setSesiJam(e.target.value)}
              options={sesiLabels.map((s) => ({ value: s, label: s }))}
            />
          </div>
        </div>
      </Modal>

      {/* Modal Atur Sesi Jam */}
      <Modal
        open={sesiModalOpen}
        onClose={() => setSesiModalOpen(false)}
        title="Pengaturan Master Sesi Jam Belajar"
        size="md"
        footer={
          <Button size="sm" onClick={() => setSesiModalOpen(false)}>
            Selesai
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="divide-y divide-hover rounded-card border border-line">
            {sesiList.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-ink">{s.label}</span>{' '}
                  <span className="text-muted">
                    ({s.jam_mulai} - {s.jam_selesai})
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    void akademikService
                      .deleteSesiJam(s.id, adminSession)
                      .then(loadData)
                  }
                >
                  Hapus
                </Button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddSesi}
            className="grid grid-cols-1 gap-2 sm:grid-cols-4 items-end border-t border-line pt-3"
          >
            <div className="sm:col-span-2">
              <Input
                label="Label Sesi"
                placeholder="Jam Ke 6"
                value={newSesiLabel}
                onChange={(e) => setNewSesiLabel(e.target.value)}
              />
            </div>
            <Input
              label="Mulai"
              value={newSesiStart}
              onChange={(e) => setNewSesiStart(e.target.value)}
            />
            <Input
              label="Selesai"
              value={newSesiEnd}
              onChange={(e) => setNewSesiEnd(e.target.value)}
            />
            <div className="sm:col-span-4 flex justify-end">
              <Button size="sm" type="submit" disabled={!newSesiLabel.trim()}>
                Tambah Sesi Jam
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Modal Salin Jadwal */}
      <Modal
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Salin Jadwal dari Tahun Ajaran Sebelumnya"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setCopyModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              leftIcon={<CalendarRange className="h-4 w-4" />}
              onClick={async () => {
                const count = await akademikService.copyJadwalTahunSebelumnya(
                  copyFromTaId,
                  activeTaId,
                  adminSession
                );
                showToast({
                  type: 'info',
                  title: 'Salin Jadwal Selesai',
                  description: `${count} jadwal baru ditambahkan ke tahun ajaran aktif.`,
                });
                setCopyModalOpen(false);
                await loadData();
              }}
            >
              Salin Jadwal
            </Button>
          </>
        }
      >
        <Select
          label="Sumber Tahun Ajaran"
          value={copyFromTaId}
          onChange={(e) => setCopyFromTaId(e.target.value)}
          options={tahunAjaranList.map((t) => ({
            value: t.id,
            label: `${t.nama} (${t.semester_aktif})`,
          }))}
        />
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Hapus Jadwal Pembelajaran"
        description={`Yakin ingin menghapus jadwal "${deleteTarget?.kitab}" (${deleteTarget?.mapel})?`}
      />
    </div>
  );
};
