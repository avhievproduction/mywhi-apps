import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileDown,
  History,
  Layers,
  QrCode,
  User,
} from 'lucide-react';
import {
  Button,
  EmptyState,
  Modal,
  MoneyText,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import { canAccessGroup } from '@/config/rbac.config';
import {
  validateKkField,
  validateNikField,
  validateNisField,
  validateNisnField,
  validateWaField,
} from '@/config/validation.rules';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import type { ActivityLog, LembagaSettings, Santri } from '@/types';
import { formatTanggalID, formatTanggalWaktuWIB } from '@/utils/formatters';
import { generateFormulirBiodataPDF } from '@/utils/pdf.generator';

export interface SantriDetailModalProps {
  open: boolean;
  onClose: () => void;
  santri: Santri | null;
  allSantri: Santri[];
  lembaga: LembagaSettings | null;
  kelasNama: string;
  asramaNama: string;
  onEdit: (s: Santri) => void;
  onOpenEid: (s: Santri) => void;
}

interface CrossModuleSummary {
  tunggakanCount: number;
  tunggakanNominal: number;
  saldoTabungan: number | null;
  pelanggaranCount: number;
  statusIzinTerakhir: string | null;
}

export const SantriDetailModal: React.FC<SantriDetailModalProps> = ({
  open,
  onClose,
  santri,
  allSantri,
  lembaga,
  kelasNama,
  asramaNama,
  onEdit,
  onOpenEid,
}) => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const [tab, setTab] = useState<'biodata' | 'riwayat' | 'modul'>('biodata');
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [cross, setCross] = useState<CrossModuleSummary | null>(null);

  useEffect(() => {
    if (!open || !santri) return;
    setTab('biodata');

    void (async () => {
      const [allLogs, tagihan, rek, plg, izn] = await Promise.all([
        repo.list('activity_logs', {
          orderBy: { field: 'created_at', direction: 'desc' },
          limit: 200,
        }),
        repo.list('tagihan_santri', {
          where: [{ field: 'santri_id', op: '==', value: santri.id }],
        }),
        repo.list('tabungan_rekening', {
          where: [{ field: 'santri_id', op: '==', value: santri.id }],
        }),
        repo.list('keamanan_pelanggaran', {
          where: [{ field: 'santri_id', op: '==', value: santri.id }],
        }),
        repo.list('keamanan_perizinan', {
          where: [{ field: 'santri_id', op: '==', value: santri.id }],
          orderBy: { field: 'created_at', direction: 'desc' },
        }),
      ]);

      setLogs(
        allLogs.filter(
          (l) =>
            l.detail.includes(santri.nis) ||
            l.detail.toUpperCase().includes(santri.nama) ||
            l.actor_id === santri.id
        )
      );

      const openTagihan = tagihan.filter(
        (t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN'
      );
      setCross({
        tunggakanCount: openTagihan.length,
        tunggakanNominal: openTagihan.reduce((sum, t) => sum + t.sisa, 0),
        saldoTabungan: rek[0]?.status === 'AKTIF' ? rek[0].saldo_terkini : null,
        pelanggaranCount: plg.length,
        statusIzinTerakhir: izn[0]?.status ?? null,
      });
    })();
  }, [open, santri]);

  if (!santri) return null;

  const nisValid = validateNisField(santri.nis, allSantri, santri.id).valid;
  const nikValid = validateNikField(santri.nik).valid;
  const kkValid = validateKkField(santri.no_kk).valid;
  const nisnValid = validateNisnField(santri.nisn, santri.jenjang_formal).valid;
  const waValid = validateWaField(santri.no_wa_wali).valid;

  const role = adminSession?.role ?? 'ADMIN_DATA_MASTER';
  const canSeePembayaran = canAccessGroup(role, 'PEMBAYARAN');
  const canSeeTabungan = canAccessGroup(role, 'TABUNGAN');
  const canSeeKeamanan = canAccessGroup(role, 'KEAMANAN');

  const FieldRow: React.FC<{
    label: string;
    value: React.ReactNode;
    invalid?: boolean;
  }> = ({ label, value, invalid }) => (
    <div
      className={`rounded-base px-3 py-2 border ${
        invalid
          ? 'border-critical/40 bg-critical-bg/40'
          : 'border-hover bg-canvas/50'
      }`}
    >
      <p className="text-[11px] font-semibold text-muted flex items-center justify-between gap-1">
        <span>{label}</span>
        {invalid && (
          <span className="text-[10px] font-bold text-critical">
            Perlu Perbaikan
          </span>
        )}
      </p>
      <p className="mt-0.5 text-xs font-bold text-ink break-words">
        {value || '-'}
      </p>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Data Lengkap Santri"
      subtitle={`NIS: ${santri.nis} • Diperbarui ${formatTanggalWaktuWIB(santri.updated_at)}`}
      size="xl"
      footer={
        <>
          {lembaga && (
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileDown className="h-4 w-4" />}
              onClick={() =>
                void generateFormulirBiodataPDF(
                  lembaga,
                  santri,
                  kelasNama,
                  asramaNama
                )
              }
            >
              Cetak Formulir (PDF)
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<QrCode className="h-4 w-4" />}
            onClick={() => onOpenEid(santri)}
          >
            E-ID (QR Code)
          </Button>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Edit3 className="h-4 w-4" />}
            onClick={() => {
              onClose();
              onEdit(santri);
            }}
          >
            Edit Santri
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Header Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {santri.is_valid ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-3.5 py-1 text-xs font-extrabold text-success-text border border-primary/20">
              <CheckCircle2 className="h-4 w-4" />
              ✓ STATUS DATA: VALID
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-critical-bg px-3.5 py-1 text-xs font-extrabold text-critical-text border border-critical/25">
              <AlertTriangle className="h-4 w-4" />
              ⚠ STATUS DATA: RESIDU ({santri.residu_notes.length} kendala)
            </span>
          )}
          <StatusBadge status={santri.status_santri} />
        </div>

        {/* Kartu Ringkasan Hijau Tua */}
        <div className="rounded-hero bg-gradient-to-br from-primary to-tertiary p-5 text-white shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-lg font-extrabold tracking-tight">
                {santri.nama}
              </h4>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                  {santri.gender === 'L' ? 'LAKI-LAKI' : 'PEREMPUAN'}
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-extrabold text-tertiary">
                  SANTRI {santri.status_santri}
                </span>
              </div>
            </div>
            <div className="text-left sm:text-right text-xs text-white/90 space-y-0.5">
              <p>
                NIS: <strong className="font-mono">{santri.nis}</strong>
              </p>
              <p>
                Kelas: <strong>{kelasNama}</strong>
              </p>
              <p>
                Asrama: <strong>{asramaNama}</strong>
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-white/15 pt-3 text-xs text-white/85">
            <span>
              NIK: <strong className="font-mono text-white">{santri.nik || '-'}</strong>
            </span>
            <span>
              No. KK: <strong className="font-mono text-white">{santri.no_kk || '-'}</strong>
            </span>
          </div>
        </div>

        {!santri.is_valid && santri.residu_notes.length > 0 && (
          <div className="rounded-base border border-warning/30 bg-warning-bg p-3 text-xs text-warning-text">
            <p className="font-bold">Catatan Kolom Residu:</p>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {santri.residu_notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        <Tabs
          activeId={tab}
          onChange={(id) => setTab(id as 'biodata' | 'riwayat' | 'modul')}
          items={[
            {
              id: 'biodata',
              label: '6 Blok Biodata',
              icon: <User className="h-4 w-4" />,
            },
            {
              id: 'riwayat',
              label: 'Riwayat Perubahan',
              badge: logs.length,
              icon: <History className="h-4 w-4" />,
            },
            {
              id: 'modul',
              label: 'Ringkasan Lintas Modul',
              icon: <Layers className="h-4 w-4" />,
            },
          ]}
        />

        {tab === 'biodata' && (
          <div className="space-y-5">
            {/* 1. IDENTITAS SANTRI */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                1. Identitas Santri
              </h5>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <FieldRow label="NIS (8 Digit)" value={santri.nis} invalid={!nisValid} />
                <FieldRow label="Nama Lengkap" value={santri.nama} />
                <FieldRow
                  label="Tempat, Tanggal Lahir"
                  value={`${santri.tempat_lahir || '-'}, ${formatTanggalID(santri.tanggal_lahir)}`}
                />
                <FieldRow
                  label="Jenis Kelamin"
                  value={santri.gender === 'L' ? 'Laki-laki (PUTRA)' : 'Perempuan (PUTRI)'}
                />
                <FieldRow
                  label="Anak Ke / Jumlah Saudara"
                  value={`${santri.anak_ke ?? '-'} / ${santri.jumlah_saudara ?? '-'}`}
                />
                <FieldRow label="NIK (16 Digit)" value={santri.nik} invalid={!nikValid} />
                <FieldRow label="No. KK (16 Digit)" value={santri.no_kk} invalid={!kkValid} />
              </div>
            </section>

            {/* 2. KEPESANTRENAN */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                2. Kepesantrenan
              </h5>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <FieldRow
                  label="Tanggal Masuk / Registrasi"
                  value={formatTanggalID(santri.tanggal_masuk)}
                />
                <FieldRow label="Kelas Diniyah" value={kelasNama} />
                <FieldRow label="Asrama Kesantrian" value={asramaNama} />
              </div>
            </section>

            {/* 3. KELEMBAGAAN FORMAL */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                3. Kelembagaan Formal
              </h5>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <FieldRow label="Jenjang Pendidikan" value={santri.jenjang_formal} />
                <FieldRow label="NISN (10 Digit Kondisional)" value={santri.nisn} invalid={!nisnValid} />
                <FieldRow label="Kelas Formal" value={santri.kelas_formal} />
                <FieldRow label="Asal Sekolah" value={santri.asal_sekolah} />
                <FieldRow label="NPSN Asal" value={santri.npsn_asal} />
                <FieldRow label="Alamat Sekolah Asal" value={santri.alamat_sekolah_asal} />
              </div>
            </section>

            {/* 4. ALAMAT LENGKAP */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                4. Alamat Lengkap
              </h5>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <FieldRow label="Jalan / Dusun" value={santri.alamat_jalan} />
                <FieldRow label="RT / RW" value={santri.rt_rw} />
                <FieldRow label="Desa / Kelurahan" value={santri.desa_kelurahan} />
                <FieldRow label="Kecamatan" value={santri.kecamatan} />
                <FieldRow label="Kabupaten / Kota" value={santri.kabupaten_kota} />
                <FieldRow label="Provinsi" value={santri.provinsi} />
              </div>
            </section>

            {/* 5. DATA ORANG TUA / WALI */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                5. Data Orang Tua / Wali
              </h5>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <FieldRow label="Nama Ayah" value={santri.nama_ayah} />
                <FieldRow label="Nama Ibu" value={santri.nama_ibu} />
                <FieldRow label="Nama Wali" value={santri.nama_wali} />
                <FieldRow label="Pekerjaan Wali" value={santri.pekerjaan_wali} />
                <FieldRow label="Penghasilan Wali" value={santri.penghasilan_wali} />
                <FieldRow label="No. WA Aktif Wali" value={santri.no_wa_wali} invalid={!waValid} />
              </div>
            </section>

            {/* 6. DATA PENDUKUNG LAINNYA */}
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                6. Data Pendukung Lainnya
              </h5>
              <FieldRow label="Catatan Khusus / Tambahan" value={santri.catatan_lainnya} />
            </section>
          </div>
        )}

        {tab === 'riwayat' && (
          logs.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat perubahan tercatat"
              description="Aktivitas ubah data, verifikasi, atau mutasi akan tampil di sini."
            />
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="rounded-base border border-line bg-canvas p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-primary">{l.aksi}</span>
                    <span className="text-[11px] text-muted">
                      {formatTanggalWaktuWIB(l.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-ink">{l.detail}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Oleh: {l.actor_nama} ({l.role})
                  </p>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'modul' && cross && (
          <div className="space-y-3">
            {!canSeePembayaran && !canSeeTabungan && !canSeeKeamanan ? (
              <div className="rounded-base border border-line bg-canvas p-4 text-xs text-muted">
                Ringkasan keuangan (Pembayaran, Tabungan) dan Keamanan hanya
                ditampilkan untuk role divisi terkait atau Super Admin.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {canSeePembayaran && (
                  <div className="rounded-card border border-line bg-canvas p-4">
                    <p className="text-xs font-semibold text-muted">
                      Tunggakan Pendidikan Terbuka
                    </p>
                    <p className="mt-1 text-base font-extrabold text-ink">
                      {cross.tunggakanCount} Tagihan (
                      <MoneyText amount={cross.tunggakanNominal} tone="danger" />)
                    </p>
                  </div>
                )}
                {canSeeTabungan && (
                  <div className="rounded-card border border-line bg-canvas p-4">
                    <p className="text-xs font-semibold text-muted">
                      Saldo Tabungan Santri
                    </p>
                    <p className="mt-1 text-base font-extrabold text-primary">
                      {cross.saldoTabungan !== null ? (
                        <MoneyText amount={cross.saldoTabungan} tone="primary" />
                      ) : (
                        'Belum buka buku tabungan'
                      )}
                    </p>
                  </div>
                )}
                {canSeeKeamanan && (
                  <>
                    <div className="rounded-card border border-line bg-canvas p-4">
                      <p className="text-xs font-semibold text-muted">
                        Catatan Pelanggaran
                      </p>
                      <p className="mt-1 text-base font-extrabold text-ink">
                        {cross.pelanggaranCount} Catatan
                      </p>
                    </div>
                    <div className="rounded-card border border-line bg-canvas p-4">
                      <p className="text-xs font-semibold text-muted">
                        Status Perizinan Terakhir
                      </p>
                      <div className="mt-1">
                        {cross.statusIzinTerakhir ? (
                          <StatusBadge status={cross.statusIzinTerakhir} />
                        ) : (
                          <span className="text-sm font-bold text-ink">
                            Di Pesantren
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
