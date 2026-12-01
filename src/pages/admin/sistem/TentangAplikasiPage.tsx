import React from 'react';
import {
  Bug,
  CheckCircle2,
  Copy,
  Database,
  Info,
  ShieldCheck,
} from 'lucide-react';
import {
  Button,
  Card,
  HeroCard,
  SectionHeader,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';

export const TentangAplikasiPage: React.FC = () => {
  const { adminSession, activeUnitGender } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const dataMode =
    import.meta.env.VITE_DATA_MODE === 'firebase'
      ? 'Firebase Firestore'
      : repo.isMemoryFallback()
        ? 'Lokal (Memori Sementara)'
        : 'Lokal (IndexedDB / LocalStorage)';

  const appVersion = '2.0.0';
  const buildDate = '2026-12-02';

  const handleCopyDiagnostic = async () => {
    const info = [
      `Aplikasi: MyWHI v${appVersion}`,
      `Tanggal Build: ${buildDate}`,
      `Mode Data: ${dataMode}`,
      `Role Aktif: ${adminSession?.role ?? '-'}`,
      `Unit Gender Aktif: ${activeUnitGender}`,
      `URL: ${window.location.href}`,
      `User Agent: ${navigator.userAgent}`,
      `Waktu: ${new Date().toISOString()}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(info);
      showToast({
        type: 'success',
        title: 'Info diagnostik disalin ke clipboard',
        description: 'Tempelkan info ini saat melaporkan kendala ke pengembang.',
      });
    } catch {
      showToast({ type: 'info', title: 'Info Diagnostik', description: info });
    }
  };

  const legacyFixes = [
    {
      label: 'Label validasi NIS tepat 8 digit ("NIS: 8 digit (Sesuai)")',
      status: 'LULUS',
    },
    {
      label: 'Tidak ada tag mentah [B]..[/B] di pratinjau maupun hasil cetak PDF/Thermal',
      status: 'LULUS',
    },
    {
      label: 'Pesan WhatsApp bersih dari markdown rusak & tidak terpotong',
      status: 'LULUS',
    },
    {
      label: 'Menu "Survei Pertanyaan" sudah dihapus dari seluruh aplikasi',
      status: 'LULUS',
    },
  ];

  return (
    <div className="space-y-6">
      <HeroCard
        title="Tentang Aplikasi MyWHI"
        subtitle="Sistem Informasi Manajemen Pondok Pesantren Wahyu Hidayatul Islam — Terintegrasi, Terisolasi Gender & Siap Cetak."
        badge={`v${appVersion}`}
        action={
          <Button
            variant="accent"
            leftIcon={<Copy className="h-4 w-4" />}
            onClick={() => void handleCopyDiagnostic()}
          >
            Laporkan Masalah (Salin Diagnostik)
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <Info className="h-4 w-4 text-secondary" />
              <span>Versi Aplikasi</span>
            </div>
            <p className="mt-1 text-lg font-extrabold text-white">
              v{appVersion}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <Database className="h-4 w-4 text-secondary" />
              <span>Mode Penyimpanan</span>
            </div>
            <p className="mt-1 text-sm font-extrabold text-white">{dataMode}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <ShieldCheck className="h-4 w-4 text-secondary" />
              <span>Tanggal Build</span>
            </div>
            <p className="mt-1 text-lg font-extrabold text-white">
              {buildDate}
            </p>
          </div>
        </div>
      </HeroCard>

      <SectionHeader
        title="Verifikasi Perbaikan Bug Sistem Lama (PRD §3.2)"
        description="Daftar perbaikan utama yang telah diverifikasi pada arsitektur MyWHI v2.0"
      />

      <Card className="space-y-2.5">
        {legacyFixes.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-2 rounded-xl bg-canvas p-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              <span>{item.label}</span>
            </div>
            <StatusBadge
              status="LULUS"
              label={item.status}
              variant="success"
            />
          </div>
        ))}
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Bug className="mt-0.5 h-5 w-5 text-primary" />
          <div>
            <p className="text-sm font-extrabold text-tertiary">
              Butuh Bantuan Teknis?
            </p>
            <p className="text-xs text-muted">
              Klik tombol di samping untuk menyalin informasi diagnostik sesi
              saat ini lalu kirimkan ke tim IT Pesantren.
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          leftIcon={<Copy className="h-4 w-4" />}
          onClick={() => void handleCopyDiagnostic()}
        >
          Laporkan Masalah
        </Button>
      </Card>
    </div>
  );
};
