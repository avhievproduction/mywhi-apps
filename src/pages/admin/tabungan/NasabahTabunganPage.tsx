import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Clock,
  PiggyBank,
  Plus,
  QrCode,
  UserCheck,
  Users,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  FilterBar,
  GenderBadge,
  HeroCard,
  MetricTile,
  Modal,
  MoneyText,
  QrScannerModal,
  ReasonModal,
  SantriQuickFind,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  UnitSwitcher,
} from '@/components/shared';
import { BukuTabunganModal } from '@/components/tabungan/BukuTabunganModal';
import { SetorTarikModal } from '@/components/tabungan/SetorTarikModal';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { tabunganService } from '@/services/tabungan.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  JenisAliranTabungan,
  Kelas,
  Santri,
  TabunganPengajuanSetor,
  TabunganRekening,
} from '@/types';
import {
  formatRupiah,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';

type NasabahTab = 'nasabah' | 'persetujuan';

export const NasabahTabunganPage: React.FC = () => {
  const { adminSession, activeUnitGender, setActiveUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const roleCfg = adminSession ? getRoleConfig(adminSession.role) : null;
  const effectiveUnit =
    roleCfg?.genderScope === 'SEMUA'
      ? activeUnitGender
      : roleCfg?.genderScope ?? activeUnitGender;

  const [tab, setTab] = useState<NasabahTab>('nasabah');
  const [loading, setLoading] = useState(true);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [rekeningAll, setRekeningAll] = useState<TabunganRekening[]>([]);
  const [pengajuanSetorAll, setPengajuanSetorAll] = useState<
    TabunganPengajuanSetor[]
  >([]);

  const [search, setSearch] = useState('');
  const [filterKelas, setFilterKelas] = useState('ALL');
  const [qrOpen, setQrOpen] = useState(false);

  // Buka Buku Langsung
  const [bukaLangsungOpen, setBukaLangsungOpen] = useState(false);
  const [bukaSantri, setBukaSantri] = useState<Santri | null>(null);
  const [bukaSaving, setBukaSaving] = useState(false);

  // Modals Setor/Tarik & Buku Tabungan
  const [txTarget, setTxTarget] = useState<{
    rekening: TabunganRekening;
    santri: Santri;
    jenis: JenisAliranTabungan;
  } | null>(null);

  const [bukuTarget, setBukuTarget] = useState<{
    rekeningId: string;
    santri: Santri;
  } | null>(null);

  // Reason Modals (tolak buka buku & tolak setor)
  const [rejectRekTarget, setRejectRekTarget] =
    useState<TabunganRekening | null>(null);
  const [rejectSetorTarget, setRejectSetorTarget] =
    useState<TabunganPengajuanSetor | null>(null);
  const [zoomBukti, setZoomBukti] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sn, kl, rk, ps] = await Promise.all([
        repo.list('santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('tabungan_rekening'),
        repo.list('tabungan_pengajuan_setor'),
      ]);
      setSantriAll(sn);
      setKelasList(kl);
      setRekeningAll(rk);
      setPengajuanSetorAll(ps);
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

  // Scoped strictly to Putra vs Putri
  const activeRekening = useMemo(
    () =>
      rekeningAll.filter(
        (r) => r.unit_gender === effectiveUnit && r.status === 'AKTIF'
      ),
    [rekeningAll, effectiveUnit]
  );

  const pendingBukaList = useMemo(
    () =>
      rekeningAll
        .filter(
          (r) =>
            r.unit_gender === effectiveUnit &&
            r.status === 'MENUNGGU_PERSETUJUAN'
        )
        .sort((a, b) => b.requested_at.localeCompare(a.requested_at)),
    [rekeningAll, effectiveUnit]
  );

  const pendingSetorList = useMemo(
    () =>
      pengajuanSetorAll
        .filter(
          (p) => p.unit_gender === effectiveUnit && p.status === 'MENUNGGU'
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [pengajuanSetorAll, effectiveUnit]
  );

  const totalMengendap = useMemo(
    () => activeRekening.reduce((s, r) => s + r.saldo_terkini, 0),
    [activeRekening]
  );

  const filteredActive = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRekening
      .filter((r) => {
        const s = santriMap.get(r.santri_id);
        if (filterKelas !== 'ALL' && s?.kelas_id !== filterKelas) return false;
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          (s?.nama ?? '').toLowerCase().includes(q) ||
          (s?.nis ?? '').includes(q)
        );
      })
      .sort((a, b) => {
        const na = santriMap.get(a.santri_id)?.nama ?? '';
        const nb = santriMap.get(b.santri_id)?.nama ?? '';
        return na.localeCompare(nb, 'id');
      });
  }, [activeRekening, santriMap, filterKelas, search]);

  const handleScanQr = (nis: string) => {
    const s = santriAll.find((x) => x.nis === nis);
    if (!s) return;
    const rek = activeRekening.find((r) => r.santri_id === s.id);
    if (!rek) {
      showToast({
        type: 'warning',
        title: `${toUpperName(s.nama)} belum memiliki buku tabungan aktif`,
        description:
          'Gunakan tombol "+ Buka Buku Langsung" atau setujui pengajuan Opt-In terlebih dahulu.',
      });
      setQrOpen(false);
      return;
    }
    setQrOpen(false);
    setBukuTarget({ rekeningId: rek.id, santri: s });
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge={`DIVISI TABUNGAN SANTRI • UNIT ${effectiveUnit}`}
        title="Nasabah, Buku Tabungan & Persetujuan Opt-In"
        subtitle="Pembukuan simpanan santri Putra vs Putri terpisah mutlak dan terpisah dari kas Pembayaran Pendidikan."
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
              variant="accent"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setBukaSantri(null);
                setBukaLangsungOpen(true);
              }}
            >
              + Buka Buku Langsung
            </Button>
          </div>
        }
      />

      {/* Kartu Ringkasan Unit Aktif */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label={`Nasabah Aktif (${effectiveUnit})`}
          value={activeRekening.length}
          icon={<Users className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label={`Total Dana Mengendap (${effectiveUnit})`}
          value={formatRupiah(totalMengendap)}
          icon={<PiggyBank className="h-5 w-5 text-primary" />}
        />
        <MetricTile
          label="Pengajuan Buka Buku"
          value={pendingBukaList.length}
          icon={<UserCheck className="h-5 w-5 text-warning" />}
          onClick={() => setTab('persetujuan')}
        />
        <MetricTile
          label="Verifikasi Setor Wali"
          value={pendingSetorList.length}
          icon={<Clock className="h-5 w-5 text-warning" />}
          onClick={() => setTab('persetujuan')}
        />
      </div>

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as NasabahTab)}
        items={[
          {
            id: 'nasabah',
            label: 'Daftar Rekening Nasabah Aktif',
            badge: activeRekening.length,
            icon: <Wallet className="h-4 w-4" />,
          },
          {
            id: 'persetujuan',
            label: 'Persetujuan Buka Buku & Setor Transfer',
            badge: pendingBukaList.length + pendingSetorList.length,
            icon: <UserCheck className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: REKENING NASABAH AKTIF */}
      {tab === 'nasabah' && (
        <Card className="space-y-4">
          <FilterBar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Cari Nama Santri atau NIS 8 digit..."
              className="w-full sm:w-72"
            />
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<QrCode className="h-4 w-4" />}
              onClick={() => setQrOpen(true)}
            >
              Scan QR E-ID
            </Button>
            <Select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Kelas' },
                ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
              ]}
            />
          </FilterBar>

          <DataTable
            loading={loading}
            data={filteredActive}
            emptyTitle={`Belum ada nasabah tabungan aktif di Unit ${effectiveUnit}`}
            emptyDescription='Setujui pengajuan Opt-In dari Wali Santri atau klik "+ Buka Buku Langsung" bagi santri yang datang ke loket.'
            columns={[
              {
                key: 'santri',
                header: 'Nasabah Santri',
                render: (r) => {
                  const s = santriMap.get(r.santri_id);
                  return s ? (
                    <div>
                      <p className="font-bold text-ink">{toUpperName(s.nama)}</p>
                      <p className="text-xs text-muted">
                        NIS {s.nis} • {kelasMap.get(s.kelas_id ?? '') ?? '-'}
                      </p>
                    </div>
                  ) : (
                    r.santri_id
                  );
                },
              },
              {
                key: 'status',
                header: 'Status Rekening',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'saldo',
                header: 'Saldo Terkini',
                align: 'right',
                sortable: true,
                sortValue: (r) => r.saldo_terkini,
                render: (r) => (
                  <MoneyText
                    amount={r.saldo_terkini}
                    tone="primary"
                    className="font-extrabold"
                  />
                ),
              },
            ]}
            rowActions={(r) => {
              const s = santriMap.get(r.santri_id);
              if (!s) return null;
              return (
                <div className="flex items-center justify-end gap-1.5">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<ArrowDownLeft className="h-3.5 w-3.5" />}
                    onClick={() =>
                      setTxTarget({ rekening: r, santri: s, jenis: 'SETOR' })
                    }
                  >
                    Setor
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    leftIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                    onClick={() =>
                      setTxTarget({ rekening: r, santri: s, jenis: 'TARIK' })
                    }
                  >
                    Tarik
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<BookOpen className="h-3.5 w-3.5" />}
                    onClick={() =>
                      setBukuTarget({ rekeningId: r.id, santri: s })
                    }
                  >
                    Buku
                  </Button>
                </div>
              );
            }}
          />
        </Card>
      )}

      {/* TAB 2: ANTREAN PERSETUJUAN BUKA BUKU & SETOR TRANSFER */}
      {tab === 'persetujuan' && (
        <div className="space-y-5">
          <Card className="space-y-4">
            <SectionHeader
              title={`Antrean Pengajuan Buka Buku Tabungan (Opt-In) — ${effectiveUnit}`}
              description="Wali santri tidak dapat menabung sebelum pengajuan Opt-In disetujui petugas tabungan."
            />
            {pendingBukaList.length === 0 ? (
              <EmptyState
                title="Tidak ada pengajuan buka buku menunggu"
                description="Semua permohonan buka buku tabungan telah diproses."
              />
            ) : (
              <div className="divide-y divide-line rounded-base border border-line">
                {pendingBukaList.map((rek) => {
                  const s = santriMap.get(rek.santri_id);
                  return (
                    <div
                      key={rek.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                    >
                      <div>
                        <p className="font-extrabold text-ink">
                          {toUpperName(s?.nama ?? rek.santri_id)}
                        </p>
                        <p className="text-xs text-muted">
                          NIS {s?.nis ?? '-'} •{' '}
                          {kelasMap.get(s?.kelas_id ?? '') ?? '-'} • Diajukan{' '}
                          {formatTanggalWaktuWIB(rek.requested_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<Check className="h-4 w-4" />}
                          onClick={async () => {
                            await tabunganService.setujuiBukaBuku(
                              rek.id,
                              adminSession
                            );
                            showToast({
                              type: 'success',
                              title: 'Buku tabungan disetujui & diaktifkan',
                            });
                            await loadData();
                          }}
                        >
                          Setujui & Aktifkan Buku Tabungan
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<X className="h-4 w-4" />}
                          onClick={() => setRejectRekTarget(rek)}
                        >
                          Tolak
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <SectionHeader
              title={`Antrean Verifikasi Setoran Transfer Wali — ${effectiveUnit}`}
              description="Cek bukti transfer/QRIS dari HP Wali Santri sebelum mencatat kredit ke buku tabungan."
            />
            {pendingSetorList.length === 0 ? (
              <EmptyState
                title="Tidak ada antrean setor transfer menunggu"
                description="Semua bukti transfer setoran tabungan telah diverifikasi."
              />
            ) : (
              <div className="divide-y divide-line rounded-base border border-line">
                {pendingSetorList.map((ps) => {
                  const s = santriMap.get(ps.santri_id);
                  return (
                    <div
                      key={ps.id}
                      className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4"
                    >
                      <div className="space-y-1">
                        <p className="font-extrabold text-ink">
                          {toUpperName(s?.nama ?? ps.santri_id)} ({s?.nis ?? '-'})
                        </p>
                        <p className="text-sm font-extrabold text-primary">
                          Nominal: {formatRupiah(ps.nominal)}
                        </p>
                        <p className="text-xs text-muted">
                          {formatTanggalWaktuWIB(ps.created_at)} •{' '}
                          {ps.catatan || 'Transfer setor tabungan'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<ZoomIn className="h-4 w-4" />}
                          onClick={() => setZoomBukti(ps.bukti_url)}
                        >
                          Lihat Bukti
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<Check className="h-4 w-4" />}
                          onClick={async () => {
                            await tabunganService.approvePengajuanSetor(
                              ps.id,
                              adminSession
                            );
                            showToast({
                              type: 'success',
                              title: 'Setoran diverifikasi & saldo bertambah',
                            });
                            await loadData();
                          }}
                        >
                          Verifikasi
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<X className="h-4 w-4" />}
                          onClick={() => setRejectSetorTarget(ps)}
                        >
                          Tolak
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MODAL BUKA BUKU LANGSUNG */}
      <Modal
        open={bukaLangsungOpen}
        onClose={() => setBukaLangsungOpen(false)}
        title={`Buka Buku Tabungan Langsung — Unit ${effectiveUnit}`}
        subtitle="Khusus santri yang mendaftar langsung di loket tabungan."
      >
        <div className="space-y-4">
          <SantriQuickFind
            label={`Cari Santri Unit ${effectiveUnit}`}
            selectedSantri={bukaSantri}
            onSelect={setBukaSantri}
            onClear={() => setBukaSantri(null)}
          />

          {bukaSantri && (
            <div className="rounded-base border border-line bg-canvas p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-ink">
                  {toUpperName(bukaSantri.nama)}
                </p>
                <p className="text-xs text-muted">
                  NIS {bukaSantri.nis} •{' '}
                  {kelasMap.get(bukaSantri.kelas_id ?? '') ?? '-'}
                </p>
              </div>
              <GenderBadge kategori={bukaSantri.unit_gender} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button variant="ghost" onClick={() => setBukaLangsungOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={bukaSaving}
              disabled={!bukaSantri}
              onClick={async () => {
                if (!bukaSantri) return;
                setBukaSaving(true);
                try {
                  await tabunganService.bukaBukuLangsung(
                    bukaSantri,
                    adminSession
                  );
                  showToast({
                    type: 'success',
                    title: 'Buku tabungan aktif & siap digunakan',
                  });
                  setBukaLangsungOpen(false);
                  await loadData();
                } catch (err) {
                  showToast({
                    type: 'error',
                    title: 'Gagal membuka buku',
                    description: err instanceof Error ? err.message : undefined,
                  });
                } finally {
                  setBukaSaving(false);
                }
              }}
            >
              Aktifkan Buku Tabungan Sekarang
            </Button>
          </div>
        </div>
      </Modal>

      {/* SCAN QR E-ID */}
      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title={`Pindai QR E-ID Nasabah (${effectiveUnit})`}
        validator={(nis) => {
          const s = santriAll.find((x) => x.nis === nis);
          if (!s) {
            return { ok: false, message: `Santri NIS ${nis} tidak ditemukan.` };
          }
          if (s.unit_gender !== effectiveUnit) {
            return {
              ok: false,
              message: `Santri berasal dari Unit ${s.unit_gender}, tidak cocok dengan Unit ${effectiveUnit}.`,
            };
          }
          return { ok: true };
        }}
        onScan={handleScanQr}
      />

      {/* MODAL SETOR / TARIK */}
      <SetorTarikModal
        open={Boolean(txTarget)}
        onClose={() => setTxTarget(null)}
        rekening={txTarget?.rekening ?? null}
        santri={txTarget?.santri ?? null}
        kelasNama={
          txTarget ? kelasMap.get(txTarget.santri.kelas_id ?? '') ?? '-' : '-'
        }
        initialJenis={txTarget?.jenis}
        onSuccess={loadData}
      />

      {/* MODAL DETAIL BUKU TABUNGAN */}
      <BukuTabunganModal
        open={Boolean(bukuTarget)}
        onClose={() => setBukuTarget(null)}
        rekeningId={bukuTarget?.rekeningId ?? null}
        santri={bukuTarget?.santri ?? null}
        kelasNama={
          bukuTarget
            ? kelasMap.get(bukuTarget.santri.kelas_id ?? '') ?? '-'
            : '-'
        }
        onChanged={loadData}
      />

      {/* TOLAK BUKA BUKU */}
      <ReasonModal
        open={Boolean(rejectRekTarget)}
        onClose={() => setRejectRekTarget(null)}
        title="Tolak Pengajuan Buka Buku Tabungan"
        description="Masukkan alasan penolakan yang akan dikirim ke Wali Santri."
        confirmLabel="Ya, Tolak Pengajuan"
        onConfirm={async (reason) => {
          if (!rejectRekTarget) return;
          await tabunganService.tolakBukaBuku(
            rejectRekTarget.id,
            reason,
            adminSession
          );
          showToast({ type: 'info', title: 'Pengajuan buka buku ditolak' });
          setRejectRekTarget(null);
          await loadData();
        }}
      />

      {/* TOLAK SETOR WALI */}
      <ReasonModal
        open={Boolean(rejectSetorTarget)}
        onClose={() => setRejectSetorTarget(null)}
        title="Tolak Setoran Transfer Wali"
        description="Masukkan alasan penolakan agar wali santri dapat memperbaiki bukti transfer."
        confirmLabel="Tolak Setoran"
        onConfirm={async (reason) => {
          if (!rejectSetorTarget) return;
          await tabunganService.rejectPengajuanSetor(
            rejectSetorTarget.id,
            reason,
            adminSession
          );
          showToast({ type: 'info', title: 'Pengajuan setor ditolak' });
          setRejectSetorTarget(null);
          await loadData();
        }}
      />

      {/* ZOOM BUKTI TRANSFER */}
      <Modal
        open={Boolean(zoomBukti)}
        onClose={() => setZoomBukti(null)}
        title="Pratinjau Bukti Transfer Tabungan"
        size="md"
      >
        {zoomBukti && (
          <img
            src={zoomBukti}
            alt="Bukti transfer tabungan"
            className="w-full max-h-[65vh] object-contain rounded-base border border-line"
          />
        )}
      </Modal>
    </div>
  );
};
