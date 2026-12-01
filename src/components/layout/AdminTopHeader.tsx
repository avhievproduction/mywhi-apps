import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  KeyRound,
  LogOut,
  Menu,
  Printer,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getRoleConfig } from '@/config/rbac.config';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import { Avatar, Logo, UnitSwitcher } from '../shared';
import { AdminGlobalSearchModal } from './AdminGlobalSearchModal';
import { AdminNotifModal, useAdminQueueAlerts } from './AdminNotifModal';

export interface AdminTopHeaderProps {
  namaPesantren: string;
  logoUrl?: string;
  onOpenMobileMenu: () => void;
}

export const AdminTopHeader: React.FC<AdminTopHeaderProps> = ({
  namaPesantren,
  logoUrl,
  onOpenMobileMenu,
}) => {
  const {
    adminSession,
    activeUnitGender,
    setActiveUnitGender,
    logoutAdmin,
  } = useAuthStore();
  const { status: printerStatus, errorMessage, reconnectStub } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { alerts, totalCount } = useAdminQueueAlerts();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!adminSession) return null;

  const roleCfg = getRoleConfig(adminSession.role);

  const handlePrinterClick = () => {
    reconnectStub();
    showToast({
      type: 'info',
      title: 'Status Printer Thermal 58mm',
      description:
        errorMessage ??
        'Koneksi Web Bluetooth ESC/POS disiapkan pada Tahap 2 (Hardware Lab).',
    });
  };

  return (
    <header className="sticky top-0 z-30 glass-header border-b border-line">
      <div className="mx-auto flex min-h-[64px] max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Buka menu navigasi"
            className="inline-flex h-10 w-10 items-center justify-center rounded-base border border-line bg-card text-ink hover:bg-hover lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden">
              <Logo variant="mark" size="sm" src={logoUrl} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-tertiary sm:text-base">
                {namaPesantren}
              </h1>
              <p className="truncate text-[11px] font-medium text-muted">
                Divisi {roleCfg.division} • {roleCfg.label}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* UnitSwitcher HANYA untuk KEAMANAN_UMUM, PEMBAYARAN_UMUM, TABUNGAN_UMUM */}
          {roleCfg.needsUnitSwitcher && (
            <UnitSwitcher
              value={activeUnitGender}
              onChange={setActiveUnitGender}
            />
          )}

          {/* Indikator Printer Thermal Bluetooth khusus role Pembayaran, Tabungan, Keamanan (dan Super Admin) */}
          {roleCfg.usesThermalPrinter && (
            <button
              type="button"
              onClick={handlePrinterClick}
              title="Klik untuk menyambungkan ulang printer thermal 58mm"
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                printerStatus === 'terhubung'
                  ? 'border-primary/25 bg-success-bg text-success-text'
                  : 'border-warning/30 bg-warning-bg text-warning-text hover:brightness-95'
              }`}
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {printerStatus === 'terhubung'
                  ? 'Printer: Terhubung'
                  : printerStatus === 'menyambung'
                    ? 'Printer: Menyambung...'
                    : 'Printer: Belum Terhubung'}
              </span>
            </button>
          )}

          {/* Indikator Online / Offline */}
          <span
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              isOnline
                ? 'border-primary/20 bg-success-bg text-success-text'
                : 'border-critical/25 bg-critical-bg text-critical-text'
            }`}
          >
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </span>

          {/* Kartu Profil Aktif */}
          <div className="hidden sm:flex items-center gap-2 rounded-card border border-line bg-card px-2.5 py-1">
            <Avatar name={adminSession.nama_tampil} size="sm" />
            <div className="max-w-[140px] leading-tight">
              <p className="truncate text-xs font-bold text-ink">
                {adminSession.nama_tampil}
              </p>
              <p className="truncate text-[10px] font-semibold text-primary">
                {roleCfg.shortLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Pencarian Global (Ctrl+K)"
            aria-label="Pencarian Global"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-base border border-line bg-card px-2.5 py-1 text-xs font-semibold text-muted hover:bg-hover hover:text-primary"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Cari</span>
            <kbd className="hidden lg:inline rounded bg-canvas px-1.5 py-0.5 text-[10px] font-mono text-muted">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            title="Pusat Notifikasi & Antrean"
            aria-label="Pusat Notifikasi"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-base border border-line bg-card text-muted hover:bg-hover hover:text-primary"
          >
            <Bell className="h-4 w-4" />
            {totalCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-critical px-1 text-[10px] font-extrabold text-white">
                {totalCount > 99 ? '99+' : totalCount}
              </span>
            )}
          </button>

          <Link
            to="/admin/ubah-sandi"
            title="Ubah Kata Sandi"
            aria-label="Ubah Kata Sandi"
            className="inline-flex h-9 w-9 items-center justify-center rounded-base border border-line bg-card text-muted hover:bg-hover hover:text-primary"
          >
            <KeyRound className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => void logoutAdmin()}
            aria-label="Keluar dari sistem"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-base border border-critical/25 bg-critical-bg/70 px-3 py-1.5 text-xs font-bold text-critical-text hover:bg-critical hover:text-white transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>
      <AdminGlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
      <AdminNotifModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        alerts={alerts}
      />
    </header>
  );
};
