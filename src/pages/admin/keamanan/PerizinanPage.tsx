import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  DoorOpen,
  FileDown,
  FileSpreadsheet,
  MessageCircle,
  Plus,
  QrCode,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  DateRangeInput,
  DateTimeInput,
  FilterBar,
  GenderBadge,
  Input,
  Modal,
  QrScannerModal,
  RadioCardGroup,
  ReasonModal,
  SantriQuickFind,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  UnitSwitcher,
  WaComposeModal,
} from '@/components/shared';
import { filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  DEFAULT_ATURAN_DENDA,
  hitungDenda,
  keamananService,
} from '@/services/keamanan.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  AturanDendaKeamanan,
  KategoriIzin,
  KeamananPerizinan,
  Kelas,
  LembagaSettings,
  Santri,
  UnitGender,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import { generateLaporanTablePDF } from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

type IzinTab = 'antrean' | 'sedang' | 'input' | 'riwayat';

function formatCountdown(batasISO: string, nowMs: number): {
  label: string;
  overdue: boolean;
} {
  const diffMs = new Date(batasISO).getTime() - nowMs;
  const absMin = Math.floor(Math.abs(diffMs) / 60_000);
  const days = Math.floor(absMin / 1440);
  const hours = Math.floor((absMin % 1440) / 60);
  const mins = absMin % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hr`);
  if (hours > 0) parts.push(`${hours} jam`);
  parts.push(`${mins} mnt`);

  if (diffMs < 0) {
    return { label: `Terlambat ${parts.join(' ')}`, overdue: true };
  }
  return { label: `Sisa ${parts.join(' ')}`, overdue: false };
}

export const PerizinanPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [tab, setTab] = useState<IzinTab>('antrean');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [aturan, setAturan] = useState<AturanDendaKeamanan>(DEFAULT_ATURAN_DENDA);
  const [izinList, setIzinList] = useState<KeamananPerizinan[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Input Langsung state
  const [pickedSantri, setPickedSantri] = useState<Santri | null>(null);
  const [kategori, setKategori] = useState<KategoriIzin>('IZIN_KELUAR');
  const [tglKeluar, setTglKeluar] = useState(() => new Date().toISOString().slice(0, 10));
  const [jamKeluar, setJamKeluar] = useState('14:00');
  const [tglBatas, setTglBatas] = useState(() => new Date().toISOString().slice(0, 10));
  const [jamBatas, setJamBatas] = useState('17:00');
  const [keperluan, setKeperluan] = useState('');
  const [penjemput, setPenjemput] = useState('');
  const [savingInput, setSavingInput] = useState(false);

  // Modals
  const [rejectTarget, setRejectTarget] = useState<KeamananPerizinan | null>(null);
  const [returnTarget, setReturnTarget] = useState<KeamananPerizinan | null>(null);
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnTime, setReturnTime] = useState('17:00');
  const [posQrOpen, setPosQrOpen] = useState(false);
  const [waModalData, setWaModalData] = useState<{
    wa: string;
    msg: string;
  } | null>(null);

  // Riwayat filters
  const [histStatus, setHistStatus] = useState('ALL');
  const [histKategori, setHistKategori] = useState('ALL');
  const [histKelas, setHistKelas] = useState('ALL');
  const [histStart, setHistStart] = useState('');
  const [histEnd, setHistEnd] = useState('');

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    await keamananService.scanOverdueIzin();
    const [lem, atr, izn, snt, kls] = await Promise.all([
      settingsService.getLembagaSettings(),
      keamananService.getAturanDenda(),
      repo.list('keamanan_perizinan', {
        orderBy: { field: 'created_at', direction: 'desc' },
      }),
      repo.list('santri'),
      repo.list('kelas'),
    ]);
    setLembaga(lem);
    setAturan(atr);
    setIzinList(izn);
    setSantriAll(snt);
    setKelasList(kls);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const effectiveUnit: UnitGender = useMemo(() => {
    if (!adminSession) return activeUnitGender;
    if (adminSession.role === 'KEAMANAN_PUTRA') return 'PUTRA';
    if (adminSession.role === 'KEAMANAN_PUTRI') return 'PUTRI';
    return activeUnitGender;
  }, [adminSession, activeUnitGender]);

  const scopedIzin = useMemo(() => {
    if (!adminSession) return izinList;
    if (adminSession.role === 'SUPER_ADMIN') {
      return izinList.filter((i) => i.unit_gender === effectiveUnit);
    }
    return filterByRoleScope(izinList, adminSession.role, effectiveUnit);
  }, [izinList, adminSession, effectiveUnit]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );

  const antreanList = useMemo(
    () => scopedIzin.filter((i) => i.status === 'MENUNGGU_PERSETUJUAN'),
    [scopedIzin]
  );
  const sedangIzinList = useMemo(
    () =>
      scopedIzin.filter(
        (i) =>
          (i.status === 'SEDANG_IZIN' || i.status === 'TERLAMBAT') &&
          !i.waktu_kembali_aktual
      ),
    [scopedIzin]
  );
  const riwayatList = useMemo(() => {
    return scopedIzin.filter((i) => {
      if (histStatus !== 'ALL' && i.status !== histStatus) return false;
      if (histKategori !== 'ALL' && i.kategori_izin !== histKategori) return false;
      const s = santriMap.get(i.santri_id);
      if (histKelas !== 'ALL' && s?.kelas_id !== histKelas) return false;
      const dateStr = i.waktu_keluar.slice(0, 10);
      if (histStart && dateStr < histStart) return false;
      if (histEnd && dateStr > histEnd) return false;
      return true;
    });
  }, [scopedIzin, histStatus, histKategori, histKelas, histStart, histEnd, santriMap]);

  const handleCreateLangsung = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickedSantri || !keperluan.trim()) return;
    setSavingInput(true);
    try {
      await keamananService.createIzinLangsung(
        {
          santri: pickedSantri,
          kategori_izin: kategori,
          waktu_keluar: `${tglKeluar}T${jamKeluar}:00+07:00`,
          batas_kembali: `${tglBatas}T${jamBatas}:00+07:00`,
          keperluan,
          penjemput: penjemput || pickedSantri.nama_wali,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: 'Izin Dicatat',
        description: `${pickedSantri.nama} kini berstatus Sedang Izin.`,
      });
      setPickedSantri(null);
      setKeperluan('');
      setPenjemput('');
      setTab('sedang');
      await loadData();
    } finally {
      setSavingInput(false);
    }
  };

  const openReturnModal = (izin: KeamananPerizinan) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    setReturnDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
    setReturnTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
    setReturnTarget(izin);
  };

  const previewReturnCalc = useMemo(() => {
    if (!returnTarget) return null;
    const iso = `${returnDate}T${returnTime}:00+07:00`;
    return hitungDenda(
      returnTarget.kategori_izin,
      returnTarget.batas_kembali,
      iso,
      aturan
    );
  }, [returnTarget, returnDate, returnTime, aturan]);

  const handleConfirmReturn = async () => {
    if (!returnTarget) return;
    const iso = `${returnDate}T${returnTime}:00+07:00`;
    const res = await keamananService.konfirmasiKembali(
      returnTarget.id,
      iso,
      adminSession
    );
    showToast({
      type: res.denda ? 'warning' : 'success',
      title: res.denda
        ? `Kembali Terlambat — Denda ${res.denda.no_kwitansi_denda}`
        : 'Kembali Tepat Waktu',
      description: res.denda
        ? `Tagihan denda ${formatRupiah(res.denda.nominal_akhir)} otomatis diterbitkan.`
        : 'Santri kembali sebelum batas waktu.',
    });
    setReturnTarget(null);
    await loadData();
  };

  const openWaForIzin = (izin: KeamananPerizinan, statusText: string) => {
    const s = santriMap.get(izin.santri_id);
    if (!s) return;
    const msg = renderWaTemplate('KONFIRMASI_IZIN', {
      nama: s.nama,
      kelas: kelasMap.get(s.kelas_id ?? '') ?? '-',
      rincian: `${statusText} (${
        izin.kategori_izin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'
      } - ${izin.keperluan})`,
      tanggal: `${formatTanggalWaktuWIB(izin.waktu_keluar)} s/d ${formatTanggalWaktuWIB(
        izin.batas_kembali
      )}`,
    });
    setWaModalData({ wa: s.no_wa_wali, msg });
  };

  const handlePrintSuratIzin = async (izin: KeamananPerizinan) => {
    if (!lembaga) return;
    const s = santriMap.get(izin.santri_id);
    await generateLaporanTablePDF({
      lembaga,
      title: 'SURAT IZIN SANTRI RESMI',
      subtitle: `Unit ${izin.unit_gender} • Status: ${izin.status}`,
      headers: ['Keterangan', 'Rincian'],
      rows: [
        ['Nama Santri', toUpperName(s?.nama ?? '-')],
        ['NIS / Kelas', `${s?.nis ?? '-'} / ${kelasMap.get(s?.kelas_id ?? '') ?? '-'}`],
        ['Jenis Izin', izin.kategori_izin === 'IZIN_KELUAR' ? 'IZIN KELUAR' : 'IZIN PULANG'],
        ['Waktu Berangkat', formatTanggalWaktuWIB(izin.waktu_keluar)],
        ['Batas Kembali', formatTanggalWaktuWIB(izin.batas_kembali)],
        ['Keperluan', izin.keperluan],
        ['Penjemput / Penanggung Jawab', izin.penjemput || '-'],
      ],
      fileName: `Surat_Izin_${s?.nis ?? izin.id}.pdf`,
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Perizinan Keluar & Pulang Santri"
        description={`Unit ${effectiveUnit} • Antrean: ${antreanList.length} • Sedang di luar: ${sedangIzinList.length}.`}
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
              variant="accent"
              leftIcon={<QrCode className="h-4 w-4" />}
              onClick={() => setPosQrOpen(true)}
            >
              Scan QR Pos (Keluar/Kembali)
            </Button>
          </div>
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as IzinTab)}
        items={[
          { id: 'antrean', label: 'Antrean Pengajuan', badge: antreanList.length },
          { id: 'sedang', label: 'Sedang Izin', badge: sedangIzinList.length },
          { id: 'input', label: 'Input Langsung', icon: <Plus className="h-4 w-4" /> },
          { id: 'riwayat', label: 'Riwayat Perizinan', badge: riwayatList.length },
        ]}
      />

      {/* TAB 1: ANTREAN PENGAJUAN */}
      {tab === 'antrean' && (
        <DataTable
          data={antreanList}
          loading={loading}
          emptyTitle="Tidak ada antrean pengajuan izin"
          emptyDescription="Pengajuan izin baru dari Portal Wali Santri akan muncul di sini."
          columns={[
            {
              key: 'santri',
              header: 'Santri',
              render: (i) => {
                const s = santriMap.get(i.santri_id);
                return (
                  <div>
                    <p className="font-bold text-ink">{s?.nama ?? i.santri_id}</p>
                    <p className="text-xs text-muted">
                      NIS {s?.nis ?? '-'} • {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'kategori_izin',
              header: 'Jenis & Keperluan',
              render: (i) => (
                <div className="text-xs space-y-0.5">
                  <StatusBadge
                    status="DIPROSES"
                    label={i.kategori_izin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'}
                  />
                  <p className="text-ink font-medium">{i.keperluan}</p>
                  <p className="text-muted">Penjemput: {i.penjemput || '-'}</p>
                </div>
              ),
            },
            {
              key: 'jadwal',
              header: 'Rencana Berangkat / Kembali',
              render: (i) => (
                <div className="text-xs">
                  <p>Keluar: {formatTanggalWaktuWIB(i.waktu_keluar)}</p>
                  <p className="font-bold text-primary">
                    Batas: {formatTanggalWaktuWIB(i.batas_kembali)}
                  </p>
                </div>
              ),
            },
          ]}
          rowActions={(i) => (
            <>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={async () => {
                  await keamananService.approveIzin(i.id, adminSession);
                  showToast({ type: 'success', title: 'Izin Disetujui' });
                  await loadData();
                }}
              >
                Setujui
              </Button>
              <Button
                size="sm"
                variant="danger"
                leftIcon={<X className="h-3.5 w-3.5" />}
                onClick={() => setRejectTarget(i)}
              >
                Tolak
              </Button>
            </>
          )}
        />
      )}

      {/* TAB 2: SEDANG IZIN */}
      {tab === 'sedang' && (
        <DataTable
          data={sedangIzinList}
          loading={loading}
          emptyTitle="Semua santri berada di pesantren"
          emptyDescription="Tidak ada santri yang sedang izin keluar atau pulang saat ini."
          columns={[
            {
              key: 'santri',
              header: 'Santri',
              render: (i) => {
                const s = santriMap.get(i.santri_id);
                return (
                  <div>
                    <p className="font-bold text-ink">{s?.nama ?? i.santri_id}</p>
                    <p className="text-xs text-muted">
                      NIS {s?.nis ?? '-'} • {kelasMap.get(s?.kelas_id ?? '') ?? '-'}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'kategori',
              header: 'Kategori & Keperluan',
              render: (i) => (
                <div className="text-xs">
                  <p className="font-bold">
                    {i.kategori_izin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'}
                  </p>
                  <p className="text-muted">{i.keperluan}</p>
                </div>
              ),
            },
            {
              key: 'batas',
              header: 'Batas Kembali & Sisa Waktu',
              render: (i) => {
                const cd = formatCountdown(i.batas_kembali, nowTick);
                return (
                  <div className="space-y-1 text-xs">
                    <p className="text-muted">
                      Batas: {formatTanggalWaktuWIB(i.batas_kembali)}
                    </p>
                    <StatusBadge
                      status={cd.overdue ? 'TERLAMBAT' : 'SEDANG_IZIN'}
                      label={cd.label}
                    />
                  </div>
                );
              },
            },
          ]}
          rowActions={(i) => (
            <>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<DoorOpen className="h-3.5 w-3.5" />}
                onClick={() => openReturnModal(i)}
              >
                Konfirmasi Kembali
              </Button>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<FileDown className="h-3.5 w-3.5" />}
                onClick={() => void handlePrintSuratIzin(i)}
              >
                Surat
              </Button>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                onClick={() =>
                  openWaForIzin(
                    i,
                    i.status === 'TERLAMBAT'
                      ? 'TERLAMBAT KEMBALI'
                      : 'Sedang Izin Disetujui'
                  )
                }
              >
                WA
              </Button>
            </>
          )}
        />
      )}

      {/* TAB 3: INPUT LANGSUNG */}
      {tab === 'input' && (
        <Card className="max-w-2xl">
          <form onSubmit={handleCreateLangsung} className="space-y-4">
            <SectionHeader
              title="Catat Izin Santri Langsung di Pos Keamanan"
              description={`Hanya menampilkan santri Unit ${effectiveUnit}.`}
            />

            <SantriQuickFind
              selectedSantri={pickedSantri}
              onSelect={setPickedSantri}
              onClear={() => setPickedSantri(null)}
            />

            <RadioCardGroup
              name="kategori_izin"
              value={kategori}
              onChange={(v) => setKategori(v as KategoriIzin)}
              options={[
                {
                  value: 'IZIN_KELUAR',
                  title: 'Izin Keluar (Tidak Menginap)',
                  description: `Denda terlambat: ${formatRupiah(aturan.denda_keluar_per_jam)}/jam (setelah toleransi ${aturan.toleransi_keluar_menit} mnt)`,
                },
                {
                  value: 'IZIN_PULANG',
                  title: 'Izin Pulang / Menginap (>24 jam)',
                  description: `Denda terlambat: ${formatRupiah(aturan.denda_pulang_per_hari)}/hari`,
                },
              ]}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DateTimeInput
                label="Waktu Keluar"
                requiredMark
                dateValue={tglKeluar}
                timeValue={jamKeluar}
                onChange={(d, t) => {
                  setTglKeluar(d);
                  setJamKeluar(t);
                }}
              />
              <DateTimeInput
                label="Batas Kembali"
                requiredMark
                dateValue={tglBatas}
                timeValue={jamBatas}
                onChange={(d, t) => {
                  setTglBatas(d);
                  setJamBatas(t);
                }}
              />
            </div>

            <Textarea
              label="Keperluan Izin"
              requiredMark
              placeholder="Contoh: Periksa kesehatan ke puskesmas / keperluan keluarga..."
              value={keperluan}
              onChange={(e) => setKeperluan(e.target.value)}
            />

            <Input
              label="Nama Penjemput / Penanggung Jawab (KAPITAL)"
              autoUppercase
              placeholder="Kosongkan jika dijemput wali santri"
              value={penjemput}
              onChange={(e) => setPenjemput(e.target.value)}
            />

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                loading={savingInput}
                disabled={!pickedSantri || !keperluan.trim()}
              >
                Terbitkan Izin Keluar/Pulang
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* TAB 4: RIWAYAT */}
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
                    fileName: `Riwayat_Perizinan_${effectiveUnit}.xlsx`,
                    sheetName: 'Perizinan',
                    columns: [
                      { key: 'nis', header: 'NIS', width: 12, formatter: (i) => santriMap.get(i.santri_id)?.nis ?? '-' },
                      { key: 'nama', header: 'Nama Santri', width: 26, formatter: (i) => santriMap.get(i.santri_id)?.nama ?? '-' },
                      { key: 'kategori', header: 'Kategori', width: 16, formatter: (i) => i.kategori_izin },
                      { key: 'keluar', header: 'Waktu Keluar', width: 20, formatter: (i) => formatTanggalWaktuWIB(i.waktu_keluar) },
                      { key: 'batas', header: 'Batas Kembali', width: 20, formatter: (i) => formatTanggalWaktuWIB(i.batas_kembali) },
                      { key: 'status', header: 'Status', width: 22, formatter: (i) => i.status },
                    ],
                    rows: riwayatList,
                  })
                }
              >
                Ekspor Excel
              </Button>
            }
          >
            <div className="w-44">
              <Select
                value={histStatus}
                onChange={(e) => setHistStatus(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Status' },
                  { value: 'SEDANG_IZIN', label: 'Sedang Izin' },
                  { value: 'KEMBALI_TEPAT_WAKTU', label: 'Kembali Tepat Waktu' },
                  { value: 'TERLAMBAT', label: 'Terlambat' },
                  { value: 'DITOLAK', label: 'Ditolak' },
                ]}
                className="!min-h-[40px]"
              />
            </div>
            <div className="w-40">
              <Select
                value={histKategori}
                onChange={(e) => setHistKategori(e.target.value)}
                options={[
                  { value: 'ALL', label: 'Semua Kategori' },
                  { value: 'IZIN_KELUAR', label: 'Izin Keluar' },
                  { value: 'IZIN_PULANG', label: 'Izin Pulang' },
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
            <div className="w-full sm:w-auto">
              <DateRangeInput
                startDate={histStart}
                endDate={histEnd}
                onChange={(s, e) => {
                  setHistStart(s);
                  setHistEnd(e);
                }}
              />
            </div>
          </FilterBar>

          <DataTable
            data={riwayatList}
            columns={[
              {
                key: 'santri',
                header: 'Santri',
                render: (i) => {
                  const s = santriMap.get(i.santri_id);
                  return (
                    <div>
                      <p className="font-bold text-ink">{s?.nama ?? i.santri_id}</p>
                      <GenderBadge kategori={i.unit_gender} />
                    </div>
                  );
                },
              },
              {
                key: 'kategori',
                header: 'Kategori & Keperluan',
                render: (i) => (
                  <div className="text-xs">
                    <p className="font-bold">{i.kategori_izin}</p>
                    <p className="text-muted">{i.keperluan}</p>
                  </div>
                ),
              },
              {
                key: 'waktu',
                header: 'Waktu Keluar / Kembali',
                render: (i) => (
                  <div className="text-xs">
                    <p>Keluar: {formatTanggalID(i.waktu_keluar)}</p>
                    <p className="text-muted">
                      Aktual:{' '}
                      {i.waktu_kembali_aktual
                        ? formatTanggalWaktuWIB(i.waktu_kembali_aktual)
                        : '-'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (i) => <StatusBadge status={i.status} />,
              },
            ]}
          />
        </div>
      )}

      {/* Modal Konfirmasi Kembali */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title="Konfirmasi Kembali ke Pesantren"
        subtitle={
          returnTarget
            ? `Santri: ${santriMap.get(returnTarget.santri_id)?.nama ?? ''}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setReturnTarget(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant={previewReturnCalc?.isLate ? 'danger' : 'primary'}
              onClick={() => void handleConfirmReturn()}
            >
              Simpan Konfirmasi Kembali
            </Button>
          </>
        }
      >
        {returnTarget && (
          <div className="space-y-4">
            <div className="rounded-base border border-line bg-canvas p-3 text-xs space-y-1">
              <p>
                Batas Kembali:{' '}
                <strong>{formatTanggalWaktuWIB(returnTarget.batas_kembali)}</strong>
              </p>
              <p className="text-muted">
                Toleransi: {aturan.toleransi_keluar_menit} menit
              </p>
            </div>

            <DateTimeInput
              label="Waktu Kembali Aktual"
              dateValue={returnDate}
              timeValue={returnTime}
              onChange={(d, t) => {
                setReturnDate(d);
                setReturnTime(t);
              }}
            />

            {previewReturnCalc && (
              <div
                className={`rounded-card border p-4 text-xs space-y-1 ${
                  previewReturnCalc.isLate
                    ? 'border-critical/30 bg-critical-bg text-critical-text'
                    : 'border-primary/25 bg-success-bg text-success-text'
                }`}
              >
                <p className="flex items-center gap-1.5 font-extrabold">
                  <Clock className="h-4 w-4" />
                  {previewReturnCalc.isLate
                    ? `TERLAMBAT ${previewReturnCalc.durasiTerlambatMenit} MENIT`
                    : 'KEMBALI TEPAT WAKTU'}
                </p>
                {previewReturnCalc.isLate ? (
                  <p>
                    Denda keterlambatan yang akan diterbitkan:{' '}
                    <strong className="text-sm">
                      {formatRupiah(previewReturnCalc.nominalDenda)}
                    </strong>
                  </p>
                ) : (
                  <p>Tidak ada tagihan denda keterlambatan.</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal QR Pos Keamanan (Keluar / Kembali Otomatis) */}
      <QrScannerModal
        open={posQrOpen}
        onClose={() => setPosQrOpen(false)}
        title="Scan QR Pos Keamanan (Keluar / Kembali)"
        validator={(nis) => {
          const found = santriAll.find((s) => s.nis === nis);
          if (!found) return { ok: false, message: `NIS ${nis} tidak ditemukan.` };
          if (found.unit_gender !== effectiveUnit) {
            return { ok: false, message: 'Santri ini bukan bagian unit Anda.' };
          }
          return { ok: true };
        }}
        onScan={(nis) => {
          const s = santriAll.find((x) => x.nis === nis);
          if (!s) return;
          const activePermit = sedangIzinList.find((i) => i.santri_id === s.id);
          if (activePermit) {
            openReturnModal(activePermit);
          } else {
            setPickedSantri(s);
            setTab('input');
            showToast({
              type: 'info',
              title: `${s.nama} siap dicatat izin`,
              description: 'Silakan isi keperluan dan batas kembali.',
            });
          }
        }}
      />

      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pengajuan Izin"
        label="Alasan Penolakan"
        confirmLabel="Tolak Izin"
        onConfirm={async (alasan) => {
          if (!rejectTarget) return;
          await keamananService.rejectIzin(rejectTarget.id, alasan, adminSession);
          showToast({ type: 'info', title: 'Pengajuan Izin Ditolak' });
          setRejectTarget(null);
          await loadData();
        }}
      />

      <WaComposeModal
        open={Boolean(waModalData)}
        onClose={() => setWaModalData(null)}
        title="Kirim Notifikasi Perizinan ke Wali"
        initialWa={waModalData?.wa ?? ''}
        initialMessage={waModalData?.msg ?? ''}
      />
    </div>
  );
};
