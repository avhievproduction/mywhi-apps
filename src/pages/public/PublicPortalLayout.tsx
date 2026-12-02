import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { BookOpen, Calendar, Clock, Home, LogIn } from 'lucide-react';
import { Logo } from '@/components/shared';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import type { LembagaSettings } from '@/types';

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'Beranda', icon: Home, end: true },
  { to: '/alquran', label: "Al-Qur'an", icon: BookOpen, end: false },
  { to: '/jadwal-sholat', label: 'Jadwal Sholat', shortLabel: 'Sholat', icon: Clock, end: false },
  { to: '/kalender-hijriyah', label: 'Kalender Hijriyah', shortLabel: 'Hijriyah', icon: Calendar, end: false },
  { to: '/portal/login', label: 'Login', icon: LogIn, end: false },
];

export const PublicPortalLayout: React.FC = () => {
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const lem = await settingsService.getLembagaSettings();
      setLembaga(lem);
    })();
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas text-ink">
      {/* Header: Logo di kiri, Navbar tombol di tengah khusus mode desktop (md+) */}
      <header className="sticky top-0 z-30 glass-header border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0 shrink-0">
            <Logo
              variant="full"
              size="sm"
              subtitle={
                lembaga?.nama_pesantren ??
                'Pondok Pesantren Wahyu Hidayatul Islam'
              }
            />
          </div>

          {/* Navbar Tengah (Desktop Only) */}
          <nav
            aria-label="Navigasi Utama Portal Publik"
            className="hidden md:flex items-center gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-xs"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-muted hover:bg-hover hover:text-tertiary'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Penyeimbang kanan di desktop agar navbar tepat di tengah */}
          <div className="hidden lg:block w-36 shrink-0" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 pb-24 md:pb-12">
        <Outlet />
      </main>

      {/* Navbar Bawah (Mobile Only < md) */}
      <nav
        aria-label="Navigasi Bawah Portal Publik"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PUBLIC_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold transition-colors ${
                    isActive
                      ? 'text-primary'
                      : 'text-muted hover:text-tertiary'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.shortLabel ?? item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
