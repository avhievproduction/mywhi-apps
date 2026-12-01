import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  PiggyBank,
  QrCode,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { KwitansiA5Preview } from '@/components/print/KwitansiA5Preview';
import {
  Button,
  Card,
  CurrencyInput,
  EmptyState,
  HeroCard,
  ImageUploader,
  Modal,
  RadioCardGroup,
  SectionHeader,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import { waliPortalService } from '@/services/wali-portal.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Kelas,
  LembagaSettings,
  MasterBiaya,
  MetodeTransferWali,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  PembayaranVerifikasiWali,
  RekeningQrisConfig,
  Santri,
  SystemSettings,
  TabunganMutasi,
  TabunganPengajuanSetor,
  TabunganRekening,
  TagihanSantri,
} from '@/types';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
} from '@/utils/formatters';
import type { KwitansiA5Payload } from '@/utils/pdf.generator';
import { generateQRDataURL } from '@/utils/qr.handler';

function getDueDayBadge(
  jatuhTempo: string,
  status: TagihanSantri['status']
): { label: string; variant: 'danger' | 'warning' | 'info' } | null {
  if (
    status === 'LUNAS' ||
    status === 'DIBEBASKAN' ||
    status === 'DIBATALKAN'
  ) {
    return null;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${jatuhTempo}T00:00:00`);
  if (Number.isNaN(due.getTime())) return null;
  const diffDays = Math.round(
    (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    return {
      label: `Terlambat ${Math.abs(diffDays)} hari`,
      variant: 'danger',
    };
  }
  if (diffDays === 0) {
    return { label: 'Jatuh tempo hari ini', variant: 'warning' };
  }
  if (diffDays <= 7) {
    return { label: `Jatuh tempo ${diffDays} hari lagi`, variant: 'warning' };
  }
  return { label: `Jatuh tempo ${diffDays} hari lagi`, variant: 'info' };
}

export const WaliPembayaranPage: React.FC = () => {
  const { waliSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [subTab, setSubTab] = useState<'tagihan' | 'tabungan'>('tagihan');
  const [loading, setLoading] = useState(true);

  const [santri, setSantri] = useState<Santri | null>(null);
  const [kelasNama, setKelasNama] = useState('-');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [sysSettings, setSysSettings] = useState<SystemSettings | null>(null);

  const [biayaMap, setBiayaMap] = useState<Map<string, MasterBiaya>>(new Map());
  const [tagihanList, setTagihanList] = useState<TagihanSantri[]>([]);
  const [verifikasiList, setVerifikasiList] = useState<
    PembayaranVerifikasiWali[]
  >([]);
  const [transaksiList, setTransaksiList] = useState<PembayaranTransaksi[]>([]);
  const [trxItemsMap, setTrxItemsMap] = useState<
    Map<string, PembayaranTransaksiItem[]>
  >(new Map());

  const [rekening, setRekening] = useState<TabunganRekening | null>(null);
  const [mutasiList, setMutasiList] = useState<TabunganMutasi[]>([]);
  const [pengajuanSetorList, setPengajuanSetorList] = useState<
    TabunganPengajuanSetor[]
  >([]);

  const [bayarOpen, setBayarOpen] = useState(false);
  const [bayarStep, setBayarStep] = useState<1 | 2 | 3>(1);
  const [selectedTagihanIds, setSelectedTagihanIds] = useState<string[]>([]);
  const [metodeTransfer, setMetodeTransfer] =
    useState<MetodeTransferWali>('QRIS_STATIS');
  const [buktiTransferUrl, setBuktiTransferUrl] = useState('');
  const [catatanWali, setCatatanWali] = useState('');
  const [submittingBayar, setSubmittingBayar] = useState(false);

  const [qrisPembayaranFallback, setQrisPembayaranFallback] = useState('');
  const [qrisTabunganFallback, setQrisTabunganFallback] = useState('');

  const [kwitansiPayload, setKwitansiPayload] =
    useState<KwitansiA5Payload | null>(null);

  const [submittingBukaBuku, setSubmittingBukaBuku] = useState(false);
  const [setorOpen, setSetorOpen] = useState(false);
  const [nominalSetor, setNominalSetor] = useState(0);
  const [buktiSetorUrl, setBuktiSetorUrl] = useState('');
  const [catatanSetor, setCatatanSetor] = useState('');
  const [submittingSetor, setSubmittingSetor] = useState(false);

  const loadData = useCallback(async () => {
    if (!waliSession) return;
    setLoading(true);
    try {
      await repo.init();
      const [
        santriRec,
        kelasList,
        lemb,
        sys,
        biayaAll,
        tagAll,
        verifAll,
        trxAll,
        trxItemAll,
        rekAll,
        mutAll,
        setorAll,
      ] = await Promise.all([
        repo.get('santri', waliSession.santri_id),
        repo.list('kelas'),
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        repo.list('master_biaya'),
        repo.list('tagihan_santri', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('pembayaran_verifikasi_wali', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('pembayaran_transaksi', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('pembayaran_transaksi_item', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('tabungan_rekening', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('tabungan_mutasi', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('tabungan_pengajuan_setor', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
      ]);

      setSantri(santriRec);
      const kls = (kelasList as Kelas[]).find(
        (k) => k.id === (santriRec?.kelas_id ?? waliSession.kelas_id)
      );
      setKelasNama(kls?.nama_kelas ?? '-');
      setLembaga(lemb);
      setSysSettings(sys);
      setBiayaMap(new Map(biayaAll.map((b) => [b.id, b])));
      setTagihanList(
        tagAll
          .filter((t) => t.status !== 'DIBATALKAN')
          .sort((a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo))
      );
      setVerifikasiList(
        verifAll.sort((a, b) => b.created_at.localeCompare(a.created_at))
      );
      setTransaksiList(
        trxAll
          .filter((t) => t.status === 'VALID')
          .sort((a, b) => b.waktu_bayar.localeCompare(a.waktu_bayar))
      );

      const itemsGrouped = new Map<string, PembayaranTransaksiItem[]>();
      for (const it of trxItemAll) {
        const arr = itemsGrouped.get(it.transaksi_id) ?? [];
        arr.push(it);
        itemsGrouped.set(it.transaksi_id, arr);
      }
      setTrxItemsMap(itemsGrouped);

      setRekening(rekAll[0] ?? null);
      setMutasiList(
        mutAll.sort((a, b) => b.waktu_transaksi.localeCompare(a.waktu_transaksi))
      );
      setPengajuanSetorList(
        setorAll.sort((a, b) => b.created_at.localeCompare(a.created_at))
      );
    } finally {
      setLoading(false);
    }
  }, [waliSession]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unitGender = santri?.unit_gender ?? waliSession?.unit_gender ?? 'PUTRA';

  const rekPembayaran: RekeningQrisConfig | null = useMemo(() => {
    if (!sysSettings) return null;
    return unitGender === 'PUTRA'
      ? sysSettings.rekening_qris_pembayaran_putra
      : sysSettings.rekening_qris_pembayaran_putri;
  }, [sysSettings, unitGender]);

  const rekTabungan: RekeningQrisConfig | null = useMemo(() => {
    if (!sysSettings) return null;
    return unitGender === 'PUTRA'
      ? sysSettings.rekening_qris_tabungan_putra
      : sysSettings.rekening_qris_tabungan_putri;
  }, [sysSettings, unitGender]);

  useEffect(() => {
    if (rekPembayaran && !rekPembayaran.qris_url) {
      const payload = `MYWHI|PEMBAYARAN|${unitGender}|${rekPembayaran.nama_bank}|${rekPembayaran.no_rekening}|${waliSession?.nis ?? ''}`;
      void generateQRDataURL(payload, 240).then(setQrisPembayaranFallback);
    }
    if (rekTabungan && !rekTabungan.qris_url) {
      const payload = `MYWHI|TABUNGAN|${unitGender}|${rekTabungan.nama_bank}|${rekTabungan.no_rekening}|${waliSession?.nis ?? ''}`;
      void generateQRDataURL(payload, 240).then(setQrisTabunganFallback);
    }
  }, [rekPembayaran, rekTabungan, unitGender, waliSession?.nis]);

  const pendingTagihanIds = useMemo(() => {
    return new Set(
      verifikasiList
        .filter((v) => v.status === 'MENUNGGU')
        .flatMap((v) => v.tagihan_ids)
    );
  }, [verifikasiList]);

  const tagihanMap = useMemo(
    () => new Map(tagihanList.map((t) => [t.id, t])),
    [tagihanList]
  );

  const openTagihan = useMemo(
    () =>
      tagihanList.filter(
        (t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN'
      ),
    [tagihanList]
  );

  const selectableTagihan = useMemo(
    () => openTagihan.filter((t) => !pendingTagihanIds.has(t.id)),
    [openTagihan, pendingTagihanIds]
  );

  const totalTanggungan = useMemo(
    () => openTagihan.reduce((sum, t) => sum + t.sisa, 0),
    [openTagihan]
  );

  const totalSudahDibayar = useMemo(
    () => transaksiList.reduce((sum, t) => sum + t.total_nominal, 0),
    [transaksiList]
  );

  const selectedTotal = useMemo(
    () =>
      tagihanList
        .filter((t) => selectedTagihanIds.includes(t.id))
        .reduce((sum, t) => sum + t.sisa, 0),
    [tagihanList, selectedTagihanIds]
  );

  const openBayarModal = (preselectIds?: string[]) => {
    const validPreselect = (preselectIds ?? []).filter((id) =>
      selectableTagihan.some((t) => t.id === id)
    );
    setSelectedTagihanIds(
      validPreselect.length > 0
        ? validPreselect
        : selectableTagihan.map((t) => t.id)
    );
    setBayarStep(1);
    setMetodeTransfer('QRIS_STATIS');
    setBuktiTransferUrl('');
    setCatatanWali('');
    setBayarOpen(true);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ type: 'success', title: `${label} disalin: ${text}` });
    } catch {
      showToast({ type: 'info', title: `${label}: ${text}` });
    }
  };

  const handleDownloadQR = (url: string, filename: string) => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const handleSubmitBayar = async () => {
    if (!santri) return;
    setSubmittingBayar(true);
    try {
      await waliPortalService.ajukanPembayaranMandiri({
        santri,
        tagihanIds: selectedTagihanIds,
        metodeTransfer,
        buktiUrl: buktiTransferUrl,
        catatanWali,
      });
      showToast({
        type: 'success',
        title: 'Bukti pembayaran terkirim! Menunggu verifikasi Bendahara.',
      });
      setBayarOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal mengirim bukti',
      });
    } finally {
      setSubmittingBayar(false);
    }
  };

  const handleOpenKwitansi = (trx: PembayaranTransaksi) => {
    if (!santri || !lembaga) return;
    const items = trxItemsMap.get(trx.id) ?? [];
    setKwitansiPayload({
      lembaga,
      noTransaksi: trx.no_transaksi,
      waktuISO: trx.waktu_bayar,
      metode: trx.metode,
      kasir: trx.petugas_nama,
      santriNama: santri.nama,
      santriNis: santri.nis,
      kelasNama,
      items: items.map((it) => {
        const tag = tagihanMap.get(it.tagihan_id);
        const biaya = biayaMap.get(it.biaya_id);
        return {
          namaBiaya:
            tag?.nama_tagihan_lengkap ??
            biaya?.nama_biaya ??
            'Pembayaran Pendidikan',
          noTagihan: tag?.no_tagihan ?? '-',
          nominal: it.nominal_alokasi,
        };
      }),
      totalDiterima: trx.total_nominal,
      sisaTanggunganTerbuka: totalTanggungan,
      catatan: trx.catatan ?? undefined,
    });
  };

  const handleAjukanBukaBuku = async () => {
    if (!santri) return;
    setSubmittingBukaBuku(true);
    try {
      await waliPortalService.ajukanBukaBukuWali(santri);
      showToast({
        type: 'success',
        title: 'Pengajuan buka buku tabungan terkirim ke Admin Tabungan.',
      });
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title:
          err instanceof Error ? err.message : 'Gagal mengajukan buka buku',
      });
    } finally {
      setSubmittingBukaBuku(false);
    }
  };

  const handleSubmitSetor = async () => {
    if (!santri || !rekening) return;
    setSubmittingSetor(true);
    try {
      await waliPortalService.ajukanSetorTabunganWali({
        santri,
        rekeningId: rekening.id,
        nominal: nominalSetor,
        buktiUrl: buktiSetorUrl,
        catatan: catatanSetor,
      });
      showToast({
        type: 'success',
        title:
          'Pengajuan setor tabungan terkirim! Menunggu verifikasi Admin Tabungan.',
      });
      setSetorOpen(false);
      setNominalSetor(0);
      setBuktiSetorUrl('');
      setCatatanSetor('');
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title:
          err instanceof Error ? err.message : 'Gagal mengirim pengajuan setor',
      });
    } finally {
      setSubmittingSetor(false);
    }
  };

  if (!waliSession) return null;

  const qrisPembayaranImg =
    rekPembayaran?.qris_url || qrisPembayaranFallback;
  const qrisTabunganImg = rekTabungan?.qris_url || qrisTabunganFallback;

  return (
    <div className="space-y-4">
      <Tabs
        activeId={subTab}
        onChange={(v) => setSubTab(v as 'tagihan' | 'tabungan')}
        items={[
          {
            id: 'tagihan',
            label: 'Tagihan & Pembayaran',
            icon: <Receipt className="h-4 w-4" />,
            badge: openTagihan.length > 0 ? openTagihan.length : undefined,
          },
          {
            id: 'tabungan',
            label: 'Tabungan',
            icon: <PiggyBank className="h-4 w-4" />,
          },
        ]}
      />

      {loading ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted">
            Memuat data keuangan santri...
          </p>
        </Card>
      ) : subTab === 'tagihan' ? (
        <div className="space-y-4">
          <HeroCard
            title="Ringkasan Keuangan Santri"
            badge={`Unit ${unitGender}`}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                <div className="flex items-center gap-1.5 text-[11px] text-white/80">
                  <Wallet className="h-3.5 w-3.5 text-secondary" />
                  <span>Tanggungan Belum Lunas</span>
                </div>
                <p className="mt-1 text-lg font-extrabold text-white">
                  {formatRupiah(totalTanggungan)}
                </p>
                <p className="mt-0.5 text-[11px] text-secondary">
                  {openTagihan.length} Tagihan Aktif
                </p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                <p className="text-[11px] text-white/80">
                  Total Sudah Dibayar
                </p>
                <p className="mt-1 text-lg font-extrabold text-white">
                  {formatRupiah(totalSudahDibayar)}
                </p>
                <p className="mt-0.5 text-[11px] text-white/80">
                  {transaksiList.length} Transaksi Lunas
                </p>
              </div>
            </div>

            <Button
              variant="accent"
              fullWidth
              leftIcon={<QrCode className="h-4 w-4" />}
              disabled={selectableTagihan.length === 0}
              onClick={() => openBayarModal()}
            >
              {selectableTagihan.length > 0
                ? 'Bayar Mandiri (QRIS / Transfer)'
                : openTagihan.length > 0
                  ? 'Semua Tagihan Aktif Menunggu Verifikasi'
                  : 'Tidak Ada Tanggungan Aktif'}
            </Button>
          </HeroCard>

          {verifikasiList.length > 0 && (
            <div className="space-y-2">
              <SectionHeader
                title="Status Pengajuan Transfer"
                description="Pantauan verifikasi bukti bayar oleh Bendahara"
              />
              {verifikasiList.slice(0, 5).map((v) => (
                <Card key={v.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-tertiary">
                        {v.metode_transfer === 'QRIS_STATIS'
                          ? 'QRIS Statis'
                          : 'Transfer Bank'}{' '}
                        • {formatRupiah(v.total_nominal)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {v.tagihan_ids.length} tagihan •{' '}
                        {formatTanggalWaktuWIB(v.created_at)}
                      </p>
                    </div>
                    <StatusBadge
                      status={v.status}
                      label={
                        v.status === 'MENUNGGU'
                          ? 'Menunggu Verifikasi'
                          : v.status === 'DISETUJUI'
                            ? 'Disetujui'
                            : 'Ditolak'
                      }
                      variant={
                        v.status === 'DISETUJUI'
                          ? 'success'
                          : v.status === 'DITOLAK'
                            ? 'danger'
                            : 'warning'
                      }
                    />
                  </div>

                  {v.status === 'DITOLAK' && (
                    <div className="rounded-xl border border-danger/30 bg-danger/5 p-2.5 space-y-2">
                      <p className="text-xs text-danger">
                        <strong>Alasan Penolakan:</strong>{' '}
                        {v.alasan_tolak || 'Bukti transfer tidak sesuai.'}
                      </p>
                      {selectableTagihan.length > 0 && (
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                          onClick={() => openBayarModal(v.tagihan_ids)}
                        >
                          Ajukan Ulang Pembayaran
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            <SectionHeader
              title="Rincian Tagihan Santri"
              description="Daftar biaya pendidikan & status pelunasan"
            />
            {tagihanList.length === 0 ? (
              <EmptyState
                title="Belum ada tagihan"
                description="Tagihan pendidikan santri yang diterbitkan bendahara akan muncul di sini."
              />
            ) : (
              tagihanList.map((t) => {
                const isPending = pendingTagihanIds.has(t.id);
                const dueBadge = getDueDayBadge(t.jatuh_tempo, t.status);
                const canPay =
                  (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN') &&
                  !isPending;

                return (
                  <Card key={t.id} className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-tertiary">
                          {t.nama_tagihan_lengkap}
                        </p>
                        <p className="text-[11px] font-mono text-muted">
                          {t.no_tagihan}
                        </p>
                      </div>
                      <StatusBadge
                        status={isPending ? 'MENUNGGU' : t.status}
                        label={
                          isPending
                            ? 'Menunggu Verifikasi'
                            : t.status === 'BELUM_BAYAR'
                              ? 'Belum Bayar'
                              : t.status === 'SEBAGIAN'
                                ? 'Sebagian'
                                : t.status === 'LUNAS'
                                  ? 'Lunas'
                                  : 'Dibebaskan'
                        }
                        variant={
                          isPending
                            ? 'warning'
                            : t.status === 'LUNAS' || t.status === 'DIBEBASKAN'
                              ? 'success'
                              : t.status === 'SEBAGIAN'
                                ? 'warning'
                                : 'danger'
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-2.5 text-xs">
                      <div>
                        <p className="text-[11px] text-muted">Jatuh Tempo</p>
                        <p className="font-semibold text-ink">
                          {formatTanggalID(t.jatuh_tempo)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-muted">
                          {t.status === 'LUNAS' ? 'Nominal' : 'Sisa Tagihan'}
                        </p>
                        <p className="font-extrabold text-primary">
                          {formatRupiah(
                            t.status === 'LUNAS' ? t.nominal_tagihan : t.sisa
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {dueBadge ? (
                        <StatusBadge
                          status="DUE"
                          label={dueBadge.label}
                          variant={dueBadge.variant}
                        />
                      ) : (
                        <span className="text-[11px] text-muted">
                          Total Awal: {formatRupiah(t.nominal_awal)}
                        </span>
                      )}

                      {canPay && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => openBayarModal([t.id])}
                        >
                          Bayar
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          <div className="space-y-2.5">
            <SectionHeader
              title="Riwayat Pembayaran"
              description="Unduh kwitansi resmi transaksi lunas"
            />
            {transaksiList.length === 0 ? (
              <EmptyState
                title="Belum ada riwayat pembayaran"
                description="Transaksi yang telah diverifikasi atau dibayar di loket akan tampil di sini."
              />
            ) : (
              transaksiList.map((trx) => (
                <Card
                  key={trx.id}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                      <p className="truncate text-xs font-extrabold text-tertiary">
                        {trx.no_transaksi}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatTanggalWaktuWIB(trx.waktu_bayar)} • {trx.metode}
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-primary">
                      {formatRupiah(trx.total_nominal)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<FileText className="h-3.5 w-3.5" />}
                    onClick={() => handleOpenKwitansi(trx)}
                  >
                    Kwitansi
                  </Button>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {!rekening ? (
            <Card className="space-y-3 text-center py-6">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <PiggyBank className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-tertiary">
                  Tabungan Santri (Opt-In)
                </h3>
                <p className="text-xs text-muted">
                  Santri belum memiliki rekening tabungan aktif. Ajukan
                  pembukaan buku tabungan untuk memantau saldo dan melakukan
                  setoran transfer dari rumah.
                </p>
              </div>
              <Button
                variant="primary"
                loading={submittingBukaBuku}
                onClick={handleAjukanBukaBuku}
              >
                Ajukan Buka Buku Tabungan
              </Button>
            </Card>
          ) : rekening.status === 'MENUNGGU_PERSETUJUAN' ? (
            <Card className="space-y-2 border-warning/40 bg-warning/5">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-warning" />
                <h3 className="text-sm font-extrabold text-tertiary">
                  Menunggu Persetujuan Admin Tabungan
                </h3>
              </div>
              <p className="text-xs text-ink">
                Pengajuan buka buku tabungan santri sedang ditinjau oleh petugas
                Tabungan Unit {unitGender}. Anda akan mendapat notifikasi
                setelah rekening aktif.
              </p>
            </Card>
          ) : rekening.status === 'DITOLAK' ? (
            <Card className="space-y-3 border-danger/40 bg-danger/5">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-danger" />
                <h3 className="text-sm font-extrabold text-danger">
                  Pengajuan Buka Buku Ditolak
                </h3>
              </div>
              <p className="text-xs text-ink">
                <strong>Alasan:</strong>{' '}
                {rekening.alasan_tolak || 'Persyaratan belum lengkap.'}
              </p>
              <Button
                size="sm"
                variant="primary"
                loading={submittingBukaBuku}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={handleAjukanBukaBuku}
              >
                Ajukan Ulang Buka Buku
              </Button>
            </Card>
          ) : (
            <>
              <HeroCard
                title="Saldo Tabungan Terkini"
                badge={`Aktif • ${unitGender}`}
                className="space-y-3"
              >
                <p className="text-2xl font-extrabold text-white">
                  {formatRupiah(rekening.saldo_terkini)}
                </p>
                <div className="rounded-xl bg-white/10 p-2.5 text-[11px] text-white/90">
                  Penarikan tabungan hanya dilakukan langsung di Loket Tabungan
                  pesantren oleh santri/petugas berwenang.
                </div>
                <Button
                  variant="accent"
                  fullWidth
                  leftIcon={<ArrowDownLeft className="h-4 w-4" />}
                  onClick={() => setSetorOpen(true)}
                >
                  Ajukan Setor Tabungan (Transfer / QRIS)
                </Button>
              </HeroCard>

              {pengajuanSetorList.length > 0 && (
                <div className="space-y-2">
                  <SectionHeader
                    title="Riwayat Pengajuan Setor Transfer"
                    description="Status verifikasi setoran oleh Admin Tabungan"
                  />
                  {pengajuanSetorList.slice(0, 5).map((p) => (
                    <Card key={p.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-tertiary">
                            Setor {formatRupiah(p.nominal)}
                          </p>
                          <p className="text-[11px] text-muted">
                            {formatTanggalWaktuWIB(p.created_at)}
                          </p>
                        </div>
                        <StatusBadge
                          status={p.status}
                          label={
                            p.status === 'MENUNGGU'
                              ? 'Menunggu'
                              : p.status === 'DISETUJUI'
                                ? 'Disetujui'
                                : 'Ditolak'
                          }
                          variant={
                            p.status === 'DISETUJUI'
                              ? 'success'
                              : p.status === 'DITOLAK'
                                ? 'danger'
                                : 'warning'
                          }
                        />
                      </div>
                      {p.status === 'DITOLAK' && (
                        <p className="text-xs text-danger">
                          Alasan: {p.alasan_tolak || 'Bukti transfer tidak sesuai.'}
                        </p>
                      )}
                    </Card>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <SectionHeader
                  title="Mutasi Buku Tabungan"
                  description="Catatan setor, tarik, dan biaya admin"
                />
                {mutasiList.length === 0 ? (
                  <EmptyState
                    title="Belum ada transaksi tabungan"
                    description="Riwayat mutasi setor dan tarik akan tercatat di sini."
                  />
                ) : (
                  mutasiList.map((m) => {
                    const isVoid = m.status === 'VOID';
                    const isSetor = m.jenis_aliran === 'SETOR';
                    return (
                      <Card
                        key={m.id}
                        className={isVoid ? 'opacity-60 bg-canvas' : ''}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                isSetor
                                  ? 'bg-primary-soft text-primary'
                                  : 'bg-warning/15 text-warning'
                              }`}
                            >
                              {isSetor ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-extrabold ${
                                  isVoid
                                    ? 'line-through text-muted'
                                    : 'text-tertiary'
                                }`}
                              >
                                {isSetor ? 'Setor' : 'Tarik'} ({m.metode}) •{' '}
                                {m.kode_transaksi}
                              </p>
                              <p className="text-[11px] text-muted">
                                {formatTanggalWaktuWIB(m.waktu_transaksi)}
                              </p>
                              {m.biaya_admin > 0 && (
                                <p className="text-[11px] text-muted">
                                  Biaya Admin: {formatRupiah(m.biaya_admin)}
                                </p>
                              )}
                              {m.keterangan && (
                                <p className="text-[11px] text-ink">
                                  {m.keterangan}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p
                              className={`text-xs font-extrabold ${
                                isVoid
                                  ? 'line-through text-muted'
                                  : isSetor
                                    ? 'text-primary'
                                    : 'text-danger'
                              }`}
                            >
                              {isSetor ? '+' : '-'}
                              {formatRupiah(m.nominal_kotor)}
                            </p>
                            {isVoid ? (
                              <StatusBadge
                                status="VOID"
                                label="VOID"
                                variant="neutral"
                              />
                            ) : (
                              <p className="text-[11px] text-muted">
                                Saldo: {formatRupiah(m.saldo_sesudah)}
                              </p>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Stepper Pembayaran Mandiri */}
      <Modal
        open={bayarOpen}
        onClose={() => setBayarOpen(false)}
        title={`Bayar Mandiri (${unitGender}) — Langkah ${bayarStep}/3`}
        size="lg"
      >
        <div className="space-y-4">
          {bayarStep === 1 && (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                Pilih tagihan yang ingin dibayar sekaligus (tagihan yang sedang
                menunggu verifikasi tidak dapat dipilih):
              </p>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {selectableTagihan.map((t) => {
                  const checked = selectedTagihanIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                        checked
                          ? 'border-primary bg-primary-soft/50'
                          : 'border-line bg-surface'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedTagihanIds((prev) => [...prev, t.id]);
                            } else {
                              setSelectedTagihanIds((prev) =>
                                prev.filter((id) => id !== t.id)
                              );
                            }
                          }}
                          className="h-4 w-4 accent-primary"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-tertiary">
                            {t.nama_tagihan_lengkap}
                          </p>
                          <p className="text-[11px] text-muted">
                            {t.no_tagihan} • Tempo{' '}
                            {formatTanggalID(t.jatuh_tempo)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-primary shrink-0">
                        {formatRupiah(t.sisa)}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-canvas p-3">
                <span className="text-xs font-semibold text-muted">
                  Total Pembayaran ({selectedTagihanIds.length} tagihan)
                </span>
                <span className="text-base font-extrabold text-primary">
                  {formatRupiah(selectedTotal)}
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setBayarOpen(false)}>
                  Batal
                </Button>
                <Button
                  variant="primary"
                  disabled={selectedTagihanIds.length === 0}
                  onClick={() => setBayarStep(2)}
                >
                  Lanjut ke Rekening / QRIS
                </Button>
              </div>
            </div>
          )}

          {bayarStep === 2 && (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary-soft p-3 text-center">
                <p className="text-xs text-muted">Total yang harus ditransfer</p>
                <p className="text-xl font-extrabold text-primary">
                  {formatRupiah(selectedTotal)}
                </p>
              </div>

              <RadioCardGroup
                name="metodeTransfer"
                value={metodeTransfer}
                onChange={(val) => setMetodeTransfer(val as MetodeTransferWali)}
                options={[
                  {
                    value: 'QRIS_STATIS',
                    title: 'QRIS Statis Pesantren',
                    description: `Khusus Pembayaran Unit ${unitGender}`,
                  },
                  {
                    value: 'TRANSFER_BANK',
                    title: 'Transfer Rekening Bank',
                    description: `${rekPembayaran?.nama_bank ?? 'Bank'} — ${rekPembayaran?.no_rekening ?? '-'}`,
                  },
                ]}
              />

              {rekPembayaran && (
                <Card className="space-y-3 bg-canvas">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-muted">
                        Rekening Pembayaran Unit {unitGender}
                      </p>
                      <p className="text-xs font-extrabold text-tertiary">
                        {rekPembayaran.nama_bank} • {rekPembayaran.no_rekening}
                      </p>
                      <p className="text-[11px] text-ink">
                        a.n. {rekPembayaran.atas_nama}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() =>
                        handleCopyText(
                          rekPembayaran.no_rekening,
                          'Nomor Rekening'
                        )
                      }
                    >
                      Salin
                    </Button>
                  </div>

                  {qrisPembayaranImg && (
                    <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-white p-3">
                      <img
                        src={qrisPembayaranImg}
                        alt={`QRIS Pembayaran ${unitGender}`}
                        className="h-44 w-44 object-contain"
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() =>
                          handleDownloadQR(
                            qrisPembayaranImg,
                            `QRIS-Pembayaran-${unitGender}.png`
                          )
                        }
                      >
                        Unduh Gambar QRIS
                      </Button>
                    </div>
                  )}
                </Card>
              )}

              <div className="flex justify-between gap-2">
                <Button variant="ghost" onClick={() => setBayarStep(1)}>
                  Kembali
                </Button>
                <Button variant="primary" onClick={() => setBayarStep(3)}>
                  Sudah Transfer, Unggah Bukti
                </Button>
              </div>
            </div>
          )}

          {bayarStep === 3 && (
            <div className="space-y-3">
              <ImageUploader
                label="Unggah Bukti Transfer / QRIS (Wajib)"
                value={buktiTransferUrl}
                onChange={setBuktiTransferUrl}
                helperText="Foto/screenshot struk transfer akan dikompres otomatis."
              />
              <Textarea
                label="Catatan untuk Bendahara (Opsional)"
                value={catatanWali}
                onChange={(e) => setCatatanWali(e.target.value)}
                placeholder="Contoh: Transfer dari rekening a.n. H. Abdul Rahman"
                rows={2}
              />
              <div className="flex justify-between gap-2">
                <Button variant="ghost" onClick={() => setBayarStep(2)}>
                  Kembali
                </Button>
                <Button
                  variant="primary"
                  loading={submittingBayar}
                  disabled={!buktiTransferUrl}
                  onClick={handleSubmitBayar}
                >
                  Kirim ke Bendahara
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Ajukan Setor Tabungan */}
      <Modal
        open={setorOpen}
        onClose={() => setSetorOpen(false)}
        title={`Ajukan Setor Tabungan (${unitGender})`}
        size="md"
      >
        <div className="space-y-3">
          {rekTabungan && (
            <Card className="space-y-2.5 bg-canvas">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-muted">
                    Rekening Khusus TABUNGAN Unit {unitGender}
                  </p>
                  <p className="text-xs font-extrabold text-tertiary">
                    {rekTabungan.nama_bank} • {rekTabungan.no_rekening}
                  </p>
                  <p className="text-[11px] text-ink">
                    a.n. {rekTabungan.atas_nama}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() =>
                    handleCopyText(rekTabungan.no_rekening, 'Rekening Tabungan')
                  }
                >
                  Salin
                </Button>
              </div>
              {qrisTabunganImg && (
                <div className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-white p-2.5">
                  <img
                    src={qrisTabunganImg}
                    alt={`QRIS Tabungan ${unitGender}`}
                    className="h-36 w-36 object-contain"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() =>
                      handleDownloadQR(
                        qrisTabunganImg,
                        `QRIS-Tabungan-${unitGender}.png`
                      )
                    }
                  >
                    Unduh QRIS Tabungan
                  </Button>
                </div>
              )}
            </Card>
          )}

          <CurrencyInput
            label="Nominal Setoran"
            value={nominalSetor}
            onChange={setNominalSetor}
          />
          <ImageUploader
            label="Unggah Bukti Transfer Tabungan"
            value={buktiSetorUrl}
            onChange={setBuktiSetorUrl}
          />
          <Textarea
            label="Catatan (Opsional)"
            value={catatanSetor}
            onChange={(e) => setCatatanSetor(e.target.value)}
            placeholder="Misal: Uang saku bulan ini"
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSetorOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={submittingSetor}
              disabled={nominalSetor <= 0 || !buktiSetorUrl}
              onClick={handleSubmitSetor}
            >
              Kirim Pengajuan Setor
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Preview Kwitansi A5 */}
      <Modal
        open={Boolean(kwitansiPayload)}
        onClose={() => setKwitansiPayload(null)}
        title="Kwitansi Digital Pembayaran"
        size="lg"
      >
        {kwitansiPayload && <KwitansiA5Preview data={kwitansiPayload} />}
      </Modal>
    </div>
  );
};
