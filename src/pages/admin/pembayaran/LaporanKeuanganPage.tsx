import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Banknote,
  BarChart3,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Printer,
  QrCode,
  Receipt,
  TrendingUp,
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
  EmptyState,
  FilterBar,
  HeroCard,
  Input,
  MetricTile,
  MoneyText,
  ProgressBar,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  UnitSwitcher,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Beasiswa,
  Kelas,
  LembagaSettings,
  MasterBiaya,
  MetodePembayaran,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Santri,
  TagihanSantri,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import {
  generateBeritaAcaraKasPDF,
  generateLaporanTablePDF,
} from '@/utils/pdf.generator';

type LaporanTab = 'kas' | 'piutang' | 'realisasi' | 'beasiswa' | 'tutupkas';

export const LaporanKeuanganPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;

  const [tab, setTab] = useState<LaporanTab>('kas');
  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);
  const [trxAll, setTrxAll] = useState<PembayaranTransaksi[]>([]);
  const [itemsAll, setItemsAll] = useState<PembayaranTransaksiItem[]>([]);
  const [beasiswaAll, setBeasiswaAll] = useState<Beasiswa[]>([]);

  // Global Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterMetode, setFilterMetode] = useState<'ALL' | MetodePembayaran>(
    'ALL'
  );
  const [filterKasir, setFilterKasir] = useState('ALL');

  // Chart grouping toggle in Tab 3
  const [chartMode, setChartMode] = useState<'POS' | 'BULAN'>('POS');

  // Kas Harian & Tutup Kas state in Tab 5
  const [kasTanggal, setKasTanggal] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [kasPetugas, setKasPetugas] = useState('ALL');
  const [uangFisik, setUangFisik] = useState(0);
  const [penerimaNama, setPenerimaNama] = useState('BENDAHARA UTAMA YAYASAN');
  const [tutupKasCatatan, setTutupKasCatatan] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lemb, sn, kl, bi, tg, tx, txi, bs] = await Promise.all([
        settingsService.getLembagaSettings(),
        repo.list('santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('master_biaya'),
        repo.list('tagihan_santri'),
        repo.list('pembayaran_transaksi'),
        repo.list('pembayaran_transaksi_item'),
        repo.list('beasiswa'),
      ]);
      setLembaga(lemb);
      setSantriAll(sn);
      setKelasList(kl);
      setBiayaList(bi);
      setTagihanAll(tg);
      setTrxAll(tx);
      setItemsAll(txi);
      setBeasiswaAll(bs);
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

  // Scoped strictly to Putra vs Putri
  const scopedTrxAll = useMemo(
    () =>
      trxAll
        .filter((t) => {
          if (t.unit_gender !== effectiveUnit) return false;
          const dateOnly = t.waktu_bayar.slice(0, 10);
          if (startDate && dateOnly < startDate) return false;
          if (endDate && dateOnly > endDate) return false;
          if (filterMetode !== 'ALL' && t.metode !== filterMetode) return false;
          if (filterKasir !== 'ALL' && t.petugas_nama !== filterKasir)
            return false;
          return true;
        })
        .sort((a, b) => b.waktu_bayar.localeCompare(a.waktu_bayar)),
    [trxAll, effectiveUnit, startDate, endDate, filterMetode, filterKasir]
  );

  const validTrx = useMemo(
    () => scopedTrxAll.filter((t) => t.status === 'VALID'),
    [scopedTrxAll]
  );
  const voidTrx = useMemo(
    () => scopedTrxAll.filter((t) => t.status === 'VOID'),
    [scopedTrxAll]
  );

  const kasirOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        trxAll
          .filter((t) => t.unit_gender === effectiveUnit)
          .map((t) => t.petugas_nama)
      )
    );
    return names.map((n) => ({ value: n, label: n }));
  }, [trxAll, effectiveUnit]);

  // 4 Kartu Ringkasan (VOID EXCLUDED!)
  const netSummary = useMemo(() => {
    const totalBersih = validTrx.reduce((s, t) => s + t.total_nominal, 0);
    const tunai = validTrx
      .filter((t) => t.metode === 'TUNAI')
      .reduce((s, t) => s + t.total_nominal, 0);
    const transfer = validTrx
      .filter((t) => t.metode === 'TRANSFER_BANK')
      .reduce((s, t) => s + t.total_nominal, 0);
    const qris = validTrx
      .filter((t) => t.metode === 'QRIS_DIGITAL')
      .reduce((s, t) => s + t.total_nominal, 0);
    return { totalBersih, tunai, transfer, qris };
  }, [validTrx]);

  // Tab 2: Piutang & Aging (0-30, 31-60, >60 hari)
  const openPiutang = useMemo(() => {
    const todayMs = new Date(new Date().toISOString().slice(0, 10)).getTime();
    return tagihanAll
      .filter(
        (t) =>
          t.unit_gender === effectiveUnit &&
          (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
      )
      .map((t) => {
        const dueMs = new Date(t.jatuh_tempo).getTime();
        const ageDays = Number.isNaN(dueMs)
          ? 0
          : Math.max(0, Math.floor((todayMs - dueMs) / (1000 * 60 * 60 * 24)));
        const bucket: '0-30' | '31-60' | '>60' =
          ageDays <= 30 ? '0-30' : ageDays <= 60 ? '31-60' : '>60';
        return { ...t, ageDays, bucket };
      })
      .sort((a, b) => b.ageDays - a.ageDays);
  }, [tagihanAll, effectiveUnit]);

  const agingSummary = useMemo(() => {
    const b0 = openPiutang
      .filter((t) => t.bucket === '0-30')
      .reduce((s, t) => s + t.sisa, 0);
    const b31 = openPiutang
      .filter((t) => t.bucket === '31-60')
      .reduce((s, t) => s + t.sisa, 0);
    const b60 = openPiutang
      .filter((t) => t.bucket === '>60')
      .reduce((s, t) => s + t.sisa, 0);
    return { b0, b31, b60, total: b0 + b31 + b60 };
  }, [openPiutang]);

  // Tab 3: Tagihan vs Realisasi (per Pos Biaya & Per Bulan)
  const realisasiPerPos = useMemo(() => {
    const scopedBills = tagihanAll.filter(
      (t) => t.unit_gender === effectiveUnit && t.status !== 'DIBATALKAN'
    );
    return biayaList.map((b) => {
      const bills = scopedBills.filter((t) => t.biaya_id === b.id);
      const targetAwal = bills.reduce((s, t) => s + t.nominal_awal, 0);
      const potongan = bills.reduce((s, t) => s + t.potongan_beasiswa, 0);
      const tagihanBersih = bills.reduce((s, t) => s + t.nominal_tagihan, 0);
      const realisasi = bills.reduce((s, t) => s + t.terbayar, 0);
      const piutang = bills.reduce((s, t) => s + t.sisa, 0);
      const pct =
        tagihanBersih > 0 ? Math.round((realisasi / tagihanBersih) * 100) : 0;
      return {
        id: b.id,
        name: b.kode,
        namaBiaya: b.nama_biaya,
        targetAwal,
        potongan,
        tagihanBersih,
        realisasi,
        piutang,
        pct,
      };
    });
  }, [tagihanAll, biayaList, effectiveUnit]);

  const realisasiPerBulan = useMemo(() => {
    const scopedBills = tagihanAll.filter(
      (t) => t.unit_gender === effectiveUnit && t.status !== 'DIBATALKAN'
    );
    const map = new Map<
      string,
      { name: string; tagihanBersih: number; realisasi: number }
    >();
    for (const t of scopedBills) {
      const key = t.periode_key;
      const cur = map.get(key) ?? { name: key, tagihanBersih: 0, realisasi: 0 };
      cur.tagihanBersih += t.nominal_tagihan;
      cur.realisasi += t.terbayar;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [tagihanAll, effectiveUnit]);

  // Tab 4: Beasiswa & Keringanan
  const scopedBeasiswa = useMemo(
    () => beasiswaAll.filter((b) => b.unit_gender === effectiveUnit),
    [beasiswaAll, effectiveUnit]
  );

  // Tab 5: Kas Harian & Serah Terima
  const kasHarianTrx = useMemo(
    () =>
      trxAll.filter((t) => {
        if (t.unit_gender !== effectiveUnit || t.status !== 'VALID')
          return false;
        if (kasTanggal && t.waktu_bayar.slice(0, 10) !== kasTanggal)
          return false;
        if (kasPetugas !== 'ALL' && t.petugas_nama !== kasPetugas) return false;
        return true;
      }),
    [trxAll, effectiveUnit, kasTanggal, kasPetugas]
  );

  const kasHarianStats = useMemo(() => {
    const tunai = kasHarianTrx
      .filter((t) => t.metode === 'TUNAI')
      .reduce((s, t) => s + t.total_nominal, 0);
    const transfer = kasHarianTrx
      .filter((t) => t.metode === 'TRANSFER_BANK')
      .reduce((s, t) => s + t.total_nominal, 0);
    const qris = kasHarianTrx
      .filter((t) => t.metode === 'QRIS_DIGITAL')
      .reduce((s, t) => s + t.total_nominal, 0);
    return {
      tunai,
      transfer,
      qris,
      count: kasHarianTrx.length,
      selisih: uangFisik - tunai,
    };
  }, [kasHarianTrx, uangFisik]);

  const handleExportExcel = () => {
    if (tab === 'piutang') {
      exportToExcel({
        fileName: `Laporan_Piutang_${effectiveUnit}`,
        sheetName: `Piutang ${effectiveUnit}`,
        columns: [
          { key: 'No_Tagihan', header: 'No. Tagihan' },
          { key: 'NIS', header: 'NIS' },
          { key: 'Nama_Santri', header: 'Nama Santri' },
          { key: 'Kelas', header: 'Kelas' },
          { key: 'Unit', header: 'Unit' },
          { key: 'Tagihan', header: 'Tagihan' },
          { key: 'Jatuh_Tempo', header: 'Jatuh Tempo' },
          { key: 'Umur_Hari', header: 'Umur (Hari)' },
          { key: 'Kategori_Umur', header: 'Kategori Umur' },
          { key: 'Sisa_Piutang', header: 'Sisa Piutang' },
        ],
        rows: openPiutang.map((t) => {
          const s = santriMap.get(t.santri_id);
          return {
            No_Tagihan: t.no_tagihan,
            NIS: s?.nis ?? '-',
            Nama_Santri: s?.nama ?? '-',
            Kelas: kelasMap.get(s?.kelas_id ?? '') ?? '-',
            Unit: t.unit_gender,
            Tagihan: t.nama_tagihan_lengkap,
            Jatuh_Tempo: t.jatuh_tempo,
            Umur_Hari: t.ageDays,
            Kategori_Umur: `${t.bucket} hari`,
            Sisa_Piutang: t.sisa,
          };
        }),
      });
      return;
    }

    if (tab === 'realisasi') {
      exportToExcel({
        fileName: `Laporan_Tagihan_vs_Realisasi_${effectiveUnit}`,
        sheetName: `Realisasi ${effectiveUnit}`,
        columns: [
          { key: 'Pos', header: 'Kode Pos' },
          { key: 'Nama_Biaya', header: 'Nama Biaya' },
          { key: 'Tagihan_Awal', header: 'Tagihan Awal' },
          { key: 'Potongan_Beasiswa', header: 'Potongan Beasiswa' },
          { key: 'Tagihan_Bersih', header: 'Tagihan Bersih' },
          { key: 'Realisasi_Masuk', header: 'Realisasi Masuk' },
          { key: 'Sisa_Piutang', header: 'Sisa Piutang' },
          { key: 'Persentase_Realisasi', header: '% Realisasi' },
        ],
        rows: realisasiPerPos.map((r) => ({
          Pos: r.name,
          Nama_Biaya: r.namaBiaya,
          Tagihan_Awal: r.targetAwal,
          Potongan_Beasiswa: r.potongan,
          Tagihan_Bersih: r.tagihanBersih,
          Realisasi_Masuk: r.realisasi,
          Sisa_Piutang: r.piutang,
          Persentase_Realisasi: `${r.pct}%`,
        })),
      });
      return;
    }

    exportToExcel({
      fileName: `Laporan_Penerimaan_Kas_${effectiveUnit}`,
      sheetName: `Kas ${effectiveUnit}`,
      columns: [
        { key: 'No_Transaksi', header: 'No. Transaksi' },
        { key: 'Waktu_WIB', header: 'Waktu WIB' },
        { key: 'Unit', header: 'Unit' },
        { key: 'NIS', header: 'NIS' },
        { key: 'Nama_Santri', header: 'Nama Santri' },
        { key: 'Metode', header: 'Metode' },
        { key: 'Kasir', header: 'Kasir' },
        { key: 'Nominal', header: 'Nominal' },
        { key: 'Status', header: 'Status' },
        { key: 'Catatan', header: 'Catatan' },
      ],
      rows: validTrx.map((t) => {
        const s = santriMap.get(t.santri_id);
        return {
          No_Transaksi: t.no_transaksi,
          Waktu_WIB: formatTanggalWaktuWIB(t.waktu_bayar),
          Unit: t.unit_gender,
          NIS: s?.nis ?? '-',
          Nama_Santri: s?.nama ?? '-',
          Metode: t.metode,
          Kasir: t.petugas_nama,
          Nominal: t.total_nominal,
          Status: t.status,
          Catatan: t.catatan ?? '-',
        };
      }),
    });
  };

  const handleExportPdf = async () => {
    if (!lembaga) return;
    if (tab === 'piutang') {
      await generateLaporanTablePDF({
        lembaga,
        title: `LAPORAN PIUTANG & TUNGGAKAN — UNIT ${effectiveUnit}`,
        subtitle: `Total Piutang Terbuka: ${formatRupiah(
          agingSummary.total
        )} • 0-30 hr: ${formatRupiah(
          agingSummary.b0
        )} • 31-60 hr: ${formatRupiah(agingSummary.b31)} • >60 hr: ${formatRupiah(
          agingSummary.b60
        )}`,
        orientation: 'landscape',
        headers: ['No', 'INV', 'Santri', 'Biaya', 'Tempo', 'Umur', 'Sisa'],
        rows: openPiutang.map((t, idx) => {
          const s = santriMap.get(t.santri_id);
          return [
            idx + 1,
            t.no_tagihan,
            s ? `${toUpperName(s.nama)} (${s.nis})` : t.santri_id,
            t.nama_tagihan_lengkap,
            formatTanggalID(t.jatuh_tempo),
            `${t.ageDays} hr`,
            formatRupiah(t.sisa),
          ];
        }),
        fileName: `Laporan_Piutang_${effectiveUnit}.pdf`,
      });
      return;
    }

    await generateLaporanTablePDF({
      lembaga,
      title: `LAPORAN PENERIMAAN KAS PENDIDIKAN — UNIT ${effectiveUnit}`,
      subtitle: `Total Penerimaan Bersih (VALID): ${formatRupiah(
        netSummary.totalBersih
      )} • Tunai: ${formatRupiah(netSummary.tunai)} • Transfer: ${formatRupiah(
        netSummary.transfer
      )} • QRIS: ${formatRupiah(netSummary.qris)}`,
      orientation: 'landscape',
      headers: ['No', 'No. Transaksi', 'Waktu WIB', 'Santri', 'Metode', 'Kasir', 'Nominal'],
      rows: validTrx.map((t, idx) => {
        const s = santriMap.get(t.santri_id);
        return [
          idx + 1,
          t.no_transaksi,
          formatTanggalWaktuWIB(t.waktu_bayar),
          s ? `${toUpperName(s.nama)} (${s.nis})` : t.santri_id,
          t.metode,
          t.petugas_nama,
          formatRupiah(t.total_nominal),
        ];
      }),
      fileName: `Laporan_Kas_${effectiveUnit}.pdf`,
    });
  };

  const handleTutupKasPdf = async () => {
    if (!lembaga) return;
    await generateBeritaAcaraKasPDF({
      lembaga,
      unitGender: effectiveUnit,
      tanggalISO: kasTanggal,
      kasirNama:
        kasPetugas === 'ALL'
          ? adminSession?.nama_tampil ?? 'TIM KASIR WHI'
          : kasPetugas,
      penerimaNama,
      totalSistemTunai: kasHarianStats.tunai,
      uangFisikDihitung: uangFisik,
      selisih: kasHarianStats.selisih,
      totalTransfer: kasHarianStats.transfer,
      totalQris: kasHarianStats.qris,
      jumlahTransaksi: kasHarianStats.count,
      catatan: tutupKasCatatan,
    });
    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: adminSession?.role ?? 'SUPER_ADMIN',
      actor_id: adminSession?.user_id ?? 'system',
      actor_nama: adminSession?.nama_tampil ?? 'ADMIN',
      modul: 'PEMBAYARAN',
      aksi: 'TUTUP_KAS_HARIAN',
      detail: `Mencetak Berita Acara Tutup Kas Unit ${effectiveUnit} tgl ${kasTanggal}. Selisih: ${formatRupiah(
        kasHarianStats.selisih
      )}.`,
    });
    showToast({
      type: 'success',
      title: 'Berita Acara Serah Terima Kas berhasil dicetak (PDF)',
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`AKUNTANSI FINANSIAL • UNIT ${effectiveUnit}`}
        title="Laporan & Akuntansi Keuangan Pendidikan"
        subtitle="Pembukuan Putra & Putri dipisahkan secara mutlak. Transaksi berstatus Void otomatis dikecualikan dari total penerimaan bersih."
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
              variant="ghost"
              className="bg-white/10 text-white border-white/30 hover:bg-white/20"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={handleExportExcel}
            >
              Ekspor Laporan (Excel)
            </Button>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => void handleExportPdf()}
            >
              Cetak Dokumen (PDF)
            </Button>
          </div>
        }
      />

      {/* Filter Periode, Metode, Kasir */}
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
          <Select
            label="Metode Pembayaran"
            value={filterMetode}
            onChange={(e) =>
              setFilterMetode(e.target.value as 'ALL' | MetodePembayaran)
            }
            options={[
              { value: 'ALL', label: 'Semua Metode' },
              { value: 'TUNAI', label: 'Tunai' },
              { value: 'TRANSFER_BANK', label: 'Transfer Bank' },
              { value: 'QRIS_DIGITAL', label: 'QRIS / Digital' },
            ]}
          />
          <Select
            label="Petugas Kasir"
            value={filterKasir}
            onChange={(e) => setFilterKasir(e.target.value)}
            options={[{ value: 'ALL', label: 'Semua Kasir' }, ...kasirOptions]}
          />
        </FilterBar>
      </Card>

      {/* 4 Kartu Ringkasan Penerimaan Bersih */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label={`Total Penerimaan Bersih (${effectiveUnit})`}
          value={formatRupiah(netSummary.totalBersih)}
          sublabel={`${validTrx.length} transaksi valid (${voidTrx.length} void dikecualikan)`}
          icon={<TrendingUp className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Penerimaan Tunai"
          value={formatRupiah(netSummary.tunai)}
          icon={<Banknote className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Transfer Bank"
          value={formatRupiah(netSummary.transfer)}
          icon={<CreditCard className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="QRIS / Digital"
          value={formatRupiah(netSummary.qris)}
          icon={<QrCode className="h-5 w-5 text-primary" />}
        />
      </div>

      {/* 5 Tab Laporan */}
      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as LaporanTab)}
        items={[
          {
            id: 'kas',
            label: 'Penerimaan Kas',
            badge: validTrx.length,
            icon: <Receipt className="h-4 w-4" />,
          },
          {
            id: 'piutang',
            label: 'Piutang & Tunggakan',
            badge: openPiutang.length,
            icon: <AlertTriangle className="h-4 w-4" />,
          },
          {
            id: 'realisasi',
            label: 'Tagihan vs Realisasi',
            icon: <BarChart3 className="h-4 w-4" />,
          },
          {
            id: 'beasiswa',
            label: 'Beasiswa & Keringanan',
            badge: scopedBeasiswa.length,
            icon: <Award className="h-4 w-4" />,
          },
          {
            id: 'tutupkas',
            label: 'Kas Harian & Serah Terima',
            icon: <ClipboardCheck className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: PENERIMAAN KAS + LAMPIRAN VOID */}
      {tab === 'kas' && (
        <div className="space-y-5">
          <Card className="space-y-4">
            <SectionHeader
              title={`Rincian Kwitansi Penerimaan Kas Sah — Unit ${effectiveUnit}`}
              description="Hanya transaksi berstatus VALID yang dihitung ke dalam penerimaan bersih."
            />
            <DataTable
              loading={loading}
              data={validTrx}
              emptyTitle="Belum ada penerimaan kas sesuai filter"
              columns={[
                {
                  key: 'no',
                  header: 'No. Transaksi',
                  render: (t) => (
                    <span className="font-mono text-xs font-extrabold text-primary">
                      {t.no_transaksi}
                    </span>
                  ),
                },
                {
                  key: 'waktu',
                  header: 'Waktu (WIB)',
                  render: (t) => (
                    <span className="text-xs text-muted">
                      {formatTanggalWaktuWIB(t.waktu_bayar)}
                    </span>
                  ),
                },
                {
                  key: 'santri',
                  header: 'Santri & Rincian',
                  render: (t) => {
                    const s = santriMap.get(t.santri_id);
                    const items = itemsAll.filter(
                      (it) => it.transaksi_id === t.id
                    );
                    return (
                      <div>
                        <p className="font-bold text-ink">
                          {toUpperName(s?.nama ?? t.santri_id)} ({s?.nis ?? '-'})
                        </p>
                        <p className="text-[11px] text-muted">
                          {items
                            .map((it) => biayaMap.get(it.biaya_id)?.kode ?? it.biaya_id)
                            .join(', ') || '-'}
                        </p>
                      </div>
                    );
                  },
                },
                {
                  key: 'metode',
                  header: 'Metode & Kasir',
                  render: (t) => (
                    <div>
                      <StatusBadge status="" variant="info" label={t.metode} />
                      <p className="text-[11px] text-muted mt-0.5">
                        {t.petugas_nama}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'nominal',
                  header: 'Nominal',
                  align: 'right',
                  render: (t) => (
                    <MoneyText amount={t.total_nominal} tone="primary" />
                  ),
                },
              ]}
            />
          </Card>

          {voidTrx.length > 0 && (
            <Card className="space-y-3 border-critical/30">
              <SectionHeader
                title={`Lampiran Transaksi Void (${voidTrx.length})`}
                description="Transaksi yang dibatalkan ditampilkan sebagai catatan audit dan TIDAK masuk total penerimaan bersih."
              />
              <DataTable
                data={voidTrx}
                columns={[
                  {
                    key: 'no',
                    header: 'No. Transaksi',
                    render: (t) => (
                      <span className="font-mono text-xs font-bold line-through text-critical">
                        {t.no_transaksi}
                      </span>
                    ),
                  },
                  {
                    key: 'santri',
                    header: 'Santri',
                    render: (t) =>
                      toUpperName(santriMap.get(t.santri_id)?.nama ?? t.santri_id),
                  },
                  {
                    key: 'alasan',
                    header: 'Alasan Void & Pelaku',
                    render: (t) => (
                      <div className="text-xs">
                        <p className="font-semibold text-ink">
                          {t.alasan_void || '-'}
                        </p>
                        <p className="text-muted">Oleh: {t.void_by ?? '-'}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'nominal',
                    header: 'Nominal Dibatalkan',
                    align: 'right',
                    render: (t) => (
                      <MoneyText amount={t.total_nominal} tone="danger" />
                    ),
                  },
                ]}
              />
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: PIUTANG & TUNGGAKAN (UMUR PIUTANG) */}
      {tab === 'piutang' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <MetricTile
              label="Total Sisa Piutang"
              value={formatRupiah(agingSummary.total)}
              icon={<FileText className="h-5 w-5 text-critical" />}
            />
            <MetricTile
              label="Umur 0 - 30 Hari"
              value={formatRupiah(agingSummary.b0)}
              icon={<AlertTriangle className="h-5 w-5 text-primary" />}
            />
            <MetricTile
              label="Umur 31 - 60 Hari"
              value={formatRupiah(agingSummary.b31)}
              icon={<AlertTriangle className="h-5 w-5 text-warning" />}
            />
            <MetricTile
              label="Umur > 60 Hari"
              value={formatRupiah(agingSummary.b60)}
              icon={<AlertTriangle className="h-5 w-5 text-critical" />}
            />
          </div>

          <Card>
            <DataTable
              loading={loading}
              data={openPiutang}
              emptyTitle={`Tidak ada tunggakan di Unit ${effectiveUnit}`}
              columns={[
                {
                  key: 'inv',
                  header: 'No. Tagihan',
                  render: (t) => (
                    <span className="font-mono text-xs font-bold text-primary">
                      {t.no_tagihan}
                    </span>
                  ),
                },
                {
                  key: 'santri',
                  header: 'Santri & Kelas',
                  render: (t) => {
                    const s = santriMap.get(t.santri_id);
                    return (
                      <div>
                        <p className="font-bold text-ink">
                          {toUpperName(s?.nama ?? t.santri_id)}
                        </p>
                        <p className="text-xs text-muted">
                          NIS {s?.nis ?? '-'} • {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                        </p>
                      </div>
                    );
                  },
                },
                {
                  key: 'biaya',
                  header: 'Komponen Tagihan',
                  render: (t) => t.nama_tagihan_lengkap,
                },
                {
                  key: 'umur',
                  header: 'Umur Piutang',
                  render: (t) => (
                    <div>
                      <StatusBadge
                        status=""
                        variant={
                          t.bucket === '>60'
                            ? 'danger'
                            : t.bucket === '31-60'
                              ? 'warning'
                              : 'neutral'
                        }
                        label={`${t.ageDays} hari (${t.bucket} hr)`}
                      />
                      <p className="text-[11px] text-muted mt-0.5">
                        Tempo {formatTanggalID(t.jatuh_tempo)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'sisa',
                  header: 'Sisa Piutang',
                  align: 'right',
                  render: (t) => <MoneyText amount={t.sisa} tone="danger" />,
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* TAB 3: TAGIHAN VS REALISASI (RECHARTS) */}
      {tab === 'realisasi' && (
        <div className="space-y-5">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeader
                title={`Grafik Tagihan Bersih vs Realisasi — Unit ${effectiveUnit}`}
                description="Perbandingan target piutang setelah beasiswa dengan kas masuk valid."
              />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant={chartMode === 'POS' ? 'primary' : 'ghost'}
                  onClick={() => setChartMode('POS')}
                >
                  Per Pos Biaya
                </Button>
                <Button
                  size="sm"
                  variant={chartMode === 'BULAN' ? 'primary' : 'ghost'}
                  onClick={() => setChartMode('BULAN')}
                >
                  Per Periode / Bulan
                </Button>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    chartMode === 'POS' ? realisasiPerPos : realisasiPerBulan
                  }
                  margin={{ top: 10, right: 16, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE4" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis
                    tickFormatter={(v: number) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}jt`
                        : `${Math.round(v / 1000)}rb`
                    }
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                  />
                  <Legend />
                  <Bar
                    dataKey="tagihanBersih"
                    name="Target Tagihan Bersih"
                    fill="#94A3B8"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="realisasi"
                    name="Realisasi Masuk"
                    fill="#1B7E3C"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <DataTable
              data={realisasiPerPos}
              columns={[
                {
                  key: 'pos',
                  header: 'Pos Biaya',
                  render: (r) => (
                    <div>
                      <span className="font-bold text-ink">{r.namaBiaya}</span>
                      <p className="text-xs text-muted">{r.name}</p>
                    </div>
                  ),
                },
                {
                  key: 'bersih',
                  header: 'Tagihan Bersih',
                  align: 'right',
                  render: (r) => formatRupiah(r.tagihanBersih),
                },
                {
                  key: 'realisasi',
                  header: 'Realisasi',
                  align: 'right',
                  render: (r) => (
                    <MoneyText amount={r.realisasi} tone="primary" />
                  ),
                },
                {
                  key: 'piutang',
                  header: 'Piutang',
                  align: 'right',
                  render: (r) => <MoneyText amount={r.piutang} tone="danger" />,
                },
                {
                  key: 'pct',
                  header: 'Capaian',
                  render: (r) => <ProgressBar value={r.pct} label={`${r.pct}%`} />,
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* TAB 4: BEASISWA & KERINGANAN */}
      {tab === 'beasiswa' && (
        <Card className="space-y-4">
          <SectionHeader
            title={`Rekap Beasiswa & Keringanan Biaya — Unit ${effectiveUnit}`}
            description="Daftar penerima SK beasiswa serta total nominal pembebasan yang sudah diterapkan."
          />
          <DataTable
            loading={loading}
            data={scopedBeasiswa}
            emptyTitle="Belum ada beasiswa pada unit ini"
            columns={[
              {
                key: 'sk',
                header: 'No. SK',
                render: (b) => (
                  <span className="font-mono text-xs font-bold text-primary">
                    {b.no_sk}
                  </span>
                ),
              },
              {
                key: 'santri',
                header: 'Santri',
                render: (b) =>
                  toUpperName(santriMap.get(b.santri_id)?.nama ?? b.santri_id),
              },
              {
                key: 'tipe',
                header: 'Skema Potongan',
                render: (b) =>
                  b.tipe_potongan === 'BEBAS_PENUH'
                    ? 'Bebas 100%'
                    : b.tipe_potongan === 'PERSENTASE'
                      ? `${b.nilai_potongan}%`
                      : formatRupiah(b.nilai_potongan),
              },
              {
                key: 'status',
                header: 'Status',
                render: (b) => <StatusBadge status={b.status} />,
              },
            ]}
          />
        </Card>
      )}

      {/* TAB 5: KAS HARIAN & SERAH TERIMA */}
      {tab === 'tutupkas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 space-y-4">
            <SectionHeader
              title="Rekonsiliasi & Tutup Kas Harian"
              description={`Penghitungan uang fisik laci kasir Unit ${effectiveUnit} per tanggal.`}
            />

            <Input
              label="Tanggal Kas"
              type="date"
              value={kasTanggal}
              onChange={(e) => setKasTanggal(e.target.value)}
            />

            <Select
              label="Filter Kasir"
              value={kasPetugas}
              onChange={(e) => setKasPetugas(e.target.value)}
              options={[{ value: 'ALL', label: 'Semua Kasir' }, ...kasirOptions]}
            />

            <div className="rounded-base bg-canvas border border-line p-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Jumlah Transaksi Valid:</span>
                <span className="font-bold">{kasHarianStats.count}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Tunai Tercatat Sistem:</span>
                <span className="font-extrabold text-primary">
                  {formatRupiah(kasHarianStats.tunai)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Transfer + QRIS (Non-Tunai):</span>
                <span className="font-bold">
                  {formatRupiah(kasHarianStats.transfer + kasHarianStats.qris)}
                </span>
              </div>
            </div>

            <CurrencyInput
              label="Uang Tunai Fisik Dihitung"
              value={uangFisik}
              onChange={setUangFisik}
            />

            <div
              className={`rounded-base border p-3 flex items-center justify-between text-xs ${
                kasHarianStats.selisih === 0
                  ? 'bg-success-bg/50 border-primary/25 text-primary'
                  : 'bg-warning-bg/60 border-warning/30 text-warning-text'
              }`}
            >
              <span className="font-bold">
                Selisih (Fisik - Tunai Sistem):
              </span>
              <span className="text-base font-extrabold">
                {formatRupiah(kasHarianStats.selisih)}{' '}
                {kasHarianStats.selisih === 0
                  ? '(COCOK)'
                  : kasHarianStats.selisih > 0
                    ? '(LEBIH)'
                    : '(KURANG)'}
              </span>
            </div>

            <Input
              label="Diserahkan Kepada (Penerima Tanda Tangan)"
              value={penerimaNama}
              onChange={(e) => setPenerimaNama(e.target.value)}
            />

            <Input
              label="Catatan Tutup Kas (Opsional)"
              value={tutupKasCatatan}
              onChange={(e) => setTutupKasCatatan(e.target.value)}
              placeholder="Mis. Laci kasir diserah-terimakan sore"
            />

            <Button
              variant="primary"
              className="w-full"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => void handleTutupKasPdf()}
            >
              Tutup Kas Hari Ini (Berita Acara PDF)
            </Button>
          </Card>

          <Card className="lg:col-span-7 space-y-4">
            <SectionHeader
              title={`Rincian Transaksi Kas ${formatTanggalID(kasTanggal)} (${effectiveUnit})`}
              description="Daftar kwitansi sah yang membentuk rekap kas harian."
            />
            {kasHarianTrx.length === 0 ? (
              <EmptyState
                title="Tidak ada transaksi pada tanggal ini"
                description="Ubah tanggal kas atau filter kasir untuk memeriksa hari lainnya."
              />
            ) : (
              <DataTable
                data={kasHarianTrx}
                columns={[
                  {
                    key: 'no',
                    header: 'No. TRX',
                    render: (t) => (
                      <span className="font-mono text-xs font-bold text-primary">
                        {t.no_transaksi}
                      </span>
                    ),
                  },
                  {
                    key: 'santri',
                    header: 'Santri',
                    render: (t) =>
                      toUpperName(santriMap.get(t.santri_id)?.nama ?? t.santri_id),
                  },
                  {
                    key: 'metode',
                    header: 'Metode',
                    render: (t) => <StatusBadge status="" variant="info" label={t.metode} />,
                  },
                  {
                    key: 'kasir',
                    header: 'Kasir',
                    render: (t) => (
                      <span className="text-xs text-muted">{t.petugas_nama}</span>
                    ),
                  },
                  {
                    key: 'nominal',
                    header: 'Nominal',
                    align: 'right',
                    render: (t) => <MoneyText amount={t.total_nominal} />,
                  },
                ]}
              />
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
