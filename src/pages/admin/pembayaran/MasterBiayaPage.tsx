import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  Layers,
  Package,
  Plus,
  Power,
  Sparkles,
  Tags,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  ConfirmModal,
  CurrencyInput,
  DataTable,
  EmptyState,
  GenderBadge,
  Input,
  Modal,
  MoneyText,
  SantriQuickFind,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  UnitSwitcher,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  pembayaranService,
  resolveEffectiveTarif,
} from '@/services/pembayaran.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  AutoGenerateBiaya,
  KategoriBiaya,
  Kelas,
  MasterBiaya,
  PaketBiaya,
  PolaBiaya,
  Santri,
  SarprasRuangan,
  TagihanSantri,
  TargetTipeTarifKhusus,
  TarifKhususBiaya,
} from '@/types';
import { formatRupiah, toUpperName } from '@/utils/formatters';

type MasterBiayaTab = 'jenis' | 'tarif' | 'paket';

const KATEGORI_OPTIONS: Array<{ value: KategoriBiaya; label: string }> = [
  { value: 'SPP', label: 'SPP / Syahriah' },
  { value: 'SEMESTER', label: 'Semesteran / Ujian' },
  { value: 'TAHUNAN', label: 'Tahunan / Daftar Ulang' },
  { value: 'CUSTOM', label: 'Custom / Insidental' },
];

const POLA_OPTIONS: Array<{ value: PolaBiaya; label: string }> = [
  { value: 'BULANAN', label: 'Bulanan' },
  { value: 'PER_SEMESTER', label: 'Per Semester' },
  { value: 'TAHUNAN', label: 'Tahunan' },
  { value: 'INSIDENTAL', label: 'Insidental (Sekali / Sewaktu)' },
];

const AUTO_OPTIONS: Array<{ value: AutoGenerateBiaya; label: string }> = [
  { value: 'TIDAK', label: 'Manual (Tidak Otomatis)' },
  { value: 'TIAP_BULAN', label: 'Otomatis Tiap Bulan' },
  { value: 'AKHIR_SEMESTER', label: 'Otomatis Akhir Semester' },
];

