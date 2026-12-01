import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudUpload,
  Database,
  FileCode2,
  RefreshCw,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  HeroCard,
  SectionHeader,
  StatusBadge,
} from '@/components/shared';
import { isFirebaseConfigured } from '@/config/firebase.config';
import {
  migrasiService,
  type CollectionPreviewCount,
} from '@/services/migrasi.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';

export const MigrasiFirebasePage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [counts, setCounts] = useState<CollectionPreviewCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [exportingSql, setExportingSql] = useState(false);

  const firebaseReady = isFirebaseConfigured();

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await migrasiService.previewLocalCounts();
      setCounts(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const totalDocs = counts.reduce((sum, c) => sum + c.count, 0);

  const handleMigrate = async () => {
    setConfirmOpen(false);
    setMigrating(true);
    setProgress(0);
    setProgressMsg('Memulai migrasi...');
    try {
      const res = await migrasiService.migrateLocalToFirebase({
        session: adminSession,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setProgressMsg(msg);
        },
      });
      showToast({
        type: 'success',
        title: `Migrasi berhasil (${res.totalMigrated} dokumen, ${res.storageUploaded} gambar)`,
        description: `Restore Point ${res.restorePointId} otomatis dibuat sebelum migrasi.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Migrasi gagal',
      });
    } finally {
      setMigrating(false);
    }
  };

  const handleExportMySQL = async () => {
    setExportingSql(true);
    try {
      const { sql, rowCount } =
        await migrasiService.generateMySQLInsertScript();
      const blob = new Blob([sql], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mywhi_mysql_export_${new Date().toISOString().slice(0, 10)}.sql`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({
        type: 'success',
        title: `Berhasil mengekspor ${rowCount} baris SQL INSERT untuk MySQL`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal ekspor SQL',
      });
    } finally {
      setExportingSql(false);
    }
  };

  return (
    <div className="space-y-6">
      <HeroCard
        title="Migrasi Firebase & Ekspor MySQL"
        subtitle="Salin data lokal ke Firestore + Storage dengan backup Restore Point otomatis, atau ekspor skrip SQL INSERT untuk migrasi MySQL."
        badge="Super Admin"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              leftIcon={<FileCode2 className="h-4 w-4" />}
              loading={exportingSql}
              onClick={() => void handleExportMySQL()}
            >
              Ekspor SQL MySQL
            </Button>
            <Button
              variant="accent"
              leftIcon={<CloudUpload className="h-4 w-4" />}
              disabled={!firebaseReady || migrating}
              loading={migrating}
              onClick={() => setConfirmOpen(true)}
            >
              Salin Data Lokal ke Firebase
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Total Dokumen Lokal</p>
            <p className="mt-1 text-lg font-extrabold text-white">
              {totalDocs.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Status Konfigurasi Firebase</p>
            <p className="mt-1 text-sm font-extrabold text-white">
              {firebaseReady ? 'Siap (Env Lengkap)' : 'Belum Dikonfigurasi'}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Keamanan Migrasi</p>
            <p className="mt-1 text-sm font-bold text-white">
              Auto Restore Point + Strip password_hash
            </p>
          </div>
        </div>
      </HeroCard>

      {migrating && (
        <Card className="space-y-2 border-primary/30 bg-primary-soft/30">
          <div className="flex items-center justify-between text-xs font-bold text-tertiary">
            <span>{progressMsg}</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </Card>
      )}

      <SectionHeader
        title="Pratinjau Jumlah Dokumen per Koleksi"
        description="Ringkasan koleksi lokal yang siap disalin ke Firebase atau diekspor ke MySQL"
        action={
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void loadPreview()}
          >
            Muat Ulang
          </Button>
        }
      />

      {loading ? (
        <Card>
          <p className="py-8 text-center text-sm text-muted">
            Menghitung dokumen lokal...
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {counts.map((c) => (
            <Card
              key={c.collection}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Database className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate font-mono text-xs font-semibold text-ink">
                  {c.collection}
                </span>
              </div>
              <StatusBadge
                status="COUNT"
                label={`${c.count}`}
                variant={c.count > 0 ? 'success' : 'neutral'}
              />
            </Card>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void handleMigrate()}
        title="Konfirmasi Migrasi ke Firebase"
        description={`Sistem akan membuat Restore Point otomatis, menyalin ${totalDocs} dokumen ke Firestore, mengunggah gambar ke Storage, dan menghapus password_hash sebelum diunggah. Lanjutkan?`}
        confirmLabel="Ya, Mulai Migrasi"
      />
    </div>
  );
};
