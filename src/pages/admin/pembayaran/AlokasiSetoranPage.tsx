import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Banknote,
  Bluetooth,
  CheckSquare,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import {
  Button,
  Card,
  CurrencyInput,
  DataTable,
  DateTimeInput,
  EmptyState,
  HeroCard,
  Input,
  MetricTile,
  Modal,
  MoneyText,
  ProgressBar,
  ReasonModal,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
  UnitSwitcher,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { pembayaranService } from '@/services/pembayaran.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  AlokasiSetoran,
  LembagaSettings,
  MasterBiaya,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Santri,
  UnitGender,
} from '@/types';
import { ReceiptBuilder } from '@/utils/bluetooth.printer';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalWaktuWIB,
  terbilang,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';
import {
  generateLaporanTablePDF,
  generateThermal58mmPDF,
} from '@/utils/pdf.generator';

const RECIPIENT_HISTORY_KEY = 'mywhi_setoran_penerima_history';
const DEFAULT_RECIPIENTS = [
  'Kas Utama Yayasan WHI',
  'Penjahit Konveksi Seragam',
  'Percetakan & Toko Kitab',
  'Panitia Kegiatan & Ujian',
];

function loadSavedRecipients(): string[] {
  try {
    const raw = localStorage.getItem(RECIPIENT_HISTORY_KEY);
    if (!raw) return DEFAULT_RECIPIENTS;
    const parsed = JSON.parse(raw) as string[];
    return Array.from(new Set([...parsed, ...DEFAULT_RECIPIENTS]));
  } catch {
    return DEFAULT_RECIPIENTS;
  }
}

