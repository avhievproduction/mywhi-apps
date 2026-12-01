import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import { KartuEIDPreview } from '@/components/print';
import {
  Button,
  Card,
  Checkbox,
  ConfirmVoidModal,
  CurrencyInput,
  DataTable,
  EmptyState,
  FilterBar,
  GenderBadge,
  HeroCard,
  Input,
  MetricTile,
  Modal,
  MoneyText,
  ProgressBar,
  RadioCardGroup,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  UnitSwitcher,
  WaComposeModal,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  pembayaranService,
  type TagihanMassalPreviewResult,
} from '@/services/pembayaran.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Beasiswa,
  Kelas,
  LembagaSettings,
  MasterBiaya,
  PaketBiaya,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Santri,
  SarprasRuangan,
  StatusTagihan,
  TagihanSantri,
  TahunAjaran,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import { generateSuratTagihanPDF } from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

const BULAN_OPTIONS = [
  { key: '01', label: 'Januari' },
  { key: '02', label: 'Februari' },
  { key: '03', label: 'Maret' },
  { key: '04', label: 'April' },
  { key: '05', label: 'Mei' },
  { key: '06', label: 'Juni' },
  { key: '07', label: 'Juli' },
  { key: '08', label: 'Agustus' },
  { key: '09', label: 'September' },
  { key: '10', label: 'Oktober' },
  { key: '11', label: 'November' },
  { key: '12', label: 'Desember' },
];

