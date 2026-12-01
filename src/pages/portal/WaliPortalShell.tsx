import React, { useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  LogOut,
  PlusCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import {
  Button,
  Card,
  HeroCard,
  Logo,
  Modal,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import type { Kelas, Notifikasi } from '@/types';
import { formatTanggalWaktuWIB, toUpperName } from '@/utils/formatters';

export const WaliPortalLayout: React.FC = () => {
  const navigate = useNavigate();
  const {
    waliSession,
    waliAccounts,
    switchWaliAccount,
    logoutWali,
    logoutAllWali,
  } = useAuthStore();

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [kelasMap, setKelasMap] = useState<Map<string, string>>(new Map());
  const [notifs, setNotifs] = useState<Notifikasi[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!waliSession) return;
    let unsub: (() => void) | undefined;

    void (async () => {
      await repo.init();
      const kls = await repo.list('kelas');
      setKelasMap(new Map(kls.map((k: Kelas) => [k.id, k.nama_kelas])));

      unsub = repo.subscribe('notifikasi', (all) => {
        const mine = all
          .filter(
            (n) =>
              n.penerima_tipe === 'WALI' &&
              n.penerima_id === waliSession.santri_id
          )
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        setNotifs(mine);
      });
    })();

    return () => {
      unsub?.();
    };
  }, [waliSession]);

  if (!waliSession) {
    return <Navigate to="/portal/login" replace />;
  }

  const unreadCount = notifs.filter((n) => !n.dibaca).length;
  const kelasNama = kelasMap.get(waliSession.kelas_id) ?? '-';

  const handleMarkAllRead = async () => {
    const unread = notifs.filter((n) => !n.dibaca);
    if (unread.length === 0) return;
    await repo.batchWrite(
      unread.map((n) => ({
        type: 'update',
        collection: 'notifikasi',
        id: n.id,
        patch: { dibaca: true },
      }))
    );
  };

  return (
    <div className="min-h-screen bg-canvas pb-24">
      <header className="sticky top-0 z-30 glass-header border-b border-line">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Logo variant="mark" size="sm" />
            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              className="text-left min-w-0 group"
              title="Ganti Santri"
            >
              <div className="flex items-center gap-1">
                <p className="truncate text-xs font-extrabold text-tertiary group-hover:text-primary">
                  {toUpperName(waliSession.nama)}
                </p>
                <ChevronDown className="h-3.5 w-3.5 text-muted shrink-0" />
              </div>
              <p className="truncate text-[11px] text-muted">
                {kelasNama} • NIS {waliSession.nis}
              </p>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              title={isOnline ? 'Online' : 'Offline'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border ${
                isOnline
                  ? 'border-primary/20 bg-success-bg text-primary'
                  : 'border-critical/20 bg-critical-bg text-critical'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
            </span>

            <button
              type="button"
              aria-label="Notifikasi"
              onClick={() => setNotifOpen(true)}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-ink hover:bg-hover"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-critical px-1 text-[10px] font-extrabold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <Button
              size="sm"
              variant="ghost"
              aria-label="Keluar"
              onClick={() => void logoutWali()}
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-4 space-y-4">
        <Outlet />
      </main>

      <MobileBottomNav />

      {/* MODAL NOTIFIKASI */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifikasi Portal Wali"
        subtitle={`${unreadCount} notifikasi belum dibaca`}
        size="md"
      >
        <div className="space-y-3">
          {unreadCount > 0 && (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
                onClick={() => void handleMarkAllRead()}
              >
                Tandai Semua Dibaca
              </Button>
            </div>
          )}

          {notifs.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">
              Belum ada notifikasi terbaru.
            </p>
          ) : (
            <div className="divide-y divide-line rounded-base border border-line">
              {notifs.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    if (!n.dibaca) {
                      await repo.update('notifikasi', n.id, { dibaca: true });
                    }
                    setNotifOpen(false);
                    if (n.tautan) navigate(n.tautan);
                  }}
                  className={`w-full text-left p-3 hover:bg-hover/60 transition-colors ${
                    !n.dibaca ? 'bg-hover/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink">
                      {n.judul}
                    </span>
                    {!n.dibaca && (
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5">{n.isi}</p>
                  <p className="text-[10px] text-muted mt-1">
                    {formatTanggalWaktuWIB(n.created_at)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL GANTI SANTRI / MULTI-ANAK */}
      <Modal
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        title="Ganti Santri / Kelola Sesi"
        subtitle="Wali dengan lebih dari satu santri dapat berpindah cepat tanpa mengetik ulang NIS."
        size="sm"
      >
        <div className="space-y-3">
          <div className="space-y-2">
            {waliAccounts.map((acc) => {
              const active = acc.santri_id === waliSession.santri_id;
              return (
                <button
                  key={acc.santri_id}
                  type="button"
                  onClick={() => {
                    switchWaliAccount(acc.santri_id);
                    setSwitcherOpen(false);
                  }}
                  className={`w-full rounded-card border p-3 text-left flex items-center justify-between ${
                    active
                      ? 'border-primary bg-hover/60'
                      : 'border-line bg-card hover:bg-hover/40'
                  }`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-ink">
                      {toUpperName(acc.nama)}
                    </p>
                    <p className="text-[11px] text-muted">
                      NIS {acc.nis} • {kelasMap.get(acc.kelas_id) ?? '-'}
                    </p>
                  </div>
                  {active && <StatusBadge status="AKTIF" label="Aktif" />}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 pt-2 border-t border-line">
            <Link to="/portal/login?add=1" onClick={() => setSwitcherOpen(false)}>
              <Button
                variant="ghost"
                fullWidth
                size="sm"
                leftIcon={<PlusCircle className="h-4 w-4" />}
              >
                Tambah Akun Santri Lainnya
              </Button>
            </Link>
            <Button
              variant="danger"
              fullWidth
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={async () => {
                setSwitcherOpen(false);
                await logoutAllWali();
              }}
            >
              Keluar dari Semua Akun
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export const WaliMenuPlaceholderPage: React.FC<{
  menuTitle: string;
  stage: string;
  description: string;
}> = ({ menuTitle, stage, description }) => {
  const waliSession = useAuthStore((s) => s.waliSession);

  return (
    <div className="space-y-4">
      {waliSession && (
        <HeroCard
          badge={`NIS ${waliSession.nis} • Unit ${waliSession.unit_gender}`}
          title={waliSession.nama}
          subtitle="Portal Wali Santri Pondok Pesantren Wahyu Hidayatul Islam"
        />
      )}
      <Card className="p-6 text-center space-y-2.5">
        <StatusBadge status="MENUNGGU" label={`Jadwal: ${stage}`} />
        <h2 className="text-lg font-extrabold text-tertiary">{menuTitle}</h2>
        <p className="text-xs text-muted leading-relaxed">{description}</p>
      </Card>
    </div>
  );
};
