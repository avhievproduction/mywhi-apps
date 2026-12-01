import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, History, Plus, ShieldAlert } from 'lucide-react';
import {
  Button,
  CurrencyInput,
  DataTable,
  DateInput,
  FilterBar,
  GenderBadge,
  Input,
  Modal,
  SantriQuickFind,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
  UnitSwitcher,
} from '@/components/shared';
import { filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  DEFAULT_AMBANG_PEMBINAAN,
  keamananService,
} from '@/services/keamanan.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  AmbangPembinaanKeamanan,
  KeamananPelanggaran,
  MasterJenisPelanggaran,
  Santri,
  TingkatPelanggaran,
  UnitGender,
} from '@/types';
import { formatRupiah, formatTanggalID } from '@/utils/formatters';

export const PelanggaranPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [pelanggaranList, setPelanggaranList] = useState<KeamananPelanggaran[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [masterJenis, setMasterJenis] = useState<MasterJenisPelanggaran[]>([]);
  const [ambang, setAmbang] = useState<AmbangPembinaanKeamanan>(
    DEFAULT_AMBANG_PEMBINAAN
  );
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterTingkat, setFilterTingkat] = useState('ALL');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [pickedSantri, setPickedSantri] = useState<Santri | null>(null);
  const [tanggal, setTanggal] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [selectedMasterId, setSelectedMasterId] = useState('');
  const [jenisPelanggaran, setJenisPelanggaran] = useState('');
  const [tingkat, setTingkat] = useState<TingkatPelanggaran>('RINGAN');
  const [uraian, setUraian] = useState('');
  const [sanksi, setSanksi] = useState('');
  const [poin, setPoin] = useState(5);
  const [dendaNominal, setDendaNominal] = useState(0);
  const [saving, setSaving] = useState(false);

  // Timeline Modal
  const [timelineSantri, setTimelineSantri] = useState<Santri | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [plg, snt, mjp, amb] = await Promise.all([
      repo.list('keamanan_pelanggaran', {
        orderBy: { field: 'tanggal_kejadian', direction: 'desc' },
      }),
      repo.list('santri'),
      keamananService.getMasterJenisPelanggaran(),
      keamananService.getAmbangPembinaan(),
    ]);
    setPelanggaranList(plg);
    setSantriAll(snt);
    setMasterJenis(mjp);
    setAmbang(amb);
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

  // Akumulasi poin & pelanggaran berat per santri
  const santriPoinStats = useMemo(() => {
    const map = new Map<string, { poin: number; berat: number }>();
    for (const p of scopedPelanggaran) {
      const cur = map.get(p.santri_id) ?? { poin: 0, berat: 0 };
      cur.poin += p.poin;
      if (p.tingkat === 'BERAT') cur.berat += 1;
      map.set(p.santri_id, cur);
    }
    return map;
  }, [scopedPelanggaran]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedPelanggaran.filter((p) => {
      if (filterTingkat !== 'ALL' && p.tingkat !== filterTingkat) return false;
      if (!q) return true;
      const s = santriMap.get(p.santri_id);
      return (
        p.jenis_pelanggaran.toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q)
      );
    });
  }, [scopedPelanggaran, filterTingkat, search, santriMap]);

  const applyMasterPreset = (masterId: string) => {
    setSelectedMasterId(masterId);
    const m = masterJenis.find((x) => x.id === masterId);
    if (!m) return;
    setJenisPelanggaran(m.nama);
    setTingkat(m.tingkat);
    setSanksi(m.sanksi_default);
    setPoin(m.poin_default);
    setDendaNominal(m.denda_default);
  };

  const openAdd = () => {
    setPickedSantri(null);
    setTanggal(new Date().toISOString().slice(0, 10));
    setUraian('');
    if (masterJenis[0]) {
      applyMasterPreset(masterJenis[0].id);
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickedSantri || !jenisPelanggaran.trim()) return;
    setSaving(true);
    try {
      const res = await keamananService.createPelanggaran(
        {
          santri: pickedSantri,
          tanggal_kejadian: tanggal,
          jenis_pelanggaran: jenisPelanggaran,
          tingkat,
          uraian,
          sanksi_takzir: sanksi,
          poin,
          denda_nominal: dendaNominal,
        },
        adminSession
      );
      showToast({
        type: res.denda ? 'warning' : 'success',
        title: 'Pelanggaran Dicatat',
        description: res.denda
          ? `Tagihan denda ${res.denda.no_kwitansi_denda} (${formatRupiah(
              res.denda.nominal_akhir
            )}) ikut diterbitkan.`
          : 'Catatan pelanggaran & takzir berhasil disimpan.',
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const timelineItems = useMemo(() => {
    if (!timelineSantri) return [];
    return scopedPelanggaran.filter((p) => p.santri_id === timelineSantri.id);
  }, [timelineSantri, scopedPelanggaran]);

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Catatan Pelanggaran & Takzir"
        description={`Unit ${effectiveUnit} • ${scopedPelanggaran.length} catatan • Ambang pembinaan: ${ambang.max_poin} poin atau ${ambang.max_pelanggaran_berat} pelanggaran berat.`}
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
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openAdd}
            >
              Catat Pelanggaran
            </Button>
          </div>
        }
      />

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari nama santri, NIS, atau jenis pelanggaran..."
          className="w-full sm:w-72"
        />
        <div className="w-44">
          <Select
            value={filterTingkat}
            onChange={(e) => setFilterTingkat(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Tingkat' },
              { value: 'RINGAN', label: 'RINGAN' },
              { value: 'SEDANG', label: 'SEDANG' },
              { value: 'BERAT', label: 'BERAT' },
            ]}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      <DataTable
        data={filtered}
        loading={loading}
        emptyTitle="Belum ada catatan pelanggaran"
        emptyDescription="Semoga seluruh santri senantiasa terjaga kedisiplinannya."
        columns={[
          {
            key: 'tanggal_kejadian',
            header: 'Tanggal',
            sortable: true,
            render: (p) => (
              <span className="text-xs font-medium">
                {formatTanggalID(p.tanggal_kejadian)}
              </span>
            ),
          },
          {
            key: 'santri',
            header: 'Santri & Akumulasi Poin',
            render: (p) => {
              const s = santriMap.get(p.santri_id);
              const stat = santriPoinStats.get(p.santri_id) ?? {
                poin: 0,
                berat: 0,
              };
              const needsCoaching =
                stat.poin >= ambang.max_poin ||
                stat.berat >= ambang.max_pelanggaran_berat;
              return (
                <div className="space-y-1">
                  <p className="font-bold text-ink">{s?.nama ?? p.santri_id}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GenderBadge kategori={p.unit_gender} />
                    <span className="text-[11px] font-semibold text-muted">
                      Total: {stat.poin} poin
                    </span>
                    {needsCoaching && (
                      <StatusBadge status="RESIDU" label="Perlu Pembinaan" />
                    )}
                  </div>
                </div>
              );
            },
          },
          {
            key: 'jenis_pelanggaran',
            header: 'Pelanggaran & Takzir',
            render: (p) => (
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-ink">{p.jenis_pelanggaran}</p>
                <p className="text-muted">Takzir: {p.sanksi_takzir || '-'}</p>
                {p.uraian && <p className="text-muted italic">{p.uraian}</p>}
              </div>
            ),
          },
          {
            key: 'tingkat',
            header: 'Tingkat / Poin',
            render: (p) => (
              <div className="space-y-1">
                <StatusBadge
                  status={
                    p.tingkat === 'BERAT'
                      ? 'RESIDU'
                      : p.tingkat === 'SEDANG'
                        ? 'TERLAMBAT'
                        : 'DIPROSES'
                  }
                  label={`${p.tingkat} (+${p.poin})`}
                />
                {p.denda_id && (
                  <p className="text-[10px] font-bold text-critical">
                    Ada Tagihan Denda
                  </p>
                )}
              </div>
            ),
          },
        ]}
        rowActions={(p) => {
          const s = santriMap.get(p.santri_id);
          return s ? (
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<History className="h-3.5 w-3.5" />}
              onClick={() => setTimelineSantri(s)}
            >
              Profil Poin
            </Button>
          ) : null;
        }}
      />

      {/* Modal Catat Pelanggaran */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Pelanggaran Santri"
        subtitle="Jika denda uang > Rp 0, tagihan denda otomatis masuk Kas Denda Keamanan & Portal Wali"
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={!pickedSantri || !jenisPelanggaran.trim()}
              onClick={handleSave}
            >
              Simpan Pelanggaran
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <SantriQuickFind
            selectedSantri={pickedSantri}
            onSelect={setPickedSantri}
            onClear={() => setPickedSantri(null)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateInput
              label="Tanggal Kejadian"
              requiredMark
              value={tanggal}
              onChange={setTanggal}
            />
            <Select
              label="Pilih dari Master Jenis Pelanggaran"
              value={selectedMasterId}
              onChange={(e) => applyMasterPreset(e.target.value)}
              options={[
                { value: '', label: '-- Input Manual --' },
                ...masterJenis.map((m) => ({
                  value: m.id,
                  label: `${m.nama} (${m.tingkat})`,
                })),
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Nama / Jenis Pelanggaran"
                requiredMark
                value={jenisPelanggaran}
                onChange={(e) => setJenisPelanggaran(e.target.value)}
              />
            </div>
            <Select
              label="Tingkat"
              value={tingkat}
              onChange={(e) => setTingkat(e.target.value as TingkatPelanggaran)}
              options={[
                { value: 'RINGAN', label: 'RINGAN' },
                { value: 'SEDANG', label: 'SEDANG' },
                { value: 'BERAT', label: 'BERAT' },
              ]}
            />
          </div>

          <Textarea
            label="Uraian Kejadian"
            value={uraian}
            onChange={(e) => setUraian(e.target.value)}
            placeholder="Kronologi singkat pelanggaran..."
          />

          <Input
            label="Sanksi / Takzir"
            value={sanksi}
            onChange={(e) => setSanksi(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Poin Pelanggaran"
              type="number"
              min={0}
              value={String(poin)}
              onChange={(e) => setPoin(Number(e.target.value) || 0)}
            />
            <CurrencyInput
              label="Denda Uang (Rp 0 jika tanpa denda)"
              value={dendaNominal}
              onChange={setDendaNominal}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Timeline Profil Pelanggaran Santri */}
      <Modal
        open={Boolean(timelineSantri)}
        onClose={() => setTimelineSantri(null)}
        title={`Profil Pembinaan — ${timelineSantri?.nama ?? ''}`}
        subtitle={`NIS ${timelineSantri?.nis ?? ''} • Total Akumulasi: ${
          santriPoinStats.get(timelineSantri?.id ?? '')?.poin ?? 0
        } poin`}
        size="md"
        footer={
          <Button size="sm" onClick={() => setTimelineSantri(null)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          {(santriPoinStats.get(timelineSantri?.id ?? '')?.poin ?? 0) >=
            ambang.max_poin && (
            <div className="flex items-center gap-2 rounded-base border border-critical/30 bg-critical-bg p-3 text-xs font-bold text-critical-text">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Santri telah mencapai ambang batas pembinaan ({ambang.max_poin}{' '}
                poin). Disarankan pemanggilan wali / pembinaan khusus.
              </span>
            </div>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {timelineItems.map((item) => (
              <div
                key={item.id}
                className="rounded-base border border-line bg-canvas p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-warning" />
                    {item.jenis_pelanggaran}
                  </span>
                  <span className="font-bold text-primary">+{item.poin} poin</span>
                </div>
                <p className="text-muted">
                  {formatTanggalID(item.tanggal_kejadian)} • Takzir:{' '}
                  {item.sanksi_takzir || '-'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
};
