import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  History,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  ConfirmModal,
  HeroCard,
  RadioCardGroup,
  SectionHeader,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import {
  ALL_MODULE_CATEGORIES,
  MODULE_COLLECTION_MAP,
  type MyWhiBackupPayload,
  sistemService,
} from '@/services/sistem.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { ModuleCategory, RestorePoint } from '@/types';
import { formatTanggalWaktuWIB } from '@/utils/formatters';

const MODULE_LABELS: Record<ModuleCategory, string> = {
  DATA_MASTER: 'Data Master (Lembaga, Sarpras, Pengurus, Guru, Kelas, Santri)',
  AKADEMIK: 'Akademik (Tahun Ajaran, Sesi Jam, Jadwal, Syarat Ujian, Rapor)',
  KEAMANAN: 'Keamanan & Ketertiban (Perizinan, Pelanggaran, Denda)',
  PEMBAYARAN: 'Pembayaran (Master Biaya, Tagihan, Transaksi, Beasiswa, Setoran)',
  TABUNGAN: 'Tabungan Santri (Rekening, Mutasi, Pengajuan Setor)',
  INFORMASI: 'Informasi & Layanan (Berita, Pengumuman, Kalender, Pengaduan, Doa)',
  SISTEM: 'Sistem & Pengaturan (Users, Log, Pengaturan, Counter, Notifikasi)',
};

