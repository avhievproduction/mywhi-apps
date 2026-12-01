import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BadgePercent,
  Check,
  Clock,
  Edit3,
  FileSpreadsheet,
  Plus,
  Printer,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  CurrencyInput,
  DataTable,
  FilterBar,
  GenderBadge,
  HeroCard,
  Input,
  MetricTile,
  Modal,
  ReasonModal,
  SantriQuickFind,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
  UnitSwitcher,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  isBeasiswaKedaluwarsa,
  pembayaranService,
} from '@/services/pembayaran.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Beasiswa,
  Kelas,
  LembagaSettings,
  MasaBerlakuBeasiswa,
  MasterBiaya,
  Santri,
  StatusBeasiswa,
  TagihanSantri,
  TahunAjaran,
  TipePotonganBeasiswa,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import { formatRupiah, toUpperName } from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';

export const BeasiswaPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;
  const canApprove = Boolean(roleCfg?.canApproveBeasiswa);

  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [activeTa, setActiveTa] = useState<TahunAjaran | null>(null);
  const [beasiswaAll, setBeasiswaAll] = useState<Beasiswa[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StatusBeasiswa>('ALL');

  // Form Modal (Create / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<Beasiswa | null>(null);
  const [selectedSantri, setSelectedSantri] = useState<Santri | null>(null);
  const [tipePotongan, setTipePotongan] =
    useState<TipePotonganBeasiswa>('BEBAS_PENUH');
  const [nilaiPotongan, setNilaiPotongan] = useState(50);
  const [cakupanBiayaIds, setCakupanBiayaIds] = useState<string[]>([]);
  const [alasan, setAlasan] = useState('');
  const [noSk, setNoSk] = useState('');
  const [masaBerlaku, setMasaBerlaku] =
    useState<MasaBerlakuBeasiswa>('TAHUN_AJARAN');
  const [saving, setSaving] = useState(false);

  // Reason Modals (Reject / Cabut)
  const [rejectTarget, setRejectTarget] = useState<Beasiswa | null>(null);
  const [cabutTarget, setCabutTarget] = useState<Beasiswa | null>(null);

  // Apply to existing unpaid bills modal
  const [applyModal, setApplyModal] = useState<{
    beasiswa: Beasiswa;
    items: Array<{
      tagihan: TagihanSantri;
      potonganBaru: number;
      nominalTagihanBaru: number;
      sisaBaru: number;
      statusBaru: TagihanSantri['status'];
    }>;
  } | null>(null);

  // Restore unpaid bills modal after revoke
  const [restoreModal, setRestoreModal] = useState<{
    beasiswa: Beasiswa;
    bills: TagihanSantri[];
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lemb, ta, bs, sn, kl, bi, tg] = await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getActiveTahunAjaran(),
        repo.list('beasiswa'),
        repo.list('santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('master_biaya'),
        repo.list('tagihan_santri'),
      ]);
      setLembaga(lemb);
      setActiveTa(ta);
      setBeasiswaAll(bs);
      setSantriAll(sn);
      setKelasList(kl);
      setBiayaList(bi);
      setTagihanAll(tg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );
  const biayaMap = useMemo(
    () => new Map(biayaList.map((b) => [b.id, b])),
    [biayaList]
  );

  const scopedBeasiswa = useMemo(
    () =>
      beasiswaAll
        .filter((b) => b.unit_gender === effectiveUnit)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [beasiswaAll, effectiveUnit]
  );

  const summary = useMemo(() => {
    const aktif = scopedBeasiswa.filter(
      (b) => b.status === 'AKTIF' && !isBeasiswaKedaluwarsa(b, activeTa)
    );
    const pending = scopedBeasiswa.filter(
      (b) => b.status === 'MENUNGGU_PERSETUJUAN'
    );
    const recipients = new Set(aktif.map((b) => b.santri_id)).size;
    const totalDibebaskan = tagihanAll
      .filter((t) => t.unit_gender === effectiveUnit && t.status !== 'DIBATALKAN')
      .reduce((s, t) => s + t.potongan_beasiswa, 0);

    return {
      aktifCount: aktif.length,
      recipientsCount: recipients,
      pendingCount: pending.length,
      totalDibebaskan,
    };
  }, [scopedBeasiswa, activeTa, tagihanAll, effectiveUnit]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedBeasiswa.filter((b) => {
      if (filterStatus !== 'ALL' && b.status !== filterStatus) return false;
      if (!q) return true;
      const s = santriMap.get(b.santri_id);
      return (
        b.no_sk.toLowerCase().includes(q) ||
        b.alasan.toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q)
      );
    });
  }, [scopedBeasiswa, filterStatus, search, santriMap]);

  const openCreateForm = () => {
    setEditingTarget(null);
    setSelectedSantri(null);
    setTipePotongan('BEBAS_PENUH');
    setNilaiPotongan(100);
    setCakupanBiayaIds(biayaList.filter((b) => b.kode === 'SPP').map((b) => b.id));
    setAlasan('');
    setNoSk('');
    setMasaBerlaku('TAHUN_AJARAN');
    setFormOpen(true);
  };

  const openEditForm = (b: Beasiswa) => {
    setEditingTarget(b);
    setSelectedSantri(santriMap.get(b.santri_id) ?? null);
    setTipePotongan(b.tipe_potongan);
    setNilaiPotongan(b.nilai_potongan);
    setCakupanBiayaIds(b.cakupan_biaya_ids);
    setAlasan(b.alasan);
    setNoSk(b.no_sk);
    setMasaBerlaku(b.masa_berlaku);
    setFormOpen(true);
  };

  const offerApplyToOpenBills = async (beasiswa: Beasiswa) => {
    const items = await pembayaranService.previewApplyBeasiswaKeTagihan(
      beasiswa.id
    );
    if (items.length > 0) {
      setApplyModal({ beasiswa, items });
    }
  };

  const handleSaveBeasiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSantri) {
      showToast({ type: 'warning', title: 'Pilih santri penerima beasiswa' });
      return;
    }
    setSaving(true);
    try {
      if (editingTarget) {
        await pembayaranService.updateBeasiswa(
          editingTarget.id,
          {
            tipe_potongan: tipePotongan,
            nilai_potongan:
              tipePotongan === 'BEBAS_PENUH' ? 100 : nilaiPotongan,
            cakupan_biaya_ids: cakupanBiayaIds,
            alasan,
            no_sk: noSk,
            masa_berlaku: masaBerlaku,
          },
          adminSession
        );
        showToast({ type: 'success', title: 'Data beasiswa diperbarui' });
        setFormOpen(false);
        await loadData();
      } else {
        const created = await pembayaranService.ajukanAtauBuatBeasiswa(
          {
            santri: selectedSantri,
            tipe_potongan: tipePotongan,
            nilai_potongan:
              tipePotongan === 'BEBAS_PENUH' ? 100 : nilaiPotongan,
            cakupan_biaya_ids: cakupanBiayaIds,
            alasan,
            no_sk: noSk,
            masa_berlaku: masaBerlaku,
          },
          adminSession
        );
        showToast({
          type: 'success',
          title:
            created.status === 'AKTIF'
              ? 'Beasiswa langsung diaktifkan'
              : 'Pengajuan beasiswa dikirim ke Pembayaran Umum / Super Admin',
        });
        setFormOpen(false);
        await loadData();
        if (created.status === 'AKTIF') {
          await offerApplyToOpenBills(created);
        }
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan beasiswa',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (b: Beasiswa) => {
    try {
      const updated = await pembayaranService.approveBeasiswa(
        b.id,
        adminSession
      );
      showToast({
        type: 'success',
        title: `Beasiswa ${updated.no_sk} disetujui`,
      });
      await loadData();
      await offerApplyToOpenBills(updated);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyetujui',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleExportExcel = () => {
    exportToExcel({
      fileName: `Laporan_Beasiswa_${effectiveUnit}_${new Date().toISOString().slice(0, 10)}`,
      sheetName: `Beasiswa ${effectiveUnit}`,
      columns: [
        { key: 'No_SK', header: 'No. SK' },
        { key: 'NIS', header: 'NIS' },
        { key: 'Nama_Santri', header: 'Nama Santri' },
        { key: 'Unit', header: 'Unit' },
        { key: 'Tipe_Potongan', header: 'Tipe Potongan' },
        { key: 'Nilai', header: 'Nilai Potongan' },
        { key: 'Cakupan', header: 'Cakupan Biaya' },
        { key: 'Masa_Berlaku', header: 'Masa Berlaku' },
        { key: 'Status', header: 'Status' },
        { key: 'Alasan', header: 'Alasan' },
        { key: 'Diajukan_Oleh', header: 'Diajukan Oleh' },
        { key: 'Disetujui_Oleh', header: 'Disetujui Oleh' },
      ],
      rows: filteredList.map((b) => {
        const s = santriMap.get(b.santri_id);
        return {
          No_SK: b.no_sk,
          NIS: s?.nis ?? '-',
          Nama_Santri: s?.nama ?? b.santri_id,
          Unit: b.unit_gender,
          Tipe_Potongan: b.tipe_potongan,
          Nilai: b.nilai_potongan,
          Cakupan: b.cakupan_biaya_ids
            .map((id) => biayaMap.get(id)?.kode ?? id)
            .join(', '),
          Masa_Berlaku: b.masa_berlaku,
          Status: isBeasiswaKedaluwarsa(b, activeTa) ? 'KEDALUWARSA' : b.status,
          Alasan: b.alasan,
          Diajukan_Oleh: b.diajukan_oleh,
          Disetujui_Oleh: b.approved_by ?? '-',
        };
      }),
    });
  };

  const handlePrintPdf = async () => {
    if (!lembaga) return;
    await generateLaporanTablePDF({
      lembaga,
      title: `LAPORAN BEASISWA & PENGECUALIAN BIAYA — UNIT ${effectiveUnit}`,
      subtitle: `Total Data: ${filteredList.length} • Tahun Ajaran ${
        activeTa?.nama ?? '2026/2027'
      }`,
      orientation: 'landscape',
      headers: [
        'No',
        'No. SK',
        'Santri (NIS)',
        'Potongan',
        'Cakupan Pos',
        'Masa Berlaku',
        'Status',
        'Alasan',
      ],
      rows: filteredList.map((b, idx) => {
        const s = santriMap.get(b.santri_id);
        return [
          idx + 1,
          b.no_sk,
          s ? `${toUpperName(s.nama)} (${s.nis})` : b.santri_id,
          b.tipe_potongan === 'BEBAS_PENUH'
            ? 'Bebas 100%'
            : b.tipe_potongan === 'PERSENTASE'
              ? `${b.nilai_potongan}%`
              : formatRupiah(b.nilai_potongan),
          b.cakupan_biaya_ids
            .map((id) => biayaMap.get(id)?.kode ?? id)
            .join(', '),
          b.masa_berlaku,
          isBeasiswaKedaluwarsa(b, activeTa) ? 'KEDALUWARSA' : b.status,
          b.alasan,
        ];
      }),
      fileName: `Laporan_Beasiswa_${effectiveUnit}.pdf`,
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`BEASISWA & KERINGANAN • UNIT ${effectiveUnit}`}
        title="Beasiswa & Pengecualian Biaya"
        subtitle={
          canApprove
            ? 'Otoritas Penuh: pengajuan yang Anda buat langsung aktif, serta berwenang menyetujui atau menolak usulan unit Putra/Putri.'
            : 'Pengajuan beasiswa dari unit Anda berstatus Menunggu Persetujuan Pembayaran Umum / Super Admin.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(adminSession?.role === 'SUPER_ADMIN' ||
              adminSession?.role === 'PEMBAYARAN_UMUM') && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={(u) => setActiveUnitGender(u)}
              />
            )}
            <Button
              size="sm"
              variant="accent"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateForm}
            >
              {canApprove ? '+ Buat Beasiswa Baru' : '+ Ajukan Beasiswa Baru'}
            </Button>
          </div>
        }
      />

      {/* 4 Kartu Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Beasiswa Aktif"
          value={summary.aktifCount}
          icon={<Award className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Santri Penerima"
          value={summary.recipientsCount}
          icon={<Users className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Menunggu Persetujuan"
          value={summary.pendingCount}
          icon={<Clock className="h-5 w-5 text-warning" />}
          onClick={() => setFilterStatus('MENUNGGU_PERSETUJUAN')}
        />
        <MetricTile
          label="Total Nilai Dibebaskan"
          value={formatRupiah(summary.totalDibebaskan)}
          icon={<BadgePercent className="h-5 w-5 text-primary" />}
        />
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterBar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari santri, NIS, No. SK, atau alasan..."
              className="w-full sm:w-72"
            />
            <Select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'ALL' | StatusBeasiswa)
              }
              options={[
                { value: 'ALL', label: 'Semua Status' },
                { value: 'AKTIF', label: 'Aktif' },
                { value: 'MENUNGGU_PERSETUJUAN', label: 'Menunggu Persetujuan' },
                { value: 'DITOLAK', label: 'Ditolak' },
                { value: 'DICABUT', label: 'Dicabut' },
              ]}
            />
          </FilterBar>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={handleExportExcel}
            >
              Ekspor Excel
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => void handlePrintPdf()}
            >
              Laporan Beasiswa (PDF)
            </Button>
          </div>
        </div>

        <DataTable
          loading={loading}
          data={filteredList}
          emptyTitle={`Belum ada data beasiswa Unit ${effectiveUnit}`}
          emptyDescription="Klik tombol '+ Ajukan Beasiswa Baru' untuk menerbitkan keringanan biaya ber-SK."
          columns={[
            {
              key: 'santri',
              header: 'Santri & NIS',
              render: (b) => {
                const s = santriMap.get(b.santri_id);
                return s ? (
                  <div>
                    <p className="font-bold text-ink">{toUpperName(s.nama)}</p>
                    <p className="text-xs text-muted">
                      NIS {s.nis} • {kelasMap.get(s.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                ) : (
                  <span className="text-xs text-muted">{b.santri_id}</span>
                );
              },
            },
            {
              key: 'potongan',
              header: 'Tipe & Nilai Potongan',
              render: (b) => (
                <div>
                  <StatusBadge
                    status=""
                    variant={
                      b.tipe_potongan === 'BEBAS_PENUH'
                        ? 'lime'
                        : b.tipe_potongan === 'PERSENTASE'
                          ? 'info'
                          : 'neutral'
                    }
                    label={
                      b.tipe_potongan === 'BEBAS_PENUH'
                        ? 'BEBAS PENUH (100%)'
                        : b.tipe_potongan === 'PERSENTASE'
                          ? `DISKON ${b.nilai_potongan}%`
                          : `POTONGAN ${formatRupiah(b.nilai_potongan)}`
                    }
                  />
                </div>
              ),
            },
            {
              key: 'cakupan',
              header: 'Cakupan Biaya',
              render: (b) => (
                <div className="flex flex-wrap gap-1">
                  {b.cakupan_biaya_ids.map((id) => (
                    <StatusBadge
                      key={id}
                      status=""
                      variant="neutral"
                      label={biayaMap.get(id)?.kode ?? id}
                    />
                  ))}
                </div>
              ),
            },
            {
              key: 'sk',
              header: 'Alasan & No. SK',
              render: (b) => (
                <div className="max-w-xs">
                  <p className="font-mono text-xs font-extrabold text-primary">
                    {b.no_sk}
                  </p>
                  <p className="text-xs text-ink truncate" title={b.alasan}>
                    {b.alasan}
                  </p>
                  <p className="text-[11px] text-muted">
                    Pengaju: {b.diajukan_oleh}
                  </p>
                </div>
              ),
            },
            {
              key: 'berlaku',
              header: 'Masa Berlaku',
              render: (b) => {
                const expired = isBeasiswaKedaluwarsa(b, activeTa);
                return (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-ink">
                      {b.masa_berlaku === 'PERMANEN'
                        ? 'Permanen'
                        : 'Tahun Ajaran'}
                    </span>
                    {expired && (
                      <div>
                        <StatusBadge
                          status=""
                          variant="warning"
                          label="Kedaluwarsa"
                        />
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              key: 'status',
              header: 'Status',
              render: (b) => <StatusBadge status={b.status} />,
            },
          ]}
          rowActions={(b) => (
            <div className="flex items-center justify-end gap-1">
              {b.status === 'MENUNGGU_PERSETUJUAN' && canApprove && (
                <>
                  <Button
                    size="sm"
                    variant="primary"
                    title="Setujui Beasiswa"
                    onClick={() => void handleApprove(b)}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    title="Tolak Pengajuan"
                    onClick={() => setRejectTarget(b)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
              {b.status === 'AKTIF' && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Terapkan ke tagihan terbuka"
                  onClick={() => void offerApplyToOpenBills(b)}
                >
                  <Sparkles className="h-4 w-4 text-primary" />
                </Button>
              )}
              {(b.status === 'AKTIF' || b.status === 'MENUNGGU_PERSETUJUAN') && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Edit"
                  onClick={() => openEditForm(b)}
                >
                  <Edit3 className="h-4 w-4" />
                </Button>
              )}
              {b.status === 'AKTIF' && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Cabut Beasiswa"
                  onClick={() => setCabutTarget(b)}
                >
                  <ShieldX className="h-4 w-4 text-critical" />
                </Button>
              )}
            </div>
          )}
        />
      </Card>

      {/* FORM AJUKAN / BUAT / EDIT BEASISWA */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={
          editingTarget
            ? `Edit Beasiswa ${editingTarget.no_sk}`
            : canApprove
              ? 'Buat Beasiswa Resmi (Langsung Aktif)'
              : 'Ajukan Beasiswa Baru'
        }
        subtitle={`Santri penerima terfilter Unit ${effectiveUnit}.`}
        size="lg"
      >
        <form onSubmit={handleSaveBeasiswa} className="space-y-4">
          {!editingTarget ? (
            <div className="space-y-2">
              <SantriQuickFind
                label={`Cari & Pilih Santri (${effectiveUnit})`}
                selectedSantri={selectedSantri}
                onSelect={setSelectedSantri}
                onClear={() => setSelectedSantri(null)}
              />
              {selectedSantri && (
                <div className="rounded-base bg-hover/60 border border-primary/25 p-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-ink">
                      {toUpperName(selectedSantri.nama)}
                    </p>
                    <p className="text-xs text-muted">
                      NIS {selectedSantri.nis} •{' '}
                      {kelasMap.get(selectedSantri.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                  <GenderBadge kategori={selectedSantri.unit_gender} />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-base bg-canvas p-3 border border-line text-sm font-bold text-ink">
              {toUpperName(selectedSantri?.nama ?? editingTarget.santri_id)}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Tipe Potongan"
              value={tipePotongan}
              onChange={(e) => {
                const next = e.target.value as TipePotonganBeasiswa;
                setTipePotongan(next);
                if (next === 'PERSENTASE') setNilaiPotongan(50);
                else if (next === 'NOMINAL') setNilaiPotongan(100000);
              }}
              options={[
                { value: 'BEBAS_PENUH', label: 'Bebas Penuh (100%)' },
                { value: 'PERSENTASE', label: 'Potongan Persentase (%)' },
                { value: 'NOMINAL', label: 'Potongan Nominal Tetap (Rp)' },
              ]}
            />
            {tipePotongan === 'PERSENTASE' && (
              <Input
                label="Persentase Potongan (1 - 100%)"
                type="number"
                min={1}
                max={100}
                value={String(nilaiPotongan)}
                onChange={(e) => setNilaiPotongan(Number(e.target.value))}
                required
              />
            )}
            {tipePotongan === 'NOMINAL' && (
              <CurrencyInput
                label="Nominal Potongan"
                value={nilaiPotongan}
                onChange={setNilaiPotongan}
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink">
              Cakupan Pos Biaya
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-base border border-line p-3 max-h-40 overflow-y-auto">
              {biayaList.map((b) => (
                <label
                  key={b.id}
                  className="flex items-center gap-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cakupanBiayaIds.includes(b.id)}
                    onChange={(e) =>
                      setCakupanBiayaIds((prev) =>
                        e.target.checked
                          ? [...prev, b.id]
                          : prev.filter((x) => x !== b.id)
                      )
                    }
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="font-bold text-ink">{b.kode}</span>
                  <span className="text-muted truncate">{b.nama_biaya}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nomor SK Beasiswa"
              value={noSk}
              onChange={(e) => setNoSk(e.target.value.toUpperCase())}
              placeholder="Mis. 042/SK-BEA/YWHI/2026"
              required
            />
            <Select
              label="Masa Berlaku"
              value={masaBerlaku}
              onChange={(e) =>
                setMasaBerlaku(e.target.value as MasaBerlakuBeasiswa)
              }
              options={[
                { value: 'TAHUN_AJARAN', label: 'Tahun Ajaran Aktif' },
                { value: 'PERMANEN', label: 'Permanen Selama Mondok' },
              ]}
            />
          </div>

          <Textarea
            label="Alasan / Keterangan Beasiswa"
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Mis. Santri yatim / Hafidz 30 Juz / Putra pengurus aktif"
            rows={2}
            required
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              {editingTarget
                ? 'Simpan Perubahan'
                : canApprove
                  ? 'Terbitkan Beasiswa Aktif'
                  : 'Kirim Pengajuan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* REASON MODAL TOLAK PENGAJUAN */}
      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Tolak Pengajuan Beasiswa ${rejectTarget?.no_sk ?? ''}`}
        description="Masukkan alasan penolakan pengajuan beasiswa."
        confirmLabel="Tolak Beasiswa"
        onConfirm={async (reason) => {
          if (!rejectTarget) return;
          try {
            await pembayaranService.rejectBeasiswa(
              rejectTarget.id,
              reason,
              adminSession
            );
            showToast({ type: 'info', title: 'Pengajuan beasiswa ditolak' });
            setRejectTarget(null);
            await loadData();
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Gagal menolak',
              description: err instanceof Error ? err.message : undefined,
            });
          }
        }}
      />

      {/* REASON MODAL CABUT BEASISWA */}
      <ReasonModal
        open={Boolean(cabutTarget)}
        onClose={() => setCabutTarget(null)}
        title={`Cabut Beasiswa ${cabutTarget?.no_sk ?? ''}`}
        description="Pencabutan beasiswa tidak menghapus arsip riwayat SK, dan penerbitan tagihan baru akan memakai tarif penuh."
        confirmLabel="Ya, Cabut Beasiswa"
        onConfirm={async (reason) => {
          if (!cabutTarget) return;
          const revoked = await pembayaranService.cabutBeasiswa(
            cabutTarget.id,
            reason,
            adminSession
          );
          showToast({ type: 'info', title: 'Beasiswa dicabut' });
          setCabutTarget(null);
          await loadData();

          const restorable =
            await pembayaranService.previewPulihkanTagihanDariBeasiswa(
              revoked.id
            );
          if (restorable.length > 0) {
            setRestoreModal({ beasiswa: revoked, bills: restorable });
          }
        }}
      />

      {/* MODAL TERAPKAN KE TAGIHAN TERBUKA */}
      <Modal
        open={Boolean(applyModal)}
        onClose={() => setApplyModal(null)}
        title="Terapkan Beasiswa ke Tagihan Belum Dibayar?"
        subtitle={`Ditemukan ${applyModal?.items.length ?? 0} tagihan terbuka yang sesuai cakupan SK ${applyModal?.beasiswa.no_sk ?? ''}.`}
        size="lg"
      >
        {applyModal && (
          <div className="space-y-4">
            <div className="rounded-base border border-line overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-canvas border-b border-line">
                  <tr>
                    <th className="px-3 py-2 text-left">Tagihan</th>
                    <th className="px-3 py-2 text-right">Sisa Saat Ini</th>
                    <th className="px-3 py-2 text-right">Potongan</th>
                    <th className="px-3 py-2 text-right">Sisa Setelah Diskon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {applyModal.items.map((it) => (
                    <tr key={it.tagihan.id}>
                      <td className="px-3 py-2">
                        <p className="font-bold text-ink">
                          {it.tagihan.nama_tagihan_lengkap}
                        </p>
                        <p className="font-mono text-[11px] text-muted">
                          {it.tagihan.no_tagihan}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatRupiah(it.tagihan.sisa)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">
                        -{formatRupiah(it.potonganBaru)}
                      </td>
                      <td className="px-3 py-2 text-right font-extrabold text-ink">
                        {formatRupiah(it.sisaBaru)}{' '}
                        <span className="text-[10px] text-muted">
                          ({it.statusBaru})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="ghost" onClick={() => setApplyModal(null)}>
                Lewati (Untuk Periode Berikutnya Saja)
              </Button>
              <Button
                variant="primary"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
                onClick={async () => {
                  const count =
                    await pembayaranService.applyBeasiswaKeTagihanTerbuka(
                      applyModal.beasiswa.id,
                      adminSession
                    );
                  showToast({
                    type: 'success',
                    title: `${count} tagihan terbuka berhasil disesuaikan`,
                  });
                  setApplyModal(null);
                  await loadData();
                }}
              >
                Terapkan ke {applyModal.items.length} Tagihan
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL PULIHKAN TAGIHAN SETELAH CABUT BEASISWA */}
      <Modal
        open={Boolean(restoreModal)}
        onClose={() => setRestoreModal(null)}
        title="Pulihkan Nominal Tagihan yang Belum Dibayar?"
        subtitle={`Ada ${restoreModal?.bills.length ?? 0} tagihan belum terbayar yang masih memiliki potongan dari SK ${restoreModal?.beasiswa.no_sk ?? ''}.`}
      >
        {restoreModal && (
          <div className="space-y-4">
            <div className="space-y-2">
              {restoreModal.bills.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-base border border-line p-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-ink">
                      {t.nama_tagihan_lengkap}
                    </p>
                    <p className="text-muted">{t.no_tagihan}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-primary">
                      Dipulihkan ke {formatRupiah(t.nominal_awal)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="ghost" onClick={() => setRestoreModal(null)}>
                Biarkan Saja
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const cnt =
                    await pembayaranService.pulihkanTagihanDariBeasiswa(
                      restoreModal.beasiswa.id,
                      adminSession
                    );
                  showToast({
                    type: 'success',
                    title: `${cnt} tagihan dipulihkan ke tarif awal`,
                  });
                  setRestoreModal(null);
                  await loadData();
                }}
              >
                Pulihkan Nominal Tagihan
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
