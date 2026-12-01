import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgePercent,
  CheckCircle2,
  FileBarChart,
  FileSpreadsheet,
  PiggyBank,
  Printer,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Button,
  Card,
  CurrencyInput,
  DataTable,
  DateRangeInput,
  FilterBar,
  HeroCard,
  MetricTile,
  MoneyText,
  SectionHeader,
  StatusBadge,
  Tabs,
  UnitSwitcher,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import {
  computeTotalPotongTarik,
  tabunganService,
} from '@/services/tabungan.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Kelas,
  LembagaSettings,
  Santri,
  TabunganMutasi,
  TabunganRekening,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';

type LaporanTabTab = 'saldo' | 'admin';

export const LaporanTabunganPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;
  const canEditTarif =
    adminSession?.role === 'SUPER_ADMIN' ||
    adminSession?.role === 'TABUNGAN_UMUM';

  const [tab, setTab] = useState<LaporanTabTab>('saldo');
  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [rekeningAll, setRekeningAll] = useState<TabunganRekening[]>([]);
  const [mutasiAll, setMutasiAll] = useState<TabunganMutasi[]>([]);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Pengaturan tarif admin, saldo endap & batas tarik harian
  const [tarifAdmin, setTarifAdmin] = useState(2000);
  const [saldoEndapMin, setSaldoEndapMin] = useState(0);
  const [batasTarikHarian, setBatasTarikHarian] = useState(0);
  const [savingSettings, setSavingSettings] = useState(false);

  // Rekonsiliasi saldo state
  const [reconcileResult, setReconcileResult] = useState<{
    checkedCount: number;
    mismatchCount: number;
    mismatches: Array<{
      rekening: TabunganRekening;
      saldoTercatat: number;
      saldoMutasi: number;
      selisih: number;
    }>;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lem, sys, sn, kl, rk, mt] = await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        repo.list('santri'),
        repo.list('kelas'),
        repo.list('tabungan_rekening'),
        repo.list('tabungan_mutasi'),
      ]);
      setLembaga(lem);
      setSantriAll(sn);
      setKelasList(kl);
      setRekeningAll(rk);
      setMutasiAll(mt);
      if (sys) {
        setTarifAdmin(sys.tarif_admin_tabungan ?? 2000);
        setSaldoEndapMin(sys.saldo_endap_minimum_tabungan ?? 0);
        setBatasTarikHarian(sys.batas_tarik_harian_tabungan ?? 0);
      }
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

  // Scoped strictly Putra vs Putri
  const activeRek = useMemo(
    () =>
      rekeningAll.filter(
        (r) => r.unit_gender === effectiveUnit && r.status === 'AKTIF'
      ),
    [rekeningAll, effectiveUnit]
  );

  const validMutasiScoped = useMemo(
    () =>
      mutasiAll.filter(
        (m) => m.unit_gender === effectiveUnit && m.status === 'VALID'
      ),
    [mutasiAll, effectiveUnit]
  );

  const periodMutasi = useMemo(
    () =>
      validMutasiScoped.filter((m) => {
        const d = m.waktu_transaksi.slice(0, 10);
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      }),
    [validMutasiScoped, startDate, endDate]
  );

  const summary = useMemo(() => {
    const danaMengendap = activeRek.reduce((s, r) => s + r.saldo_terkini, 0);
    const totalSetor = periodMutasi
      .filter((m) => m.jenis_aliran === 'SETOR')
      .reduce((s, m) => s + m.nominal_kotor, 0);
    const totalTarik = periodMutasi
      .filter((m) => m.jenis_aliran === 'TARIK')
      .reduce((s, m) => s + m.nominal_kotor, 0);
    const totalAdmin = periodMutasi
      .filter((m) => m.jenis_aliran === 'TARIK')
      .reduce((s, m) => s + m.biaya_admin, 0);
    return { danaMengendap, totalSetor, totalTarik, totalAdmin };
  }, [activeRek, periodMutasi]);

  // Per-santri table: saldo awal periode, setor, tarik, admin, saldo akhir
  const perSantriRows = useMemo(() => {
    return activeRek.map((rek) => {
      const s = santriMap.get(rek.santri_id);
      const allForRek = validMutasiScoped.filter((m) => m.rekening_id === rek.id);
      const beforePeriod = startDate
        ? allForRek.filter((m) => m.waktu_transaksi.slice(0, 10) < startDate)
        : [];
      const inPeriod = allForRek.filter((m) => {
        const d = m.waktu_transaksi.slice(0, 10);
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      });

      const saldoAwal = beforePeriod.reduce(
        (acc, m) =>
          acc +
          (m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin)),
        0
      );
      const setor = inPeriod
        .filter((m) => m.jenis_aliran === 'SETOR')
        .reduce((acc, m) => acc + m.nominal_kotor, 0);
      const tarik = inPeriod
        .filter((m) => m.jenis_aliran === 'TARIK')
        .reduce((acc, m) => acc + m.nominal_kotor, 0);
      const admin = inPeriod
        .filter((m) => m.jenis_aliran === 'TARIK')
        .reduce((acc, m) => acc + m.biaya_admin, 0);
      const saldoAkhir = endDate ? saldoAwal + setor - tarik - admin : rek.saldo_terkini;

      return {
        id: rek.id,
        santriNama: toUpperName(s?.nama ?? rek.santri_id),
        nis: s?.nis ?? '-',
        kelas: kelasMap.get(s?.kelas_id ?? '') ?? '-',
        saldoAwal,
        setor,
        tarik,
        admin,
        saldoAkhir,
      };
    });
  }, [activeRek, validMutasiScoped, santriMap, kelasMap, startDate, endDate]);

  // Grafik tren harian
  const dailyTrendData = useMemo(() => {
    const map = new Map<string, { tanggal: string; setor: number; tarik: number }>();
    for (const m of periodMutasi) {
      const tgl = m.waktu_transaksi.slice(0, 10);
      const cur = map.get(tgl) ?? {
        tanggal: formatTanggalID(tgl).slice(0, 6),
        setor: 0,
        tarik: 0,
      };
      if (m.jenis_aliran === 'SETOR') cur.setor += m.nominal_kotor;
      else cur.tarik += m.nominal_kotor;
      map.set(tgl, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [periodMutasi]);

  // Rincian biaya admin
  const adminTxRows = useMemo(
    () =>
      periodMutasi
        .filter((m) => m.jenis_aliran === 'TARIK' && m.biaya_admin > 0)
        .sort((a, b) => b.waktu_transaksi.localeCompare(a.waktu_transaksi)),
    [periodMutasi]
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTarif) return;
    setSavingSettings(true);
    try {
      await settingsService.updateSystemSettings({
        tarif_admin_tabungan: Math.max(0, Math.round(tarifAdmin)),
        saldo_endap_minimum_tabungan: Math.max(0, Math.round(saldoEndapMin)),
        batas_tarik_harian_tabungan: Math.max(0, Math.round(batasTarikHarian)),
      });
      await auditService.logActivity({
        kategori_actor: 'ADMIN_PENGURUS',
        role: adminSession?.role ?? 'SUPER_ADMIN',
        actor_id: adminSession?.user_id ?? 'system',
        actor_nama: adminSession?.nama_tampil ?? 'ADMIN',
        modul: 'TABUNGAN',
        aksi: 'UBAH_ATURAN_TABUNGAN',
        detail: `Mengubah tarif admin=${formatRupiah(
          tarifAdmin
        )}, saldo endap=${formatRupiah(saldoEndapMin)}, batas tarik harian=${formatRupiah(
          batasTarikHarian
        )}.`,
      });
      showToast({
        type: 'success',
        title: 'Pengaturan tabungan disimpan',
        description: 'Perubahan berlaku untuk transaksi penarikan berikutnya.',
      });
      await loadData();
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCheckKonsistensi = async () => {
    const res = await tabunganService.cekKonsistensiSaldo(effectiveUnit);
    setReconcileResult(res);
    showToast({
      type: res.mismatchCount === 0 ? 'success' : 'warning',
      title:
        res.mismatchCount === 0
          ? `Semua ${res.checkedCount} rekening konsisten 100%`
          : `Ditemukan ${res.mismatchCount} selisih saldo rekening`,
    });
  };

  const handleExportExcel = () => {
    if (tab === 'admin') {
      exportToExcel({
        fileName: `Rekap_Biaya_Admin_Tabungan_${effectiveUnit}`,
        sheetName: `Admin Tabungan ${effectiveUnit}`,
        columns: [
          { key: 'Kode_TX', header: 'ID Transaksi' },
          { key: 'Waktu_WIB', header: 'Waktu WIB' },
          { key: 'NIS', header: 'NIS' },
          { key: 'Nama_Santri', header: 'Nama Santri' },
          { key: 'Nominal_Tarik', header: 'Nominal Tarik' },
          { key: 'Biaya_Admin', header: 'Pendapatan Admin' },
          { key: 'Petugas', header: 'Petugas' },
        ],
        rows: adminTxRows.map((m) => {
          const s = santriMap.get(m.santri_id);
          return {
            Kode_TX: m.kode_transaksi,
            Waktu_WIB: formatTanggalWaktuWIB(m.waktu_transaksi),
            NIS: s?.nis ?? '-',
            Nama_Santri: toUpperName(s?.nama ?? m.santri_id),
            Nominal_Tarik: m.nominal_kotor,
            Biaya_Admin: m.biaya_admin,
            Petugas: m.petugas_nama,
          };
        }),
      });
      return;
    }

    exportToExcel({
      fileName: `Laporan_Tabungan_Santri_${effectiveUnit}`,
      sheetName: `Tabungan ${effectiveUnit}`,
      columns: [
        { key: 'NIS', header: 'NIS' },
        { key: 'Nama_Santri', header: 'Nama Santri' },
        { key: 'Kelas', header: 'Kelas' },
        { key: 'Saldo_Awal', header: 'Saldo Awal Periode' },
        { key: 'Total_Setor', header: 'Setor (+)' },
        { key: 'Total_Tarik', header: 'Tarik (-)' },
        { key: 'Biaya_Admin', header: 'Biaya Admin' },
        { key: 'Saldo_Akhir', header: 'Saldo Akhir' },
      ],
      rows: perSantriRows.map((r) => ({
        NIS: r.nis,
        Nama_Santri: r.santriNama,
        Kelas: r.kelas,
        Saldo_Awal: r.saldoAwal,
        Total_Setor: r.setor,
        Total_Tarik: r.tarik,
        Biaya_Admin: r.admin,
        Saldo_Akhir: r.saldoAkhir,
      })),
    });
  };

  const handlePrintPdf = async () => {
    if (!lembaga) return;
    if (tab === 'admin') {
      await generateLaporanTablePDF({
        lembaga,
        title: `REKAP BIAYA ADMIN TABUNGAN — UNIT ${effectiveUnit}`,
        subtitle: `Total Akumulasi Pendapatan Admin: ${formatRupiah(
          summary.totalAdmin
        )} • ${adminTxRows.length} Penarikan`,
        orientation: 'portrait',
        headers: ['No', 'Kode TX', 'Waktu WIB', 'Santri', 'Tarik', 'Admin'],
        rows: adminTxRows.map((m, idx) => {
          const s = santriMap.get(m.santri_id);
          return [
            idx + 1,
            m.kode_transaksi,
            formatTanggalWaktuWIB(m.waktu_transaksi),
            toUpperName(s?.nama ?? m.santri_id),
            formatRupiah(m.nominal_kotor),
            formatRupiah(m.biaya_admin),
          ];
        }),
        fileName: `Rekap_Biaya_Admin_${effectiveUnit}.pdf`,
      });
      return;
    }

    await generateLaporanTablePDF({
      lembaga,
      title: `LAPORAN TABUNGAN SANTRI — UNIT ${effectiveUnit}`,
      subtitle: `Total Dana Mengendap: ${formatRupiah(
        summary.danaMengendap
      )} • Setor: ${formatRupiah(summary.totalSetor)} • Tarik: ${formatRupiah(
        summary.totalTarik
      )}`,
      orientation: 'landscape',
      headers: [
        'No',
        'NIS',
        'Nama Santri',
        'Kelas',
        'Saldo Awal',
        'Setor (+)',
        'Tarik (-)',
        'Admin',
        'Saldo Akhir',
      ],
      rows: perSantriRows.map((r, idx) => [
        idx + 1,
        r.nis,
        r.santriNama,
        r.kelas,
        formatRupiah(r.saldoAwal),
        formatRupiah(r.setor),
        formatRupiah(r.tarik),
        formatRupiah(r.admin),
        formatRupiah(r.saldoAkhir),
      ]),
      fileName: `Laporan_Tabungan_${effectiveUnit}.pdf`,
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`PEMBUKUAN TABUNGAN • UNIT ${effectiveUnit}`}
        title="Laporan & Pembukuan Tabungan Santri"
        subtitle="Laporan dana mengendap, rekap setoran/penarikan, rekonsiliasi saldo otomatis, serta pendapatan biaya admin operasional."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(adminSession?.role === 'SUPER_ADMIN' ||
              adminSession?.role === 'TABUNGAN_UMUM') && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={(u) => {
                  setActiveUnitGender(u);
                  setReconcileResult(null);
                }}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              className="bg-white/10 text-white border-white/30 hover:bg-white/20"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={handleExportExcel}
            >
              Ekspor Excel
            </Button>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => void handlePrintPdf()}
            >
              Cetak PDF
            </Button>
          </div>
        }
      />

      <Card>
        <FilterBar>
          <DateRangeInput
            startDate={startDate}
            endDate={endDate}
            onChange={(s, e) => {
              setStartDate(s);
              setEndDate(e);
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ShieldCheck className="h-4 w-4" />}
            onClick={() => void handleCheckKonsistensi()}
          >
            Cek Konsistensi Saldo
          </Button>
        </FilterBar>
      </Card>

      {reconcileResult && (
        <Card
          className={
            reconcileResult.mismatchCount === 0
              ? 'border-primary/30 bg-hover/60'
              : 'border-critical/40 bg-critical-bg/40'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-ink">
              <CheckCircle2
                className={`h-5 w-5 ${
                  reconcileResult.mismatchCount === 0
                    ? 'text-primary'
                    : 'text-critical'
                }`}
              />
              <span>
                Rekonsiliasi {reconcileResult.checkedCount} rekening aktif Unit{' '}
                {effectiveUnit}:{' '}
                {reconcileResult.mismatchCount === 0
                  ? 'Semua saldo konsisten dengan jumlah mutasi valid.'
                  : `${reconcileResult.mismatchCount} rekening mengalami selisih saldo!`}
              </span>
            </div>
            {reconcileResult.mismatchCount > 0 && (
              <Button
                size="sm"
                variant="danger"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={async () => {
                  for (const mm of reconcileResult.mismatches) {
                    await tabunganService.rekalkulasiSaldo(
                      mm.rekening.id,
                      adminSession
                    );
                  }
                  showToast({
                    type: 'success',
                    title: 'Seluruh selisih saldo telah diperbaiki otomatis',
                  });
                  await loadData();
                  await handleCheckKonsistensi();
                }}
              >
                Perbaiki Semua Selisih
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* 4 Kartu Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label={`Total Dana Mengendap (${effectiveUnit})`}
          value={formatRupiah(summary.danaMengendap)}
          sublabel={`${activeRek.length} rekening aktif`}
          icon={<PiggyBank className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Total Setoran Periode"
          value={formatRupiah(summary.totalSetor)}
          icon={<ArrowDownLeft className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Total Penarikan Periode"
          value={formatRupiah(summary.totalTarik)}
          icon={<ArrowUpRight className="h-5 w-5 text-critical" />}
        />
        <MetricTile
          label="Akumulasi Biaya Admin"
          value={formatRupiah(summary.totalAdmin)}
          sublabel="Kas operasional kasir/ustaz"
          icon={<BadgePercent className="h-5 w-5 text-primary" />}
        />
      </div>

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as LaporanTabTab)}
        items={[
          {
            id: 'saldo',
            label: 'Laporan Tabungan Santri',
            badge: perSantriRows.length,
            icon: <FileBarChart className="h-4 w-4" />,
          },
          {
            id: 'admin',
            label: 'Rekap Biaya Admin & Pengaturan',
            badge: adminTxRows.length,
            icon: <BadgePercent className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: LAPORAN TABUNGAN SANTRI */}
      {tab === 'saldo' && (
        <div className="space-y-5">
          {dailyTrendData.length > 0 && (
            <Card className="space-y-3">
              <SectionHeader
                title={`Grafik Tren Setoran vs Penarikan — Unit ${effectiveUnit}`}
                description="Pergerakkan transaksi masuk dan keluar harian tabungan santri."
              />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyTrendData}
                    margin={{ top: 10, right: 16, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE4" />
                    <XAxis dataKey="tanggal" tick={{ fontSize: 12 }} />
                    <YAxis
                      tickFormatter={(v: number) =>
                        v >= 1_000_000
                          ? `${(v / 1_000_000).toFixed(1)}jt`
                          : `${Math.round(v / 1000)}rb`
                      }
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(val) => formatRupiah(Number(val ?? 0))}
                    />
                    <Legend />
                    <Bar
                      dataKey="setor"
                      name="Setoran (+)"
                      fill="#1B7E3C"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="tarik"
                      name="Penarikan (-)"
                      fill="#DC2626"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Card>
            <DataTable
              loading={loading}
              data={perSantriRows}
              emptyTitle={`Belum ada rekening aktif Unit ${effectiveUnit}`}
              columns={[
                {
                  key: 'santri',
                  header: 'Nasabah Santri',
                  render: (r) => (
                    <div>
                      <p className="font-bold text-ink">{r.santriNama}</p>
                      <p className="text-xs text-muted">
                        NIS {r.nis} • {r.kelas}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'awal',
                  header: 'Saldo Awal Periode',
                  align: 'right',
                  render: (r) => formatRupiah(r.saldoAwal),
                },
                {
                  key: 'setor',
                  header: 'Setor (+)',
                  align: 'right',
                  render: (r) => (
                    <span className="font-bold text-primary">
                      +{formatRupiah(r.setor)}
                    </span>
                  ),
                },
                {
                  key: 'tarik',
                  header: 'Tarik (-)',
                  align: 'right',
                  render: (r) => (
                    <span className="font-bold text-critical">
                      -{formatRupiah(r.tarik)}
                    </span>
                  ),
                },
                {
                  key: 'admin',
                  header: 'Biaya Admin',
                  align: 'right',
                  render: (r) => formatRupiah(r.admin),
                },
                {
                  key: 'akhir',
                  header: 'Saldo Akhir',
                  align: 'right',
                  render: (r) => (
                    <MoneyText
                      amount={r.saldoAkhir}
                      tone="primary"
                      className="font-extrabold"
                    />
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* TAB 2: REKAP BIAYA ADMIN & PENGATURAN TARIF */}
      {tab === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" />
              <div>
                <h4 className="text-sm font-extrabold text-tertiary">
                  Pengaturan Aturan & Tarif Admin Tabungan
                </h4>
                <p className="text-xs text-muted">
                  Hanya Super Admin dan Tabungan Umum yang berwenang mengubah; berlaku untuk penarikan berikutnya.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3">
              <CurrencyInput
                label="Tarif Biaya Admin per Penarikan"
                value={tarifAdmin}
                onChange={setTarifAdmin}
                disabled={!canEditTarif}
              />
              <CurrencyInput
                label="Saldo Endap Minimum (Default Rp 0)"
                value={saldoEndapMin}
                onChange={setSaldoEndapMin}
                disabled={!canEditTarif}
              />
              <CurrencyInput
                label="Batas Tarik Harian (0 = Tanpa Batas)"
                value={batasTarikHarian}
                onChange={setBatasTarikHarian}
                disabled={!canEditTarif}
              />

              {canEditTarif ? (
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingSettings}
                  className="w-full"
                >
                  Simpan Pengaturan Tabungan
                </Button>
              ) : (
                <StatusBadge
                  status=""
                  variant="neutral"
                  label="Hanya baca (Otoritas Tabungan Umum / Super Admin)"
                />
              )}
            </form>
          </Card>

          <Card className="lg:col-span-7 space-y-4">
            <SectionHeader
              title={`Rincian Pemotongan Biaya Admin — Unit ${effectiveUnit}`}
              description={`Total akumulasi pendapatan admin operasional kasir/ustaz: ${formatRupiah(
                summary.totalAdmin
              )}`}
            />
            <DataTable
              loading={loading}
              data={adminTxRows}
              emptyTitle="Belum ada transaksi penarikan berbiaya admin"
              columns={[
                {
                  key: 'kode',
                  header: 'Kode TX',
                  render: (m) => (
                    <span className="font-mono text-xs font-bold text-primary">
                      {m.kode_transaksi}
                    </span>
                  ),
                },
                {
                  key: 'waktu',
                  header: 'Waktu WIB',
                  render: (m) => (
                    <span className="text-xs text-muted">
                      {formatTanggalWaktuWIB(m.waktu_transaksi)}
                    </span>
                  ),
                },
                {
                  key: 'santri',
                  header: 'Santri',
                  render: (m) =>
                    toUpperName(santriMap.get(m.santri_id)?.nama ?? m.santri_id),
                },
                {
                  key: 'tarik',
                  header: 'Ditarik',
                  align: 'right',
                  render: (m) => formatRupiah(m.nominal_kotor),
                },
                {
                  key: 'admin',
                  header: 'Biaya Admin',
                  align: 'right',
                  render: (m) => (
                    <MoneyText amount={m.biaya_admin} tone="primary" />
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}
    </div>
  );
};
