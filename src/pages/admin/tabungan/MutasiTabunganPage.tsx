import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Bluetooth,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  ConfirmVoidModal,
  DataTable,
  DateRangeInput,
  FilterBar,
  HeroCard,
  MetricTile,
  Modal,
  MoneyText,
  SearchInput,
  Select,
  StatusBadge,
  UnitSwitcher,
  WaComposeModal,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import {
  type ImporMutasiPreviewRow,
  type ImporMutasiRowInput,
  tabunganService,
} from '@/services/tabungan.service';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  JenisAliranTabungan,
  Kelas,
  LembagaSettings,
  MetodeTabungan,
  Santri,
  TabunganMutasi,
} from '@/types';
import { buildTabunganSlipReceipt } from '@/utils/bluetooth.printer';
import { exportToExcel, generateTemplate } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalWaktuWIB,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';
import { generateThermal58mmPDF } from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

function parseDateTimeToIsoJakarta(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return toISOJakarta(raw);
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}T${pad(
      parsed.H || 8
    )}:${pad(parsed.M || 0)}:00+07:00`;
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)) {
    return str.includes('+') || str.endsWith('Z') ? str : `${str}:00+07:00`;
  }
  const spaceMatch = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/.exec(str);
  if (spaceMatch) {
    return `${spaceMatch[1]}T${spaceMatch[2]}:00+07:00`;
  }
  const idMatch = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/.exec(
    str
  );
  if (idMatch) {
    return `${idMatch[3]}-${idMatch[2]}-${idMatch[1]}T${idMatch[4] ?? '08'}:${
      idMatch[5] ?? '00'
    }:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return `${str}T08:00:00+07:00`;
  }
  return null;
}