export const TagihanMassalPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;

  const [loading, setLoading] = useState(true);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [waTemplates, setWaTemplates] = useState<Record<string, string> | undefined>();
  const [tahunAjaranList, setTahunAjaranList] = useState<TahunAjaran[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [asramaList, setAsramaList] = useState<SarprasRuangan[]>([]);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [paketList, setPaketList] = useState<PaketBiaya[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);
  const [trxAll, setTrxAll] = useState<PembayaranTransaksi[]>([]);
  const [trxItemsAll, setTrxItemsAll] = useState<PembayaranTransaksiItem[]>([]);
  const [beasiswaAll, setBeasiswaAll] = useState<Beasiswa[]>([]);

  // Auto-generate notice
  const [autoInfo, setAutoInfo] = useState<{
    monthlyCandidates: Array<{
      biaya: MasterBiaya;
      periodeKey: string;
      belumTerbitCount: number;
    }>;
    santriBaruTanpaTagihanCount: number;
    currentPeriodeKey: string;
  } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StatusTagihan>('ALL');
  const [filterPeriode, setFilterPeriode] = useState('ALL');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [filterBiaya, setFilterBiaya] = useState('ALL');

  // Recalc state
  const [recalcLoading, setRecalcLoading] = useState(false);

  // Edit tagihan modal
  const [editTarget, setEditTarget] = useState<TagihanSantri | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editNominal, setEditNominal] = useState(0);
  const [editJatuhTempo, setEditJatuhTempo] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Void tagihan modal
  const [voidTarget, setVoidTarget] = useState<TagihanSantri | null>(null);
  const [voidLoading, setVoidLoading] = useState(false);

  // WA Tagihan Modal
  const [waTarget, setWaTarget] = useState<{
    santri: Santri;
    message: string;
  } | null>(null);

  // Detail Santri Modal (3 tab + E-ID)
  const [detailSantri, setDetailSantri] = useState<Santri | null>(null);
  const [detailTab, setDetailTab] = useState<'tagihan' | 'bayar' | 'beasiswa'>(
    'tagihan'
  );
  const [eidOpen, setEidOpen] = useState(false);

  // Wizard Terbitkan Tagihan Massal (3 Langkah)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizMode, setWizMode] = useState<'SATUAN' | 'PAKET'>('SATUAN');
  const [wizBiayaId, setWizBiayaId] = useState('');
  const [wizPaketId, setWizPaketId] = useState('');
  const [wizTaId, setWizTaId] = useState('');
  const [wizPeriodeKey, setWizPeriodeKey] = useState('2026-12');
  const [wizPeriodeLabel, setWizPeriodeLabel] = useState('Desember 2026');
  const [wizJatuhTempo, setWizJatuhTempo] = useState('2026-12-10');
  const [wizSasaran, setWizSasaran] = useState<
    'SEMUA_AKTIF' | 'KELAS_TERTENTU' | 'MANUAL'
  >('SEMUA_AKTIF');
  const [wizKelasIds, setWizKelasIds] = useState<string[]>([]);
  const [wizSantriIds, setWizSantriIds] = useState<string[]>([]);
  const [wizSantriSearch, setWizSantriSearch] = useState('');
  const [wizPreview, setWizPreview] = useState<TagihanMassalPreviewResult | null>(
    null
  );
  const [wizLoading, setWizLoading] = useState(false);
  const [wizProgress, setWizProgress] = useState({ done: 0, total: 0 });
  const [wizResult, setWizResult] = useState<{
    preview: TagihanMassalPreviewResult;
    created: TagihanSantri[];
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        lemb,
        sys,
        ta,
        sn,
        kl,
        sr,
        bi,
        pk,
        tg,
        tx,
        txi,
        bs,
        autoCand,
      ] = await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        settingsService.listTahunAjaran(),
        repo.list('santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('sarpras_ruangan'),
        repo.list('master_biaya'),
        repo.list('paket_biaya'),
        repo.list('tagihan_santri'),
        repo.list('pembayaran_transaksi'),
        repo.list('pembayaran_transaksi_item'),
        repo.list('beasiswa'),
        pembayaranService.detectAutoGenerateCandidates(effectiveUnit),
      ]);
      setLembaga(lemb);
      setWaTemplates(sys?.wa_templates);
      setTahunAjaranList(ta);
      setSantriAll(sn);
      setKelasList(kl);
      setAsramaList(sr.filter((r) => r.jenis === 'ASRAMA'));
      setBiayaList(bi);
      setPaketList(pk);
      setTagihanAll(tg);
      setTrxAll(tx);
      setTrxItemsAll(txi);
      setBeasiswaAll(bs);
      setAutoInfo(autoCand);

      if (!wizBiayaId && bi[0]) setWizBiayaId(bi[0].id);
      if (!wizPaketId && pk[0]) setWizPaketId(pk[0].id);
      if (!wizTaId) {
        const activeTa = ta.find((t) => t.is_aktif) ?? ta[0];
        if (activeTa) setWizTaId(activeTa.id);
      }
    } finally {
      setLoading(false);
    }
  }, [effectiveUnit, wizBiayaId, wizPaketId, wizTaId]);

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
  const asramaMap = useMemo(
    () => new Map(asramaList.map((r) => [r.id, r.nama_ruang])),
    [asramaList]
  );
  const biayaMap = useMemo(
    () => new Map(biayaList.map((b) => [b.id, b])),
    [biayaList]
  );

  // Scoped strictly to Putra vs Putri
  const scopedTagihan = useMemo(
    () =>
      tagihanAll
        .filter((t) => t.unit_gender === effectiveUnit)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [tagihanAll, effectiveUnit]
  );

  const scopedSantri = useMemo(
    () =>
      santriAll.filter(
        (s) =>
          s.unit_gender === effectiveUnit &&
          s.status_santri !== 'LULUS' &&
          s.status_santri !== 'MUTASI'
      ),
    [santriAll, effectiveUnit]
  );

  const periodeOptions = useMemo(() => {
    const keys = Array.from(
      new Set(scopedTagihan.map((t) => t.periode_key))
    ).sort((a, b) => b.localeCompare(a));
    return keys.map((k) => ({ value: k, label: k }));
  }, [scopedTagihan]);

  const summary = useMemo(() => {
    const totalCount = scopedTagihan.length;
    const belumBayar = scopedTagihan.filter((t) => t.status === 'BELUM_BAYAR');
    const sebagian = scopedTagihan.filter((t) => t.status === 'SEBAGIAN');
    const lunas = scopedTagihan.filter((t) => t.status === 'LUNAS');
    const dibebaskan = scopedTagihan.filter((t) => t.status === 'DIBEBASKAN');
    const dibatalkan = scopedTagihan.filter((t) => t.status === 'DIBATALKAN');
    const totalPiutang = scopedTagihan
      .filter((t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
      .reduce((s, t) => s + t.sisa, 0);

    return {
      totalCount,
      belumCount: belumBayar.length,
      sebagianCount: sebagian.length,
      lunasCount: lunas.length,
      dibebaskanCount: dibebaskan.length,
      dibatalkanCount: dibatalkan.length,
      totalPiutang,
    };
  }, [scopedTagihan]);

  const filteredTagihan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTagihan.filter((t) => {
      if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
      if (filterPeriode !== 'ALL' && t.periode_key !== filterPeriode)
        return false;
      if (filterBiaya !== 'ALL' && t.biaya_id !== filterBiaya) return false;
      const santri = santriMap.get(t.santri_id);
      if (filterKelas !== 'ALL' && santri?.kelas_id !== filterKelas)
        return false;
      if (!q) return true;
      return (
        t.no_tagihan.toLowerCase().includes(q) ||
        t.nama_tagihan_lengkap.toLowerCase().includes(q) ||
        (santri?.nama ?? '').toLowerCase().includes(q) ||
        (santri?.nis ?? '').includes(q)
      );
    });
  }, [
    scopedTagihan,
    filterStatus,
    filterPeriode,
    filterBiaya,
    filterKelas,
    search,
    santriMap,
  ]);

  const handleExportExcel = () => {
    exportToExcel({
      fileName: `Tagihan_${effectiveUnit}_${new Date().toISOString().slice(0, 10)}`,
      sheetName: `Tagihan ${effectiveUnit}`,
      columns: [
        { key: 'No_Tagihan', header: 'No. Tagihan' },
        { key: 'NIS', header: 'NIS' },
        { key: 'Nama_Santri', header: 'Nama Santri' },
        { key: 'Kelas', header: 'Kelas' },
        { key: 'Unit', header: 'Unit' },
        { key: 'Komponen_Biaya', header: 'Komponen Biaya' },
        { key: 'Periode', header: 'Periode' },
        { key: 'Jatuh_Tempo', header: 'Jatuh Tempo' },
        { key: 'Nominal_Awal', header: 'Nominal Awal' },
        { key: 'Potongan_Beasiswa', header: 'Potongan Beasiswa' },
        { key: 'Tagihan_Bersih', header: 'Tagihan Bersih' },
        { key: 'Terbayar', header: 'Terbayar' },
        { key: 'Sisa', header: 'Sisa' },
        { key: 'Status', header: 'Status' },
        { key: 'Kunci_Idempoten', header: 'Kunci Idempoten' },
      ],
      rows: filteredTagihan.map((t) => {
        const s = santriMap.get(t.santri_id);
        return {
          No_Tagihan: t.no_tagihan,
          NIS: s?.nis ?? '-',
          Nama_Santri: s?.nama ?? '-',
          Kelas: kelasMap.get(s?.kelas_id ?? '') ?? '-',
          Unit: t.unit_gender,
          Komponen_Biaya: t.nama_tagihan_lengkap,
          Periode: t.periode_key,
          Jatuh_Tempo: t.jatuh_tempo,
          Nominal_Awal: t.nominal_awal,
          Potongan_Beasiswa: t.potongan_beasiswa,
          Tagihan_Bersih: t.nominal_tagihan,
          Terbayar: t.terbayar,
          Sisa: t.sisa,
          Status: t.status,
          Kunci_Idempoten: t.idempotency_key,
        };
      }),
    });
  };

  const handleHitungUlang = async () => {
    setRecalcLoading(true);
    try {
      const res = await pembayaranService.hitungUlangTagihan(
        effectiveUnit,
        adminSession
      );
      showToast({
        type: res.fixedCount > 0 ? 'success' : 'info',
        title: 'Hitung Ulang Selesai',
        description: `Diperiksa ${res.checkedCount} tagihan, diperbaiki ${res.fixedCount} inkonsistensi dari transaksi VALID.`,
      });
      await loadData();
    } finally {
      setRecalcLoading(false);
    }
  };

  const openWaForSantri = (santri: Santri, specificTagihan?: TagihanSantri) => {
    const openBills = scopedTagihan.filter(
      (t) =>
        t.santri_id === santri.id &&
        (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
    );
    const listToSend = specificTagihan
      ? [specificTagihan]
      : openBills.length > 0
        ? openBills
        : [];
    const total = listToSend.reduce((s, t) => s + t.sisa, 0);
    const rincian =
      listToSend.length > 0
        ? listToSend
            .map(
              (t) =>
                `- ${t.nama_tagihan_lengkap} (${t.no_tagihan}): ${formatRupiah(
                  t.sisa
                )}`
            )
            .join('\n')
        : '- Tidak ada tunggakan terbuka';

    const msg = renderWaTemplate(
      'PESAN_TAGIHAN',
      {
        nama: santri.nama,
        kelas: kelasMap.get(santri.kelas_id ?? '') ?? '-',
        rincian,
        total,
        tanggal: listToSend[0]?.jatuh_tempo
          ? formatTanggalID(listToSend[0].jatuh_tempo)
          : '-',
      },
      waTemplates
    );
    setWaTarget({ santri, message: msg });
  };

  const handleCetakSuratSantri = async (santri: Santri) => {
    if (!lembaga) return;
    const bills = scopedTagihan.filter(
      (t) =>
        t.santri_id === santri.id &&
        (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
    );
    await generateSuratTagihanPDF({
      lembaga,
      santriNama: santri.nama,
      santriNis: santri.nis,
      kelasNama: kelasMap.get(santri.kelas_id ?? '') ?? '-',
      tagihanList: bills.map((b) => ({
        noTagihan: b.no_tagihan,
        namaBiaya: b.nama_tagihan_lengkap,
        jatuhTempo: b.jatuh_tempo,
        sisa: b.sisa,
      })),
    });
  };

  const openWizard = (prefillBiayaId?: string, prefillPeriode?: string) => {
    const nowKey = prefillPeriode ?? new Date().toISOString().slice(0, 7);
    const [yr, mo] = nowKey.split('-');
    const monthLabel =
      BULAN_OPTIONS.find((m) => m.key === mo)?.label ?? mo ?? '';
    const targetBiaya =
      biayaList.find((b) => b.id === prefillBiayaId) ??
      biayaList.find((b) => b.aktif) ??
      biayaList[0];

    setWizMode('SATUAN');
    if (targetBiaya) {
      setWizBiayaId(targetBiaya.id);
      const day = String(targetBiaya.tgl_jatuh_tempo_default).padStart(2, '0');
      setWizJatuhTempo(`${nowKey}-${day}`);
    }
    setWizPeriodeKey(nowKey);
    setWizPeriodeLabel(`${monthLabel} ${yr}`);
    setWizSasaran('SEMUA_AKTIF');
    setWizKelasIds([]);
    setWizSantriIds([]);
    setWizPreview(null);
    setWizResult(null);
    setWizProgress({ done: 0, total: 0 });
    setWizardStep(1);
    setWizardOpen(true);
  };

  const resolvedWizBiayaIds = useMemo(() => {
    if (wizMode === 'SATUAN') return wizBiayaId ? [wizBiayaId] : [];
    const pkt = paketList.find((p) => p.id === wizPaketId);
    return pkt ? pkt.biaya_ids : [];
  }, [wizMode, wizBiayaId, wizPaketId, paketList]);

  const handleToPreview = async () => {
    if (resolvedWizBiayaIds.length === 0) {
      showToast({ type: 'warning', title: 'Pilih komponen atau paket biaya' });
      return;
    }
    if (!wizPeriodeKey.trim() || !wizJatuhTempo) {
      showToast({
        type: 'warning',
        title: 'Periode dan tanggal jatuh tempo wajib diisi',
      });
      return;
    }
    if (wizSasaran === 'KELAS_TERTENTU' && wizKelasIds.length === 0) {
      showToast({ type: 'warning', title: 'Pilih minimal 1 kelas sasaran' });
      return;
    }
    if (wizSasaran === 'MANUAL' && wizSantriIds.length === 0) {
      showToast({ type: 'warning', title: 'Pilih minimal 1 santri sasaran' });
      return;
    }

    setWizLoading(true);
    try {
      const preview = await pembayaranService.previewTagihanMassal({
        unitGender: effectiveUnit,
        biayaIds: resolvedWizBiayaIds,
        sasaranMode: wizSasaran,
        kelasIds: wizKelasIds,
        santriIds: wizSantriIds,
        tahunAjaranId: wizTaId,
        periodeKey: wizPeriodeKey.trim(),
        periodeLabel: wizPeriodeLabel.trim(),
        jatuhTempo: wizJatuhTempo,
      });
      setWizPreview(preview);
      setWizardStep(2);
    } finally {
      setWizLoading(false);
    }
  };

  const handleExecuteTerbitkan = async () => {
    setWizLoading(true);
    setWizProgress({ done: 0, total: wizPreview?.akanTerbit.length ?? 0 });
    try {
      const res = await pembayaranService.terbitkanTagihanMassal(
        {
          unitGender: effectiveUnit,
          biayaIds: resolvedWizBiayaIds,
          sasaranMode: wizSasaran,
          kelasIds: wizKelasIds,
          santriIds: wizSantriIds,
          tahunAjaranId: wizTaId,
          periodeKey: wizPeriodeKey.trim(),
          periodeLabel: wizPeriodeLabel.trim(),
          jatuhTempo: wizJatuhTempo,
        },
        adminSession,
        (done, total) => setWizProgress({ done, total })
      );
      setWizResult(res);
      setWizardStep(3);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menerbitkan tagihan massal',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setWizLoading(false);
    }
  };

  // Detail modal data for chosen santri
  const detailBills = useMemo(() => {
    if (!detailSantri) return [];
    return scopedTagihan.filter((t) => t.santri_id === detailSantri.id);
  }, [detailSantri, scopedTagihan]);

  const detailTrx = useMemo(() => {
    if (!detailSantri) return [];
    return trxAll
      .filter((t) => t.santri_id === detailSantri.id)
      .sort((a, b) => b.waktu_bayar.localeCompare(a.waktu_bayar));
  }, [detailSantri, trxAll]);

  const detailBeasiswa = useMemo(() => {
    if (!detailSantri) return [];
    return beasiswaAll.filter((b) => b.santri_id === detailSantri.id);
  }, [detailSantri, beasiswaAll]);

  const filteredManualSantri = useMemo(() => {
    const q = wizSantriSearch.trim().toLowerCase();
    if (!q) return scopedSantri;
    return scopedSantri.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nis.includes(q) ||
        (kelasMap.get(s.kelas_id ?? '') ?? '').toLowerCase().includes(q)
    );
  }, [scopedSantri, wizSantriSearch, kelasMap]);

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`DIVISI PEMBAYARAN • UNIT ${effectiveUnit}`}
        title="Tagihan Santri & Penerbitan Massal Idempoten"
        subtitle="Manajemen piutang pendidikan Putra/Putri terpisah mutlak dengan kunci idempoten anti-duplikat & integrasi beasiswa otomatis."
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
              variant="accent"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openWizard()}
            >
              Terbitkan Tagihan
            </Button>
          </div>
        }
      />

      {/* Auto-generate & santri baru prompt */}
      {autoInfo &&
        (autoInfo.monthlyCandidates.length > 0 ||
          autoInfo.santriBaruTanpaTagihanCount > 0) && (
          <Card className="border-primary/30 bg-hover/60">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-base bg-primary text-white flex items-center justify-center shrink-0">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-extrabold text-tertiary">
                    Deteksi Tagihan Terjadwal & Santri Baru ({effectiveUnit})
                  </h4>
                  <p className="text-xs text-ink">
                    {autoInfo.monthlyCandidates.length > 0 && (
                      <>
                        Ditemukan{' '}
                        {autoInfo.monthlyCandidates
                          .map(
                            (c) =>
                              `${c.biaya.nama_biaya} (${c.belumTerbitCount} santri periode ${c.periodeKey})`
                          )
                          .join(', ')}{' '}
                        belum diterbitkan.{' '}
                      </>
                    )}
                    {autoInfo.santriBaruTanpaTagihanCount > 0 && (
                      <span>
                        Ada {autoInfo.santriBaruTanpaTagihanCount} santri baru
                        yang belum memiliki tagihan.
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-muted">
                    Catatan: Pemicu otomatis terjadwal server penuh akan diaktifkan pada integrasi Cloud Functions (Tahap 14).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {autoInfo.monthlyCandidates[0] && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Zap className="h-4 w-4" />}
                    onClick={() =>
                      openWizard(
                        autoInfo.monthlyCandidates[0]!.biaya.id,
                        autoInfo.monthlyCandidates[0]!.periodeKey
                      )
                    }
                  >
                    Terbitkan Sekarang?
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}

      {/* 6 Kartu Ringkasan Status + Total Sisa Piutang */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricTile
          label="TOTAL TAGIHAN"
          value={summary.totalCount}
          icon={<FileText className="h-5 w-5" />}
          onClick={() => setFilterStatus('ALL')}
        />
        <MetricTile
          label="BELUM BAYAR"
          value={summary.belumCount}
          icon={<AlertCircle className="h-5 w-5 text-critical" />}
          onClick={() => setFilterStatus('BELUM_BAYAR')}
        />
        <MetricTile
          label="SEBAGIAN"
          value={summary.sebagianCount}
          icon={<CreditCard className="h-5 w-5 text-warning" />}
          onClick={() => setFilterStatus('SEBAGIAN')}
        />
        <MetricTile
          label="LUNAS"
          value={summary.lunasCount}
          icon={<CheckCircle2 className="h-5 w-5 text-success" />}
          onClick={() => setFilterStatus('LUNAS')}
        />
        <MetricTile
          label="DIBEBASKAN"
          value={summary.dibebaskanCount}
          icon={<ShieldCheck className="h-5 w-5 text-primary" />}
          onClick={() => setFilterStatus('DIBEBASKAN')}
        />
        <MetricTile
          label="DIBATALKAN"
          value={summary.dibatalkanCount}
          icon={<Ban className="h-5 w-5 text-muted" />}
          onClick={() => setFilterStatus('DIBATALKAN')}
        />
      </div>

      {/* Bar Aksi Atas & Indikator Total Sisa Piutang */}
      <Card className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="rounded-card border border-critical/25 bg-critical-bg/50 px-4 py-2.5 flex items-center gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-critical-text">
                Total Sisa Piutang Terbuka ({effectiveUnit})
              </p>
              <p className="text-xl font-extrabold text-critical">
                {formatRupiah(summary.totalPiutang)}
              </p>
            </div>
          </div>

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
              loading={recalcLoading}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void handleHitungUlang()}
            >
              Hitung Ulang
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openWizard()}
            >
              + Terbitkan Tagihan
            </Button>
          </div>
        </div>

        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari NIS / Nama Santri / No. Tagihan (INV-...)"
            className="w-full sm:w-72"
          />
          <Select
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | StatusTagihan)
            }
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'BELUM_BAYAR', label: 'Belum Bayar' },
              { value: 'SEBAGIAN', label: 'Sebagian' },
              { value: 'LUNAS', label: 'Lunas' },
              { value: 'DIBEBASKAN', label: 'Dibebaskan (Beasiswa)' },
              { value: 'DIBATALKAN', label: 'Dibatalkan' },
            ]}
          />
          <Select
            value={filterPeriode}
            onChange={(e) => setFilterPeriode(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Periode' },
              ...periodeOptions,
            ]}
          />
          <Select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Kelas' },
              ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
            ]}
          />
          <Select
            value={filterBiaya}
            onChange={(e) => setFilterBiaya(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Jenis Biaya' },
              ...biayaList.map((b) => ({
                value: b.id,
                label: `${b.kode} — ${b.nama_biaya}`,
              })),
            ]}
          />
        </FilterBar>

        <DataTable
          loading={loading}
          data={filteredTagihan}
          emptyTitle={`Belum ada tagihan Unit ${effectiveUnit}`}
          emptyDescription="Klik '+ Terbitkan Tagihan' untuk menerbitkan tagihan baru secara massal dan idempoten."
          columns={[
            {
              key: 'no_tagihan',
              header: 'No. Tagihan & Periode',
              sortable: true,
              sortValue: (t) => t.no_tagihan,
              render: (t) => (
                <div>
                  <span className="font-mono text-xs font-extrabold text-primary">
                    {t.no_tagihan}
                  </span>
                  <p className="text-[11px] text-muted">
                    Periode {t.periode_key} • Tempo {formatTanggalID(t.jatuh_tempo)}
                  </p>
                </div>
              ),
            },
            {
              key: 'santri',
              header: 'Santri & Kelas',
              sortable: true,
              sortValue: (t) => santriMap.get(t.santri_id)?.nama ?? '',
              render: (t) => {
                const s = santriMap.get(t.santri_id);
                return s ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSantri(s);
                      setDetailTab('tagihan');
                    }}
                    className="text-left group"
                  >
                    <p className="font-bold text-ink group-hover:text-primary group-hover:underline">
                      {toUpperName(s.nama)}
                    </p>
                    <p className="text-xs text-muted">
                      NIS {s.nis} • {kelasMap.get(s.kelas_id ?? '') ?? '-'}
                    </p>
                  </button>
                ) : (
                  <span className="text-xs text-muted">{t.santri_id}</span>
                );
              },
            },
            {
              key: 'komponen',
              header: 'Rincian Biaya',
              render: (t) => (
                <div>
                  <p className="font-semibold text-ink">{t.nama_tagihan_lengkap}</p>
                  {t.potongan_beasiswa > 0 && (
                    <p className="text-[11px] font-semibold text-primary">
                      Potongan Beasiswa: -{formatRupiah(t.potongan_beasiswa)}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'nominal',
              header: 'Tagihan / Sisa',
              align: 'right',
              sortable: true,
              sortValue: (t) => t.sisa,
              render: (t) => (
                <div className="text-right">
                  <MoneyText
                    amount={t.sisa}
                    tone={t.sisa > 0 ? 'danger' : 'primary'}
                  />
                  <p className="text-[11px] text-muted">
                    Netto {formatRupiah(t.nominal_tagihan)} • Terbayar{' '}
                    {formatRupiah(t.terbayar)}
                  </p>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (t) => <StatusBadge status={t.status} />,
            },
          ]}
          rowActions={(t) => {
            const s = santriMap.get(t.santri_id);
            const canEdit =
              t.terbayar === 0 &&
              t.status !== 'DIBATALKAN' &&
              t.status !== 'LUNAS';
            const canVoid = t.terbayar === 0 && t.status !== 'DIBATALKAN';

            return (
              <div className="flex items-center justify-end gap-1">
                {s && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Lihat Rincian Tagihan Santri"
                    onClick={() => {
                      setDetailSantri(s);
                      setDetailTab('tagihan');
                    }}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                )}
                {canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Edit Tagihan (Belum Dibayar)"
                    onClick={() => {
                      setEditTarget(t);
                      setEditNama(t.nama_tagihan_lengkap);
                      setEditNominal(t.nominal_awal);
                      setEditJatuhTempo(t.jatuh_tempo);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                )}
                {s && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Kirim WA Tagihan"
                    onClick={() => openWaForSantri(s, t)}
                  >
                    <MessageCircle className="h-4 w-4 text-primary" />
                  </Button>
                )}
                {s && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Cetak Surat Tagihan PDF"
                    onClick={() => void handleCetakSuratSantri(s)}
                  >
                    <Printer className="h-4 w-4" />
                  </Button>
                )}
                {canVoid && (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Void / Batalkan Tagihan"
                    onClick={() => setVoidTarget(t)}
                  >
                    <Ban className="h-4 w-4 text-critical" />
                  </Button>
                )}
              </div>
            );
          }}
        />
      </Card>

      {/* MODAL EDIT TAGIHAN */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Tagihan ${editTarget?.no_tagihan ?? ''}`}
        subtitle="Hanya tagihan yang belum memiliki pembayaran yang boleh diedit."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editTarget) return;
            setEditSaving(true);
            try {
              await pembayaranService.editTagihanBelumBayar(
                editTarget.id,
                {
                  nama_tagihan_lengkap: editNama,
                  nominal_awal: editNominal,
                  jatuh_tempo: editJatuhTempo,
                },
                adminSession
              );
              showToast({ type: 'success', title: 'Tagihan diperbarui' });
              setEditTarget(null);
              await loadData();
            } catch (err) {
              showToast({
                type: 'error',
                title: 'Gagal mengubah tagihan',
                description: err instanceof Error ? err.message : undefined,
              });
            } finally {
              setEditSaving(false);
            }
          }}
          className="space-y-4"
        >
          <Input
            label="Nama / Uraian Tagihan"
            value={editNama}
            onChange={(e) => setEditNama(e.target.value)}
            required
          />
          <CurrencyInput
            label="Nominal Awal (Sebelum Potongan Beasiswa)"
            value={editNominal}
            onChange={setEditNominal}
          />
          <Input
            label="Tanggal Jatuh Tempo"
            type="date"
            value={editJatuhTempo}
            onChange={(e) => setEditJatuhTempo(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setEditTarget(null)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={editSaving}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL VOID TAGIHAN */}
      <ConfirmVoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        docNumber={voidTarget?.no_tagihan ?? ''}
        summaryText={
          voidTarget
            ? `${voidTarget.nama_tagihan_lengkap} • ${formatRupiah(
                voidTarget.sisa
              )}`
            : undefined
        }
        loading={voidLoading}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          setVoidLoading(true);
          try {
            await pembayaranService.voidTagihan(
              voidTarget.id,
              alasan,
              adminSession
            );
            showToast({
              type: 'success',
              title: 'Tagihan dibatalkan (DIBATALKAN)',
            });
            setVoidTarget(null);
            await loadData();
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Gagal membatalkan tagihan',
              description: err instanceof Error ? err.message : undefined,
            });
          } finally {
            setVoidLoading(false);
          }
        }}
      />

      {/* MODAL RINCIAN TAGIHAN SANTRI */}
      <Modal
        open={Boolean(detailSantri)}
        onClose={() => setDetailSantri(null)}
        title={
          detailSantri
            ? `Rincian Tagihan — ${toUpperName(detailSantri.nama)}`
            : 'Rincian Tagihan Santri'
        }
        subtitle={
          detailSantri
            ? `NIS ${detailSantri.nis} • ${
                kelasMap.get(detailSantri.kelas_id ?? '') ?? '-'
              } • Wali: ${detailSantri.nama_wali || '-'}`
            : undefined
        }
        size="xl"
        footer={
          detailSantri ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEidOpen(true)}
                >
                  Kartu Santri E-ID
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Printer className="h-4 w-4" />}
                  onClick={() => void handleCetakSuratSantri(detailSantri)}
                >
                  Surat Tagihan PDF
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<MessageCircle className="h-4 w-4" />}
                  onClick={() => openWaForSantri(detailSantri)}
                >
                  WA Tagihan
                </Button>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDetailSantri(null)}
              >
                Tutup
              </Button>
            </div>
          ) : undefined
        }
      >
        {detailSantri && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-card bg-canvas p-4 border border-line">
              <div>
                <p className="text-xs text-muted">Identitas & Asrama</p>
                <p className="font-bold text-ink">
                  {toUpperName(detailSantri.nama)}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <GenderBadge kategori={detailSantri.unit_gender} />
                  <span className="text-xs text-muted">
                    {asramaMap.get(detailSantri.asrama_id ?? '') ?? '-'}
                  </span>
                </div>
              </div>
              <div>
                <p className="text-xs text-muted">Total Sudah Dibayar</p>
                <p className="text-lg font-extrabold text-primary">
                  {formatRupiah(
                    detailBills.reduce((s, b) => s + b.terbayar, 0)
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Sisa Tanggungan Terbuka</p>
                <p className="text-lg font-extrabold text-critical">
                  {formatRupiah(
                    detailBills
                      .filter(
                        (b) =>
                          b.status === 'BELUM_BAYAR' || b.status === 'SEBAGIAN'
                      )
                      .reduce((s, b) => s + b.sisa, 0)
                  )}
                </p>
              </div>
            </div>

            <Tabs
              activeId={detailTab}
              onChange={(id) =>
                setDetailTab(id as 'tagihan' | 'bayar' | 'beasiswa')
              }
              items={[
                { id: 'tagihan', label: 'Tagihan', badge: detailBills.length },
                {
                  id: 'bayar',
                  label: 'Riwayat Pembayaran',
                  badge: detailTrx.length,
                },
                {
                  id: 'beasiswa',
                  label: 'Beasiswa & Potongan',
                  badge: detailBeasiswa.length,
                },
              ]}
            />

            {detailTab === 'tagihan' && (
              <div className="space-y-2">
                {detailBills.length === 0 ? (
                  <EmptyState
                    title="Belum ada tagihan"
                    description="Santri ini belum memiliki tagihan di unit aktif."
                  />
                ) : (
                  detailBills.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-line p-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-ink">
                          {b.nama_tagihan_lengkap}
                        </p>
                        <p className="text-xs text-muted">
                          {b.no_tagihan} • Tempo {formatTanggalID(b.jatuh_tempo)}
                          {b.potongan_beasiswa > 0
                            ? ` • Beasiswa -${formatRupiah(
                                b.potongan_beasiswa
                              )}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-ink">
                            Sisa {formatRupiah(b.sisa)}
                          </p>
                          <p className="text-[11px] text-muted">
                            dari {formatRupiah(b.nominal_tagihan)}
                          </p>
                        </div>
                        <StatusBadge status={b.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'bayar' && (
              <div className="space-y-2">
                {detailTrx.length === 0 ? (
                  <EmptyState title="Belum ada riwayat pembayaran" />
                ) : (
                  detailTrx.map((tx) => {
                    const items = trxItemsAll.filter(
                      (it) => it.transaksi_id === tx.id
                    );
                    return (
                      <div
                        key={tx.id}
                        className="rounded-base border border-line p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-extrabold text-primary">
                            {tx.no_transaksi}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-ink">
                              {formatRupiah(tx.total_nominal)}
                            </span>
                            <StatusBadge status={tx.status} />
                          </div>
                        </div>
                        <p className="text-xs text-muted">
                          {formatTanggalWaktuWIB(tx.waktu_bayar)} • {tx.metode} •
                          Kasir {tx.petugas_nama}
                        </p>
                        <p className="text-xs text-ink">
                          Item:{' '}
                          {items
                            .map(
                              (it) =>
                                `${
                                  biayaMap.get(it.biaya_id)?.nama_biaya ??
                                  it.biaya_id
                                } (${formatRupiah(it.nominal_alokasi)})`
                            )
                            .join(', ')}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {detailTab === 'beasiswa' && (
              <div className="space-y-2">
                {detailBeasiswa.length === 0 ? (
                  <EmptyState title="Tidak memiliki beasiswa tercatat" />
                ) : (
                  detailBeasiswa.map((bs) => (
                    <div
                      key={bs.id}
                      className="rounded-base border border-line p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-ink">
                          SK {bs.no_sk} —{' '}
                          {bs.tipe_potongan === 'BEBAS_PENUH'
                            ? 'Bebas Penuh 100%'
                            : bs.tipe_potongan === 'PERSENTASE'
                              ? `Potongan ${bs.nilai_potongan}%`
                              : `Potongan ${formatRupiah(bs.nilai_potongan)}`}
                        </p>
                        <p className="text-xs text-muted">
                          {bs.alasan} • Berlaku {bs.masa_berlaku}
                        </p>
                      </div>
                      <StatusBadge status={bs.status} />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL KARTU E-ID CEPAT */}
      {detailSantri && lembaga && (
        <Modal
          open={eidOpen}
          onClose={() => setEidOpen(false)}
          title={`Kartu Santri E-ID — ${toUpperName(detailSantri.nama)}`}
          size="md"
        >
          <KartuEIDPreview
            lembaga={lembaga}
            santri={detailSantri}
            kelasNama={kelasMap.get(detailSantri.kelas_id ?? '') ?? '-'}
            asramaNama={asramaMap.get(detailSantri.asrama_id ?? '') ?? '-'}
          />
        </Modal>
      )}

      {/* MODAL WA TAGIHAN */}
      {waTarget && (
        <WaComposeModal
          open={Boolean(waTarget)}
          onClose={() => setWaTarget(null)}
          initialWa={waTarget.santri.no_wa_wali}
          initialMessage={waTarget.message}
          title={`Kirim Pesan Tagihan WA — ${toUpperName(waTarget.santri.nama)}`}
        />
      )}

      {/* WIZARD 3 LANGKAH TERBITKAN TAGIHAN MASSAL IDEMPOTEN */}
      <Modal
        open={wizardOpen}
        onClose={() => !wizLoading && setWizardOpen(false)}
        title={`Terbitkan Tagihan Massal Idempoten — Unit ${effectiveUnit}`}
        subtitle={`Langkah ${wizardStep} dari 3: ${
          wizardStep === 1
            ? 'Konfigurasi Biaya, Periode & Sasaran'
            : wizardStep === 2
              ? 'Pratinjau & Deteksi Duplikat / Beasiswa'
              : 'Konfirmasi & Hasil Penerbitan'
        }`}
        size="xl"
      >
        <div className="space-y-5">
          {/* Stepper Indicator */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { step: 1, label: '1. Konfigurasi' },
              { step: 2, label: '2. Pratinjau Idempoten' },
              { step: 3, label: '3. Hasil Penerbitan' },
            ].map((item) => (
              <div
                key={item.step}
                className={`rounded-base px-3 py-2 text-xs font-bold text-center border ${
                  wizardStep === item.step
                    ? 'bg-primary text-white border-primary'
                    : wizardStep > item.step
                      ? 'bg-hover text-primary border-primary/30'
                      : 'bg-canvas text-muted border-line'
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>

          {wizardStep === 1 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">
                  Mode Penerbitan Tagihan
                </label>
                <RadioCardGroup
                  name="wiz-mode"
                  value={wizMode}
                  onChange={(v) => setWizMode(v as 'SATUAN' | 'PAKET')}
                  options={[
                    {
                      value: 'SATUAN',
                      title: 'Tagihan Satuan (Per Pos Biaya)',
                      description: 'Terbitkan 1 jenis biaya untuk periode terpilih.',
                    },
                    {
                      value: 'PAKET',
                      title: 'Paket Biaya (Multi Komponen)',
                      description: 'Terbitkan seluruh pos dalam Paket Biaya sekaligus.',
                    },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {wizMode === 'SATUAN' ? (
                  <Select
                    label="Komponen Biaya"
                    value={wizBiayaId}
                    onChange={(e) => {
                      setWizBiayaId(e.target.value);
                      const b = biayaMap.get(e.target.value);
                      if (b && /^\d{4}-\d{2}$/.test(wizPeriodeKey)) {
                        setWizJatuhTempo(
                          `${wizPeriodeKey}-${String(
                            b.tgl_jatuh_tempo_default
                          ).padStart(2, '0')}`
                        );
                      }
                    }}
                    options={biayaList
                      .filter((b) => b.aktif)
                      .map((b) => ({
                        value: b.id,
                        label: `${b.kode} — ${b.nama_biaya} (Pa ${formatRupiah(
                          b.tarif_putra
                        )} / Pi ${formatRupiah(b.tarif_putri)})`,
                      }))}
                  />
                ) : (
                  <Select
                    label="Pilih Paket Biaya"
                    value={wizPaketId}
                    onChange={(e) => setWizPaketId(e.target.value)}
                    options={paketList
                      .filter((p) => p.aktif)
                      .map((p) => ({
                        value: p.id,
                        label: `${p.nama_paket} (${p.biaya_ids.length} pos)`,
                      }))}
                  />
                )}

                <Select
                  label="Tahun Ajaran"
                  value={wizTaId}
                  onChange={(e) => setWizTaId(e.target.value)}
                  options={tahunAjaranList.map((ta) => ({
                    value: ta.id,
                    label: `${ta.nama} (${ta.semester_aktif})`,
                  }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Kode Periode (Kunci Idempoten)"
                  value={wizPeriodeKey}
                  onChange={(e) => setWizPeriodeKey(e.target.value)}
                  placeholder="2026-12"
                />
                <Input
                  label="Label Periode Penagihan"
                  value={wizPeriodeLabel}
                  onChange={(e) => setWizPeriodeLabel(e.target.value)}
                  placeholder="Desember 2026"
                />
                <Input
                  label="Jatuh Tempo"
                  type="date"
                  value={wizJatuhTempo}
                  onChange={(e) => setWizJatuhTempo(e.target.value)}
                />
              </div>

              <div className="rounded-base bg-hover/60 border border-primary/20 p-3 text-xs space-y-1">
                <p className="font-bold text-tertiary">
                  Format Tagihan & Kunci Idempoten Anti-Duplikat
                </p>
                <p className="text-muted">
                  Format nomor: <code className="font-mono font-bold">INV-YYYYMM-XXXX</code> •
                  Kunci unik:{' '}
                  <code className="font-mono font-bold">
                    {`{santri_id}_{biaya_id}_${wizPeriodeKey || 'PERIODE'}`}
                  </code>
                  . Santri yang sudah memiliki tagihan aktif pada kunci ini otomatis dilewati.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">
                  {`Sasaran Santri (Terfilter Mutlak Unit ${effectiveUnit})`}
                </label>
                <RadioCardGroup
                  name="wiz-sasaran"
                  columns={3}
                  value={wizSasaran}
                  onChange={(v) =>
                    setWizSasaran(
                      v as 'SEMUA_AKTIF' | 'KELAS_TERTENTU' | 'MANUAL'
                    )
                  }
                  options={[
                    {
                      value: 'SEMUA_AKTIF',
                      title: `Semua Santri Aktif (${scopedSantri.length} ${effectiveUnit})`,
                      description: 'Seluruh santri aktif pada unit terpilih.',
                    },
                    {
                      value: 'KELAS_TERTENTU',
                      title: 'Khusus Kelas Tertentu',
                      description: 'Pilih satu atau beberapa kelas.',
                    },
                    {
                      value: 'MANUAL',
                      title: 'Pilih Santri Manual',
                      description: 'Centang santri tertentu saja.',
                    },
                  ]}
                />
              </div>

              {wizSasaran === 'KELAS_TERTENTU' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-base border border-line p-3">
                  {kelasList.map((k) => {
                    const checked = wizKelasIds.includes(k.id);
                    return (
                      <Checkbox
                        key={k.id}
                        label={k.nama_kelas}
                        checked={checked}
                        onChange={(e) => {
                          const on = e.target.checked;
                          setWizKelasIds((prev) =>
                            on ? [...prev, k.id] : prev.filter((x) => x !== k.id)
                          );
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {wizSasaran === 'MANUAL' && (
                <div className="space-y-2 rounded-base border border-line p-3">
                  <SearchInput
                    value={wizSantriSearch}
                    onChange={setWizSantriSearch}
                    placeholder="Filter santri berdasarkan nama/NIS/kelas..."
                  />
                  <div className="max-h-48 overflow-y-auto divide-y divide-line">
                    {filteredManualSantri.map((s) => (
                      <label
                        key={s.id}
                        className="flex items-center gap-2.5 py-1.5 px-2 text-xs cursor-pointer hover:bg-hover/60"
                      >
                        <input
                          type="checkbox"
                          checked={wizSantriIds.includes(s.id)}
                          onChange={(e) =>
                            setWizSantriIds((prev) =>
                              e.target.checked
                                ? [...prev, s.id]
                                : prev.filter((x) => x !== s.id)
                            )
                          }
                          className="h-4 w-4 accent-primary"
                        />
                        <span className="font-bold text-ink">
                          {toUpperName(s.nama)}
                        </span>
                        <span className="font-mono text-muted">{s.nis}</span>
                        <span className="text-muted">
                          ({kelasMap.get(s.kelas_id ?? '') ?? '-'})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-line">
                <Button
                  variant="ghost"
                  onClick={() => setWizardOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  variant="primary"
                  loading={wizLoading}
                  onClick={() => void handleToPreview()}
                >
                  Lanjut ke Pratinjau
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 2 && wizPreview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricTile
                  label="Akan Diterbitkan"
                  value={wizPreview.akanTerbit.length}
                  icon={<CheckCircle2 className="h-5 w-5 text-primary" />}
                />
                <MetricTile
                  label="Dilewati Idempoten"
                  value={wizPreview.dilewati.length}
                  icon={<UserCheck className="h-5 w-5 text-warning" />}
                />
                <MetricTile
                  label="Terkena Beasiswa"
                  value={wizPreview.jumlahTerkenaBeasiswa}
                  sublabel={`Potongan ${formatRupiah(
                    wizPreview.totalPotongan
                  )}`}
                  icon={<ShieldCheck className="h-5 w-5 text-primary" />}
                />
                <MetricTile
                  label="Total Nominal Netto"
                  value={formatRupiah(wizPreview.totalNominalNetto)}
                  icon={<CreditCard className="h-5 w-5 text-primary" />}
                />
              </div>

              {wizLoading && wizProgress.total > 0 && (
                <ProgressBar
                  value={Math.round(
                    (wizProgress.done / wizProgress.total) * 100
                  )}
                  label={`Menerbitkan tagihan dalam batch (${wizProgress.done}/${wizProgress.total})...`}
                />
              )}

              <div className="max-h-64 overflow-y-auto rounded-base border border-line">
                <table className="w-full text-xs">
                  <thead className="bg-canvas border-b border-line sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left">Santri</th>
                      <th className="px-3 py-2 text-left">Komponen & Kunci</th>
                      <th className="px-3 py-2 text-right">Awal</th>
                      <th className="px-3 py-2 text-right">Potongan</th>
                      <th className="px-3 py-2 text-right">Tagihan</th>
                      <th className="px-3 py-2 text-left">Status Awal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {wizPreview.akanTerbit.slice(0, 60).map((it) => (
                      <tr key={it.idempotencyKey}>
                        <td className="px-3 py-2">
                          <span className="font-bold text-ink">
                            {toUpperName(it.santri.nama)}
                          </span>
                          <p className="text-[11px] text-muted">
                            {it.santri.nis}
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-ink">
                            {it.biaya.nama_biaya}
                          </span>
                          <p className="font-mono text-[10px] text-muted">
                            {it.idempotencyKey} • {it.tarifSumber}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatRupiah(it.nominalAwal)}
                        </td>
                        <td className="px-3 py-2 text-right text-primary font-semibold">
                          {it.potonganBeasiswa > 0
                            ? `-${formatRupiah(it.potonganBeasiswa)}`
                            : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold">
                          {formatRupiah(it.nominalTagihan)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={it.statusAwal} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {wizPreview.akanTerbit.length > 60 && (
                  <p className="p-2 text-center text-xs text-muted bg-canvas">
                    Menampilkan 60 dari {wizPreview.akanTerbit.length} tagihan yang akan terbit...
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
                <Button
                  variant="ghost"
                  disabled={wizLoading}
                  onClick={() => setWizardStep(1)}
                >
                  Kembali ke Konfigurasi
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    loading={wizLoading}
                    disabled={wizPreview.akanTerbit.length === 0}
                    onClick={() => void handleExecuteTerbitkan()}
                  >
                    Terbitkan {wizPreview.akanTerbit.length} Tagihan Sekarang
                  </Button>
                </div>
              </div>
            </div>
          )}

          {wizardStep === 3 && wizResult && (
            <div className="space-y-4">
              <div className="rounded-card border border-primary/25 bg-hover/60 p-5 text-center space-y-2">
                <CheckCircle2 className="h-10 w-10 text-primary mx-auto" />
                <h4 className="text-base font-extrabold text-tertiary">
                  Penerbitan Tagihan Massal Selesai
                </h4>
                <p className="text-sm text-ink">
                  Berhasil menerbitkan{' '}
                  <span className="font-extrabold text-primary">
                    {wizResult.created.length}
                  </span>{' '}
                  tagihan baru ({formatRupiah(
                    wizResult.created.reduce((s, t) => s + t.nominal_tagihan, 0)
                  )}
                  ) dan melewati{' '}
                  <span className="font-bold">
                    {wizResult.preview.dilewati.length}
                  </span>{' '}
                  data yang sudah terbit sebelumnya.
                </p>
              </div>

              {wizResult.preview.dilewati.length > 0 && (
                <div className="flex items-center justify-between rounded-base border border-warning/30 bg-warning-bg/50 p-3">
                  <div>
                    <p className="text-xs font-bold text-warning-text">
                      {wizResult.preview.dilewati.length} Tagihan Dilewati (Idempoten)
                    </p>
                    <p className="text-[11px] text-muted">
                      Unduh daftar santri yang sudah memiliki tagihan aktif pada periode ini.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Download className="h-4 w-4" />}
                    onClick={() =>
                      exportToExcel({
                        fileName: `Tagihan_Dilewati_${wizPeriodeKey}_${effectiveUnit}`,
                        sheetName: 'Dilewati Idempoten',
                        columns: [
                          { key: 'NIS', header: 'NIS' },
                          { key: 'Nama_Santri', header: 'Nama Santri' },
                          { key: 'Biaya', header: 'Biaya' },
                          { key: 'Kunci_Idempoten', header: 'Kunci Idempoten' },
                          { key: 'No_Tagihan_Sudah_Ada', header: 'No. Tagihan Sudah Ada' },
                          { key: 'Keterangan', header: 'Keterangan' },
                        ],
                        rows: wizResult.preview.dilewati.map((d) => ({
                          NIS: d.santri.nis,
                          Nama_Santri: d.santri.nama,
                          Biaya: d.biaya.nama_biaya,
                          Kunci_Idempoten: d.idempotencyKey,
                          No_Tagihan_Sudah_Ada: d.existingNoTagihan,
                          Keterangan: d.alasan,
                        })),
                      })
                    }
                  >
                    Unduh Daftar Dilewati
                  </Button>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-line">
                <Button
                  variant="primary"
                  onClick={() => setWizardOpen(false)}
                >
                  Selesai & Tutup
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
