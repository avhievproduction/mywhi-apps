import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  FileSpreadsheet,
  History,
  Keyboard,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  ShieldX,
  Trash2,
  UserCheck,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import { KwitansiModal } from '@/components/print';
import {
  Button,
  Card,
  Checkbox,
  CurrencyInput,
  DataTable,
  DateRangeInput,
  DateTimeInput,
  EmptyState,
  FilterBar,
  GenderBadge,
  Input,
  KeyboardShortcutHint,
  Modal,
  MoneyText,
  RadioCardGroup,
  ReasonModal,
  SantriQuickFind,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  UnitSwitcher,
  WaComposeModal,
} from '@/components/shared';
import { filterByRoleScope, getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  allocateTotalToTagihan,
  pembayaranService,
  type AlokasiInput,
} from '@/services/pembayaran.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Kelas,
  LembagaSettings,
  MasterBiaya,
  MetodePembayaran,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  PembayaranVerifikasiWali,
  Santri,
  SarprasRuangan,
  TagihanSantri,
  UnitGender,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
} from '@/utils/formatters';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

type KasirTab = 'kasir' | 'verifikasi' | 'riwayat';

export const LoketKasirPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [tab, setTab] = useState<KasirTab>('kasir');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [waTemplates, setWaTemplates] = useState<Record<string, string> | undefined>();
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [asramaList, setAsramaList] = useState<SarprasRuangan[]>([]);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);
  const [trxList, setTrxList] = useState<PembayaranTransaksi[]>([]);
  const [trxItemsAll, setTrxItemsAll] = useState<PembayaranTransaksiItem[]>([]);
  const [verifikasiList, setVerifikasiList] = useState<
    PembayaranVerifikasiWali[]
  >([]);
  const [loading, setLoading] = useState(true);

  // Tab 1: Layar Kasir State
  const [selectedSantri, setSelectedSantri] = useState<Santri | null>(null);
  const [checkedBills, setCheckedBills] = useState<Record<string, boolean>>({});
  const [customNominals, setCustomNominals] = useState<Record<string, number>>({});
  const [autoAllocInput, setAutoAllocInput] = useState<number>(0);
  const [metode, setMetode] = useState<MetodePembayaran>('TUNAI');
  const [uangDiterima, setUangDiterima] = useState<number>(0);
  const [isBackdate, setIsBackdate] = useState(false);
  const [backdateDate, setBackdateDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [backdateTime, setBackdateTime] = useState('12:00');
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dupConfirmOpen, setDupConfirmOpen] = useState(false);

  // Tab 2: Verifikasi Mandiri State
  const [verStatusFilter, setVerStatusFilter] = useState<'MENUNGGU' | 'ALL'>('MENUNGGU');
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [rejectVerTarget, setRejectVerTarget] =
    useState<PembayaranVerifikasiWali | null>(null);
  const [adjustModalTarget, setAdjustModalTarget] =
    useState<PembayaranVerifikasiWali | null>(null);
  const [adjustAlloc, setAdjustAlloc] = useState<Record<string, number>>({});

  // Tab 3: Riwayat State
  const [histSearch, setHistSearch] = useState('');
  const [histStatus, setHistStatus] = useState('ALL');
  const [histMetode, setHistMetode] = useState('ALL');
  const [histKelas, setHistKelas] = useState('ALL');
  const [histStart, setHistStart] = useState('');
  const [histEnd, setHistEnd] = useState('');

  // Kwitansi, WA, Hard Delete Modals
  const [kwitansiTrx, setKwitansiTrx] = useState<PembayaranTransaksi | null>(
    null
  );
  const [waModalData, setWaModalData] = useState<{
    wa: string;
    msg: string;
  } | null>(null);
  const [hardDelTarget, setHardDelTarget] = useState<PembayaranTransaksi | null>(
    null
  );
  const [hardDelConfirmText, setHardDelConfirmText] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    await repo.init();
    const [lem, sys, snt, kls, rng, bia, tag, trx, items, ver] =
      await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        repo.list('santri'),
        repo.list('kelas'),
        repo.list('sarpras_ruangan'),
        repo.list('master_biaya'),
        repo.list('tagihan_santri'),
        repo.list('pembayaran_transaksi', {
          orderBy: { field: 'waktu_bayar', direction: 'desc' },
        }),
        repo.list('pembayaran_transaksi_item'),
        repo.list('pembayaran_verifikasi_wali', {
          orderBy: { field: 'created_at', direction: 'desc' },
        }),
      ]);
    setLembaga(lem);
    setWaTemplates(sys?.wa_templates);
    setSantriAll(snt);
    setKelasList(kls);
    setAsramaList(rng);
    setBiayaList(bia);
    setTagihanAll(tag);
    setTrxList(trx);
    setTrxItemsAll(items);
    setVerifikasiList(ver);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const effectiveUnit: UnitGender = useMemo(() => {
    if (!adminSession) return activeUnitGender;
    if (adminSession.role === 'PEMBAYARAN_PUTRA') return 'PUTRA';
    if (adminSession.role === 'PEMBAYARAN_PUTRI') return 'PUTRI';
    return activeUnitGender;
  }, [adminSession, activeUnitGender]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );
  const asramaMap = useMemo(
    () => new Map(asramaList.map((a) => [a.id, a.nama_ruang])),
    [asramaList]
  );
  const biayaMap = useMemo(
    () => new Map(biayaList.map((b) => [b.id, b])),
    [biayaList]
  );
  const tagihanMap = useMemo(
    () => new Map(tagihanAll.map((t) => [t.id, t])),
    [tagihanAll]
  );

  // Scoped lists (Putra vs Putri strictly isolated)
  const scopedTrx = useMemo(() => {
    if (!adminSession) return trxList;
    if (adminSession.role === 'SUPER_ADMIN') {
      return trxList.filter((t) => t.unit_gender === effectiveUnit);
    }
    return filterByRoleScope(trxList, adminSession.role, effectiveUnit);
  }, [trxList, adminSession, effectiveUnit]);

  const scopedVerifikasi = useMemo(() => {
    if (!adminSession) return verifikasiList;
    if (adminSession.role === 'SUPER_ADMIN') {
      return verifikasiList.filter((v) => v.unit_gender === effectiveUnit);
    }
    return filterByRoleScope(verifikasiList, adminSession.role, effectiveUnit);
  }, [verifikasiList, adminSession, effectiveUnit]);

  const pendingVerCount = useMemo(
    () => scopedVerifikasi.filter((v) => v.status === 'MENUNGGU').length,
    [scopedVerifikasi]
  );

  // Bills for selected santri in Tab 1
  const santriOpenBills = useMemo(() => {
    if (!selectedSantri) return [];
    return tagihanAll
      .filter(
        (t) =>
          t.santri_id === selectedSantri.id &&
          (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN') &&
          t.sisa > 0
      )
      .sort((a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo));
  }, [tagihanAll, selectedSantri]);

  const totalPiutangSantri = useMemo(
    () => santriOpenBills.reduce((s, t) => s + t.sisa, 0),
    [santriOpenBills]
  );

  const handleSelectSantri = (s: Santri) => {
    setSelectedSantri(s);
    const open = tagihanAll.filter(
      (t) =>
        t.santri_id === s.id &&
        (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN') &&
        t.sisa > 0
    );
    const nextChecked: Record<string, boolean> = {};
    const nextNominals: Record<string, number> = {};
    for (const b of open) {
      nextChecked[b.id] = false;
      nextNominals[b.id] = b.sisa;
    }
    setCheckedBills(nextChecked);
    setCustomNominals(nextNominals);
    setAutoAllocInput(0);
    setUangDiterima(0);
  };

  const selectedAlokasi: AlokasiInput[] = useMemo(() => {
    return santriOpenBills
      .filter((b) => checkedBills[b.id])
      .map((b) => ({
        tagihanId: b.id,
        nominal: customNominals[b.id] ?? b.sisa,
      }))
      .filter((a) => a.nominal > 0);
  }, [santriOpenBills, checkedBills, customNominals]);

  const subtotalKasir = useMemo(
    () => selectedAlokasi.reduce((sum, a) => sum + a.nominal, 0),
    [selectedAlokasi]
  );

  const handleApplyAutoAllocate = () => {
    if (autoAllocInput <= 0 || santriOpenBills.length === 0) return;
    const allocated = allocateTotalToTagihan(
      santriOpenBills,
      biayaMap,
      autoAllocInput
    );
    const nextChecked: Record<string, boolean> = {};
    const nextNominals: Record<string, number> = { ...customNominals };
    for (const b of santriOpenBills) {
      const found = allocated.find((a) => a.tagihanId === b.id);
      nextChecked[b.id] = Boolean(found);
      if (found) nextNominals[b.id] = found.nominal;
    }
    setCheckedBills(nextChecked);
    setCustomNominals(nextNominals);
    showToast({
      type: 'info',
      title: 'Alokasi Otomatis Diterapkan',
      description: `${allocated.length} tagihan dialokasikan dari jatuh tempo terlama.`,
    });
  };

  const executePayment = useCallback(
    async (skipDupCheck = false) => {
      if (!selectedSantri || selectedAlokasi.length === 0 || submitting) return;
      if (isBackdate && !catatan.trim()) {
        showToast({
          type: 'error',
          title: 'Catatan Wajib Diisi',
          description: 'Pembayaran Backdate wajib menuliskan alasan di catatan.',
        });
        return;
      }

      // Duplicate transaction protection within 60 seconds
      if (!skipDupCheck) {
        const nowMs = Date.now();
        const recentDup = trxList.find(
          (t) =>
            t.status === 'VALID' &&
            t.santri_id === selectedSantri.id &&
            t.total_nominal === subtotalKasir &&
            nowMs - new Date(t.waktu_bayar).getTime() < 60_000
        );
        if (recentDup) {
          setDupConfirmOpen(true);
          return;
        }
      }

      setSubmitting(true);
      try {
        const waktuISO = isBackdate
          ? `${backdateDate}T${backdateTime}:00+07:00`
          : undefined;
        const { transaksi } = await pembayaranService.prosesPembayaran({
          santri: selectedSantri,
          alokasi: selectedAlokasi,
          metode,
          waktuBayarISO: waktuISO,
          isBackdate,
          catatan: catatan.trim() || null,
          petugas: adminSession,
        });

        showToast({
          type: 'success',
          title: `Pembayaran Berhasil (${transaksi.no_transaksi})`,
          description: `Diterima ${formatRupiah(transaksi.total_nominal)} dari ${
            selectedSantri.nama
          }.`,
        });

        setCatatan('');
        setIsBackdate(false);
        setUangDiterima(0);
        setCheckedBills({});
        await loadData();
        setKwitansiTrx(transaksi);
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Gagal Memproses Pembayaran',
          description:
            err instanceof Error ? err.message : 'Periksa alokasi tagihan.',
        });
      } finally {
        setSubmitting(false);
      }
    },
    [
      selectedSantri,
      selectedAlokasi,
      submitting,
      isBackdate,
      catatan,
      trxList,
      subtotalKasir,
      backdateDate,
      backdateTime,
      metode,
      adminSession,
      showToast,
      loadData,
    ]
  );

  // Keyboard shortcuts: F2 focus search, F9 submit payment, Esc clear
  useEffect(() => {
    if (tab !== 'kasir') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        const inp = document.querySelector<HTMLInputElement>(
          'input[placeholder*="Cari Nama"]'
        );
        inp?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        void executePayment(false);
      } else if (e.key === 'Escape' && !kwitansiTrx && !dupConfirmOpen) {
        setSelectedSantri(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, executePayment, kwitansiTrx, dupConfirmOpen]);

  // Filtered Riwayat
  const filteredRiwayat = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return scopedTrx.filter((t) => {
      if (histStatus !== 'ALL' && t.status !== histStatus) return false;
      if (histMetode !== 'ALL' && t.metode !== histMetode) return false;
      const s = santriMap.get(t.santri_id);
      if (histKelas !== 'ALL' && s?.kelas_id !== histKelas) return false;
      const dt = t.waktu_bayar.slice(0, 10);
      if (histStart && dt < histStart) return false;
      if (histEnd && dt > histEnd) return false;
      if (!q) return true;
      return (
        t.no_transaksi.toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q) ||
        (t.catatan ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    scopedTrx,
    histStatus,
    histMetode,
    histKelas,
    histStart,
    histEnd,
    histSearch,
    santriMap,
  ]);

  const openAdjustVerifikasi = (req: PembayaranVerifikasiWali) => {
    const map: Record<string, number> = {};
    const targetBills = tagihanAll.filter((t) => req.tagihan_ids.includes(t.id));
    const allocated = allocateTotalToTagihan(
      targetBills,
      biayaMap,
      req.total_nominal
    );
    for (const t of targetBills) {
      map[t.id] = allocated.find((a) => a.tagihanId === t.id)?.nominal ?? 0;
    }
    setAdjustAlloc(map);
    setAdjustModalTarget(req);
  };

  const kwitansiSantri = kwitansiTrx
    ? santriMap.get(kwitansiTrx.santri_id) ?? null
    : null;
  const kwitansiItems = kwitansiTrx
    ? trxItemsAll.filter((it) => it.transaksi_id === kwitansiTrx.id)
    : [];
  const kwitansiSisaTerbuka = kwitansiSantri
    ? tagihanAll
        .filter(
          (t) =>
            t.santri_id === kwitansiSantri.id &&
            (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
        )
        .reduce((s, t) => s + t.sisa, 0)
    : 0;

  const todayDateStr = new Date().toISOString().slice(0, 10);
  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title={`Loket Kasir & Verifikasi Pembayaran — Unit ${effectiveUnit}`}
        description="Pembayaran tagihan pendidikan terpisah mutlak Putra vs Putri. Tidak ada edit/hapus transaksi bagi kasir."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {adminSession?.role === 'SUPER_ADMIN' && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={(u) => {
                  setActiveUnitGender(u);
                  setSelectedSantri(null);
                }}
              />
            )}
            <KeyboardShortcutHint keys={['F2']} label="Cari" />
            <KeyboardShortcutHint keys={['F9']} label="Proses" />
          </div>
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as KasirTab)}
        items={[
          {
            id: 'kasir',
            label: 'Loket Kasir Pembayaran',
            icon: <Banknote className="h-4 w-4" />,
          },
          {
            id: 'verifikasi',
            label: 'Verifikasi Bayar Mandiri',
            badge: pendingVerCount,
            icon: <UserCheck className="h-4 w-4" />,
          },
          {
            id: 'riwayat',
            label: 'Riwayat Transaksi & Void',
            badge: scopedTrx.length,
            icon: <History className="h-4 w-4" />,
          },
        ]}
      />

      {/* ===================================================== */}
      {/* TAB 1: LAYAR KASIR PEMBAYARAN (Stitch-inspired 2-col) */}
      {/* ===================================================== */}
      {tab === 'kasir' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* PANEL KIRI (5 col): Identifikasi & Profil Santri */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-tertiary">
                  <QrCode className="h-4 w-4 text-primary" />
                  Identifikasi Santri
                </span>
                <KeyboardShortcutHint keys={['F2']} />
              </div>
              <SantriQuickFind
                label=""
                selectedSantri={selectedSantri}
                onSelect={handleSelectSantri}
                onClear={() => setSelectedSantri(null)}
                placeholder="Cari Nama / NIS 8 digit / Scan QR..."
              />
            </Card>

            {selectedSantri ? (
              <>
                {/* Kartu Profil Santri Emerald */}
                <div className="rounded-hero bg-gradient-to-br from-primary to-tertiary p-5 text-white shadow-floating space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold tracking-tight">
                          {selectedSantri.nama}
                        </h3>
                        <GenderBadge kategori={selectedSantri.unit_gender} />
                      </div>
                      <p className="mt-1 text-xs text-white/85">
                        NIS: <strong className="font-mono">{selectedSantri.nis}</strong> •{' '}
                        {kelasMap.get(selectedSantri.kelas_id ?? '') ?? '-'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="!border-white/40 !text-white hover:!bg-white/10"
                      onClick={() => setSelectedSantri(null)}
                    >
                      Ganti
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
                    <div>
                      <p className="text-white/70 text-[10px] uppercase font-bold">
                        Kamar / Asrama
                      </p>
                      <p className="font-bold">
                        {asramaMap.get(selectedSantri.asrama_id ?? '') ?? '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-white/70 text-[10px] uppercase font-bold">
                        Daerah Asal
                      </p>
                      <p className="font-bold truncate">
                        {selectedSantri.desa_kelurahan || '-'},{' '}
                        {selectedSantri.kabupaten_kota || ''}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-white/70 text-[10px] uppercase font-bold">
                        Wali Santri & Kontak WhatsApp
                      </p>
                      <p className="font-bold">
                        {selectedSantri.nama_wali || '-'} •{' '}
                        <span className="font-mono">
                          {selectedSantri.no_wa_wali || '-'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Kartu Status Finansial */}
                <Card className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      Status Finansial Santri
                    </span>
                    <StatusBadge
                      status={santriOpenBills.length > 0 ? 'BELUM_BAYAR' : 'LUNAS'}
                      label={
                        santriOpenBills.length > 0
                          ? `${santriOpenBills.length} Tagihan Terbuka`
                          : 'Bebas Tunggakan'
                      }
                    />
                  </div>
                  <p className="text-xs text-muted">Total Tanggungan Aktif:</p>
                  <div className="text-2xl font-extrabold">
                    <MoneyText
                      amount={totalPiutangSantri}
                      tone={totalPiutangSantri > 0 ? 'danger' : 'primary'}
                    />
                  </div>
                </Card>
              </>
            ) : (
              <EmptyState
                title="Pilih Santri Terlebih Dahulu"
                description={`Cari nama/NIS atau pindai QR E-ID santri Unit ${effectiveUnit} untuk menampilkan tagihan terbuka.`}
                icon={<Wallet className="h-6 w-6" />}
              />
            )}
          </div>

          {/* PANEL KANAN (7 col): Daftar Tagihan + Ringkasan Pembayaran */}
          <div className="lg:col-span-7 space-y-5">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionHeader
                  title="Daftar Tagihan Belum Terbayar"
                  description="Centang tagihan yang akan dibayar. Biaya non-cicil wajib lunas penuh."
                />
                {santriOpenBills.length > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const allChecked = santriOpenBills.every(
                        (b) => checkedBills[b.id]
                      );
                      const next: Record<string, boolean> = {};
                      santriOpenBills.forEach((b) => {
                        next[b.id] = !allChecked;
                      });
                      setCheckedBills(next);
                    }}
                  >
                    {santriOpenBills.every((b) => checkedBills[b.id])
                      ? 'Batal Pilih Semua'
                      : 'Pilih Semua'}
                  </Button>
                )}
              </div>

              {selectedSantri && santriOpenBills.length > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-end gap-2 rounded-base border border-line bg-canvas p-3">
                  <div className="flex-1">
                    <CurrencyInput
                      label="Alokasi Cepat dari 1 Total Nominal (Jatuh Tempo Terlama)"
                      value={autoAllocInput}
                      onChange={setAutoAllocInput}
                      showTerbilang={false}
                      placeholder="Masukkan total titipan wali..."
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={autoAllocInput <= 0}
                    onClick={handleApplyAutoAllocate}
                  >
                    Alokasikan Otomatis
                  </Button>
                </div>
              )}

              {!selectedSantri ? (
                <p className="py-6 text-center text-xs text-muted">
                  Daftar tagihan santri akan muncul di sini setelah santri dipilih.
                </p>
              ) : santriOpenBills.length === 0 ? (
                <EmptyState
                  title="Tidak Ada Tagihan Terbuka"
                  description={`Seluruh tagihan ${selectedSantri.nama} sudah lunas atau dibebaskan.`}
                />
              ) : (
                <div className="divide-y divide-line rounded-card border border-line">
                  {santriOpenBills.map((b) => {
                    const checked = Boolean(checkedBills[b.id]);
                    const biaya = biayaMap.get(b.biaya_id);
                    const bolehCicil = biaya?.boleh_cicil ?? false;
                    const overdue = b.jatuh_tempo < todayDateStr;
                    const allocVal = customNominals[b.id] ?? b.sisa;

                    return (
                      <div
                        key={b.id}
                        className={`flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                          checked ? 'bg-hover/60' : 'bg-card'
                        }`}
                      >
                        <label className="flex cursor-pointer items-start gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedBills((prev) => ({
                                ...prev,
                                [b.id]: e.target.checked,
                              }))
                            }
                            className="mt-1 h-4 w-4 accent-primary rounded"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-bold text-sm text-ink">
                              {b.nama_tagihan_lengkap}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                              <span className="font-mono">{b.no_tagihan}</span>
                              <span>• Jatuh Tempo: {formatTanggalID(b.jatuh_tempo)}</span>
                              {overdue && (
                                <StatusBadge status="TERLAMBAT" label="Terlambat" />
                              )}
                              <StatusBadge
                                status={bolehCicil ? 'AKTIF' : 'DRAF'}
                                label={bolehCicil ? 'Boleh Cicil' : 'Bayar Penuh'}
                              />
                            </div>
                          </div>
                        </label>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <div className="text-right">
                            <p className="text-[11px] text-muted">Sisa</p>
                            <MoneyText amount={b.sisa} tone="danger" />
                          </div>
                          {checked && bolehCicil && (
                            <div className="w-36">
                              <input
                                type="number"
                                min={1000}
                                max={b.sisa}
                                value={allocVal}
                                onChange={(e) => {
                                  const v = Math.min(
                                    b.sisa,
                                    Math.max(0, Number(e.target.value) || 0)
                                  );
                                  setCustomNominals((prev) => ({
                                    ...prev,
                                    [b.id]: v,
                                  }));
                                }}
                                aria-label={`Nominal bayar ${b.no_tagihan}`}
                                className="w-full rounded-base border border-primary bg-white px-2.5 py-1.5 text-right text-xs font-bold text-ink focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Ringkasan & Otorisasi Kasir */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-canvas p-4 border border-line">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Subtotal Pembayaran Kasir ({selectedAlokasi.length} tagihan)
                  </p>
                  <div className="mt-1 text-2xl font-extrabold text-primary">
                    <MoneyText amount={subtotalKasir} tone="primary" />
                  </div>
                </div>
                <div className="text-left sm:text-right text-xs">
                  <p className="font-bold text-tertiary flex items-center gap-1 sm:justify-end">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    {adminSession?.nama_tampil ?? 'Kasir'}
                  </p>
                  <p className="text-muted">
                    {roleCfg?.label} • Otoritas Valid
                  </p>
                </div>
              </div>

              {/* Metode Pembayaran */}
              <RadioCardGroup
                name="metode_kasir"
                value={metode}
                onChange={(v) => setMetode(v as MetodePembayaran)}
                columns={3}
                options={[
                  { value: 'TUNAI', title: 'Tunai (Cash)', description: 'Hitung kembalian otomatis' },
                  { value: 'TRANSFER_BANK', title: 'Transfer Bank', description: 'Rekening unit pesantren' },
                  { value: 'QRIS_DIGITAL', title: 'QRIS', description: 'Pembayaran QRIS kasir' },
                ]}
              />

              {metode === 'TUNAI' && subtotalKasir > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-base border border-line bg-canvas p-3">
                  <CurrencyInput
                    label="Uang Diterima dari Wali"
                    value={uangDiterima}
                    onChange={setUangDiterima}
                    showTerbilang={false}
                  />
                  <div className="flex flex-col justify-center rounded-base bg-card px-3.5 py-2 border border-line">
                    <span className="text-[11px] font-semibold text-muted">
                      Kembalian
                    </span>
                    <div className="text-lg font-extrabold">
                      <MoneyText
                        amount={Math.max(0, uangDiterima - subtotalKasir)}
                        tone={
                          uangDiterima >= subtotalKasir ? 'primary' : 'muted'
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Tanggal Bayar (Hari Ini vs Backdate) */}
              <div className="space-y-3 border-t border-hover pt-3">
                <Checkbox
                  label="Gunakan Tanggal Kustom (Backdate)"
                  description="Jika dibiarkan tidak dicentang, memakai tanggal & waktu WIB saat ini."
                  checked={isBackdate}
                  onChange={(e) => setIsBackdate(e.target.checked)}
                />
                {isBackdate && (
                  <DateTimeInput
                    label="Tanggal & Jam Backdate"
                    requiredMark
                    dateValue={backdateDate}
                    timeValue={backdateTime}
                    onChange={(d, t) => {
                      setBackdateDate(d);
                      setBackdateTime(t);
                    }}
                  />
                )}
              </div>

              <Textarea
                label={
                  isBackdate
                    ? 'Catatan / Alasan Backdate (Wajib)'
                    : 'Catatan Transaksi (Opsional)'
                }
                requiredMark={isBackdate}
                rows={2}
                placeholder="Contoh: Pembayaran SPP bulan Desember..."
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <Keyboard className="h-3.5 w-3.5" />
                  Tekan <strong>F9</strong> untuk proses cepat
                </span>
                <Button
                  size="lg"
                  loading={submitting}
                  disabled={
                    !selectedSantri ||
                    selectedAlokasi.length === 0 ||
                    (isBackdate && !catatan.trim())
                  }
                  leftIcon={<CreditCard className="h-4 w-4" />}
                  onClick={() => void executePayment(false)}
                >
                  Proses Pembayaran ({formatRupiah(subtotalKasir)})
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* TAB 2: VERIFIKASI PEMBAYARAN MANDIRI WALI SANTRI       */}
      {/* ===================================================== */}
      {tab === 'verifikasi' && (
        <div className="space-y-4">
          <FilterBar>
            <Button
              size="sm"
              variant={verStatusFilter === 'MENUNGGU' ? 'primary' : 'ghost'}
              onClick={() => setVerStatusFilter('MENUNGGU')}
            >
              Menunggu Verifikasi ({pendingVerCount})
            </Button>
            <Button
              size="sm"
              variant={verStatusFilter === 'ALL' ? 'primary' : 'ghost'}
              onClick={() => setVerStatusFilter('ALL')}
            >
              Semua Pengajuan ({scopedVerifikasi.length})
            </Button>
          </FilterBar>

          {scopedVerifikasi.filter((v) =>
            verStatusFilter === 'MENUNGGU' ? v.status === 'MENUNGGU' : true
          ).length === 0 ? (
            <EmptyState
              title="Belum ada pengajuan pembayaran mandiri"
              description="Bukti transfer / QRIS statis yang diunggah wali santri dari Portal Wali akan tampil di antrean ini."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {scopedVerifikasi
                .filter((v) =>
                  verStatusFilter === 'MENUNGGU' ? v.status === 'MENUNGGU' : true
                )
                .map((req) => {
                  const s = santriMap.get(req.santri_id);
                  const targetBills = tagihanAll.filter((t) =>
                    req.tagihan_ids.includes(t.id)
                  );
                  const totalBillsSisa = targetBills.reduce(
                    (sum, t) => sum + t.sisa,
                    0
                  );
                  const mismatch = req.total_nominal !== totalBillsSisa;

                  return (
                    <Card key={req.id} className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-tertiary">
                            {s?.nama ?? req.santri_id}
                          </p>
                          <p className="text-xs text-muted">
                            NIS {s?.nis ?? '-'} •{' '}
                            {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                          </p>
                        </div>
                        <StatusBadge status={req.status} />
                      </div>

                      <div className="flex gap-3 rounded-base border border-line bg-canvas p-3">
                        <button
                          type="button"
                          onClick={() => setZoomImage(req.bukti_url)}
                          className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-base border border-line bg-white"
                        >
                          <img
                            src={req.bukti_url}
                            alt="Bukti Transfer"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                            <ZoomIn className="h-5 w-5" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1 text-xs space-y-1">
                          <p>
                            Nominal Transfer:{' '}
                            <MoneyText amount={req.total_nominal} tone="primary" />
                          </p>
                          <p className="text-muted">
                            Metode: <strong>{req.metode_transfer}</strong> •{' '}
                            {formatTanggalWaktuWIB(req.created_at)}
                          </p>
                          {req.catatan_wali && (
                            <p className="italic text-muted">
                              &ldquo;{req.catatan_wali}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-xs space-y-1">
                        <p className="font-bold text-muted">Tagihan Dipilih:</p>
                        {targetBills.map((b) => (
                          <div key={b.id} className="flex justify-between">
                            <span>{b.nama_tagihan_lengkap}</span>
                            <MoneyText amount={b.sisa} />
                          </div>
                        ))}
                      </div>

                      {mismatch && req.status === 'MENUNGGU' && (
                        <div className="flex items-start gap-2 rounded-base border border-warning/30 bg-warning-bg p-2.5 text-[11px] font-semibold text-warning-text">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>
                            Nominal transfer ({formatRupiah(req.total_nominal)})
                            berbeda dengan total tagihan terpilih (
                            {formatRupiah(totalBillsSisa)}). Sesuaikan alokasi
                            sebelum menyetujui.
                          </span>
                        </div>
                      )}

                      {req.status === 'MENUNGGU' && (
                        <div className="flex flex-wrap justify-end gap-2 border-t border-hover pt-3">
                          <Button
                            size="sm"
                            variant="danger"
                            leftIcon={<X className="h-3.5 w-3.5" />}
                            onClick={() => setRejectVerTarget(req)}
                          >
                            Tolak
                          </Button>
                          {mismatch ? (
                            <Button
                              size="sm"
                              variant="accent"
                              onClick={() => openAdjustVerifikasi(req)}
                            >
                              Sesuaikan & Setujui
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              leftIcon={<Check className="h-3.5 w-3.5" />}
                              onClick={async () => {
                                const trx =
                                  await pembayaranService.approveVerifikasiWali({
                                    verifikasiId: req.id,
                                    session: adminSession,
                                  });
                                showToast({
                                  type: 'success',
                                  title: 'Verifikasi Disetujui',
                                  description: `Terbit kwitansi ${trx.no_transaksi}.`,
                                });
                                await loadData();
                                setKwitansiTrx(trx);
                              }}
                            >
                              Setujui & Verifikasi
                            </Button>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================== */}
      {/* TAB 3: RIWAYAT TRANSAKSI & VOID (NO EDIT/HAPUS KASIR) */}
      {/* ===================================================== */}
      {tab === 'riwayat' && (
        <div className="space-y-4">
          <FilterBar
            actions={
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={() =>
                  exportToExcel({
                    fileName: `Riwayat_Pembayaran_${effectiveUnit}.xlsx`,
                    sheetName: 'Transaksi',
                    columns: [
                      { key: 'no', header: 'No Transaksi', width: 18, formatter: (t) => t.no_transaksi },
                      { key: 'waktu', header: 'Waktu Bayar', width: 22, formatter: (t) => formatTanggalWaktuWIB(t.waktu_bayar) },
                      { key: 'nis', header: 'NIS', width: 12, formatter: (t) => santriMap.get(t.santri_id)?.nis ?? '-' },
                      { key: 'nama', header: 'Nama Santri', width: 26, formatter: (t) => santriMap.get(t.santri_id)?.nama ?? '-' },
                      { key: 'metode', header: 'Metode', width: 16, formatter: (t) => t.metode },
                      { key: 'total', header: 'Nominal', width: 14, formatter: (t) => t.total_nominal },
                      { key: 'petugas', header: 'Petugas', width: 22, formatter: (t) => t.petugas_nama },
                      { key: 'status', header: 'Status', width: 10, formatter: (t) => t.status },
                    ],
                    rows: filteredRiwayat,
                  })
                }
              >
                Ekspor Excel
              </Button>
            }
          >
            <SearchInput
              value={histSearch}
              onChange={setHistSearch}
              placeholder="Cari No. TRX, Nama, NIS..."
              className="w-full sm:w-56"
            />
            <div className="w-36">
              <Select
                value={histStatus}
                onChange={(e) => setHistStatus(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Status' },
                  { value: 'VALID', label: 'Valid' },
                  { value: 'VOID', label: 'Void' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-40">
              <Select
                value={histMetode}
                onChange={(e) => setHistMetode(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Metode' },
                  { value: 'TUNAI', label: 'Tunai' },
                  { value: 'TRANSFER_BANK', label: 'Transfer Bank' },
                  { value: 'QRIS_DIGITAL', label: 'QRIS' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-44">
              <Select
                value={histKelas}
                onChange={(e) => setHistKelas(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Kelas' },
                  ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <DateRangeInput
              startDate={histStart}
              endDate={histEnd}
              onChange={(s, e) => {
                setHistStart(s);
                setHistEnd(e);
              }}
            />
          </FilterBar>

          <DataTable
            data={filteredRiwayat}
            loading={loading}
            columns={[
              {
                key: 'no_transaksi',
                header: 'No. Transaksi',
                sortable: true,
                render: (t) => (
                  <div className={t.status === 'VOID' ? 'opacity-55 line-through' : ''}>
                    <p className="font-mono font-bold text-primary">
                      {t.no_transaksi}
                    </p>
                    <p className="text-[11px] text-muted">
                      {formatTanggalWaktuWIB(t.waktu_bayar)}
                    </p>
                    {t.is_backdate && (
                      <StatusBadge status="TERLAMBAT" label="Backdate" />
                    )}
                  </div>
                ),
              },
              {
                key: 'santri',
                header: 'Santri',
                render: (t) => {
                  const s = santriMap.get(t.santri_id);
                  return (
                    <div className={t.status === 'VOID' ? 'opacity-60' : ''}>
                      <p className="font-bold text-ink">{s?.nama ?? t.santri_id}</p>
                      <p className="text-xs text-muted">
                        NIS {s?.nis ?? '-'} • {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                      </p>
                    </div>
                  );
                },
              },
              {
                key: 'metode',
                header: 'Metode & Petugas',
                render: (t) => (
                  <div className="text-xs">
                    <p className="font-semibold">{t.metode}</p>
                    <p className="text-muted">{t.petugas_nama}</p>
                  </div>
                ),
              },
              {
                key: 'total_nominal',
                header: 'Nominal',
                align: 'right',
                sortable: true,
                sortValue: (t) => t.total_nominal,
                render: (t) => (
                  <div className={t.status === 'VOID' ? 'line-through opacity-50' : ''}>
                    <MoneyText amount={t.total_nominal} tone="primary" />
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (t) => (
                  <div className="space-y-1">
                    <StatusBadge status={t.status} />
                    {t.status === 'VOID' && t.alasan_void && (
                      <p className="text-[10px] text-critical max-w-[160px]">
                        Oleh {t.void_by}: {t.alasan_void}
                      </p>
                    )}
                  </div>
                ),
              },
            ]}
            rowActions={(t) => {
              const s = santriMap.get(t.santri_id);
              const items = trxItemsAll.filter((it) => it.transaksi_id === t.id);
              return (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Printer className="h-3.5 w-3.5" />}
                    onClick={() => setKwitansiTrx(t)}
                  >
                    Kwitansi
                  </Button>
                  {s && t.status === 'VALID' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                      onClick={() => {
                        const msg = renderWaTemplate(
                          'BUKTI_PEMBAYARAN',
                          {
                            nama: s.nama,
                            kelas: kelasMap.get(s.kelas_id ?? '') ?? '-',
                            no_transaksi: t.no_transaksi,
                            tanggal: formatTanggalWaktuWIB(t.waktu_bayar),
                            rincian: items
                              .map(
                                (it) =>
                                  tagihanMap.get(it.tagihan_id)?.nama_tagihan_lengkap ??
                                  'Pembayaran'
                              )
                              .join(', '),
                            total: t.total_nominal,
                            sisa_tanggungan: tagihanAll
                              .filter(
                                (tg) =>
                                  tg.santri_id === s.id &&
                                  (tg.status === 'BELUM_BAYAR' ||
                                    tg.status === 'SEBAGIAN')
                              )
                              .reduce((sum, tg) => sum + tg.sisa, 0),
                          },
                          waTemplates
                        );
                        setWaModalData({ wa: s.no_wa_wali, msg });
                      }}
                    >
                      WA
                    </Button>
                  )}
                  {t.status === 'VALID' && (
                    <Button
                      size="sm"
                      variant="danger"
                      leftIcon={<ShieldX className="h-3.5 w-3.5" />}
                      onClick={() => setKwitansiTrx(t)}
                    >
                      Void
                    </Button>
                  )}
                  {/* Hapus Permanen HANYA untuk SUPER_ADMIN & status VOID */}
                  {t.status === 'VOID' && adminSession?.role === 'SUPER_ADMIN' && (
                    <Button
                      size="sm"
                      variant="danger"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setHardDelConfirmText('');
                        setHardDelTarget(t);
                      }}
                    >
                      Hapus Permanen
                    </Button>
                  )}
                </>
              );
            }}
          />
        </div>
      )}

      {/* Modal Kwitansi 58mm / A5 / WA / Void */}
      <KwitansiModal
        open={Boolean(kwitansiTrx)}
        onClose={() => setKwitansiTrx(null)}
        lembaga={lembaga}
        transaksi={kwitansiTrx}
        items={kwitansiItems}
        santri={kwitansiSantri}
        kelasNama={kelasMap.get(kwitansiSantri?.kelas_id ?? '') ?? '-'}
        tagihanMap={tagihanMap}
        sisaTanggunganTerbuka={kwitansiSisaTerbuka}
        waTemplates={waTemplates}
        onVoidSuccess={loadData}
      />

      {/* Modal Perlindungan Duplikat 60 detik */}
      <Modal
        open={dupConfirmOpen}
        onClose={() => setDupConfirmOpen(false)}
        title="Peringatan Kemungkinan Transaksi Ganda"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDupConfirmOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setDupConfirmOpen(false);
                void executePayment(true);
              }}
            >
              Ya, Tetap Proses
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          Terdeteksi pembayaran untuk santri <strong>{selectedSantri?.nama}</strong>{' '}
          dengan nominal yang sama (<strong>{formatRupiah(subtotalKasir)}</strong>)
          dalam 60 detik terakhir. Pastikan ini bukan klik ganda.
        </p>
      </Modal>

      {/* Modal Zoom Bukti Transfer */}
      <Modal
        open={Boolean(zoomImage)}
        onClose={() => setZoomImage(null)}
        title="Pratinjau Bukti Transfer Wali Santri"
        size="lg"
        footer={
          <Button size="sm" onClick={() => setZoomImage(null)}>
            Tutup
          </Button>
        }
      >
        {zoomImage && (
          <div className="flex justify-center bg-canvas p-3 rounded-card">
            <img
              src={zoomImage}
              alt="Bukti Transfer Zoom"
              className="max-h-[70vh] w-auto rounded-base object-contain"
            />
          </div>
        )}
      </Modal>

      {/* Modal Penyesuaian Alokasi Verifikasi Mandiri */}
      <Modal
        open={Boolean(adjustModalTarget)}
        onClose={() => setAdjustModalTarget(null)}
        title="Sesuaikan Alokasi Pembayaran Mandiri"
        subtitle={
          adjustModalTarget
            ? `Nominal Transfer: ${formatRupiah(adjustModalTarget.total_nominal)}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setAdjustModalTarget(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                if (!adjustModalTarget) return;
                const alokasi = Object.entries(adjustAlloc)
                  .map(([tagihanId, nominal]) => ({ tagihanId, nominal }))
                  .filter((a) => a.nominal > 0);
                try {
                  const trx = await pembayaranService.approveVerifikasiWali({
                    verifikasiId: adjustModalTarget.id,
                    alokasiOverride: alokasi,
                    session: adminSession,
                  });
                  setAdjustModalTarget(null);
                  showToast({
                    type: 'success',
                    title: 'Verifikasi Disetujui',
                    description: `Terbit ${trx.no_transaksi}.`,
                  });
                  await loadData();
                  setKwitansiTrx(trx);
                } catch (err) {
                  showToast({
                    type: 'error',
                    title: 'Alokasi Tidak Valid',
                    description:
                      err instanceof Error ? err.message : 'Periksa nominal.',
                  });
                }
              }}
            >
              Setujui & Terbitkan Kwitansi
            </Button>
          </>
        }
      >
        {adjustModalTarget && (
          <div className="space-y-3">
            {adjustModalTarget.tagihan_ids.map((tid) => {
              const t = tagihanMap.get(tid);
              if (!t) return null;
              return (
                <div
                  key={tid}
                  className="flex items-center justify-between gap-3 rounded-base border border-line p-3 text-xs"
                >
                  <div>
                    <p className="font-bold">{t.nama_tagihan_lengkap}</p>
                    <p className="text-muted">Sisa: {formatRupiah(t.sisa)}</p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={t.sisa}
                    value={adjustAlloc[tid] ?? 0}
                    onChange={(e) =>
                      setAdjustAlloc((prev) => ({
                        ...prev,
                        [tid]: Math.min(t.sisa, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-32 rounded border border-primary px-2 py-1.5 text-right font-bold"
                  />
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(rejectVerTarget)}
        onClose={() => setRejectVerTarget(null)}
        title="Tolak Bukti Pembayaran Mandiri"
        label="Alasan Penolakan"
        confirmLabel="Tolak Pengajuan"
        onConfirm={async (alasan) => {
          if (!rejectVerTarget) return;
          await pembayaranService.rejectVerifikasiWali(
            rejectVerTarget.id,
            alasan,
            adminSession
          );
          showToast({ type: 'info', title: 'Pengajuan Pembayaran Ditolak' });
          setRejectVerTarget(null);
          await loadData();
        }}
      />

      {/* Modal Hapus Permanen Khusus Super Admin (Ketik HAPUS) */}
      <Modal
        open={Boolean(hardDelTarget)}
        onClose={() => setHardDelTarget(null)}
        title="Hapus Permanen Transaksi Void (Super Admin)"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setHardDelTarget(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={hardDelConfirmText !== 'HAPUS'}
              onClick={async () => {
                if (!hardDelTarget) return;
                const res = await pembayaranService.hapusPermanenVoid(
                  hardDelTarget.id,
                  adminSession
                );
                if (!res.ok) {
                  showToast({ type: 'error', title: 'Ditolak', description: res.error });
                } else {
                  showToast({ type: 'success', title: 'Transaksi Void Dihapus Permanen' });
                  await loadData();
                }
                setHardDelTarget(null);
              }}
            >
              Hapus Permanen
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-ink">
            Anda akan menghapus permanen data VOID{' '}
            <strong className="font-mono">{hardDelTarget?.no_transaksi}</strong>.
            Ketik <strong>HAPUS</strong> untuk mengonfirmasi:
          </p>
          <Input
            placeholder="Ketik HAPUS"
            value={hardDelConfirmText}
            onChange={(e) => setHardDelConfirmText(e.target.value.toUpperCase())}
          />
        </div>
      </Modal>

      <WaComposeModal
        open={Boolean(waModalData)}
        onClose={() => setWaModalData(null)}
        title="Kirim Konfirmasi Pembayaran via WhatsApp"
        initialWa={waModalData?.wa ?? ''}
        initialMessage={waModalData?.msg ?? ''}
      />
    </div>
  );
};
