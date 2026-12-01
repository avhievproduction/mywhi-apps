import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpenCheck,
  CreditCard,
  DoorOpen,
  Home,
  UserCircle2,
} from 'lucide-react';

export interface MobileNavItem {
  id: string;
  label: string;
  to: string;
  icon: React.ReactNode;
}

const DEFAULT_PORTAL_NAV: MobileNavItem[] = [
  { id: 'informasi', label: 'Informasi', to: '/portal', icon: <Home className="h-5 w-5" /> },
  { id: 'akademik', label: 'Akademik', to: '/portal/akademik', icon: <BookOpenCheck className="h-5 w-5" /> },
  { id: 'pembayaran', label: 'Pembayaran', to: '/portal/pembayaran', icon: <CreditCard className="h-5 w-5" /> },
  { id: 'perizinan', label: 'Perizinan', to: '/portal/perizinan', icon: <DoorOpen className="h-5 w-5" /> },
  { id: 'akun', label: 'Akun', to: '/portal/akun', icon: <UserCircle2 className="h-5 w-5" /> },
];

export interface MobileBottomNavProps {
  items?: MobileNavItem[];
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  items = DEFAULT_PORTAL_NAV,
}) => {
  return (
    <nav
      aria-label="Navigasi Portal Wali Santri"
      className="fixed bottom-0 left-0 right-0 z-40 glass-header border-t border-line pb-safe"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => (
          <NavLink
            key={item.id}
            to={item.to}
            end={item.to === '/portal'}
            className={({ isActive }) =>
              `flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive ? 'text-primary' : 'text-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-8 w-11 items-center justify-center rounded-full transition-colors ${
                    isActive ? 'bg-primary/12 text-primary' : ''
                  }`}
                >
                  {item.icon}
                </span>
                <span className="truncate max-w-full">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};