export const MutasiTabunganPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const {
    status: printerStatus,
    connect: connectPrinter,
    printReceipt,
  } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;

  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [waTemplates, setWaTemplates] = useState<Record<string, string> | undefined>();
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [mutasiAll, setMutasiAll] = useState<TabunganMutasi[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [filterAliran, setFilterAliran] = useState<'ALL' | JenisAliranTabungan>(
    'ALL'
  );
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'VALID' | 'VOID'>(
    'ALL'
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Void / Delete / WA
  const [voidTarget, setVoidTarget] = useState<TabunganMutasi | null>(null);
  const [voidLoading, setVoidLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TabunganMutasi | null>(null);
  const [waTarget, setWaTarget] = useState<{
    mutasi: TabunganMutasi;
    santri: Santri;
    message: string;
  } | null>(null);

  // Impor Excel modal
  const [imporOpen, setImporOpen] = useState(false);
  const [imporPreview, setImporPreview] = useState<ImporMutasiPreviewRow[] | null>(
    null
  );
  const [imporLoading, setImporLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lem, sys, sn, kl, mt] = await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        repo.list('santri'),
        repo.list('kelas'),
        repo.list('tabungan_mutasi'),
      ]);
      setLembaga(lem);
      setWaTemplates(sys?.wa_templates);
      setSantriAll(sn);
      setKelasList(kl);
      setMutasiAll(mt);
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

  // Scoped Putra vs Putri
  const scopedMutasi = useMemo(
    () =>
      mutasiAll
        .filter((m) => m.unit_gender === effectiveUnit)
        .sort((a, b) => b.waktu_transaksi.localeCompare(a.waktu_transaksi)),
    [mutasiAll, effectiveUnit]
  );

  const filteredMutasi = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedMutasi.filter((m) => {
      if (filterAliran !== 'ALL' && m.jenis_aliran !== filterAliran)
        return false;
      if (filterStatus !== 'ALL' && m.status !== filterStatus) return false;
      const dateOnly = m.waktu_transaksi.slice(0, 10);
      if (startDate && dateOnly < startDate) return false;
      if (endDate && dateOnly > endDate) return false;
      if (!q) return true;
      const s = santriMap.get(m.santri_id);
      return (
        m.kode_transaksi.toLowerCase().includes(q) ||
        (m.keterangan ?? '').toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q)
      );
    });
  }, [
    scopedMutasi,
    filterAliran,
    filterStatus,
    startDate,
    endDate,
    search,
    santriMap,
  ]);

  const stats = useMemo(() => {
    const valid = filteredMutasi.filter((m) => m.status === 'VALID');
    const totalSetor = valid
      .filter((m) => m.jenis_aliran === 'SETOR')
      .reduce((s, m) => s + m.nominal_kotor, 0);
    const totalTarik = valid
      .filter((m) => m.jenis_aliran === 'TARIK')
      .reduce((s, m) => s + m.nominal_kotor, 0);
    return {
      totalCount: filteredMutasi.length,
      validCount: valid.length,
      totalSetor,
      totalTarik,
    };
  }, [filteredMutasi]);

  const handlePrintSlip = async (m: TabunganMutasi) => {
    const s = santriMap.get(m.santri_id);
    const builder = buildTabunganSlipReceipt({
      lembaga: {
        namaPesantren:
          lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam',
      },
      kodeTransaksi: m.kode_transaksi,
      waktuISO: m.waktu_transaksi,
      jenis: m.jenis_aliran,
      metode: m.metode,
      petugas: m.petugas_nama,
      santriNama: s?.nama ?? m.santri_id,
      santriNis: s?.nis ?? '-',
      nominalKotor: m.nominal_kotor,
      biayaAdmin: m.biaya_admin,
      netJumlah: m.net_jumlah,
      saldoSesudah: m.saldo_sesudah,
    });
    try {
      if (printerStatus !== 'terhubung') {
        const ok = await connectPrinter();
        if (!ok) throw new Error('Printer Bluetooth tidak tersambung.');
      }
      await printReceipt(builder);
      showToast({ type: 'success', title: `Slip ${m.kode_transaksi} dicetak` });
    } catch {
      generateThermal58mmPDF(builder, `Slip_${m.kode_transaksi}.pdf`);
      showToast({
        type: 'info',
        title: 'Dialihkan ke unduhan PDF 58mm',
      });
    }
  };

  const handleOpenWa = (m: TabunganMutasi) => {
    const s = santriMap.get(m.santri_id);
    if (!s) return;
    const msg = renderWaTemplate(
      'SLIP_TABUNGAN',
      {
        nama: s.nama,
        kelas: kelasMap.get(s.kelas_id ?? '') ?? '-',
        no_transaksi: m.kode_transaksi,
        tanggal: formatTanggalWaktuWIB(m.waktu_transaksi),
        rincian:
          m.jenis_aliran === 'SETOR'
            ? `SETOR ${m.metode} sebesar ${formatRupiah(m.nominal_kotor)}`
            : `TARIK ${m.metode} sebesar ${formatRupiah(
                m.nominal_kotor
              )} (Admin ${formatRupiah(m.biaya_admin)})`,
        total: m.saldo_sesudah,
      },
      waTemplates
    );
    setWaTarget({ mutasi: m, santri: s, message: msg });
  };

  const handleDownloadExcel = () => {
    exportToExcel({
      fileName: `Mutasi_Kas_Tabungan_${effectiveUnit}_${new Date()
        .toISOString()
        .slice(0, 10)}`,
      sheetName: `Mutasi ${effectiveUnit}`,
      columns: [
        { key: 'Kode_TX', header: 'ID Transaksi' },
        { key: 'Waktu_WIB', header: 'Waktu WIB' },
        { key: 'NIS', header: 'NIS' },
        { key: 'Nama_Santri', header: 'Nama Santri' },
        { key: 'Kelas', header: 'Kelas' },
        { key: 'Aliran', header: 'Aksi Aliran' },
        { key: 'Metode', header: 'Metode' },
        { key: 'Nominal', header: 'Nominal' },
        { key: 'Biaya_Admin', header: 'Biaya Admin' },
        { key: 'Net_Jumlah', header: 'Net Jumlah' },
        { key: 'Saldo_Sesudah', header: 'Saldo Sesudah' },
        { key: 'Petugas', header: 'Petugas' },
        { key: 'Keterangan', header: 'Keterangan' },
        { key: 'Status', header: 'Status' },
      ],
      rows: filteredMutasi.map((m) => {
        const s = santriMap.get(m.santri_id);
        return {
          Kode_TX: m.kode_transaksi,
          Waktu_WIB: formatTanggalWaktuWIB(m.waktu_transaksi),
          NIS: s?.nis ?? '-',
          Nama_Santri: s?.nama ?? m.santri_id,
          Kelas: kelasMap.get(s?.kelas_id ?? '') ?? '-',
          Aliran: m.jenis_aliran,
          Metode: m.metode,
          Nominal: m.nominal_kotor,
          Biaya_Admin: m.biaya_admin,
          Net_Jumlah: m.net_jumlah,
          Saldo_Sesudah: m.saldo_sesudah,
          Petugas: m.petugas_nama,
          Keterangan: m.keterangan ?? '-',
          Status: m.status,
        };
      }),
    });
  };

  const handleDownloadImportTemplate = () => {
    generateTemplate({
      fileName: `Template_Impor_Mutasi_Tabungan_${effectiveUnit}`,
      sheetName: 'MutasiTabungan',
      columns: [
        {
          key: 'nis',
          header: 'NIS',
          kind: 'digits',
          exactDigits: 8,
          required: true,
          example: effectiveUnit === 'PUTRA' ? '26270001' : '26270031',
          description: 'NIS santri 8 digit yang sudah memiliki buku tabungan AKTIF',
        },
        {
          key: 'tanggal_waktu',
          header: 'tanggal_waktu',
          kind: 'string',
          required: true,
          example: '2026-12-01 09:30',
          description: 'Format YYYY-MM-DD HH:mm atau dd/mm/yyyy HH:mm WIB',
        },
        {
          key: 'jenis',
          header: 'jenis',
          kind: 'enum',
          enumValues: ['SETOR', 'TARIK'],
          required: true,
          example: 'SETOR',
          description: 'Isi SETOR atau TARIK',
        },
        {
          key: 'metode',
          header: 'metode',
          kind: 'enum',
          enumValues: ['TUNAI', 'TRANSFER'],
          required: true,
          example: 'TUNAI',
          description: 'Isi TUNAI atau TRANSFER',
        },
        {
          key: 'nominal',
          header: 'nominal',
          kind: 'number',
          required: true,
          example: 50000,
          description: 'Nominal angka positif tanpa titik/Rp',
        },
        {
          key: 'keterangan',
          header: 'keterangan',
          kind: 'string',
          required: false,
          example: 'Setoran harian loket',
        },
      ],
    });
  };

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('File Excel kosong.');
      const ws = wb.Sheets[firstSheet]!;
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
      });

      const parsed: ImporMutasiRowInput[] = jsonRows.map((r, idx) => {
        const nis = String(r['NIS'] ?? r['nis'] ?? '').trim();
        const waktuRaw =
          r['tanggal_waktu'] ?? r['Waktu'] ?? r['Tanggal'] ?? '';
        const waktuISO =
          parseDateTimeToIsoJakarta(waktuRaw) ?? toISOJakarta();
        const rawJenis = String(r['jenis'] ?? r['Jenis'] ?? 'SETOR')
          .trim()
          .toUpperCase();
        const jenis: JenisAliranTabungan =
          rawJenis === 'TARIK' ? 'TARIK' : 'SETOR';
        const rawMetode = String(r['metode'] ?? r['Metode'] ?? 'TUNAI')
          .trim()
          .toUpperCase();
        const metode: MetodeTabungan =
          rawMetode === 'TRANSFER' ? 'TRANSFER' : 'TUNAI';
        const nominal = Number(
          String(r['nominal'] ?? r['Nominal'] ?? 0).replace(/\D/g, '')
        );
        const keterangan = String(
          r['keterangan'] ?? r['Keterangan'] ?? ''
        ).trim();

        return {
          barisExcel: idx + 2,
          nis,
          waktuISO,
          jenis,
          metode,
          nominal,
          keterangan,
        };
      });

      const preview = await tabunganService.previewImporMutasiExcel(
        parsed,
        effectiveUnit
      );
      setImporPreview(preview);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal membaca berkas Excel',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setImporLoading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`MUTASI KAS HARIAN • UNIT ${effectiveUnit}`}
        title="Buku Mutasi Kas Harian Tabungan"
        subtitle="Arus kas masuk & keluar buku tabungan santri secara kronologis, dilengkapi impor Excel anti-duplikat dan Void aman."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(adminSession?.role === 'SUPER_ADMIN' ||
              adminSession?.role === 'TABUNGAN_UMUM') && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={(u) => setActiveUnitGender(u)}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              className="bg-white/10 text-white border-white/30 hover:bg-white/20"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => {
                setImporPreview(null);
                setImporOpen(true);
              }}
            >
              Impor Excel
            </Button>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={handleDownloadExcel}
            >
              Download Excel
            </Button>
          </div>
        }
      />

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricTile
          label={`Total Transaksi Mutasi (${effectiveUnit})`}
          value={stats.totalCount}
          sublabel={`${stats.validCount} mutasi valid`}
          icon={<Receipt className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Total Kredit / Setor (+)"
          value={formatRupiah(stats.totalSetor)}
          icon={<ArrowDownLeft className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Total Debit / Tarik (-)"
          value={formatRupiah(stats.totalTarik)}
          icon={<ArrowUpRight className="h-5 w-5 text-critical" />}
        />
      </div>

      <Card className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari Kode TX / Nama Santri / NIS / Catatan..."
            className="w-full sm:w-72"
          />
          <Select
            value={filterAliran}
            onChange={(e) =>
              setFilterAliran(e.target.value as 'ALL' | JenisAliranTabungan)
            }
            options={[
              { value: 'ALL', label: 'Semua Aliran' },
              { value: 'SETOR', label: 'Setor (+)' },
              { value: 'TARIK', label: 'Tarik (-)' },
            ]}
          />
          <Select
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | 'VALID' | 'VOID')
            }
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'VALID', label: 'Valid' },
              { value: 'VOID', label: 'Void' },
            ]}
          />
          <DateRangeInput
            startDate={startDate}
            endDate={endDate}
            onChange={(s, e) => {
              setStartDate(s);
              setEndDate(e);
            }}
          />
        </FilterBar>

        <DataTable
          loading={loading}
          data={filteredMutasi}
          emptyTitle={`Belum ada mutasi tabungan Unit ${effectiveUnit}`}
          columns={[
            {
              key: 'kode',
              header: 'ID Transaksi',
              render: (m) => (
                <div>
                  <span className="font-mono text-xs font-extrabold text-primary">
                    {m.kode_transaksi}
                  </span>
                  {m.status === 'VOID' && (
                    <div className="mt-0.5">
                      <StatusBadge status="VOID" />
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'waktu',
              header: 'Waktu WIB',
              render: (m) => (
                <span className="text-xs text-muted whitespace-nowrap">
                  {formatTanggalWaktuWIB(m.waktu_transaksi)}
                </span>
              ),
            },
            {
              key: 'santri',
              header: 'Nama & Kelas',
              render: (m) => {
                const s = santriMap.get(m.santri_id);
                return (
                  <div>
                    <p className="font-bold text-ink">
                      {toUpperName(s?.nama ?? m.santri_id)}
                    </p>
                    <p className="text-xs text-muted">
                      NIS {s?.nis ?? '-'} •{' '}
                      {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'aliran',
              header: 'Aksi Aliran',
              render: (m) => (
                <StatusBadge
                  status=""
                  variant={m.jenis_aliran === 'SETOR' ? 'success' : 'warning'}
                  label={
                    m.jenis_aliran === 'SETOR' ? 'SETOR (+)' : 'TARIK (-)'
                  }
                />
              ),
            },
            {
              key: 'nominal',
              header: 'Debit / Kredit',
              align: 'right',
              render: (m) => (
                <MoneyText
                  amount={m.nominal_kotor}
                  tone={m.jenis_aliran === 'SETOR' ? 'primary' : 'danger'}
                />
              ),
            },
            {
              key: 'admin',
              header: 'Biaya Admin',
              align: 'right',
              render: (m) =>
                m.biaya_admin > 0 ? formatRupiah(m.biaya_admin) : '-',
            },
            {
              key: 'net',
              header: 'Net & Saldo',
              align: 'right',
              render: (m) => (
                <div className="text-right">
                  <p className="font-bold text-ink">
                    {formatRupiah(m.net_jumlah)}
                  </p>
                  <p className="text-[11px] text-muted">
                    {m.status === 'VOID'
                      ? 'VOID'
                      : `Saldo ${formatRupiah(m.saldo_sesudah)}`}
                  </p>
                </div>
              ),
            },
            {
              key: 'ket',
              header: 'Keterangan',
              render: (m) => (
                <div className="text-xs max-w-[180px]">
                  <p className="font-semibold text-ink">{m.metode}</p>
                  <p className="text-muted truncate" title={m.keterangan ?? ''}>
                    {m.keterangan || '-'}
                  </p>
                  {m.alasan_void && (
                    <p className="text-[11px] text-critical">
                      Void: {m.alasan_void}
                    </p>
                  )}
                </div>
              ),
            },
          ]}
          rowActions={(m) => (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="Cetak Slip 58mm"
                onClick={() => void handlePrintSlip(m)}
              >
                <Bluetooth className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Kirim Bukti WA"
                onClick={() => handleOpenWa(m)}
              >
                <MessageCircle className="h-4 w-4 text-primary" />
              </Button>
              {m.status === 'VALID' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Void Mutasi"
                  onClick={() => setVoidTarget(m)}
                >
                  <Ban className="h-4 w-4 text-critical" />
                </Button>
              ) : (
                adminSession?.role === 'SUPER_ADMIN' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Hapus Permanen (Super Admin)"
                    onClick={() => setDeleteTarget(m)}
                  >
                    <Trash2 className="h-4 w-4 text-critical" />
                  </Button>
                )
              )}
            </div>
          )}
        />
      </Card>

      {/* MODAL IMPOR EXCEL MUTASI KRONOLOGIS & ANTI-DUPLIKAT */}
      <Modal
        open={imporOpen}
        onClose={() => !imporLoading && setImporOpen(false)}
        title={`Impor Mutasi Tabungan Excel — Unit ${effectiveUnit}`}
        subtitle="Diproses kronologis sesuai waktu transaksi, menolak duplikat, rekening non-aktif, atau saldo negatif."
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-line bg-canvas p-3">
            <div className="text-xs text-muted">
              Kolom wajib: <strong>NIS</strong>, <strong>tanggal_waktu</strong>,{' '}
              <strong>jenis</strong> (SETOR/TARIK), <strong>metode</strong>{' '}
              (TUNAI/TRANSFER), <strong>nominal</strong>, keterangan.
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={handleDownloadImportTemplate}
              >
                Unduh Template
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={imporLoading}
                leftIcon={<Upload className="h-4 w-4" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Pilih Berkas Excel (.xlsx)
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleUploadExcel(e)}
                className="hidden"
              />
            </div>
          </div>

          {imporPreview && (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-xs">
                <span className="font-bold text-primary">
                  Valid Siap Impor:{' '}
                  {imporPreview.filter((r) => r.valid).length}
                </span>
                <span className="font-bold text-critical">
                  Ditolak / Duplikat:{' '}
                  {imporPreview.filter((r) => !r.valid).length}
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-base border border-line">
                <table className="w-full text-xs">
                  <thead className="bg-canvas border-b border-line sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2 text-left">Baris</th>
                      <th className="px-2.5 py-2 text-left">NIS & Santri</th>
                      <th className="px-2.5 py-2 text-left">Waktu WIB</th>
                      <th className="px-2.5 py-2 text-left">Aliran</th>
                      <th className="px-2.5 py-2 text-right">Nominal</th>
                      <th className="px-2.5 py-2 text-left">Status Pratinjau</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {imporPreview.map((r) => (
                      <tr
                        key={`${r.barisExcel}-${r.dedupKey}`}
                        className={!r.valid ? 'bg-critical-bg/30' : ''}
                      >
                        <td className="px-2.5 py-2">{r.barisExcel}</td>
                        <td className="px-2.5 py-2">
                          <span className="font-mono font-bold">{r.nis}</span>
                          {r.santri && (
                            <p className="text-[11px] text-muted">
                              {toUpperName(r.santri.nama)}
                            </p>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-muted">
                          {formatTanggalWaktuWIB(r.waktuISO)}
                        </td>
                        <td className="px-2.5 py-2">
                          {r.jenis} ({r.metode})
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold">
                          {formatRupiah(r.nominal)}
                        </td>
                        <td className="px-2.5 py-2">
                          {r.valid ? (
                            <StatusBadge status="VALID" label="Siap Impor" />
                          ) : (
                            <span className="text-critical font-semibold">
                              {r.error}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <Button variant="ghost" onClick={() => setImporOpen(false)}>
                  Batal
                </Button>
                <Button
                  variant="primary"
                  loading={imporLoading}
                  disabled={imporPreview.filter((r) => r.valid).length === 0}
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={async () => {
                    setImporLoading(true);
                    try {
                      const imported = await tabunganService.imporMutasiExcel(
                        imporPreview,
                        adminSession
                      );
                      showToast({
                        type: 'success',
                        title: `${imported} mutasi berhasil diimpor secara kronologis`,
                      });
                      setImporOpen(false);
                      await loadData();
                    } finally {
                      setImporLoading(false);
                    }
                  }}
                >
                  Proses Impor {imporPreview.filter((r) => r.valid).length} Baris Valid
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmVoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        docNumber={voidTarget?.kode_transaksi ?? ''}
        summaryText={
          voidTarget
            ? `${voidTarget.jenis_aliran} ${formatRupiah(
                voidTarget.nominal_kotor
              )} — Saldo seluruh mutasi berikutnya dihitung ulang otomatis.`
            : undefined
        }
        loading={voidLoading}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          setVoidLoading(true);
          try {
            await tabunganService.voidMutasi(
              voidTarget.id,
              alasan,
              adminSession
            );
            showToast({
              type: 'success',
              title: 'Mutasi di-Void & saldo dihitung ulang',
            });
            setVoidTarget(null);
            await loadData();
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Void Ditolak',
              description: err instanceof Error ? err.message : undefined,
            });
          } finally {
            setVoidLoading(false);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Hapus Permanen ${deleteTarget?.kode_transaksi ?? ''}?`}
        description="Khusus Super Admin: hanya data Void yang boleh dihapus permanen."
        confirmLabel="Hapus Permanen"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await tabunganService.hapusPermanenVoidMutasi(
            deleteTarget.id,
            adminSession
          );
          showToast({ type: 'success', title: 'Mutasi Void dihapus permanen' });
          setDeleteTarget(null);
          await loadData();
        }}
      />

      {waTarget && (
        <WaComposeModal
          open={Boolean(waTarget)}
          onClose={() => setWaTarget(null)}
          initialWa={waTarget.santri.no_wa_wali}
          initialMessage={waTarget.message}
          title={`Kirim Bukti Mutasi WA — ${toUpperName(waTarget.santri.nama)}`}
        />
      )}
    </div>
  );
};
