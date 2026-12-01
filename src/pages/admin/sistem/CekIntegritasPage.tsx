import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  HeroCard,
  SectionHeader,
  StatusBadge,
} from '@/components/shared';
import {
  integritasService,
  type IntegrityIssue,
  type IntegrityScanReport,
} from '@/services/integritas.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import { formatTanggalWaktuWIB } from '@/utils/formatters';

export const CekIntegritasPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<IntegrityScanReport | null>(null);
  const [fixingTarget, setFixingTarget] = useState<IntegrityIssue | null>(null);
  const [fixing, setFixing] = useState(false);

  const runScan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await integritasService.scanAll();
      setReport(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  const handleConfirmFix = async () => {
    if (!fixingTarget) return;
    setFixing(true);
    try {
      const updated = await integritasService.fixIssue(
        fixingTarget.id,
        adminSession
      );
      showToast({
        type: 'success',
        title: `Perbaikan selesai (${updated} baris diperbarui)`,
      });
      setFixingTarget(null);
      await runScan();
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'Gagal memperbaiki data',
      });
    } finally {
      setFixing(false);
    }
  };

  return (
    <div className="space-y-6">
      <HeroCard
        title="Alat Cek Integritas Data"
        subtitle="Pemindai konsistensi relasi santri, kelas, tagihan, saldo tabungan, setoran, dan counter dokumen."
        badge="Super Admin"
        action={
          <Button
            variant="accent"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            loading={loading}
            onClick={() => void runScan()}
          >
            Pindai Ulang
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Status Pemindaian</p>
            <p className="mt-1 text-lg font-extrabold text-white">
              {loading
                ? 'Memindai...'
                : report?.totalIssues === 0
                  ? 'SEHAT (0 Masalah)'
                  : `${report?.totalIssues ?? 0} Temuan`}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Aturan Diperiksa</p>
            <p className="mt-1 text-lg font-extrabold text-white">
              8 Pemeriksaan
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-xs text-white/80">Terakhir Dipindai</p>
            <p className="mt-1 text-sm font-bold text-white">
              {report ? formatTanggalWaktuWIB(report.scannedAt) : '-'}
            </p>
          </div>
        </div>
      </HeroCard>

      <SectionHeader
        title="Hasil Pemindaian Integritas"
        description="Temuan yang bertanda Dapat Diperbaiki Otomatis akan memicu pencatatan Log Aktivitas."
      />

      {loading ? (
        <Card>
          <p className="py-8 text-center text-sm text-muted">
            Memeriksa konsistensi seluruh koleksi data...
          </p>
        </Card>
      ) : !report || report.issues.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-10 w-10 text-primary" />}
          title="Seluruh Data Konsisten"
          description="Tidak ditemukan ketidaksinkronan antara tagihan, item pembayaran, saldo tabungan, relasi santri-kelas, maupun counter dokumen."
        />
      ) : (
        <div className="space-y-3">
          {report.issues.map((issue) => (
            <Card key={issue.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {issue.kode}
                      </span>
                      <h4 className="text-sm font-extrabold text-tertiary">
                        {issue.judul}
                      </h4>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {issue.deskripsi}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  status={issue.severity}
                  label={`${issue.severity} • ${issue.count} item`}
                  variant={
                    issue.severity === 'KRITIS'
                      ? 'danger'
                      : issue.severity === 'TINGGI'
                        ? 'warning'
                        : 'info'
                  }
                />
              </div>

              {issue.samples.length > 0 && (
                <div className="rounded-xl bg-canvas p-2.5 text-xs">
                  <p className="font-bold text-muted mb-1">Sampel Temuan:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-ink font-mono text-[11px]">
                    {issue.samples.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  {issue.fixable ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      Dapat diperbaiki otomatis
                    </>
                  ) : (
                    'Memerlukan peninjauan manual oleh Super Admin'
                  )}
                </span>
                {issue.fixable && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Wrench className="h-3.5 w-3.5" />}
                    onClick={() => setFixingTarget(issue)}
                  >
                    Perbaiki Temuan
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(fixingTarget)}
        onClose={() => setFixingTarget(null)}
        onConfirm={() => void handleConfirmFix()}
        loading={fixing}
        title="Konfirmasi Perbaikan Data"
        description={
          fixingTarget
            ? `Sistem akan memperbaiki ${fixingTarget.count} item pada "${fixingTarget.judul}" dan mencatatnya ke Log Aktivitas. Lanjutkan?`
            : ''
        }
        confirmLabel="Ya, Perbaiki Sekarang"
      />
    </div>
  );
};
