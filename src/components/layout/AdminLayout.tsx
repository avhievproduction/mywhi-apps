import React, { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { canAccessPath, filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { keamananService } from '@/services/keamanan.service';
import {
  INACTIVITY_LIMIT_MS,
  INACTIVITY_WARNING_MS,
  useAuthStore,
} from '@/stores/auth.store';
import { Button, ErrorBoundary, Modal } from '../shared';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopHeader } from './AdminTopHeader';

export const AdminLayout: React.FC = () => {
  const location = useLocation();
  const { adminSession, activeUnitGender, touchActivity, logoutAdmin } = useAuthStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [namaPesantren, setNamaPesantren] = useState(
    'Pondok Pesantren Wahyu Hidayatul Islam'
  );
  const [logoUrl, setLogoUrl] = useState<string>('/logo-mywhi.png');
  const [isFallbackMem, setIsFallbackMem] = useState(false);
  const [inactivityWarnOpen, setInactivityWarnOpen] = useState(false);
  const [sidebarBadges, setSidebarBadges] = useState<Record<string, number>>({});

  useEffect(() => {
    void (async () => {
      await repo.init();
      setIsFallbackMem(repo.isMemoryFallback());
      await keamananService.scanOverdueIzin();
    })();

    const unsubLembaga = repo.subscribe('lembaga_settings', (items) => {
      const latest = items[0];
      if (latest?.nama_pesantren) {
        setNamaPesantren(latest.nama_pesantren);
      }
      if (latest?.logo_url) {
        setLogoUrl(latest.logo_url);
      }
    });

    const unsubIzin = repo.subscribe('keamanan_perizinan', (items) => {
      const currentSession = useAuthStore.getState().adminSession;
      const currentUnit = useAuthStore.getState().activeUnitGender;
      if (!currentSession) return;
      const scoped = filterByRoleScope(items, currentSession.role, currentUnit);
      const alertCount = scoped.filter(
        (i) =>
          i.status === 'MENUNGGU_PERSETUJUAN' ||
          (i.status === 'TERLAMBAT' && !i.waktu_kembali_aktual)
      ).length;
      setSidebarBadges((prev) => ({ ...prev, 'kea-perizinan': alertCount }));
    });

    const unsubVerBayar = repo.subscribe('pembayaran_verifikasi_wali', (items) => {
      const currentSession = useAuthStore.getState().adminSession;
      const currentUnit = useAuthStore.getState().activeUnitGender;
      if (!currentSession) return;
      const scoped = filterByRoleScope(items, currentSession.role, currentUnit);
      const pending = scoped.filter((v) => v.status === 'MENUNGGU').length;
      setSidebarBadges((prev) => ({ ...prev, 'byr-kasir': pending }));
    });

    const refreshTabunganBadge = async () => {
      const currentSession = useAuthStore.getState().adminSession;
      const currentUnit = useAuthStore.getState().activeUnitGender;
      if (!currentSession) return;
      const [rekList, setorList] = await Promise.all([
        repo.list('tabungan_rekening'),
        repo.list('tabungan_pengajuan_setor'),
      ]);
      const scopedRek = filterByRoleScope(rekList, currentSession.role, currentUnit).filter(
        (r) => r.status === 'MENUNGGU_PERSETUJUAN'
      ).length;
      const scopedSetor = filterByRoleScope(
        setorList,
        currentSession.role,
        currentUnit
      ).filter((p) => p.status === 'MENUNGGU').length;
      setSidebarBadges((prev) => ({
        ...prev,
        'tab-nasabah': scopedRek + scopedSetor,
      }));
    };

    const unsubTabRek = repo.subscribe('tabungan_rekening', () => {
      void refreshTabunganBadge();
    });
    const unsubTabSetor = repo.subscribe('tabungan_pengajuan_setor', () => {
      void refreshTabunganBadge();
    });

    const unsubPengaduan = repo.subscribe('pengaduan_saran', (items) => {
      const pendingCount = items.filter((p) => p.status === 'MENUNGGU').length;
      setSidebarBadges((prev) => ({ ...prev, 'inf-pengaduan': pendingCount }));
    });

    // Pemeriksa keterlambatan izin berjalan setiap 60 detik
    const overdueInterval = setInterval(() => {
      void keamananService.scanOverdueIzin();
    }, 60_000);

    return () => {
      unsubLembaga();
      unsubIzin();
      unsubVerBayar();
      unsubTabRek();
      unsubTabSetor();
      unsubPengaduan();
      clearInterval(overdueInterval);
    };
  }, [activeUnitGender]);

  // Auto-logout 30 menit tidak aktif (peringatan 1 menit sebelumnya)
  useEffect(() => {
    if (!adminSession) return;

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'] as const;
    let lastTouch = Date.now();
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouch > 15_000) {
        lastTouch = now;
        touchActivity();
      }
      if (inactivityWarnOpen) {
        setInactivityWarnOpen(false);
      }
    };

    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));

    const interval = setInterval(() => {
      const current = useAuthStore.getState().adminSession;
      if (!current) return;
      const elapsed = Date.now() - new Date(current.last_activity_at).getTime();
      if (elapsed >= INACTIVITY_LIMIT_MS) {
        setInactivityWarnOpen(false);
        void logoutAdmin('Tidak ada aktivitas selama 30 menit');
      } else if (elapsed >= INACTIVITY_WARNING_MS) {
        setInactivityWarnOpen(true);
      }
    }, 10_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
      clearInterval(interval);
    };
  }, [adminSession, touchActivity, logoutAdmin, inactivityWarnOpen]);

  if (!adminSession) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  if (
    adminSession.must_change_password &&
    location.pathname !== '/admin/ubah-sandi'
  ) {
    return <Navigate to="/admin/ubah-sandi" replace />;
  }

  if (!canAccessPath(adminSession.role, location.pathname)) {
    return <Navigate to="/admin/403" replace />;
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <AdminSidebar
        role={adminSession.role}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        badges={sidebarBadges}
        logoUrl={logoUrl}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopHeader
          namaPesantren={namaPesantren}
          logoUrl={logoUrl}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        {isFallbackMem && (
          <div className="border-b border-warning/30 bg-warning-bg px-4 py-2 text-xs font-semibold text-warning-text flex items-center gap-2">
            <TriangleAlert className="h-4 w-4 shrink-0" />
            <span>
              Mode sementara aktif: penyimpanan IndexedDB browser tidak tersedia,
              data hanya bertahan di memori tab ini.
            </span>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-10">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <Modal
        open={inactivityWarnOpen}
        onClose={() => {
          setInactivityWarnOpen(false);
          touchActivity();
        }}
        title="Peringatan Batas Waktu Sesi"
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void logoutAdmin('Pengguna memilih keluar')}
            >
              Keluar Sekarang
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setInactivityWarnOpen(false);
                touchActivity();
              }}
            >
              Tetap Masuk
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          Sesi Anda akan berakhir otomatis dalam kurang dari 1 menit karena tidak
          ada aktivitas selama 29 menit. Klik <strong>Tetap Masuk</strong> untuk
          melanjutkan pekerjaan.
        </p>
      </Modal>
    </div>
  );
};
