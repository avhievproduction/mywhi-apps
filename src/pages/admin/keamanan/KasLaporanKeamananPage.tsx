import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  HeartHandshake,
  MessageCircle,
  Printer,
  ShieldX,
  Trash2,
  Wallet,
} from 'lucide-react';
import { StrukThermalPreview } from '@/components/print';
import {
  Button,
  Card,
  ConfirmModal,
  ConfirmVoidModal,
  CurrencyInput,
  DataTable,
  DateRangeInput,
  FilterBar,
  GenderBadge,
  MetricTile,
  Modal,
  MoneyText,
  ProgressBar,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
  UnitSwitcher,
  WaComposeModal,
} from '@/components/shared';
import { filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { keamananService } from '@/services/keamanan.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  KeamananDenda,
  KeamananPelanggaran,
  Kelas,
  LembagaSettings,
  Santri,
  UnitGender,
} from '@/types';
import { buildDendaReceipt } from '@/utils/bluetooth.printer';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
} from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

export const KasLaporanKeamananPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [dendaList, setDendaList] = useState<KeamananDenda[]>([]);
  const [pelanggaranList, setPelanggaranList] = useState<KeamananPelanggaran[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');

  // Action Modals
  const [payTarget, setPayTarget] = useState<KeamananDenda | null>(null);
  const [reliefTarget, setReliefTarget] = useState<KeamananDenda | null>(null);
  const [reliefAmount, setReliefAmount] = useState(0);
  const [reliefReason, setReliefReason] = useState('');
  const [voidTarget, setVoidTarget] = useState<KeamananDenda | null>(null);
  const [hardDelTarget, setHardDelTarget] = useState<KeamananDenda | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<KeamananDenda | null>(null);
  const [waData, setWaData] = useState<{ wa: string; msg: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, dnd, plg, snt, kls] = await Promise.all([
      settingsService.getLembagaSettings(),
      repo.list('keamanan_denda', {
        orderBy: { field: 'created_at', direction: 'desc' },
      }),
      repo.list('keamanan_pelanggaran'),
      repo.list('santri'),
      repo.list('kelas'),
    ]);
    setLembaga(lem);
    setDendaList(dnd);
    setPelanggaranList(plg);
    setSantriAll(snt);
    setKelasList(kls);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const effectiveUnit: UnitGender = useMemo(() => {
    if (!adminSession) return activeUnitGender;
    if (adminSession.role === 'KEAMANAN_PUTRA') return 'PUTRA';
    if (adminSession.role === 'KEAMANAN_PUTRI') return 'PUTRI';
    return activeUnitGender;
  }, [adminSession, activeUnitGender]);

  // Isolasi mutlak Putra vs Putri
  const scopedDenda = useMemo(() => {
    if (!adminSession) return dendaList;
    if (adminSession.role === 'SUPER_ADMIN') {
      return dendaList.filter((d) => d.unit_gender === effectiveUnit);
    }
    return filterByRoleScope(dendaList, adminSession.role, effectiveUnit);
  }, [dendaList, adminSession, effectiveUnit]);

  const scopedPelanggaran = useMemo(() => {
    if (!adminSession) return pelanggaranList;
    if (adminSession.role === 'SUPER_ADMIN') {
      return pelanggaranList.filter((p) => p.unit_gender === effectiveUnit);
    }
    return filterByRoleScope(pelanggaranList, adminSession.role, effectiveUnit);
  }, [pelanggaranList, adminSession, effectiveUnit]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedDenda.filter((d) => {
      if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
      const s = santriMap.get(d.santri_id);
      if (filterKelas !== 'ALL' && s?.kelas_id !== filterKelas) return false;
      const dt = d.created_at.slice(0, 10);
      if (dateStart && dt < dateStart) return false;
      if (dateEnd && dt > dateEnd) return false;
      if (!q) return true;
      return (
        d.no_kwitansi_denda.toLowerCase().includes(q) ||
        d.keterangan.toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q)
      );
    });
  }, [
    scopedDenda,
    filterStatus,
    filterKelas,
    dateStart,
    dateEnd,
    search,
    santriMap,
  ]);

  // KPIs per unit
  const kpi = useMemo(() => {
    const nonVoid = filtered.filter((d) => d.status !== 'VOID');
    const totalTagihan = nonVoid.reduce((s, d) => s + d.nominal_awal, 0);
    const totalMasuk = nonVoid
      .filter((d) => d.status === 'LUNAS')
      .reduce((s, d) => s + d.nominal_akhir, 0);
    const totalBelumLunas = nonVoid
      .filter((d) => d.status === 'BELUM_LUNAS')
      .reduce((s, d) => s + d.nominal_akhir, 0);
    const totalDibebaskan = nonVoid.reduce(
      (s, d) => s + d.nominal_potongan,
      0
    );
    return { totalTagihan, totalMasuk, totalBelumLunas, totalDibebaskan };
  }, [filtered]);

  // Monthly Trend & Top 5 Violations
  const monthlyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of scopedDenda) {
      if (d.status === 'VOID') continue;
      const ym = d.created_at.slice(0, 7);
      map.set(ym, (map.get(ym) ?? 0) + d.nominal_akhir);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6);
  }, [scopedDenda]);

  const top5Pelanggaran = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of scopedPelanggaran) {
      map.set(p.jenis_pelanggaran, (map.get(p.jenis_pelanggaran) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [scopedPelanggaran]);

  const receiptBuilder = useMemo(() => {
    if (!receiptTarget || !lembaga) return null;
    const s = santriMap.get(receiptTarget.santri_id);
    return buildDendaReceipt({
      lembaga: { namaPesantren: lembaga.nama_pesantren },
      noKwitansi: receiptTarget.no_kwitansi_denda,
      waktuISO: receiptTarget.paid_at ?? receiptTarget.created_at,
      petugas: adminSession?.nama_tampil ?? 'PETUGAS KEAMANAN',
      santriNama: s?.nama ?? receiptTarget.santri_id,
      santriNis: s?.nis ?? '-',
      keterangan: receiptTarget.keterangan,
      nominalAwal: receiptTarget.nominal_awal,
      potongan: receiptTarget.nominal_potongan,
      nominalAkhir: receiptTarget.nominal_akhir,
    });
  }, [receiptTarget, lembaga, santriMap, adminSession]);

  const openWaDenda = (d: KeamananDenda) => {
    const s = santriMap.get(d.santri_id);
    if (!s) return;
    const msg = renderWaTemplate('NOTIFIKASI_DENDA', {
      nama: s.nama,
      kelas: kelasMap.get(s.kelas_id ?? '') ?? '-',
      no_transaksi: d.no_kwitansi_denda,
      rincian: `${d.keterangan} (Status: ${d.status})`,
      total: d.nominal_akhir,
      tanggal: formatTanggalID(d.paid_at ?? d.created_at),
    });
    setWaData({ wa: s.no_wa_wali, msg });
  };

  const maxMonthlyVal = Math.max(1, ...monthlyTrend.map(([, v]) => v));
  const maxTopCount = Math.max(1, ...top5Pelanggaran.map(([, c]) => c));

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        title={`Kas & Laporan Denda Keamanan — Unit ${effectiveUnit}`}
        description="Pembukuan kas denda Keamanan mandiri dan terpisah mutlak Putra vs Putri."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {adminSession?.role === 'SUPER_ADMIN' && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={setActiveUnitGender}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() =>
                exportToExcel({
                  fileName: `Kas_Denda_Keamanan_${effectiveUnit}.xlsx`,
                  sheetName: 'Kas Denda',
                  columns: [
                    { key: 'no', header: 'No Kwitansi', width: 18, formatter: (d) => d.no_kwitansi_denda },
                    { key: 'nis', header: 'NIS', width: 12, formatter: (d) => santriMap.get(d.santri_id)?.nis ?? '-' },
                    { key: 'nama', header: 'Nama Santri', width: 26, formatter: (d) => santriMap.get(d.santri_id)?.nama ?? '-' },
                    { key: 'ket', header: 'Keterangan', width: 32, formatter: (d) => d.keterangan },
                    { key: 'awal', header: 'Denda Awal', width: 14, formatter: (d) => d.nominal_awal },
                    { key: 'pot', header: 'Potongan', width: 14, formatter: (d) => d.nominal_potongan },
                    { key: 'akhir', header: 'Tagihan Akhir', width: 14, formatter: (d) => d.nominal_akhir },
                    { key: 'status', header: 'Status', width: 16, formatter: (d) => d.status },
                  ],
                  rows: filtered,
                })
              }
            >
              Ekspor Excel
            </Button>
            {lembaga && (
              <Button
                size="sm"
                leftIcon={<FileDown className="h-4 w-4" />}
                onClick={() =>
                  void generateLaporanTablePDF({
                    lembaga,
                    title: `LAPORAN KAS DENDA KEAMANAN — UNIT ${effectiveUnit}`,
                    subtitle: `Kas Masuk: ${formatRupiah(kpi.totalMasuk)} • Belum Lunas: ${formatRupiah(kpi.totalBelumLunas)}`,
                    orientation: 'landscape',
                    headers: ['No Kwitansi', 'Santri', 'Keterangan', 'Awal', 'Potongan', 'Akhir', 'Status'],
                    rows: filtered.map((d) => [
                      d.no_kwitansi_denda,
                      santriMap.get(d.santri_id)?.nama ?? d.santri_id,
                      d.keterangan,
                      formatRupiah(d.nominal_awal),
                      formatRupiah(d.nominal_potongan),
                      formatRupiah(d.nominal_akhir),
                      d.status,
                    ]),
                    fileName: `Laporan_Kas_Keamanan_${effectiveUnit}.pdf`,
                  })
                }
              >
                Cetak PDF
              </Button>
            )}
          </div>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label={`Total Tagihan (${effectiveUnit})`}
          value={<MoneyText amount={kpi.totalTagihan} />}
          icon={<Wallet className="h-5 w-5" />}
        />
        <MetricTile
          label="Total Kas Denda Masuk"
          value={<MoneyText amount={kpi.totalMasuk} tone="primary" />}
          icon={<Banknote className="h-5 w-5" />}
        />
        <MetricTile
          label="Denda Belum Lunas"
          value={<MoneyText amount={kpi.totalBelumLunas} tone="danger" />}
          icon={<ShieldX className="h-5 w-5" />}
        />
        <MetricTile
          label="Total Keringanan / Bebas"
          value={<MoneyText amount={kpi.totalDibebaskan} tone="muted" />}
          icon={<HeartHandshake className="h-5 w-5" />}
        />
      </div>

      {/* Filter */}
      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari No. DND, nama santri, keterangan..."
          className="w-full sm:w-64"
        />
        <div className="w-44">
          <Select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'BELUM_LUNAS', label: 'Belum Lunas' },
              { value: 'LUNAS', label: 'Lunas' },
              { value: 'DIBEBASKAN', label: 'Dibebaskan' },
              { value: 'VOID', label: 'Void' },
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-44">
          <Select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Kelas' },
              ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <DateRangeInput
          startDate={dateStart}
          endDate={dateEnd}
          onChange={(s, e) => {
            setDateStart(s);
            setDateEnd(e);
          }}
        />
      </FilterBar>

      {/* Tabel Tagihan & Kas Denda */}
      <DataTable
        data={filtered}
        loading={loading}
        emptyTitle="Belum ada tagihan denda keamanan"
        emptyDescription={`Data tagihan denda untuk unit ${effectiveUnit} akan tampil di sini.`}
        columns={[
          {
            key: 'no_kwitansi_denda',
            header: 'No. Kwitansi',
            sortable: true,
            render: (d) => (
              <div>
                <p className="font-mono font-bold text-primary">
                  {d.no_kwitansi_denda}
                </p>
                <p className="text-[11px] text-muted">
                  {formatTanggalWaktuWIB(d.created_at)}
                </p>
              </div>
            ),
          },
          {
            key: 'santri',
            header: 'Santri',
            render: (d) => {
              const s = santriMap.get(d.santri_id);
              return (
                <div>
                  <p className="font-bold text-ink">{s?.nama ?? d.santri_id}</p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="font-mono text-xs text-muted">
                      {s?.nis ?? '-'}
                    </span>
                    <GenderBadge kategori={d.unit_gender} />
                  </div>
                </div>
              );
            },
          },
          {
            key: 'keterangan',
            header: 'Sumber & Keterangan',
            render: (d) => (
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-ink">{d.keterangan}</p>
                {d.alasan_keringanan && (
                  <p className="text-primary">
                    Keringanan: {d.alasan_keringanan}
                  </p>
                )}
                {d.alasan_void && (
                  <p className="text-critical">Alasan Void: {d.alasan_void}</p>
                )}
              </div>
            ),
          },
          {
            key: 'nominal_akhir',
            header: 'Nominal',
            align: 'right',
            render: (d) => (
              <div className="text-right">
                <MoneyText
                  amount={d.nominal_akhir}
                  tone={d.status === 'LUNAS' ? 'primary' : 'default'}
                />
                {d.nominal_potongan > 0 && (
                  <p className="text-[10px] text-muted line-through">
                    {formatRupiah(d.nominal_awal)}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (d) => <StatusBadge status={d.status} />,
          },
        ]}
        rowActions={(d) => (
          <>
            {d.status === 'BELUM_LUNAS' && (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => setPayTarget(d)}
                >
                  Bayar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setReliefTarget(d);
                    setReliefAmount(0);
                    setReliefReason('');
                  }}
                >
                  Keringanan
                </Button>
              </>
            )}
            {(d.status === 'LUNAS' || d.status === 'BELUM_LUNAS') && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => setReceiptTarget(d)}
                >
                  Struk
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                  onClick={() => openWaDenda(d)}
                >
                  WA
                </Button>
              </>
            )}
            {d.status !== 'VOID' && (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setVoidTarget(d)}
              >
                Void
              </Button>
            )}
            {d.status === 'VOID' && adminSession?.role === 'SUPER_ADMIN' && (
              <Button
                size="sm"
                variant="danger"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => setHardDelTarget(d)}
              >
                Hapus
              </Button>
            )}
          </>
        )}
      />

      {/* Grafik Tren Denda & 5 Pelanggaran Terbanyak */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <SectionHeader title={`Tren Denda per Bulan (${effectiveUnit})`} />
          {monthlyTrend.length === 0 ? (
            <p className="text-xs text-muted">Belum ada data denda.</p>
          ) : (
            <div className="space-y-2.5">
              {monthlyTrend.map(([ym, total]) => (
                <div key={ym} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{ym}</span>
                    <MoneyText amount={total} tone="primary" />
                  </div>
                  <ProgressBar
                    value={Math.round((total / maxMonthlyVal) * 100)}
                    showPercent={false}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <SectionHeader title={`5 Jenis Pelanggaran Terbanyak (${effectiveUnit})`} />
          {top5Pelanggaran.length === 0 ? (
            <p className="text-xs text-muted">Belum ada data pelanggaran.</p>
          ) : (
            <div className="space-y-2.5">
              {top5Pelanggaran.map(([jenis, count]) => (
                <div key={jenis} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span className="truncate">{jenis}</span>
                    <span className="text-primary shrink-0">{count} kasus</span>
                  </div>
                  <ProgressBar
                    value={Math.round((count / maxTopCount) * 100)}
                    showPercent={false}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Modals */}
      <ConfirmModal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        variant="primary"
        title={`Terima Pembayaran Denda — ${payTarget?.no_kwitansi_denda ?? ''}`}
        description={`Catat pelunasan penuh sebesar ${formatRupiah(
          payTarget?.nominal_akhir ?? 0
        )} ke Kas Keamanan Unit ${effectiveUnit}?`}
        confirmLabel="Terima Pelunasan"
        onConfirm={async () => {
          if (!payTarget) return;
          const updated = await keamananService.bayarDenda(
            payTarget.id,
            adminSession
          );
          showToast({
            type: 'success',
            title: 'Denda Lunas',
            description: `${updated.no_kwitansi_denda} masuk kas keamanan.`,
          });
          setPayTarget(null);
          setReceiptTarget(updated);
          await loadData();
        }}
      />

      <Modal
        open={Boolean(reliefTarget)}
        onClose={() => setReliefTarget(null)}
        title={`Keringanan / Bebas Denda — ${reliefTarget?.no_kwitansi_denda ?? ''}`}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setReliefTarget(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              disabled={!reliefReason.trim() || reliefAmount <= 0}
              onClick={async () => {
                if (!reliefTarget) return;
                await keamananService.keringananDenda(
                  reliefTarget.id,
                  reliefAmount,
                  reliefReason,
                  adminSession
                );
                showToast({ type: 'success', title: 'Keringanan Denda Disimpan' });
                setReliefTarget(null);
                await loadData();
              }}
            >
              Simpan Keringanan
            </Button>
          </>
        }
      >
        {reliefTarget && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-base bg-canvas p-3 text-xs border border-line">
              <span>Denda Awal:</span>
              <MoneyText amount={reliefTarget.nominal_awal} />
            </div>
            <CurrencyInput
              label="Nominal Potongan Keringanan"
              value={reliefAmount}
              onChange={(v) => setReliefAmount(Math.min(reliefTarget.nominal_awal, v))}
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReliefAmount(reliefTarget.nominal_awal)}
              >
                Bebaskan 100% (Gratis)
              </Button>
            </div>
            <Textarea
              label="Alasan Keringanan / Pembebasan"
              requiredMark
              placeholder="Wajib diisi untuk audit..."
              value={reliefReason}
              onChange={(e) => setReliefReason(e.target.value)}
            />
          </div>
        )}
      </Modal>

      <ConfirmVoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        docNumber={voidTarget?.no_kwitansi_denda ?? ''}
        summaryText={voidTarget?.keterangan}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          await keamananService.voidDenda(voidTarget.id, alasan, adminSession);
          showToast({ type: 'warning', title: 'Tagihan Denda Di-Void' });
          setVoidTarget(null);
          await loadData();
        }}
      />

      <ConfirmModal
        open={Boolean(hardDelTarget)}
        onClose={() => setHardDelTarget(null)}
        title="Hapus Permanen Transaksi Void (Super Admin)"
        description={`Hapus permanen data VOID ${hardDelTarget?.no_kwitansi_denda}? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={async () => {
          if (!hardDelTarget) return;
          const res = await keamananService.hardDeleteVoidDenda(
            hardDelTarget.id,
            adminSession
          );
          if (!res.ok) {
            showToast({ type: 'error', title: 'Ditolak', description: res.error });
          } else {
            showToast({ type: 'success', title: 'Data Void Dihapus Permanen' });
            await loadData();
          }
          setHardDelTarget(null);
        }}
      />

      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title={`Struk Kas Keamanan — ${receiptTarget?.no_kwitansi_denda ?? ''}`}
        size="sm"
        footer={
          <Button size="sm" onClick={() => setReceiptTarget(null)}>
            Tutup
          </Button>
        }
      >
        {receiptBuilder && (
          <StrukThermalPreview
            builder={receiptBuilder}
            fileName={`Struk_${receiptTarget?.no_kwitansi_denda ?? 'Denda'}.pdf`}
          />
        )}
      </Modal>

      <WaComposeModal
        open={Boolean(waData)}
        onClose={() => setWaData(null)}
        title="Kirim Info Denda Keamanan ke Wali"
        initialWa={waData?.wa ?? ''}
        initialMessage={waData?.msg ?? ''}
      />
    </div>
  );
};
