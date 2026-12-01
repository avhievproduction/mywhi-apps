import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Info,
  Lock,
  LogOut,
  Maximize2,
  QrCode,
  UserCheck,
  Users,
} from 'lucide-react';
import { KartuEIDPreview } from '@/components/print/KartuEIDPreview';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { computeSantriCompleteness } from '@/services/santri.service';
import { settingsService } from '@/services/settings.service';
import { waliPortalService } from '@/services/wali-portal.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  JenjangFormal,
  Kelas,
  LembagaSettings,
  Santri,
  SantriVerifikasiData,
  SarprasRuangan,
} from '@/types';
import {
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import { generateQRDataURL } from '@/utils/qr.handler';

export const WaliAkunPage: React.FC = () => {
  const navigate = useNavigate();
  const { waliSession, logoutWali } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(true);
  const [santri, setSantri] = useState<Santri | null>(null);
  const [allSantriNis, setAllSantriNis] = useState<
    Array<Pick<Santri, 'id' | 'nis'>>
  >([]);
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [kelasNama, setKelasNama] = useState('-');
  const [asramaNama, setAsramaNama] = useState('-');
  const [verifikasiList, setVerifikasiList] = useState<SantriVerifikasiData[]>(
    []
  );

  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<Partial<Santri>>({});

  const loadData = useCallback(async () => {
    if (!waliSession) return;
    setLoading(true);
    try {
      await repo.init();
      const [sRec, sAll, lemb, klsList, ruangList, verifAll] =
        await Promise.all([
          repo.get('santri', waliSession.santri_id),
          repo.list('santri'),
          settingsService.getLembagaSettings(),
          repo.list('kelas'),
          repo.list('sarpras_ruangan'),
          repo.list('santri_verifikasi_data', {
            where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
          }),
        ]);

      setSantri(sRec);
      setAllSantriNis(sAll.map((s) => ({ id: s.id, nis: s.nis })));
      setLembaga(lemb);

      const kls = (klsList as Kelas[]).find(
        (k) => k.id === (sRec?.kelas_id ?? waliSession.kelas_id)
      );
      const asr = (ruangList as SarprasRuangan[]).find(
        (a) => a.id === sRec?.asrama_id
      );
      setKelasNama(kls?.nama_kelas ?? '-');
      setAsramaNama(asr?.nama_ruang ?? '-');

      setVerifikasiList(
        verifAll.sort((a, b) => b.created_at.localeCompare(a.created_at))
      );

      if (sRec) {
        const qr = await generateQRDataURL(sRec.nis, 320);
        setQrDataUrl(qr);
      }
    } finally {
      setLoading(false);
    }
  }, [waliSession]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!qrZoomOpen) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    };
    if (nav.wakeLock?.request) {
      void nav.wakeLock
        .request('screen')
        .then((wl) => {
          wakeLock = wl;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, [qrZoomOpen]);

  const completeness = useMemo(() => {
    if (!santri) return null;
    return computeSantriCompleteness(santri, allSantriNis);
  }, [santri, allSantriNis]);

  const hasPendingVerifikasi = useMemo(
    () => verifikasiList.some((v) => v.status === 'MENUNGGU'),
    [verifikasiList]
  );

  const openEditModal = () => {
    if (!santri) return;
    setForm({
      nama: santri.nama,
      tempat_lahir: santri.tempat_lahir,
      tanggal_lahir: santri.tanggal_lahir,
      nik: santri.nik,
      no_kk: santri.no_kk,
      jenjang_formal: santri.jenjang_formal,
      nisn: santri.nisn,
      asal_sekolah: santri.asal_sekolah,
      kelas_formal: santri.kelas_formal,
      alamat_jalan: santri.alamat_jalan,
      rt_rw: santri.rt_rw,
      desa_kelurahan: santri.desa_kelurahan,
      kecamatan: santri.kecamatan,
      kabupaten_kota: santri.kabupaten_kota,
      provinsi: santri.provinsi,
      nama_ayah: santri.nama_ayah,
      nama_ibu: santri.nama_ibu,
      nama_wali: santri.nama_wali,
      pekerjaan_wali: santri.pekerjaan_wali,
      penghasilan_wali: santri.penghasilan_wali,
      no_wa_wali: santri.no_wa_wali,
      catatan_lainnya: santri.catatan_lainnya,
    });
    setEditOpen(true);
  };

  const handleSubmitPerbaikan = async () => {
    if (!santri) return;
    setSubmitting(true);
    try {
      await waliPortalService.ajukanPerbaikanDataWali({
        santri,
        dataUsulan: form,
      });
      showToast({
        type: 'success',
        title:
          'Pengajuan perbaikan data terkirim! Menunggu verifikasi Admin Data Induk.',
      });
      setEditOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title:
          err instanceof Error ? err.message : 'Gagal mengirim pengajuan data',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logoutWali();
    navigate('/portal/login', { replace: true });
  };

  if (!waliSession) return null;

  return (
    <div className="space-y-4">
      {loading || !santri || !lembaga ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted">
            Memuat data akun & Kartu E-ID...
          </p>
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            <SectionHeader
              title="Kartu Identitas Digital (E-ID)"
              description="Tunjukkan QR Code di Loket Kasir, Tabungan, atau Pos Keamanan"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Maximize2 className="h-3.5 w-3.5" />}
                  onClick={() => setQrZoomOpen(true)}
                >
                  Perbesar QR
                </Button>
              }
            />
            <KartuEIDPreview
              lembaga={lembaga}
              santri={santri}
              kelasNama={kelasNama}
              asramaNama={asramaNama}
            />
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-tertiary">
                  Biodata Induk Santri
                </h3>
                <p className="text-[11px] text-muted">
                  Kelengkapan Data: {completeness?.percent ?? 0}%
                </p>
              </div>
              <StatusBadge
                status={completeness?.isValid100 ? 'VALID' : 'RESIDU'}
                label={
                  completeness?.isValid100
                    ? 'VALID (100%)'
                    : `RESIDU (${completeness?.missingOrInvalid.length ?? 0} kolom)`
                }
                variant={completeness?.isValid100 ? 'success' : 'warning'}
              />
            </div>

            {completeness && !completeness.isValid100 && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-warning">
                  <AlertCircle className="h-4 w-4" />
                  <span>Kolom yang perlu dilengkapi / diperbaiki:</span>
                </div>
                <p className="text-xs text-ink">
                  {completeness.missingOrInvalid.join(', ')}
                </p>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  1. Identitas Pribadi
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <span className="text-muted">NIS (Terkunci)</span>
                  <span className="font-mono font-bold text-ink">
                    {santri.nis}
                  </span>
                  <span className="text-muted">Nama Lengkap</span>
                  <span className="font-bold text-ink">
                    {toUpperName(santri.nama)}
                  </span>
                  <span className="text-muted">TTL</span>
                  <span className="text-ink">
                    {toUpperName(santri.tempat_lahir)},{' '}
                    {formatTanggalID(santri.tanggal_lahir)}
                  </span>
                  <span className="text-muted">Jenis Kelamin</span>
                  <span className="text-ink">
                    {santri.gender === 'L'
                      ? 'Laki-laki (Putra)'
                      : 'Perempuan (Putri)'}
                  </span>
                  <span className="text-muted">NIK</span>
                  <span className="font-mono text-ink">{santri.nik || '-'}</span>
                  <span className="text-muted">No. KK</span>
                  <span className="font-mono text-ink">
                    {santri.no_kk || '-'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  2. Penempatan Pondok
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <span className="text-muted">Kelas Diniyah</span>
                  <span className="font-semibold text-ink">{kelasNama}</span>
                  <span className="text-muted">Asrama</span>
                  <span className="font-semibold text-ink">{asramaNama}</span>
                  <span className="text-muted">Tanggal Masuk</span>
                  <span className="text-ink">
                    {santri.tanggal_masuk
                      ? formatTanggalID(santri.tanggal_masuk)
                      : '-'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  3. Pendidikan Formal
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <span className="text-muted">Jenjang Formal</span>
                  <span className="text-ink">{santri.jenjang_formal}</span>
                  <span className="text-muted">NISN</span>
                  <span className="font-mono text-ink">
                    {santri.nisn || '-'}
                  </span>
                  <span className="text-muted">Asal Sekolah</span>
                  <span className="text-ink">{santri.asal_sekolah || '-'}</span>
                  <span className="text-muted">Kelas Formal</span>
                  <span className="text-ink">{santri.kelas_formal || '-'}</span>
                </div>
              </div>

              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  4. Alamat Lengkap
                </p>
                <p className="text-ink">
                  {[
                    santri.alamat_jalan,
                    santri.rt_rw ? `RT/RW ${santri.rt_rw}` : '',
                    santri.desa_kelurahan,
                    santri.kecamatan,
                    santri.kabupaten_kota,
                    santri.provinsi,
                  ]
                    .filter(Boolean)
                    .join(', ') || '-'}
                </p>
              </div>

              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  5. Data Orang Tua & Wali
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <span className="text-muted">Nama Ayah</span>
                  <span className="text-ink">
                    {toUpperName(santri.nama_ayah) || '-'}
                  </span>
                  <span className="text-muted">Nama Ibu</span>
                  <span className="text-ink">
                    {toUpperName(santri.nama_ibu) || '-'}
                  </span>
                  <span className="text-muted">Nama Wali</span>
                  <span className="font-semibold text-ink">
                    {toUpperName(santri.nama_wali) || '-'}
                  </span>
                  <span className="text-muted">No. WA Wali</span>
                  <span className="font-mono text-ink">
                    {santri.no_wa_wali || '-'}
                  </span>
                  <span className="text-muted">Pekerjaan Wali</span>
                  <span className="text-ink">
                    {santri.pekerjaan_wali || '-'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-canvas p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  6. Status & Catatan
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <span className="text-muted">Status Santri</span>
                  <span className="font-semibold text-ink">
                    {santri.status_santri}
                  </span>
                  <span className="text-muted">Catatan</span>
                  <span className="text-ink">
                    {santri.catatan_lainnya || '-'}
                  </span>
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              fullWidth
              leftIcon={<Edit3 className="h-4 w-4" />}
              disabled={hasPendingVerifikasi}
              onClick={openEditModal}
            >
              {hasPendingVerifikasi
                ? 'Pengajuan Perbaikan Data Sedang Diverifikasi'
                : 'Ajukan Perbaikan Data'}
            </Button>
          </Card>

          <div className="space-y-2.5">
            <SectionHeader
              title="Riwayat Perbaikan Data"
              description="Status verifikasi perubahan biodata oleh Admin Data Induk"
            />
            {verifikasiList.length === 0 ? (
              <EmptyState
                title="Belum ada pengajuan perbaikan data"
                description="Gunakan tombol Ajukan Perbaikan Data jika ada data santri yang perlu diperbarui."
              />
            ) : (
              verifikasiList.map((v) => (
                <Card key={v.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-tertiary">
                        Perubahan {Object.keys(v.data_usulan).length} Kolom Data
                      </p>
                      <p className="text-[11px] text-muted">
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
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(v.data_usulan).map((k) => (
                      <span
                        key={k}
                        className="rounded-md bg-canvas px-2 py-0.5 text-[11px] font-mono text-ink"
                      >
                        {k}
                      </span>
                    ))}
                  </div>
                  {v.status === 'DITOLAK' && v.alasan_tolak && (
                    <div className="rounded-xl border border-danger/30 bg-danger/5 p-2 text-xs text-danger">
                      <strong>Alasan Penolakan:</strong> {v.alasan_tolak}
                    </div>
                  )}
                </Card>
              ))
            )}
          </div>

          <Card className="space-y-2.5">
            <Button
              variant="ghost"
              fullWidth
              leftIcon={<Users className="h-4 w-4" />}
              onClick={() => navigate('/portal/login')}
            >
              Ganti / Tambah Santri Lain
            </Button>
            <Button
              variant="danger"
              fullWidth
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleLogout}
            >
              Keluar (Logout)
            </Button>
          </Card>

          <Card className="flex items-center justify-between gap-2 bg-canvas">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Info className="h-4 w-4 text-primary" />
              <span>MyWHI Portal Wali • Versi 2.0</span>
            </div>
            <span className="flex items-center gap-1 text-[11px] text-primary font-semibold">
              <UserCheck className="h-3.5 w-3.5" />
              Sesi Terisolasi NIS
            </span>
          </Card>
        </>
      )}

      <Modal
        open={qrZoomOpen}
        onClose={() => setQrZoomOpen(false)}
        title="QR Code E-ID Santri (Kontras Tinggi)"
        size="sm"
      >
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-5 text-center">
          <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <QrCode className="h-4 w-4" />
            <span>Siap Dipindai di Loket & Pos Keamanan</span>
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR ${santri?.nis ?? ''}`}
              className="h-60 w-60 rounded-xl border-2 border-ink bg-white p-2"
            />
          )}
          <div>
            <p className="text-sm font-extrabold text-tertiary">
              {toUpperName(santri?.nama ?? '')}
            </p>
            <p className="font-mono text-base font-extrabold text-primary">
              NIS: {santri?.nis}
            </p>
          </div>
          <p className="text-[11px] text-muted">
            Layar dijaga tetap menyala selama kartu QR terbuka (jika didukung
            perangkat).
          </p>
        </div>
      </Modal>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Ajukan Perbaikan Biodata Santri"
        size="lg"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-line bg-canvas p-2.5 text-xs text-muted">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              NIS dan Jenis Kelamin dikunci dan hanya dapat diubah oleh Admin.
              Hanya kolom yang mengalami perubahan yang akan dikirim untuk
              diverifikasi.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="NIS (Terkunci)" value={santri?.nis ?? ''} disabled />
            <Input
              label="Jenis Kelamin (Terkunci)"
              value={santri?.gender === 'L' ? 'LAKI-LAKI' : 'PEREMPUAN'}
              disabled
            />
            <Input
              label="Nama Lengkap (ALL CAPS)"
              value={form.nama ?? ''}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
            />
            <Input
              label="Tempat Lahir"
              value={form.tempat_lahir ?? ''}
              onChange={(e) =>
                setForm({ ...form, tempat_lahir: e.target.value })
              }
            />
            <Input
              label="Tanggal Lahir"
              type="date"
              value={form.tanggal_lahir ?? ''}
              onChange={(e) =>
                setForm({ ...form, tanggal_lahir: e.target.value })
              }
            />
            <Input
              label="NIK (16 digit)"
              value={form.nik ?? ''}
              onChange={(e) => setForm({ ...form, nik: e.target.value })}
            />
            <Input
              label="No. KK (16 digit)"
              value={form.no_kk ?? ''}
              onChange={(e) => setForm({ ...form, no_kk: e.target.value })}
            />
            <Select
              label="Jenjang Formal"
              value={form.jenjang_formal ?? 'NON_FORMAL'}
              onChange={(e) =>
                setForm({
                  ...form,
                  jenjang_formal: e.target.value as JenjangFormal,
                })
              }
              options={[
                { value: 'SMP', label: 'SMP' },
                { value: 'SMK', label: 'SMK' },
                { value: 'NON_FORMAL', label: 'NON FORMAL' },
              ]}
            />
            <Input
              label="NISN (10 digit untuk SMP/SMK)"
              value={form.nisn ?? ''}
              onChange={(e) => setForm({ ...form, nisn: e.target.value })}
            />
            <Input
              label="Asal Sekolah"
              value={form.asal_sekolah ?? ''}
              onChange={(e) =>
                setForm({ ...form, asal_sekolah: e.target.value })
              }
            />
            <Input
              label="Kelas Formal"
              value={form.kelas_formal ?? ''}
              onChange={(e) =>
                setForm({ ...form, kelas_formal: e.target.value })
              }
            />
            <Input
              label="No. WA Wali (≥10 digit)"
              value={form.no_wa_wali ?? ''}
              onChange={(e) =>
                setForm({ ...form, no_wa_wali: e.target.value })
              }
            />
            <Input
              label="Nama Ayah"
              value={form.nama_ayah ?? ''}
              onChange={(e) => setForm({ ...form, nama_ayah: e.target.value })}
            />
            <Input
              label="Nama Ibu"
              value={form.nama_ibu ?? ''}
              onChange={(e) => setForm({ ...form, nama_ibu: e.target.value })}
            />
            <Input
              label="Nama Wali"
              value={form.nama_wali ?? ''}
              onChange={(e) => setForm({ ...form, nama_wali: e.target.value })}
            />
            <Input
              label="Pekerjaan Wali"
              value={form.pekerjaan_wali ?? ''}
              onChange={(e) =>
                setForm({ ...form, pekerjaan_wali: e.target.value })
              }
            />
            <Input
              label="Alamat Jalan / Dusun"
              value={form.alamat_jalan ?? ''}
              onChange={(e) =>
                setForm({ ...form, alamat_jalan: e.target.value })
              }
            />
            <Input
              label="RT / RW"
              value={form.rt_rw ?? ''}
              onChange={(e) => setForm({ ...form, rt_rw: e.target.value })}
            />
            <Input
              label="Desa / Kelurahan"
              value={form.desa_kelurahan ?? ''}
              onChange={(e) =>
                setForm({ ...form, desa_kelurahan: e.target.value })
              }
            />
            <Input
              label="Kecamatan"
              value={form.kecamatan ?? ''}
              onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
            />
            <Input
              label="Kabupaten / Kota"
              value={form.kabupaten_kota ?? ''}
              onChange={(e) =>
                setForm({ ...form, kabupaten_kota: e.target.value })
              }
            />
            <Input
              label="Provinsi"
              value={form.provinsi ?? ''}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
            />
          </div>

          <Textarea
            label="Catatan Tambahan"
            value={form.catatan_lainnya ?? ''}
            onChange={(e) =>
              setForm({ ...form, catatan_lainnya: e.target.value })
            }
            rows={2}
          />

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={handleSubmitPerbaikan}
            >
              Kirim Pengajuan Perbaikan
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