export const BackupRestorePage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedModules, setSelectedModules] = useState<ModuleCategory[]>(
    ALL_MODULE_CATEGORIES
  );
  const [restorePoints, setRestorePoints] = useState<RestorePoint[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);

  // Restore state
  const [parsedBackup, setParsedBackup] = useState<MyWhiBackupPayload | null>(
    null
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [restoreBusy, setRestoreBusy] = useState(false);

  // Rollback confirm
  const [rollbackTarget, setRollbackTarget] = useState<RestorePoint | null>(
    null
  );

  const loadRestorePoints = useCallback(async () => {
    const list = await repo.list('restore_points', {
      orderBy: { field: 'created_at', direction: 'desc' },
    });
    setRestorePoints(list);
  }, []);

  useEffect(() => {
    void loadRestorePoints();
  }, [loadRestorePoints]);

  const isFullSelected =
    selectedModules.length === ALL_MODULE_CATEGORIES.length;

  const toggleModule = (mod: ModuleCategory, checked: boolean) => {
    setSelectedModules((prev) =>
      checked
        ? Array.from(new Set([...prev, mod]))
        : prev.filter((x) => x !== mod)
    );
  };

  const handleDownloadBackup = async () => {
    if (selectedModules.length === 0) {
      showToast({
        type: 'warning',
        title: 'Pilih minimal 1 kategori modul untuk dibackup',
      });
      return;
    }
    setBackupBusy(true);
    try {
      const payload = await sistemService.createBackupPayload(
        selectedModules,
        adminSession
      );
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MyWHI_Backup_${
        isFullSelected ? 'FULL' : 'MODULAR'
      }_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({
        type: 'success',
        title: 'Backup JSON berhasil diunduh',
        description: `Checksum: ${payload.checksum_sha256.slice(0, 14)}...`,
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUploadJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError(null);
    setParsedBackup(null);
    try {
      const text = await file.text();
      const valid = await sistemService.validateBackupJson(text);
      setParsedBackup(valid);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Gagal membaca berkas JSON.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="SISTEM & PEMULIHAN DATA (SUPER ADMIN)"
        title="Backup & Restore JSON Modular + Restore Point"
        subtitle="Cadangkan seluruh basis data atau modul tertentu dengan verifikasi checksum SHA-256. Setiap proses Restore otomatis membuat Restore Point terlebih dahulu."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* PANEL KIRI: BACKUP MODULAR */}
        <Card className="lg:col-span-6 space-y-4">
          <SectionHeader
            title="1. Ekspor Backup JSON Modular"
            description="Centang kategori modul yang ingin dicadangkan."
          />

          <div className="rounded-base border border-warning/30 bg-warning-bg/50 p-3 flex items-start gap-2.5 text-xs text-warning-text">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Gambar (foto santri, bukti transfer, berita) yang tersimpan sebagai Data URL ikut dimasukkan ke dalam berkas JSON sehingga ukuran file dapat membesar.
            </span>
          </div>

          <div className="rounded-base border border-line p-3 space-y-2.5">
            <Checkbox
              label="Backup Penuh (Seluruh 7 Kategori Modul)"
              checked={isFullSelected}
              onChange={(e) =>
                setSelectedModules(
                  e.target.checked ? ALL_MODULE_CATEGORIES : []
                )
              }
            />
            <div className="border-t border-line pt-2.5 space-y-2">
              {ALL_MODULE_CATEGORIES.map((mod) => (
                <Checkbox
                  key={mod}
                  label={MODULE_LABELS[mod]}
                  description={`${MODULE_COLLECTION_MAP[mod].length} koleksi data`}
                  checked={selectedModules.includes(mod)}
                  onChange={(e) => toggleModule(mod, e.target.checked)}
                />
              ))}
            </div>
          </div>

          <Button
            variant="primary"
            className="w-full"
            loading={backupBusy}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void handleDownloadBackup()}
          >
            Unduh Backup JSON ({selectedModules.length} Modul)
          </Button>
        </Card>

        {/* PANEL KANAN: RESTORE JSON */}
        <Card className="lg:col-span-6 space-y-4">
          <SectionHeader
            title="2. Restore Data dari Berkas JSON"
            description="Validasi struktur & checksum otomatis sebelum menimpa/menggabung data."
          />

          <div className="rounded-base border border-dashed border-line bg-canvas p-5 text-center space-y-2">
            <DatabaseBackup className="h-8 w-8 text-primary mx-auto" />
            <p className="text-xs text-muted">
              Unggah berkas `.json` hasil Backup MyWHI. Berkas yang rusak/dimodifikasi akan ditolak otomatis.
            </p>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Pilih File Backup (.json)
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleUploadJson(e)}
              className="hidden"
            />
          </div>

          {restoreError && (
            <div className="rounded-base border border-critical/35 bg-critical-bg p-3 text-xs font-semibold text-critical">
              {restoreError}
            </div>
          )}

          {parsedBackup && (
            <div className="space-y-4 rounded-card border border-primary/30 bg-hover/40 p-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-primary">
                <CheckCircle2 className="h-5 w-5" /> Checksum Valid — Siap Dipulihkan
              </div>
              <div className="text-xs space-y-1 text-ink">
                <p>
                  Tanggal Backup:{' '}
                  <strong>{formatTanggalWaktuWIB(parsedBackup.exported_at)}</strong>
                </p>
                <p>
                  Dibuat oleh: <strong>{parsedBackup.exported_by}</strong>
                </p>
                <p>
                  Modul:{' '}
                  <strong>{parsedBackup.kategori_modul.join(', ')}</strong>
                </p>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-base border border-line bg-card p-2 text-xs">
                {Object.entries(parsedBackup.counts).map(([col, cnt]) => (
                  <div key={col} className="flex justify-between py-0.5">
                    <span className="font-mono text-muted">{col}</span>
                    <span className="font-bold text-ink">{cnt} dokumen</span>
                  </div>
                ))}
              </div>

              <RadioCardGroup
                name="restore-mode"
                value={restoreMode}
                onChange={(v) => setRestoreMode(v as 'replace' | 'merge')}
                options={[
                  {
                    value: 'replace',
                    title: 'Ganti (Replace)',
                    description:
                      'Menimpa seluruh koleksi yang ada pada file backup.',
                  },
                  {
                    value: 'merge',
                    title: 'Gabung (Merge)',
                    description:
                      'Menambah/memperbarui ID yang sama tanpa menghapus ID lain.',
                  },
                ]}
              />

              <Button
                variant="danger"
                className="w-full"
                loading={restoreBusy}
                onClick={async () => {
                  setRestoreBusy(true);
                  try {
                    const res = await sistemService.executeRestoreBackup({
                      payload: parsedBackup,
                      mode: restoreMode,
                      session: adminSession,
                    });
                    showToast({
                      type: 'success',
                      title: `Restore selesai (${res.imported} dokumen)`,
                      description:
                        'Restore Point otomatis dibuat sebelum penimpaan data.',
                    });
                    setParsedBackup(null);
                    await loadRestorePoints();
                  } finally {
                    setRestoreBusy(false);
                  }
                }}
              >
                Eksekusi Restore (Buat Restore Point Otomatis)
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* RIWAYAT RESTORE POINT */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title="Riwayat Restore Point Otomatis & Manual"
            description="Kembalikan data ke titik aman sebelumnya jika terjadi kesalahan restore atau impor."
          />
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ShieldCheck className="h-4 w-4" />}
            onClick={async () => {
              await sistemService.createRestorePoint({
                label: `Snapshot Manual (${formatTanggalWaktuWIB(new Date())})`,
                tipe: 'MANUAL_BACKUP',
                categories: ALL_MODULE_CATEGORIES,
                session: adminSession,
              });
              showToast({
                type: 'success',
                title: 'Restore Point manual dibuat',
              });
              await loadRestorePoints();
            }}
          >
            + Buat Restore Point Sekarang
          </Button>
        </div>

        {restorePoints.length === 0 ? (
          <p className="text-xs text-muted italic">
            Belum ada Restore Point tersimpan. Restore Point otomatis akan dibuat saat Anda melakukan Restore, Reset Demo, atau Kosongkan Data.
          </p>
        ) : (
          <div className="divide-y divide-line rounded-base border border-line">
            {restorePoints.map((rp) => (
              <div
                key={rp.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    <span className="font-bold text-sm text-ink">
                      {rp.label}
                    </span>
                    <StatusBadge
                      status=""
                      variant={
                        rp.tipe === 'AUTO_PRE_RESTORE' ? 'warning' : 'info'
                      }
                      label={rp.tipe}
                    />
                  </div>
                  <p className="text-xs text-muted">
                    {formatTanggalWaktuWIB(rp.created_at)} • Oleh {rp.created_by}{' '}
                    • Modul: {rp.kategori_modul.join(', ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => {
                      const blob = new Blob([rp.payload_json], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `RestorePoint_${rp.created_at.slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Unduh
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => setRollbackTarget(rp)}
                  >
                    Pulihkan ke Titik Ini
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmModal
        open={Boolean(rollbackTarget)}
        onClose={() => setRollbackTarget(null)}
        title="Pulihkan Data ke Restore Point Ini?"
        description={`Data pada modul (${
          rollbackTarget?.kategori_modul.join(', ') ?? ''
        }) akan dikembalikan ke kondisi "${rollbackTarget?.label ?? ''}". Snapshot keamanan akan dibuat otomatis sebelum rollback.`}
        confirmLabel="Ya, Pulihkan Sekarang"
        onConfirm={async () => {
          if (!rollbackTarget) return;
          const res = await sistemService.restoreFromRestorePoint(
            rollbackTarget.id,
            adminSession
          );
          showToast({
            type: 'success',
            title: `Berhasil dipulihkan (${res.imported} dokumen)`,
          });
          setRollbackTarget(null);
          await loadRestorePoints();
        }}
      />
    </div>
  );
};