export const MasterBiayaPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;

  const [tab, setTab] = useState<MasterBiayaTab>('jenis');
  const [loading, setLoading] = useState(true);
  const [biayaList, setBiayaList] = useState<MasterBiaya[]>([]);
  const [tarifList, setTarifList] = useState<TarifKhususBiaya[]>([]);
  const [paketList, setPaketList] = useState<PaketBiaya[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [asramaList, setAsramaList] = useState<SarprasRuangan[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);

  const [searchJenis, setSearchJenis] = useState('');

  // Modal Form Jenis Biaya
  const [biayaModalOpen, setBiayaModalOpen] = useState(false);
  const [editingBiayaId, setEditingBiayaId] = useState<string | null>(null);
  const [kode, setKode] = useState('');
  const [namaBiaya, setNamaBiaya] = useState('');
  const [kategori, setKategori] = useState<KategoriBiaya>('SPP');
  const [pola, setPola] = useState<PolaBiaya>('BULANAN');
  const [tarifSama, setTarifSama] = useState(true);
  const [tarifPutra, setTarifPutra] = useState(350000);
  const [tarifPutri, setTarifPutri] = useState(350000);
  const [bolehCicil, setBolehCicil] = useState(false);
  const [autoGenerate, setAutoGenerate] = useState<AutoGenerateBiaya>('TIDAK');
  const [tglTempo, setTglTempo] = useState('10');
  const [biayaAktif, setBiayaAktif] = useState(true);
  const [saving, setSaving] = useState(false);

  // Confirm delete jenis biaya
  const [deleteBiayaTarget, setDeleteBiayaTarget] = useState<MasterBiaya | null>(
    null
  );

  // Modal Tarif Khusus
  const [tarifModalOpen, setTarifModalOpen] = useState(false);
  const [editingTarifId, setEditingTarifId] = useState<string | null>(null);
  const [tkBiayaId, setTkBiayaId] = useState('');
  const [tkTargetTipe, setTkTargetTipe] =
    useState<TargetTipeTarifKhusus>('KELAS');
  const [tkTargetId, setTkTargetId] = useState('');
  const [tkNominal, setTkNominal] = useState(250000);
  const [tkAktif, setTkAktif] = useState(true);
  const [deleteTarifTarget, setDeleteTarifTarget] =
    useState<TarifKhususBiaya | null>(null);

  // Pratinjau tarif santri
  const [previewSantri, setPreviewSantri] = useState<Santri | null>(null);
  const [previewBiayaId, setPreviewBiayaId] = useState('');

  // Modal Paket Biaya
  const [paketModalOpen, setPaketModalOpen] = useState(false);
  const [editingPaketId, setEditingPaketId] = useState<string | null>(null);
  const [namaPaket, setNamaPaket] = useState('');
  const [paketBiayaIds, setPaketBiayaIds] = useState<string[]>([]);
  const [paketAktif, setPaketAktif] = useState(true);
  const [deletePaketTarget, setDeletePaketTarget] =
    useState<PaketBiaya | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [b, tk, pk, tg, kl, sr, sn] = await Promise.all([
        repo.list('master_biaya'),
        repo.list('tarif_khusus_biaya'),
        repo.list('paket_biaya'),
        repo.list('tagihan_santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('sarpras_ruangan'),
        repo.list('santri'),
      ]);
      setBiayaList(b);
      setTarifList(tk);
      setPaketList(pk);
      setTagihanAll(tg);
      setKelasList(kl);
      setAsramaList(sr.filter((r) => r.jenis === 'ASRAMA'));
      setSantriList(sn);
      if (!previewBiayaId && b[0]) {
        setPreviewBiayaId(b[0].id);
      }
      if (!tkBiayaId && b[0]) {
        setTkBiayaId(b[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [previewBiayaId, tkBiayaId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const biayaMap = useMemo(
    () => new Map(biayaList.map((b) => [b.id, b])),
    [biayaList]
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k])),
    [kelasList]
  );
  const santriMap = useMemo(
    () => new Map(santriList.map((s) => [s.id, s])),
    [santriList]
  );
  const tagihanCountByBiaya = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tagihanAll) {
      map.set(t.biaya_id, (map.get(t.biaya_id) ?? 0) + 1);
    }
    return map;
  }, [tagihanAll]);

  const filteredBiaya = useMemo(() => {
    const q = searchJenis.trim().toLowerCase();
    if (!q) return biayaList;
    return biayaList.filter(
      (b) =>
        b.kode.toLowerCase().includes(q) ||
        b.nama_biaya.toLowerCase().includes(q) ||
        b.kategori.toLowerCase().includes(q)
    );
  }, [biayaList, searchJenis]);

  const scopedSantri = useMemo(
    () => santriList.filter((s) => s.unit_gender === effectiveUnit),
    [santriList, effectiveUnit]
  );

  // Handlers Jenis Biaya
  const openCreateBiaya = () => {
    setEditingBiayaId(null);
    setKode('');
    setNamaBiaya('');
    setKategori('SPP');
    setPola('BULANAN');
    setTarifSama(true);
    setTarifPutra(350000);
    setTarifPutri(350000);
    setBolehCicil(false);
    setAutoGenerate('TIDAK');
    setTglTempo('10');
    setBiayaAktif(true);
    setBiayaModalOpen(true);
  };

  const openEditBiaya = (b: MasterBiaya) => {
    setEditingBiayaId(b.id);
    setKode(b.kode);
    setNamaBiaya(b.nama_biaya);
    setKategori(b.kategori);
    setPola(b.pola);
    setTarifSama(b.tarif_putra === b.tarif_putri);
    setTarifPutra(b.tarif_putra);
    setTarifPutri(b.tarif_putri);
    setBolehCicil(b.boleh_cicil);
    setAutoGenerate(b.auto_generate);
    setTglTempo(String(b.tgl_jatuh_tempo_default));
    setBiayaAktif(b.aktif);
    setBiayaModalOpen(true);
  };

  const handleSaveBiaya = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await pembayaranService.saveMasterBiaya(
        {
          id: editingBiayaId ?? undefined,
          kode,
          nama_biaya: namaBiaya,
          kategori,
          pola,
          tarif_putra: tarifPutra,
          tarif_putri: tarifSama ? tarifPutra : tarifPutri,
          boleh_cicil: bolehCicil,
          auto_generate: autoGenerate,
          tgl_jatuh_tempo_default: Number(tglTempo) || 10,
          aktif: biayaAktif,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingBiayaId
          ? 'Jenis biaya diperbarui'
          : 'Jenis biaya ditambahkan',
      });
      setBiayaModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan jenis biaya',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBiayaAktif = async (b: MasterBiaya) => {
    await pembayaranService.saveMasterBiaya(
      { ...b, aktif: !b.aktif },
      adminSession
    );
    showToast({
      type: 'info',
      title: !b.aktif
        ? `${b.nama_biaya} diaktifkan`
        : `${b.nama_biaya} dinonaktifkan`,
    });
    await loadData();
  };

  const handleConfirmDeleteBiaya = async () => {
    if (!deleteBiayaTarget) return;
    const res = await pembayaranService.deleteMasterBiaya(
      deleteBiayaTarget.id,
      adminSession
    );
    if (!res.deleted) {
      showToast({
        type: 'warning',
        title: 'Tidak dapat dihapus',
        description: res.error,
      });
    } else {
      showToast({ type: 'success', title: 'Jenis biaya dihapus' });
      await loadData();
    }
    setDeleteBiayaTarget(null);
  };

  // Handlers Tarif Khusus
  const openCreateTarif = () => {
    setEditingTarifId(null);
    setTkBiayaId(biayaList[0]?.id ?? '');
    setTkTargetTipe('KELAS');
    setTkTargetId(kelasList[0]?.id ?? '');
    setTkNominal(250000);
    setTkAktif(true);
    setTarifModalOpen(true);
  };

  const openEditTarif = (tk: TarifKhususBiaya) => {
    setEditingTarifId(tk.id);
    setTkBiayaId(tk.biaya_id);
    setTkTargetTipe(tk.target_tipe);
    setTkTargetId(tk.target_id);
    setTkNominal(tk.nominal);
    setTkAktif(tk.aktif);
    setTarifModalOpen(true);
  };

  const handleSaveTarif = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await pembayaranService.saveTarifKhusus(
        {
          id: editingTarifId ?? undefined,
          biaya_id: tkBiayaId,
          target_tipe: tkTargetTipe,
          target_id: tkTargetId,
          nominal: tkNominal,
          aktif: tkAktif,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingTarifId
          ? 'Tarif khusus diperbarui'
          : 'Tarif khusus ditambahkan',
      });
      setTarifModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan tarif khusus',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const resolveTarifTargetLabel = (tk: TarifKhususBiaya): string => {
    if (tk.target_tipe === 'SANTRI') {
      const s = santriMap.get(tk.target_id);
      return s ? `${toUpperName(s.nama)} (${s.nis})` : tk.target_id;
    }
    if (tk.target_tipe === 'KELAS') {
      return kelasMap.get(tk.target_id)?.nama_kelas ?? tk.target_id;
    }
    const asrama = asramaList.find((r) => r.id === tk.target_id);
    return asrama ? `Asrama ${asrama.nama_ruang}` : tk.target_id;
  };

  const previewResult = useMemo(() => {
    if (!previewSantri || !previewBiayaId) return null;
    const biaya = biayaMap.get(previewBiayaId);
    if (!biaya) return null;
    return {
      biaya,
      resolved: resolveEffectiveTarif(previewSantri, biaya, tarifList),
      standar:
        previewSantri.unit_gender === 'PUTRA'
          ? biaya.tarif_putra
          : biaya.tarif_putri,
    };
  }, [previewSantri, previewBiayaId, biayaMap, tarifList]);

  // Handlers Paket Biaya
  const openCreatePaket = () => {
    setEditingPaketId(null);
    setNamaPaket('');
    setPaketBiayaIds([]);
    setPaketAktif(true);
    setPaketModalOpen(true);
  };

  const openEditPaket = (p: PaketBiaya) => {
    setEditingPaketId(p.id);
    setNamaPaket(p.nama_paket);
    setPaketBiayaIds(p.biaya_ids);
    setPaketAktif(p.aktif);
    setPaketModalOpen(true);
  };

  const handleSavePaket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await pembayaranService.savePaketBiaya(
        {
          id: editingPaketId ?? undefined,
          nama_paket: namaPaket,
          biaya_ids: paketBiayaIds,
          aktif: paketAktif,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingPaketId
          ? 'Paket biaya diperbarui'
          : 'Paket biaya ditambahkan',
      });
      setPaketModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan paket biaya',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePaketBiayaId = (id: string) => {
    setPaketBiayaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Master Biaya, Tarif Khusus & Paket Biaya"
        description="Konfigurasi komponen biaya pendidikan Putra/Putri, aturan cicilan, jadwal otomatis, dan paket tagihan."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(adminSession?.role === 'SUPER_ADMIN' ||
              adminSession?.role === 'PEMBAYARAN_UMUM') && (
              <UnitSwitcher
                value={effectiveUnit}
                onChange={(u) => {
                  setActiveUnitGender(u);
                  setPreviewSantri(null);
                }}
              />
            )}
            {tab === 'jenis' && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateBiaya}
              >
                Tambah Jenis Biaya
              </Button>
            )}
            {tab === 'tarif' && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreateTarif}
              >
                Tambah Tarif Khusus
              </Button>
            )}
            {tab === 'paket' && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={openCreatePaket}
              >
                Buat Paket Biaya
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as MasterBiayaTab)}
        items={[
          {
            id: 'jenis',
            label: 'Jenis Biaya',
            badge: biayaList.length,
            icon: <Tags className="h-4 w-4" />,
          },
          {
            id: 'tarif',
            label: 'Tarif Khusus',
            badge: tarifList.length,
            icon: <Layers className="h-4 w-4" />,
          },
          {
            id: 'paket',
            label: 'Paket Biaya',
            badge: paketList.length,
            icon: <Package className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: JENIS BIAYA */}
      {tab === 'jenis' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={searchJenis}
              onChange={setSearchJenis}
              placeholder="Cari kode atau nama biaya..."
              className="w-full sm:w-72"
            />
            <p className="text-xs text-muted">
              Biaya yang sudah memiliki tagihan tidak dapat dihapus — gunakan{' '}
              <span className="font-semibold text-ink">Nonaktifkan</span>.
            </p>
          </div>

          <DataTable
            loading={loading}
            data={filteredBiaya}
            columns={[
              {
                key: 'kode',
                header: 'Kode & Nama Biaya',
                sortable: true,
                sortValue: (b) => b.kode,
                render: (b) => (
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-hover px-2 py-0.5 font-mono text-xs font-extrabold text-primary">
                        {b.kode}
                      </span>
                      <span className="font-bold text-ink">{b.nama_biaya}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Dipakai pada {tagihanCountByBiaya.get(b.id) ?? 0} tagihan
                    </p>
                  </div>
                ),
              },
              {
                key: 'kategori',
                header: 'Kategori & Pola',
                render: (b) => (
                  <div className="space-y-1">
                    <StatusBadge status="" variant="info" label={b.kategori} />
                    <p className="text-xs text-muted">{b.pola.replace('_', ' ')}</p>
                  </div>
                ),
              },
              {
                key: 'tarif',
                header: 'Tarif Standar / Gender',
                render: (b) => (
                  <div className="space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-sky-700">Putra:</span>
                      <MoneyText amount={b.tarif_putra} />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-pink-700">Putri:</span>
                      <MoneyText amount={b.tarif_putri} />
                    </div>
                    <p className="text-[11px] text-muted">
                      Jatuh tempo default: tgl {b.tgl_jatuh_tempo_default}
                    </p>
                  </div>
                ),
              },
              {
                key: 'aturan',
                header: 'Aturan Cicil & Auto',
                render: (b) => (
                  <div className="space-y-1">
                    <StatusBadge
                      status=""
                      variant={b.boleh_cicil ? 'lime' : 'neutral'}
                      label={b.boleh_cicil ? 'Boleh Cicil' : 'Tanpa Cicilan'}
                    />
                    <p className="text-[11px] text-muted">
                      Auto: {b.auto_generate.replace('_', ' ')}
                    </p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (b) => (
                  <StatusBadge status={b.aktif ? 'AKTIF' : 'NON_AKTIF'} />
                ),
              },
            ]}
            rowActions={(b) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  title="Edit"
                  onClick={() => openEditBiaya(b)}
                >
                  <Edit3 className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title={b.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  onClick={() => void handleToggleBiayaAktif(b)}
                >
                  <Power
                    className={`h-4 w-4 ${
                      b.aktif ? 'text-warning' : 'text-success'
                    }`}
                  />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title="Hapus"
                  onClick={() => setDeleteBiayaTarget(b)}
                >
                  <Trash2 className="h-4 w-4 text-critical" />
                </Button>
              </div>
            )}
          />
        </Card>
      )}

      {/* TAB 2: TARIF KHUSUS */}
      {tab === 'tarif' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Pratinjau tarif yang berlaku */}
            <Card className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-2">
                <Eye className="h-5 w-5 text-primary" />
                <div>
                  <h4 className="text-sm font-extrabold text-tertiary">
                    Pratinjau Tarif Berlaku per Santri
                  </h4>
                  <p className="text-xs text-muted">
                    Prioritas: Tarif Santri &gt; Tarif Kelas &gt; Kelompok &gt; Standar Gender
                  </p>
                </div>
              </div>

              <SantriQuickFind
                selectedSantri={previewSantri}
                onSelect={(s) => setPreviewSantri(s)}
                onClear={() => setPreviewSantri(null)}
                placeholder={`Cari santri Unit ${effectiveUnit} (Nama / NIS)...`}
              />

              <Select
                label="Pilih Komponen Biaya"
                value={previewBiayaId}
                onChange={(e) => setPreviewBiayaId(e.target.value)}
                options={biayaList.map((b) => ({
                  value: b.id,
                  label: `${b.kode} — ${b.nama_biaya}`,
                }))}
              />

              {previewSantri && previewResult ? (
                <div className="rounded-card border border-primary/25 bg-hover/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-ink text-sm">
                      {toUpperName(previewSantri.nama)}
                    </span>
                    <GenderBadge kategori={previewSantri.unit_gender} />
                  </div>
                  <p className="text-xs text-muted">
                    NIS {previewSantri.nis} •{' '}
                    {kelasMap.get(previewSantri.kelas_id ?? '')?.nama_kelas ?? '-'} • Jenjang{' '}
                    {previewSantri.jenjang_formal}
                  </p>
                  <div className="pt-2 border-t border-line flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-muted">
                      Tarif Efektif Dipakai:
                    </span>
                    <span className="text-xl font-extrabold text-primary">
                      {formatRupiah(previewResult.resolved.nominal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <StatusBadge
                      status=""
                      variant="lime"
                      label={`Sumber: ${previewResult.resolved.sumber.replace('_', ' ')}`}
                    />
                    <span className="text-muted">
                      Tarif standar: {formatRupiah(previewResult.standar)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted italic">
                  Pilih santri di atas untuk menguji prioritas tarif khusus yang diterapkan saat penerbitan tagihan.
                </p>
              )}
            </Card>

            {/* Tabel Tarif Khusus */}
            <Card className="lg:col-span-7 space-y-3">
              <SectionHeader
                title="Daftar Pengecualian Tarif Khusus"
                description="Berlaku menimpa tarif standar gender pada penerbitan tagihan baru."
              />
              <DataTable
                loading={loading}
                data={tarifList}
                emptyTitle="Belum ada tarif khusus"
                emptyDescription="Semua santri saat ini menggunakan tarif standar Putra/Putri."
                columns={[
                  {
                    key: 'biaya',
                    header: 'Komponen Biaya',
                    render: (tk) => {
                      const b = biayaMap.get(tk.biaya_id);
                      return (
                        <div>
                          <span className="font-bold text-ink">
                            {b?.nama_biaya ?? tk.biaya_id}
                          </span>
                          <p className="text-xs text-muted">
                            Standar: Pa {formatRupiah(b?.tarif_putra ?? 0)} / Pi{' '}
                            {formatRupiah(b?.tarif_putri ?? 0)}
                          </p>
                        </div>
                      );
                    },
                  },
                  {
                    key: 'target',
                    header: 'Target Sasaran',
                    render: (tk) => (
                      <div>
                        <StatusBadge
                          status=""
                          variant={
                            tk.target_tipe === 'SANTRI'
                              ? 'lime'
                              : tk.target_tipe === 'KELAS'
                                ? 'info'
                                : 'neutral'
                          }
                          label={tk.target_tipe}
                        />
                        <p className="mt-1 text-xs font-semibold text-ink">
                          {resolveTarifTargetLabel(tk)}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'nominal',
                    header: 'Tarif Khusus',
                    align: 'right',
                    render: (tk) => <MoneyText amount={tk.nominal} tone="primary" />,
                  },
                  {
                    key: 'aktif',
                    header: 'Status',
                    render: (tk) => (
                      <StatusBadge status={tk.aktif ? 'AKTIF' : 'NON_AKTIF'} />
                    ),
                  },
                ]}
                rowActions={(tk) => (
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditTarif(tk)}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarifTarget(tk)}
                    >
                      <Trash2 className="h-4 w-4 text-critical" />
                    </Button>
                  </div>
                )}
              />
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: PAKET BIAYA */}
      {tab === 'paket' && (
        <div className="space-y-4">
          {paketList.length === 0 ? (
            <EmptyState
              title="Belum ada Paket Biaya"
              description="Kelompokkan beberapa pos biaya agar penerbitan tagihan santri baru atau semesteran cukup sekali klik."
              action={
                <Button variant="primary" size="sm" onClick={openCreatePaket}>
                  Buat Paket Biaya Pertama
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paketList.map((pkt) => {
                const items = pkt.biaya_ids
                  .map((id) => biayaMap.get(id))
                  .filter((b): b is MasterBiaya => Boolean(b));
                const totalPutra = items.reduce((s, b) => s + b.tarif_putra, 0);
                const totalPutri = items.reduce((s, b) => s + b.tarif_putri, 0);

                return (
                  <Card key={pkt.id} className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-tertiary">
                            {pkt.nama_paket}
                          </h4>
                          <StatusBadge
                            status={pkt.aktif ? 'AKTIF' : 'NON_AKTIF'}
                          />
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {items.length} komponen biaya tergabung
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditPaket(pkt)}
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeletePaketTarget(pkt)}
                        >
                          <Trash2 className="h-4 w-4 text-critical" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {items.map((b) => (
                        <StatusBadge
                          key={b.id}
                          status=""
                          variant="neutral"
                          label={`${b.kode}: ${b.nama_biaya}`}
                        />
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-base bg-canvas p-3 border border-line">
                      <div>
                        <p className="text-[11px] font-bold uppercase text-sky-700">
                          Total Paket Putra
                        </p>
                        <p className="text-base font-extrabold text-ink">
                          {formatRupiah(totalPutra)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase text-pink-700">
                          Total Paket Putri
                        </p>
                        <p className="text-base font-extrabold text-ink">
                          {formatRupiah(totalPutri)}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL JENIS BIAYA */}
      <Modal
        open={biayaModalOpen}
        onClose={() => setBiayaModalOpen(false)}
        title={editingBiayaId ? 'Edit Jenis Biaya' : 'Tambah Jenis Biaya Baru'}
        subtitle="Tentukan pola penagihan, tarif Putra/Putri, cicilan, dan otomatisasi."
        size="lg"
      >
        <form onSubmit={handleSaveBiaya} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Kode Biaya"
              value={kode}
              onChange={(e) => setKode(e.target.value.toUpperCase())}
              placeholder="Mis. SPP"
              required
            />
            <div className="sm:col-span-2">
              <Input
                label="Nama Biaya"
                value={namaBiaya}
                onChange={(e) => setNamaBiaya(e.target.value)}
                placeholder="Mis. SPP Bulanan Pesantren"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Kategori"
              value={kategori}
              onChange={(e) => setKategori(e.target.value as KategoriBiaya)}
              options={KATEGORI_OPTIONS}
            />
            <Select
              label="Pola Penagihan"
              value={pola}
              onChange={(e) => setPola(e.target.value as PolaBiaya)}
              options={POLA_OPTIONS}
            />
          </div>

          <Checkbox
            label="Tarif standar Putra & Putri sama"
            checked={tarifSama}
            onChange={(e) => setTarifSama(e.target.checked)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CurrencyInput
              label={tarifSama ? 'Tarif Standar (Putra & Putri)' : 'Tarif Putra'}
              value={tarifPutra}
              onChange={(val) => {
                setTarifPutra(val);
                if (tarifSama) setTarifPutri(val);
              }}
            />
            {!tarifSama && (
              <CurrencyInput
                label="Tarif Putri"
                value={tarifPutri}
                onChange={setTarifPutri}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Auto-Generate"
              value={autoGenerate}
              onChange={(e) =>
                setAutoGenerate(e.target.value as AutoGenerateBiaya)
              }
              options={AUTO_OPTIONS}
            />
            <Input
              label="Tanggal Jatuh Tempo (1-31)"
              type="number"
              min={1}
              max={31}
              value={tglTempo}
              onChange={(e) => setTglTempo(e.target.value)}
            />
            <div className="flex flex-col justify-end gap-2 pb-1">
              <Checkbox
                label="Izinkan Cicilan (Sebagian)"
                checked={bolehCicil}
                onChange={(e) => setBolehCicil(e.target.checked)}
              />
              <Checkbox
                label="Biaya Aktif"
                checked={biayaAktif}
                onChange={(e) => setBiayaAktif(e.target.checked)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setBiayaModalOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Jenis Biaya
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL TARIF KHUSUS */}
      <Modal
        open={tarifModalOpen}
        onClose={() => setTarifModalOpen(false)}
        title={editingTarifId ? 'Edit Tarif Khusus' : 'Tambah Tarif Khusus'}
        subtitle="Pengecualian tarif untuk santri, kelas, atau kelompok tertentu."
      >
        <form onSubmit={handleSaveTarif} className="space-y-4">
          <Select
            label="Komponen Biaya"
            value={tkBiayaId}
            onChange={(e) => setTkBiayaId(e.target.value)}
            options={biayaList.map((b) => ({
              value: b.id,
              label: `${b.kode} — ${b.nama_biaya}`,
            }))}
          />

          <Select
            label="Tipe Sasaran"
            value={tkTargetTipe}
            onChange={(e) => {
              const t = e.target.value as TargetTipeTarifKhusus;
              setTkTargetTipe(t);
              if (t === 'KELAS') setTkTargetId(kelasList[0]?.id ?? '');
              else if (t === 'KELOMPOK') setTkTargetId('SMP');
              else setTkTargetId(scopedSantri[0]?.id ?? '');
            }}
            options={[
              { value: 'SANTRI', label: 'Santri Spesifik (Prioritas Tertinggi)' },
              { value: 'KELAS', label: 'Kelas Tertentu' },
              { value: 'KELOMPOK', label: 'Kelompok / Jenjang Formal / Status' },
            ]}
          />

          {tkTargetTipe === 'KELAS' && (
            <Select
              label="Pilih Kelas"
              value={tkTargetId}
              onChange={(e) => setTkTargetId(e.target.value)}
              options={kelasList.map((k) => ({
                value: k.id,
                label: k.nama_kelas,
              }))}
            />
          )}

          {tkTargetTipe === 'KELOMPOK' && (
            <Select
              label="Pilih Kelompok / Jenjang"
              value={tkTargetId}
              onChange={(e) => setTkTargetId(e.target.value)}
              options={[
                { value: 'SMP', label: 'Jenjang Formal: SMP' },
                { value: 'SMK', label: 'Jenjang Formal: SMK' },
                { value: 'NON_FORMAL', label: 'Non-Formal / Salafiyah' },
                { value: 'BARU', label: 'Status Santri BARU' },
                ...asramaList.map((a) => ({
                  value: a.id,
                  label: `Asrama: ${a.nama_ruang}`,
                })),
              ]}
            />
          )}

          {tkTargetTipe === 'SANTRI' && (
            <Select
              label={`Pilih Santri (Unit ${effectiveUnit})`}
              value={tkTargetId}
              onChange={(e) => setTkTargetId(e.target.value)}
              options={scopedSantri.map((s) => ({
                value: s.id,
                label: `${s.nis} — ${toUpperName(s.nama)}`,
              }))}
            />
          )}

          <CurrencyInput
            label="Nominal Tarif Khusus"
            value={tkNominal}
            onChange={setTkNominal}
          />

          <Checkbox
            label="Tarif khusus aktif"
            checked={tkAktif}
            onChange={(e) => setTkAktif(e.target.checked)}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setTarifModalOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Tarif Khusus
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL PAKET BIAYA */}
      <Modal
        open={paketModalOpen}
        onClose={() => setPaketModalOpen(false)}
        title={editingPaketId ? 'Edit Paket Biaya' : 'Buat Paket Biaya Baru'}
        subtitle="Gabungkan beberapa pos biaya untuk diterbitkan bersamaan secara massal."
      >
        <form onSubmit={handleSavePaket} className="space-y-4">
          <Input
            label="Nama Paket"
            value={namaPaket}
            onChange={(e) => setNamaPaket(e.target.value)}
            placeholder="Mis. Paket Masuk Santri Baru 2026/2027"
            required
          />

          <div className="space-y-2">
            <label className="block text-sm font-semibold text-ink">
              Pilih Komponen Biaya dalam Paket
            </label>
            <div className="max-h-60 overflow-y-auto rounded-base border border-line divide-y divide-line">
              {biayaList.map((b) => {
                const checked = paketBiayaIds.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer hover:bg-hover/60"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePaketBiayaId(b.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {b.kode} — {b.nama_biaya}
                        </p>
                        <p className="text-xs text-muted">
                          Pa {formatRupiah(b.tarif_putra)} • Pi{' '}
                          {formatRupiah(b.tarif_putri)}
                        </p>
                      </div>
                    </div>
                    {checked && (
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="rounded-base bg-hover/50 p-3 text-xs flex items-center justify-between">
            <span className="font-semibold text-tertiary flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" /> Estimasi Total Paket:
            </span>
            <span className="font-bold text-ink">
              Pa{' '}
              {formatRupiah(
                paketBiayaIds.reduce(
                  (s, id) => s + (biayaMap.get(id)?.tarif_putra ?? 0),
                  0
                )
              )}{' '}
              • Pi{' '}
              {formatRupiah(
                paketBiayaIds.reduce(
                  (s, id) => s + (biayaMap.get(id)?.tarif_putri ?? 0),
                  0
                )
              )}
            </span>
          </div>

          <Checkbox
            label="Paket aktif"
            checked={paketAktif}
            onChange={(e) => setPaketAktif(e.target.checked)}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setPaketModalOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Paket Biaya
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteBiayaTarget)}
        onClose={() => setDeleteBiayaTarget(null)}
        onConfirm={() => void handleConfirmDeleteBiaya()}
        title={`Hapus Jenis Biaya ${deleteBiayaTarget?.kode ?? ''}?`}
        description="Jenis biaya yang belum dipakai tagihan akan dihapus permanen. Biaya yang sudah memiliki tagihan hanya boleh dinonaktifkan."
        confirmLabel="Hapus Jenis Biaya"
      />

      <ConfirmModal
        open={Boolean(deleteTarifTarget)}
        onClose={() => setDeleteTarifTarget(null)}
        onConfirm={async () => {
          if (!deleteTarifTarget) return;
          await pembayaranService.deleteTarifKhusus(
            deleteTarifTarget.id,
            adminSession
          );
          showToast({ type: 'success', title: 'Tarif khusus dihapus' });
          setDeleteTarifTarget(null);
          await loadData();
        }}
        title="Hapus Tarif Khusus?"
        description="Penerbitan tagihan berikutnya akan kembali mengikuti tarif standar."
        confirmLabel="Hapus"
      />

      <ConfirmModal
        open={Boolean(deletePaketTarget)}
        onClose={() => setDeletePaketTarget(null)}
        onConfirm={async () => {
          if (!deletePaketTarget) return;
          await pembayaranService.deletePaketBiaya(
            deletePaketTarget.id,
            adminSession
          );
          showToast({ type: 'success', title: 'Paket biaya dihapus' });
          setDeletePaketTarget(null);
          await loadData();
        }}
        title={`Hapus Paket "${deletePaketTarget?.nama_paket ?? ''}"?`}
        description="Tagihan yang sudah pernah diterbitkan dari paket ini tidak akan terpengaruh."
        confirmLabel="Hapus Paket"
      />
    </div>
  );
};
