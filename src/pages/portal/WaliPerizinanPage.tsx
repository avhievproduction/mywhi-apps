import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  Clock,
  HeartHandshake,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  Avatar,
  Button,
  Card,
  DateTimeInput,
  EmptyState,
  HeroCard,
  Input,
  Modal,
  RadioCardGroup,
  SectionHeader,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { waliPortalService } from '@/services/wali-portal.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  KategoriIzin,
  KeamananDenda,
  KeamananPelanggaran,
  KeamananPerizinan,
  Kelas,
  Santri,
  SarprasRuangan,
  StatusPerizinan,
} from '@/types';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';

function formatCountdown(targetISO: string, nowMs: number): string {
  const targetMs = new Date(targetISO).getTime();
  const diff = targetMs - nowMs;
  const abs = Math.abs(diff);
  const totalMinutes = Math.floor(abs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}h`);
  if (hours > 0 || days > 0) parts.push(`${hours}j`);
  parts.push(`${mins}m`);
  return diff >= 0 ? `Sisa ${parts.join(' ')}` : `Lewat ${parts.join(' ')}`;
}

function mapStatusIzinBadge(status: StatusPerizinan): {
  label: string;
  variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
} {
  switch (status) {
    case 'MENUNGGU_PERSETUJUAN':
      return { label: 'Menunggu Persetujuan', variant: 'warning' };
    case 'DITOLAK':
      return { label: 'Ditolak', variant: 'danger' };
    case 'SEDANG_IZIN':
      return { label: 'Sedang Izin', variant: 'info' };
    case 'KEMBALI_TEPAT_WAKTU':
      return { label: 'Kembali Tepat Waktu', variant: 'success' };
    case 'TERLAMBAT':
      return { label: 'Terlambat', variant: 'danger' };
  }
}

export const WaliPerizinanPage: React.FC = () => {
  const { waliSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [subTab, setSubTab] = useState<'perizinan' | 'pelanggaran'>('perizinan');
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [santri, setSantri] = useState<Santri | null>(null);
  const [kelasNama, setKelasNama] = useState('-');
  const [asramaNama, setAsramaNama] = useState('-');
  const [izinList, setIzinList] = useState<KeamananPerizinan[]>([]);
  const [pelanggaranList, setPelanggaranList] = useState<KeamananPelanggaran[]>(
    []
  );
  const [dendaList, setDendaList] = useState<KeamananDenda[]>([]);

  const [izinOpen, setIzinOpen] = useState(false);
  const [kategoriIzin, setKategoriIzin] = useState<KategoriIzin>('IZIN_KELUAR');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [keluarDate, setKeluarDate] = useState(todayStr);
  const [keluarTime, setKeluarTime] = useState('09:00');
  const [kembaliDate, setKembaliDate] = useState(todayStr);
  const [kembaliTime, setKembaliTime] = useState('16:00');
  const [penjemput, setPenjemput] = useState('');
  const [keperluan, setKeperluan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!waliSession) return;
    setLoading(true);
    try {
      await repo.init();
      const [sRec, klsList, ruangList, izAll, pelAll, dndAll] =
        await Promise.all([
          repo.get('santri', waliSession.santri_id),
          repo.list('kelas'),
          repo.list('sarpras_ruangan'),
          repo.list('keamanan_perizinan', {
            where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
          }),
          repo.list('keamanan_pelanggaran', {
            where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
          }),
          repo.list('keamanan_denda', {
            where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
          }),
        ]);
      setSantri(sRec);
      if (sRec && !penjemput) {
        setPenjemput(toUpperName(sRec.nama_wali));
      }
      const kls = (klsList as Kelas[]).find(
        (k) => k.id === (sRec?.kelas_id ?? waliSession.kelas_id)
      );
      const asr = (ruangList as SarprasRuangan[]).find(
        (a) => a.id === sRec?.asrama_id
      );
      setKelasNama(kls?.nama_kelas ?? '-');
      setAsramaNama(asr?.nama_ruang ?? '-');

      setIzinList(
        izAll.sort((a, b) => b.created_at.localeCompare(a.created_at))
      );
      setPelanggaranList(
        pelAll.sort((a, b) =>
          b.tanggal_kejadian.localeCompare(a.tanggal_kejadian)
        )
      );
      setDendaList(
        dndAll
          .filter((d) => d.status !== 'VOID')
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
      );
    } finally {
      setLoading(false);
    }
  }, [waliSession, penjemput]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const activeIzin = useMemo(
    () =>
      izinList.find(
        (i) =>
          i.status === 'SEDANG_IZIN' ||
          i.status === 'TERLAMBAT' ||
          i.status === 'MENUNGGU_PERSETUJUAN'
      ) ?? null,
    [izinList]
  );

  const isSedangOverdue = useMemo(() => {
    if (!activeIzin) return false;
    if (activeIzin.status === 'TERLAMBAT') return true;
    if (activeIzin.status === 'SEDANG_IZIN') {
      return new Date(activeIzin.batas_kembali).getTime() < nowMs;
    }
    return false;
  }, [activeIzin, nowMs]);

  const statusHero = useMemo(() => {
    if (!activeIzin) {
      return {
        label: 'Di Pesantren',
        variant: 'lime' as const,
        note: 'Santri berada di lingkungan pesantren dan mengikuti kegiatan normal.',
      };
    }
    if (activeIzin.status === 'MENUNGGU_PERSETUJUAN') {
      return {
        label: 'Menunggu Persetujuan',
        variant: 'warning' as const,
        note: `Pengajuan ${activeIzin.kategori_izin === 'IZIN_KELUAR' ? 'Izin Keluar' : 'Izin Pulang'} sedang ditinjau Pengurus Keamanan.`,
      };
    }
    if (isSedangOverdue) {
      return {
        label: 'Terlambat Kembali',
        variant: 'danger' as const,
        note: `Batas kembali: ${formatTanggalWaktuWIB(activeIzin.batas_kembali)} (${formatCountdown(activeIzin.batas_kembali, nowMs)})`,
      };
    }
    return {
      label:
        activeIzin.kategori_izin === 'IZIN_KELUAR'
          ? 'Sedang Izin Keluar'
          : 'Sedang Izin Pulang',
      variant: 'info' as const,
      note: `Batas kembali: ${formatTanggalWaktuWIB(activeIzin.batas_kembali)} (${formatCountdown(activeIzin.batas_kembali, nowMs)})`,
    };
  }, [activeIzin, isSedangOverdue, nowMs]);

  const completedIzin = useMemo(
    () =>
      izinList.filter(
        (i) =>
          i.status === 'KEMBALI_TEPAT_WAKTU' ||
          (i.status === 'TERLAMBAT' && i.waktu_kembali_aktual !== null)
      ),
    [izinList]
  );

  const tepatWaktuPct = useMemo(() => {
    if (completedIzin.length === 0) return 100;
    const onTime = completedIzin.filter(
      (i) => i.status === 'KEMBALI_TEPAT_WAKTU'
    ).length;
    return Math.round((onTime / completedIzin.length) * 100);
  }, [completedIzin]);

  const openDendaCount = useMemo(
    () => dendaList.filter((d) => d.status === 'BELUM_LUNAS').length,
    [dendaList]
  );

  const handleSubmitIzin = async () => {
    if (!santri) return;
    setSubmitting(true);
    try {
      const waktuKeluarISO = `${keluarDate}T${keluarTime}:00+07:00`;
      const batasKembaliISO = `${kembaliDate}T${kembaliTime}:00+07:00`;
      await waliPortalService.ajukanIzinWali({
        santri,
        kategoriIzin,
        waktuKeluarISO,
        batasKembaliISO,
        keperluan,
        penjemput,
      });
      showToast({
        type: 'success',
        title: 'Pengajuan izin terkirim! Menunggu persetujuan Admin Keamanan.',
      });
      setIzinOpen(false);
      setKeperluan('');
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title:
          err instanceof Error ? err.message : 'Gagal mengajukan perizinan',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!waliSession) return null;

  return (
    <div className="space-y-4">
      <Tabs
        activeId={subTab}
        onChange={(v) => setSubTab(v as 'perizinan' | 'pelanggaran')}
        items={[
          {
            id: 'perizinan',
            label: 'Perizinan',
            icon: <CalendarCheck className="h-4 w-4" />,
          },
          {
            id: 'pelanggaran',
            label: 'Pelanggaran & Denda',
            icon: <ShieldAlert className="h-4 w-4" />,
            badge: openDendaCount > 0 ? openDendaCount : undefined,
          },
        ]}
      />

      {loading ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted">
            Memuat data keamanan & perizinan...
          </p>
        </Card>
      ) : subTab === 'perizinan' ? (
        <div className="space-y-4">
          <HeroCard
            title={toUpperName(santri?.nama ?? waliSession.nama)}
            subtitle={`${kelasNama} • ${asramaNama}`}
            badge={statusHero.label}
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  name={santri?.nama ?? waliSession.nama}
                  src={santri?.foto_url}
                  size="md"
                />
                <span className="text-xs text-white/90">
                  NIS {santri?.nis ?? waliSession.nis}
                </span>
              </div>
              <StatusBadge
                status={statusHero.label}
                label={statusHero.label}
                variant={statusHero.variant}
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs text-white/95">
              <Clock className="h-4 w-4 shrink-0 text-secondary" />
              <span>{statusHero.note}</span>
            </div>
          </HeroCard>

          <Button
            variant="accent"
            fullWidth
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={Boolean(activeIzin)}
            onClick={() => setIzinOpen(true)}
          >
            {activeIzin
              ? 'Masih Ada Izin Aktif / Menunggu Persetujuan'
              : 'Ajukan Perizinan'}
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Card>
              <p className="text-xl font-extrabold text-tertiary">
                {izinList.length}x
              </p>
              <p className="text-[11px] text-muted">Total Pengajuan Izin</p>
            </Card>
            <Card>
              <p className="text-xl font-extrabold text-primary">
                {tepatWaktuPct}%
              </p>
              <p className="text-[11px] text-muted">Kembali Tepat Waktu</p>
            </Card>
          </div>

          <div className="space-y-2.5">
            <SectionHeader
              title="Riwayat Perizinan"
              description="Status pengajuan & catatan kepulangan santri"
            />
            {izinList.length === 0 ? (
              <EmptyState
                title="Belum ada riwayat perizinan"
                description="Pengajuan izin keluar atau pulang santri akan tampil di sini."
              />
            ) : (
              izinList.map((iz) => {
                const badge = mapStatusIzinBadge(iz.status);
                return (
                  <Card key={iz.id} className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-tertiary">
                          {iz.kategori_izin === 'IZIN_KELUAR'
                            ? 'Izin Keluar'
                            : 'Izin Pulang / Menginap'}
                        </p>
                        <p className="text-xs text-ink">{iz.keperluan}</p>
                        <p className="text-[11px] text-muted">
                          Penjemput: {iz.penjemput}
                        </p>
                      </div>
                      <StatusBadge
                        status={iz.status}
                        label={badge.label}
                        variant={badge.variant}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-2.5 text-[11px]">
                      <div>
                        <p className="text-muted">Berangkat</p>
                        <p className="font-semibold text-ink">
                          {formatTanggalWaktuWIB(iz.waktu_keluar)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted">Rencana Kembali</p>
                        <p className="font-semibold text-ink">
                          {formatTanggalWaktuWIB(iz.batas_kembali)}
                        </p>
                      </div>
                    </div>

                    {iz.status === 'DITOLAK' && iz.alasan_tolak && (
                      <div className="rounded-xl border border-danger/30 bg-danger/5 p-2 text-xs text-danger">
                        <strong>Alasan Penolakan:</strong> {iz.alasan_tolak}
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="border-primary/30 bg-primary-soft/40">
            <div className="flex items-start gap-2.5">
              <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold text-tertiary">
                  Pendampingan Pembinaan Bersama Wali
                </p>
                <p className="text-xs text-ink">
                  Catatan berikut disampaikan sebagai bahan pembinaan akhlak
                  dan kedisiplinan ananda agar tumbuh lebih bertanggung jawab.
                  Pembayaran denda keamanan dilakukan langsung di Pos Keamanan
                  pesantren.
                </p>
              </div>
            </div>
          </Card>

          <div className="space-y-2.5">
            <SectionHeader
              title="Tagihan & Status Denda Keamanan"
              description="Denda keterlambatan izin maupun pembinaan pelanggaran"
            />
            {dendaList.length === 0 ? (
              <EmptyState
                title="Tidak ada catatan denda"
                description="Alhamdulillah, ananda tidak memiliki tanggungan denda keamanan."
              />
            ) : (
              dendaList.map((d) => (
                <Card key={d.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-tertiary">
                        {d.keterangan}
                      </p>
                      <p className="text-[11px] font-mono text-muted">
                        {d.no_kwitansi_denda} •{' '}
                        {d.sumber_tipe === 'KETERLAMBATAN_IZIN'
                          ? 'Keterlambatan Izin'
                          : 'Pembinaan Pelanggaran'}
                      </p>
                    </div>
                    <StatusBadge
                      status={d.status}
                      label={
                        d.status === 'BELUM_LUNAS'
                          ? 'Belum Lunas'
                          : d.status === 'LUNAS'
                            ? 'Lunas'
                            : 'Dibebaskan'
                      }
                      variant={
                        d.status === 'LUNAS' || d.status === 'DIBEBASKAN'
                          ? 'success'
                          : 'danger'
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">
                      {formatTanggalID(d.created_at.slice(0, 10))}
                    </span>
                    <span className="font-extrabold text-primary">
                      {formatRupiah(d.nominal_akhir)}
                    </span>
                  </div>
                  {d.status === 'BELUM_LUNAS' && (
                    <p className="text-[11px] text-warning">
                      Pembayaran denda dilakukan di Pos Keamanan Pesantren.
                    </p>
                  )}
                </Card>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <SectionHeader
              title="Catatan Pembinaan & Pelanggaran"
              description="Riwayat kedisiplinan santri"
            />
            {pelanggaranList.length === 0 ? (
              <EmptyState
                title="Tidak ada catatan pelanggaran"
                description="Alhamdulillah, belum ada catatan pelanggaran untuk ananda."
              />
            ) : (
              pelanggaranList.map((p) => (
                <Card key={p.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                      <div>
                        <p className="text-xs font-extrabold text-tertiary">
                          {p.jenis_pelanggaran}
                        </p>
                        <p className="text-[11px] text-muted">
                          {formatTanggalID(p.tanggal_kejadian)} • Poin Pembinaan:{' '}
                          {p.poin}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      status={p.tingkat}
                      label={p.tingkat}
                      variant={
                        p.tingkat === 'BERAT'
                          ? 'danger'
                          : p.tingkat === 'SEDANG'
                            ? 'warning'
                            : 'info'
                      }
                    />
                  </div>
                  {p.uraian && <p className="text-xs text-ink">{p.uraian}</p>}
                  <div className="rounded-xl bg-canvas p-2 text-[11px]">
                    <span className="font-bold text-muted">
                      Bentuk Pembinaan / Takzir:{' '}
                    </span>
                    <span className="text-ink">{p.sanksi_takzir}</span>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      <Modal
        open={izinOpen}
        onClose={() => setIzinOpen(false)}
        title="Ajukan Perizinan Santri"
        size="md"
      >
        <div className="space-y-3">
          <RadioCardGroup
            name="kategoriIzin"
            value={kategoriIzin}
            onChange={(val) => setKategoriIzin(val as KategoriIzin)}
            options={[
              {
                value: 'IZIN_KELUAR',
                title: 'Izin Keluar (Tidak Menginap)',
                description: 'Durasi maksimal 24 jam dari waktu berangkat.',
              },
              {
                value: 'IZIN_PULANG',
                title: 'Izin Pulang (Menginap)',
                description: 'Durasi lebih dari 24 jam (menginap di rumah).',
              },
            ]}
          />

          <DateTimeInput
            label="Tanggal & Jam Berangkat"
            dateValue={keluarDate}
            timeValue={keluarTime}
            onChange={(d, t) => {
              setKeluarDate(d);
              setKeluarTime(t);
            }}
          />

          <DateTimeInput
            label="Rencana Tanggal & Jam Kembali"
            dateValue={kembaliDate}
            timeValue={kembaliTime}
            onChange={(d, t) => {
              setKembaliDate(d);
              setKembaliTime(t);
            }}
          />

          <Input
            label="Nama Penjemput"
            value={penjemput}
            onChange={(e) => setPenjemput(e.target.value)}
            placeholder="Contoh: H. ABDUL RAHMAN (AYAH)"
            required
          />

          <Textarea
            label="Alasan / Keperluan Izin"
            value={keperluan}
            onChange={(e) => setKeperluan(e.target.value)}
            placeholder="Jelaskan keperluan izin santri secara jelas..."
            rows={3}
            required
          />

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setIzinOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              onClick={handleSubmitIzin}
            >
              Kirim Pengajuan Izin
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