function saveRecipientToHistory(name: string): string[] {
  const clean = name.trim();
  if (!clean) return loadSavedRecipients();
  const next = Array.from(new Set([clean, ...loadSavedRecipients()])).slice(
    0,
    12
  );
  try {
    localStorage.setItem(RECIPIENT_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
  return next;
}

export const AlokasiSetoranPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const {
    status: printerStatus,
    connect: connectPrinter,
    printReceipt: printViaStore,
  } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;
  const canCancelSetoran = Boolean(roleCfg?.canApproveBeasiswa);

  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [trxAll, setTrxAll] = useState<PembayaranTransaksi[]>([]);
  const [itemsAll, setItemsAll] = useState<PembayaranTransaksiItem[]>([]);
  const [setoranAll, setSetoranAll] = useState<AlokasiSetoran[]>([]);
  const [recipients, setRecipients] = useState<string[]>(() =>
    loadSavedRecipients()
  );

  // Modal Catat Setoran Baru (2 Panel)
  const [modalOpen, setModalOpen] = useState(false);
  const [formUnit, setFormUnit] = useState<UnitGender>(effectiveUnit);
  const [formDate, setFormDate] = useState<string>(() =>
    toISOJakarta().slice(0, 10)
  );
  const [formTime, setFormTime] = useState<string>(() =>
    toISOJakarta().slice(11, 16)
  );
  const [formBiayaId, setFormBiayaId] = useState('');
  const [formKepada, setFormKepada] = useState('');
  const [formNominal, setFormNominal] = useState(0);
  const [formCatatan, setFormCatatan] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Modal Cetak Bukti Setoran & Batal
  const [buktiTarget, setBuktiTarget] = useState<AlokasiSetoran | null>(null);
  const [batalTarget, setBatalTarget] = useState<AlokasiSetoran | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lemb, bi, sn, tx, txi, st] = await Promise.all([
        settingsService.getLembagaSettings(),
        repo.list('master_biaya'),
        repo.list('santri'),
        repo.list('pembayaran_transaksi'),
        repo.list('pembayaran_transaksi_item'),
        repo.list('alokasi_setoran'),
      ]);
      setLembaga(lemb);
      setBiayaList(bi);
      setSantriAll(sn);
      setTrxAll(tx);
      setItemsAll(txi);
      setSetoranAll(st);
      if (!formBiayaId && bi[0]) setFormBiayaId(bi[0].id);
    } finally {
      setLoading(false);
    }
  }, [formBiayaId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );
  const biayaMap = useMemo(
    () => new Map(biayaList.map((b) => [b.id, b])),
    [biayaList]
  );
  const trxMap = useMemo(
    () => new Map(trxAll.map((t) => [t.id, t])),
    [trxAll]
  );

  // Only count items where BOTH item & parent transaksi are VALID
  const scopedValidItems = useMemo(() => {
    return itemsAll.filter((it) => {
      if (it.unit_gender !== effectiveUnit) return false;
      if (it.status !== 'VALID') return false;
      const parent = trxMap.get(it.transaksi_id);
      return parent?.status === 'VALID';
    });
  }, [itemsAll, trxMap, effectiveUnit]);

  const scopedSetoran = useMemo(
    () =>
      setoranAll
        .filter((s) => s.unit_gender === effectiveUnit)
        .sort((a, b) => b.waktu_setor.localeCompare(a.waktu_setor)),
    [setoranAll, effectiveUnit]
  );

  const summary = useMemo(() => {
    const totalRealisasi = scopedValidItems.reduce(
      (s, it) => s + it.nominal_alokasi,
      0
    );
    const totalDisetor = scopedValidItems
      .filter((it) => it.is_disetor)
      .reduce((s, it) => s + it.nominal_alokasi, 0);
    const sisaSiapSetor = Math.max(0, totalRealisasi - totalDisetor);
    return { totalRealisasi, totalDisetor, sisaSiapSetor };
  }, [scopedValidItems]);

  const perPosSummary = useMemo(() => {
    return biayaList.map((b) => {
      const forPos = scopedValidItems.filter((it) => it.biaya_id === b.id);
      const diterima = forPos.reduce((s, it) => s + it.nominal_alokasi, 0);
      const disetorItems = forPos.filter((it) => it.is_disetor);
      const belumItems = forPos.filter((it) => !it.is_disetor);
      const disetor = disetorItems.reduce((s, it) => s + it.nominal_alokasi, 0);
      const tersedia = belumItems.reduce((s, it) => s + it.nominal_alokasi, 0);
      const santriSiapCount = new Set(belumItems.map((it) => it.santri_id))
        .size;
      const pct = diterima > 0 ? Math.round((disetor / diterima) * 100) : 0;

      return {
        biaya: b,
        diterima,
        disetor,
        tersedia,
        santriSiapCount,
        belumItems,
        pct,
      };
    });
  }, [biayaList, scopedValidItems]);

  const openModalSetoran = (presetBiayaId?: string) => {
    const targetBiayaId = presetBiayaId ?? biayaList[0]?.id ?? '';
    const nowIso = toISOJakarta();
    setFormUnit(effectiveUnit);
    setFormDate(nowIso.slice(0, 10));
    setFormTime(nowIso.slice(11, 16));
    setFormBiayaId(targetBiayaId);
    setFormKepada(recipients[0] ?? 'Kas Utama Yayasan WHI');
    setFormCatatan('');
    setItemSearch('');

    // Auto-check all available belum-disetor items for that pos
    const available = itemsAll.filter((it) => {
      const parent = trxMap.get(it.transaksi_id);
      return (
        it.unit_gender === effectiveUnit &&
        it.biaya_id === targetBiayaId &&
        it.status === 'VALID' &&
        parent?.status === 'VALID' &&
        !it.is_disetor
      );
    });
    const ids = available.map((it) => it.id);
    const total = available.reduce((s, it) => s + it.nominal_alokasi, 0);
    setSelectedItemIds(ids);
    setFormNominal(total);
    setModalOpen(true);
  };

  // Available items for the modal's chosen unit & pos biaya
  const modalAvailableItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return itemsAll
      .filter((it) => {
        if (it.unit_gender !== formUnit) return false;
        if (it.biaya_id !== formBiayaId) return false;
        if (it.status !== 'VALID' || it.is_disetor) return false;
        const parent = trxMap.get(it.transaksi_id);
        if (parent?.status !== 'VALID') return false;
        if (!q) return true;
        const s = santriMap.get(it.santri_id);
        return (
          (parent?.no_transaksi ?? '').toLowerCase().includes(q) ||
          (s?.nama ?? '').toLowerCase().includes(q) ||
          (s?.nis ?? '').includes(q)
        );
      })
      .sort((a, b) => {
        const ta = trxMap.get(a.transaksi_id)?.waktu_bayar ?? '';
        const tb = trxMap.get(b.transaksi_id)?.waktu_bayar ?? '';
        return tb.localeCompare(ta);
      });
  }, [itemsAll, formUnit, formBiayaId, trxMap, santriMap, itemSearch]);

  const selectedItemsSummary = useMemo(() => {
    const chosen = modalAvailableItems.filter((it) =>
      selectedItemIds.includes(it.id)
    );
    const total = chosen.reduce((s, it) => s + it.nominal_alokasi, 0);
    const santriCount = new Set(chosen.map((it) => it.santri_id)).size;
    return { count: chosen.length, total, santriCount };
  }, [modalAvailableItems, selectedItemIds]);

  const activeModalPosBalance = useMemo(() => {
    const validPos = itemsAll.filter((it) => {
      const parent = trxMap.get(it.transaksi_id);
      return (
        it.unit_gender === formUnit &&
        it.biaya_id === formBiayaId &&
        it.status === 'VALID' &&
        parent?.status === 'VALID'
      );
    });
    const diterima = validPos.reduce((s, it) => s + it.nominal_alokasi, 0);
    const disetor = validPos
      .filter((it) => it.is_disetor)
      .reduce((s, it) => s + it.nominal_alokasi, 0);
    return {
      diterima,
      disetor,
      tersedia: Math.max(0, diterima - disetor),
    };
  }, [itemsAll, trxMap, formUnit, formBiayaId]);

  const handleToggleItem = (itemId: string) => {
    setSelectedItemIds((prev) => {
      const next = prev.includes(itemId)
        ? prev.filter((x) => x !== itemId)
        : [...prev, itemId];
      const sum = itemsAll
        .filter((it) => next.includes(it.id))
        .reduce((s, it) => s + it.nominal_alokasi, 0);
      setFormNominal(sum);
      return next;
    });
  };

  const handleSelectAllBelumDisetor = () => {
    const ids = modalAvailableItems.map((it) => it.id);
    const sum = modalAvailableItems.reduce(
      (s, it) => s + it.nominal_alokasi,
      0
    );
    setSelectedItemIds(ids);
    setFormNominal(sum);
  };

  const handleSaveSetoran = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await pembayaranService.catatSetoranDana(
        {
          unitGender: formUnit,
          biayaId: formBiayaId,
          waktuSetorISO: `${formDate}T${formTime || '08:00'}:00+07:00`,
          disetorkanKepada: formKepada,
          nominalDisetorkan: formNominal,
          itemIds: selectedItemIds,
          catatan: formCatatan,
        },
        adminSession
      );
      setRecipients(saveRecipientToHistory(formKepada));
      showToast({
        type: 'success',
        title: 'Setoran dana berhasil dicatat',
        description: `${formatRupiah(saved.nominal_disetorkan)} disetor kepada ${saved.disetorkan_kepada}.`,
      });
      setModalOpen(false);
      await loadData();
      setBuktiTarget(saved);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal mencatat setoran',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const buildSetoranReceipt = (s: AlokasiSetoran): ReceiptBuilder => {
    const b = biayaMap.get(s.biaya_id);
    const builder = new ReceiptBuilder();
    builder
      .addCenter(toUpperName(lembaga?.nama_pesantren ?? 'PP WAHYU HIDAYATUL ISLAM'), true)
      .addCenter(`BUKTI PENYETORAN DANA (${s.unit_gender})`, true)
      .addSeparator()
      .addPair('Waktu Setor', formatTanggalWaktuWIB(s.waktu_setor))
      .addPair('Pos Biaya', b?.kode ?? s.biaya_id)
      .addLine(`Nama Pos: ${b?.nama_biaya ?? '-'}`)
      .addLine(`Tujuan: ${s.disetorkan_kepada}`, { bold: true })
      .addPair('Jml Santri', `${s.jumlah_santri} santri`)
      .addPair('Jml Item', `${s.transaksi_item_ids.length} transaksi`)
      .addSeparator()
      .addPair('TOTAL SETOR', formatRupiah(s.nominal_disetorkan), true)
      .addSeparator()
      .addLine(`Petugas: ${s.petugas_nama}`)
      .addLine(s.catatan ? `Catatan: ${s.catatan}` : 'Catatan: -')
      .addBlank()
      .addCenter('Arsip Bendahara MyWHI');
    return builder;
  };

  const handleCetakSetoranPdf = async (s: AlokasiSetoran) => {
    if (!lembaga) return;
    const b = biayaMap.get(s.biaya_id);
    const items = itemsAll.filter((it) => s.transaksi_item_ids.includes(it.id));
    await generateLaporanTablePDF({
      lembaga,
      title: `BERITA ACARA PENYETORAN DANA — UNIT ${s.unit_gender}`,
      subtitle: `Pos: ${b?.nama_biaya ?? s.biaya_id} • Tujuan: ${
        s.disetorkan_kepada
      } • Waktu: ${formatTanggalWaktuWIB(s.waktu_setor)} • Total: ${formatRupiah(
        s.nominal_disetorkan
      )} (${terbilang(s.nominal_disetorkan)})`,
      headers: ['No', 'No. Transaksi', 'NIS', 'Nama Santri', 'Nominal Alokasi'],
      rows: items.map((it, idx) => {
        const sn = santriMap.get(it.santri_id);
        const tx = trxMap.get(it.transaksi_id);
        return [
          idx + 1,
          tx?.no_transaksi ?? it.transaksi_id,
          sn?.nis ?? '-',
          toUpperName(sn?.nama ?? it.santri_id),
          formatRupiah(it.nominal_alokasi),
        ];
      }),
      fileName: `Bukti_Setoran_${s.unit_gender}_${s.waktu_setor.slice(0, 10)}.pdf`,
    });
  };

  const handlePrintSetoranBt = async (s: AlokasiSetoran) => {
    const builder = buildSetoranReceipt(s);
    try {
      if (printerStatus !== 'terhubung') {
        const ok = await connectPrinter();
        if (!ok) {
          throw new Error('Printer Bluetooth tidak tersambung.');
        }
      }
      await printViaStore(builder);
      showToast({ type: 'success', title: 'Bukti setoran dicetak via Bluetooth' });
    } catch (err) {
      showToast({
        type: 'warning',
        title: 'Bluetooth tidak tersedia, dialihkan ke PDF 58mm',
        description: err instanceof Error ? err.message : undefined,
      });
      generateThermal58mmPDF(builder, `Bukti_Setoran_58mm_${s.id.slice(0, 6)}.pdf`);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`ALOKASI KAS • UNIT ${effectiveUnit}`}
        title="Alokasi & Penyetoran Dana"
        subtitle="Pantau saldo kas siap setor per Pos Biaya dari transaksi valid dan catat berita acara penyetoran ke Yayasan / Mitra."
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
              onClick={() => openModalSetoran()}
            >
              + Catat Setoran Baru
            </Button>
          </div>
        }
      />

      {/* 3 Kartu Ringkasan Utama */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricTile
          label={`Total Realisasi Penerimaan (${effectiveUnit})`}
          value={formatRupiah(summary.totalRealisasi)}
          sublabel={`${scopedValidItems.length} item transaksi valid`}
          icon={<Wallet className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Total Telah Disetorkan"
          value={formatRupiah(summary.totalDisetor)}
          sublabel={`${scopedSetoran.length} berita acara setoran`}
          icon={<ArrowRightLeft className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Sisa Saldo Kas Siap Setor"
          value={formatRupiah(summary.sisaSiapSetor)}
          sublabel="Dana valid yang belum diserahkan"
          icon={<Banknote className="h-5 w-5 text-warning" />}
        />
      </div>

      {/* Grid Kartu Rincian Saldo Siap Setor per Pos Biaya */}
      <div className="space-y-3">
        <SectionHeader
          title={`Rincian Saldo Siap Setor per Pos Biaya — Unit ${effectiveUnit}`}
          description="Pilih Setor Dana pada pos biaya yang memiliki saldo tersedia."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {perPosSummary.map((pos) => (
            <Card key={pos.biaya.id} className="space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <StatusBadge status="" variant="info" label={pos.biaya.kode} />
                    <h4 className="mt-1 font-extrabold text-ink text-sm">
                      {pos.biaya.nama_biaya}
                    </h4>
                  </div>
                  <StatusBadge
                    status=""
                    variant={pos.tersedia > 0 ? 'lime' : 'neutral'}
                    label={`${pos.santriSiapCount} santri siap setor`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-base bg-canvas p-2 border border-line">
                    <p className="text-[11px] text-muted">Diterima Lunas</p>
                    <p className="font-bold text-ink">
                      {formatRupiah(pos.diterima)}
                    </p>
                  </div>
                  <div className="rounded-base bg-canvas p-2 border border-line">
                    <p className="text-[11px] text-muted">Sudah Disetor</p>
                    <p className="font-bold text-primary">
                      {formatRupiah(pos.disetor)}
                    </p>
                  </div>
                </div>

                <ProgressBar
                  value={pos.pct}
                  label={`Tersalurkan ${pos.pct}%`}
                />
              </div>

              <div className="pt-2 border-t border-line flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-muted">Tersedia Siap Setor</p>
                  <p className="text-base font-extrabold text-tertiary">
                    {formatRupiah(pos.tersedia)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={pos.tersedia > 0 ? 'primary' : 'ghost'}
                  disabled={pos.tersedia <= 0}
                  onClick={() => openModalSetoran(pos.biaya.id)}
                >
                  Setor Dana
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Riwayat Berita Acara Setoran */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title={`Riwayat Penyetoran Dana — Unit ${effectiveUnit}`}
            description="Catatan seluruh penyetoran dana beserta daftar rincian santri tertaut."
          />
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            onClick={() =>
              exportToExcel({
                fileName: `Riwayat_Setoran_${effectiveUnit}`,
                sheetName: `Setoran ${effectiveUnit}`,
                columns: [
                  { key: 'Waktu_Setor', header: 'Waktu Setor' },
                  { key: 'Unit', header: 'Unit' },
                  { key: 'Pos_Biaya', header: 'Pos Biaya' },
                  { key: 'Disetorkan_Kepada', header: 'Disetorkan Kepada' },
                  { key: 'Nominal_Disetorkan', header: 'Nominal Disetorkan' },
                  { key: 'Jumlah_Santri', header: 'Jumlah Santri' },
                  { key: 'Petugas', header: 'Petugas' },
                  { key: 'Catatan', header: 'Catatan' },
                ],
                rows: scopedSetoran.map((s) => ({
                  Waktu_Setor: formatTanggalWaktuWIB(s.waktu_setor),
                  Unit: s.unit_gender,
                  Pos_Biaya: biayaMap.get(s.biaya_id)?.nama_biaya ?? s.biaya_id,
                  Disetorkan_Kepada: s.disetorkan_kepada,
                  Nominal_Disetorkan: s.nominal_disetorkan,
                  Jumlah_Santri: s.jumlah_santri,
                  Petugas: s.petugas_nama,
                  Catatan: s.catatan ?? '-',
                })),
              })
            }
          >
            Ekspor Excel
          </Button>
        </div>

        <DataTable
          loading={loading}
          data={scopedSetoran}
          emptyTitle="Belum ada riwayat setoran"
          emptyDescription="Klik 'Setor Dana' pada pos biaya atau '+ Catat Setoran Baru' untuk mencatat penyetoran pertama."
          columns={[
            {
              key: 'waktu',
              header: 'Waktu Setor',
              render: (s) => (
                <div>
                  <p className="font-bold text-ink text-xs">
                    {formatTanggalWaktuWIB(s.waktu_setor)}
                  </p>
                  <p className="text-[11px] text-muted">
                    Petugas: {s.petugas_nama}
                  </p>
                </div>
              ),
            },
            {
              key: 'pos',
              header: 'Pos Biaya',
              render: (s) => (
                <StatusBadge
                  status=""
                  variant="info"
                  label={biayaMap.get(s.biaya_id)?.nama_biaya ?? s.biaya_id}
                />
              ),
            },
            {
              key: 'kepada',
              header: 'Disetorkan Kepada',
              render: (s) => (
                <div>
                  <p className="font-bold text-ink">{s.disetorkan_kepada}</p>
                  <p className="text-xs text-muted">
                    {s.jumlah_santri} santri ({s.transaksi_item_ids.length} item)
                    {s.catatan ? ` • ${s.catatan}` : ''}
                  </p>
                </div>
              ),
            },
            {
              key: 'nominal',
              header: 'Nominal Disetor',
              align: 'right',
              render: (s) => (
                <MoneyText amount={s.nominal_disetorkan} tone="primary" />
              ),
            },
          ]}
          rowActions={(s) => (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="Cetak Bukti Setoran"
                onClick={() => setBuktiTarget(s)}
              >
                <Printer className="h-4 w-4 text-primary" />
              </Button>
              {canCancelSetoran && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="Batalkan Setoran"
                  onClick={() => setBatalTarget(s)}
                >
                  <RotateCcw className="h-4 w-4 text-critical" />
                </Button>
              )}
            </div>
          )}
        />
      </Card>

      {/* MODAL CATAT SETORAN BARU (2 PANEL) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Penyetoran Dana (2 Panel)"
        subtitle="Nominal setoran harus sama persis dengan total rincian transaksi santri yang dicentang."
        size="xl"
      >
        <form onSubmit={handleSaveSetoran} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* PANEL KIRI */}
            <div className="lg:col-span-6 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Kategori Keuangan"
                  value={formUnit}
                  disabled={
                    adminSession?.role !== 'SUPER_ADMIN' &&
                    adminSession?.role !== 'PEMBAYARAN_UMUM'
                  }
                  onChange={(e) => {
                    const nextU = e.target.value as UnitGender;
                    setFormUnit(nextU);
                    setSelectedItemIds([]);
                    setFormNominal(0);
                  }}
                  options={[
                    { value: 'PUTRA', label: 'Keuangan Putra' },
                    { value: 'PUTRI', label: 'Keuangan Putri' },
                  ]}
                />
                <Select
                  label="Pos Biaya"
                  value={formBiayaId}
                  onChange={(e) => {
                    setFormBiayaId(e.target.value);
                    setSelectedItemIds([]);
                    setFormNominal(0);
                  }}
                  options={biayaList.map((b) => ({
                    value: b.id,
                    label: `${b.kode} — ${b.nama_biaya}`,
                  }))}
                />
              </div>

              <DateTimeInput
                label="Tanggal & Waktu Setor"
                dateValue={formDate}
                timeValue={formTime}
                onChange={(d, t) => {
                  setFormDate(d);
                  setFormTime(t);
                }}
              />

              <div className="grid grid-cols-3 gap-2 rounded-base bg-canvas p-2.5 border border-line text-xs">
                <div>
                  <p className="text-[10px] text-muted">Diterima</p>
                  <p className="font-bold text-ink">
                    {formatRupiah(activeModalPosBalance.diterima)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted">Sudah Setor</p>
                  <p className="font-bold text-primary">
                    {formatRupiah(activeModalPosBalance.disetor)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted">Tersedia</p>
                  <p className="font-extrabold text-tertiary">
                    {formatRupiah(activeModalPosBalance.tersedia)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Input
                  label="Disetorkan Kepada"
                  value={formKepada}
                  onChange={(e) => setFormKepada(e.target.value)}
                  placeholder="Mis. Kas Utama Yayasan / Penjahit Konveksi"
                  required
                />
                <div className="flex flex-wrap gap-1.5">
                  {recipients.slice(0, 6).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setFormKepada(r)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors ${
                        formKepada === r
                          ? 'bg-primary text-white border-primary'
                          : 'bg-canvas text-ink border-line hover:bg-hover'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <CurrencyInput
                  label="Nominal Disetorkan"
                  value={formNominal}
                  onChange={setFormNominal}
                />
                <p className="mt-1 text-xs font-semibold text-primary">
                  Terbilang: {terbilang(formNominal)}
                </p>
                {formNominal !== selectedItemsSummary.total && (
                  <p className="mt-1 text-[11px] font-bold text-critical">
                    Nominal harus sama persis dengan total item terpilih (
                    {formatRupiah(selectedItemsSummary.total)})!
                  </p>
                )}
              </div>

              <Textarea
                label="Uraian / Catatan Setoran"
                value={formCatatan}
                onChange={(e) => setFormCatatan(e.target.value)}
                rows={2}
                placeholder="Catatan berita acara penyetoran..."
              />

              <p className="text-xs text-muted">
                Petugas Pencatat:{' '}
                <span className="font-bold text-ink">
                  {adminSession?.nama_tampil ?? 'PETUGAS'}
                </span>
              </p>
            </div>

            {/* PANEL KANAN: Daftar Item Belum Disetor */}
            <div className="lg:col-span-6 space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-tertiary">
                  Item Transaksi Belum Disetor ({modalAvailableItems.length})
                </span>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  leftIcon={<CheckSquare className="h-3.5 w-3.5" />}
                  onClick={handleSelectAllBelumDisetor}
                >
                  Pilih Belum Disetor
                </Button>
              </div>

              <SearchInput
                value={itemSearch}
                onChange={setItemSearch}
                placeholder="Cari No. TRX / Nama Santri / NIS..."
              />

              <div className="flex-1 max-h-72 overflow-y-auto rounded-base border border-line divide-y divide-line">
                {modalAvailableItems.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="Tidak ada item siap setor"
                      description="Semua pembayaran valid pada pos & unit ini sudah disetorkan."
                    />
                  </div>
                ) : (
                  modalAvailableItems.map((it) => {
                    const s = santriMap.get(it.santri_id);
                    const tx = trxMap.get(it.transaksi_id);
                    const checked = selectedItemIds.includes(it.id);
                    return (
                      <label
                        key={it.id}
                        className={`flex items-center justify-between gap-2 p-2.5 text-xs cursor-pointer hover:bg-hover/60 ${
                          checked ? 'bg-hover/40' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleItem(it.id)}
                            className="h-4 w-4 accent-primary shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-ink truncate">
                              {toUpperName(s?.nama ?? it.santri_id)}
                            </p>
                            <p className="text-[11px] text-muted truncate">
                              {tx?.no_transaksi ?? '-'} • NIS {s?.nis ?? '-'}
                            </p>
                          </div>
                        </div>
                        <span className="font-extrabold text-primary shrink-0">
                          {formatRupiah(it.nominal_alokasi)}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="rounded-base bg-tertiary text-white p-3 flex items-center justify-between text-xs">
                <div>
                  <p className="text-white/75">Terpilih untuk Disetor</p>
                  <p className="font-bold">
                    {selectedItemsSummary.santriCount} santri •{' '}
                    {selectedItemsSummary.count} item
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-white/75">Total Nominal Terpilih</p>
                  <p className="text-base font-extrabold text-secondary">
                    {formatRupiah(selectedItemsSummary.total)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              loading={saving}
              disabled={
                selectedItemIds.length === 0 ||
                formNominal !== selectedItemsSummary.total
              }
            >
              Simpan & Catat Setoran
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL BUKTI SETORAN (PDF / 58mm BT) */}
      <Modal
        open={Boolean(buktiTarget)}
        onClose={() => setBuktiTarget(null)}
        title="Bukti Penyetoran Dana"
        subtitle="Cetak arsip berita acara penyerahan dana ke Yayasan / Mitra."
      >
        {buktiTarget && (
          <div className="space-y-4">
            <div className="rounded-card border border-line bg-canvas p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <StatusBadge status="DISETUJUI" label="SETORAN TERCATAT" />
                <span className="font-bold text-muted">
                  {formatTanggalWaktuWIB(buktiTarget.waktu_setor)}
                </span>
              </div>
              <p className="text-sm font-extrabold text-ink">
                Pos: {biayaMap.get(buktiTarget.biaya_id)?.nama_biaya ?? '-'}
              </p>
              <p>
                Disetorkan Kepada:{' '}
                <span className="font-bold">{buktiTarget.disetorkan_kepada}</span>
              </p>
              <p>
                Cakupan: <span className="font-bold">{buktiTarget.jumlah_santri}</span>{' '}
                santri ({buktiTarget.transaksi_item_ids.length} transaksi)
              </p>
              <p className="text-lg font-extrabold text-primary pt-1">
                {formatRupiah(buktiTarget.nominal_disetorkan)}
              </p>
              <p className="italic text-muted">
                ({terbilang(buktiTarget.nominal_disetorkan)})
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Bluetooth className="h-4 w-4" />}
                onClick={() => void handlePrintSetoranBt(buktiTarget)}
              >
                Print 58mm BT
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<FileDown className="h-4 w-4" />}
                onClick={() => void handleCetakSetoranPdf(buktiTarget)}
              >
                Unduh Berita Acara PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* REASON MODAL BATALKAN SETORAN */}
      <ReasonModal
        open={Boolean(batalTarget)}
        onClose={() => setBatalTarget(null)}
        title="Batalkan Penyetoran Dana?"
        description={
          batalTarget
            ? `Setoran sebesar ${formatRupiah(
                batalTarget.nominal_disetorkan
              )} kepada ${
                batalTarget.disetorkan_kepada
              } akan dibatalkan dan seluruh item kembali ke status Belum Disetor.`
            : ''
        }
        confirmLabel="Ya, Batalkan Setoran"
        onConfirm={async (reason) => {
          if (!batalTarget) return;
          try {
            await pembayaranService.batalkanSetoranDana(
              batalTarget.id,
              reason,
              adminSession
            );
            showToast({
              type: 'success',
              title: 'Setoran dibatalkan & item dikembalikan ke kas siap setor',
            });
            setBatalTarget(null);
            await loadData();
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Gagal membatalkan setoran',
              description: err instanceof Error ? err.message : undefined,
            });
          }
        }}
      />
    </div>
  );
};
