import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowRightLeft,
  Award,
  BadgePercent,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CloudUpload,
  DatabaseBackup,
  DoorOpen,
  FileBarChart,
  FileSpreadsheet,
  GraduationCap,
  History,
  Info,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  Newspaper,
  Palette,
  PiggyBank,
  Printer,
  Receipt,
  Scale,
  School,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tags,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  getMenuForRole,
  SIDEBAR_GROUP_LABELS,
  type MenuItemDef,
  type SidebarGroupId,
} from '@/config/rbac.config';
import type { AdminRole } from '@/types';
import { Logo } from '../shared/Logo';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Building2,
  UserCheck,
  GraduationCap,
  School,
  Users,
  BookOpen,
  ClipboardCheck,
  Award,
  DoorOpen,
  ShieldAlert,
  Scale,
  Wallet,
  Banknote,
  FileSpreadsheet,
  Tags,
  BadgePercent,
  ArrowRightLeft,
  BarChart3,
  PiggyBank,
  Receipt,
  FileBarChart,
  Newspaper,
  Megaphone,
  CalendarDays,
  MessageSquareText,
  History,
  UserCog,
  DatabaseBackup,
  CloudUpload,
  Info,
  Settings,
  ShieldCheck,
  Palette,
  Printer,
};

export interface AdminSidebarProps {
  role: AdminRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  badges?: Record<string, number>;
  logoUrl?: string;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  badges = {},
  logoUrl,
}) => {
  const menuItems = getMenuForRole(role);

  const grouped = menuItems.reduce<Record<SidebarGroupId, MenuItemDef[]>>(
    (acc, item) => {
      if (!acc[item.group]) acc[item.group] = [];
      acc[item.group].push(item);
      return acc;
    },
    {} as Record<SidebarGroupId, MenuItemDef[]>
  );

  const groupOrder = Object.keys(SIDEBAR_GROUP_LABELS) as SidebarGroupId[];

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-card border-r border-line">
      <div className="flex h-16 items-center justify-between border-b border-line px-4">
        {collapsed && !isMobile ? (
          <div className="mx-auto">
            <Logo variant="mark" size="sm" src={logoUrl} />
          </div>
        ) : (
          <Logo variant="full" size="sm" subtitle="Admin Panel WHI" src={logoUrl} />
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="rounded-base p-1.5 text-muted hover:bg-hover hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="hidden lg:inline-flex rounded-base p-1.5 text-muted hover:bg-hover hover:text-primary"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Navigasi Admin"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
      >
        {groupOrder.map((groupId) => {
          const items = grouped[groupId];
          if (!items || items.length === 0) return null;
          return (
            <div key={groupId}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-muted">
                  {SIDEBAR_GROUP_LABELS[groupId]}
                </div>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const IconComp = ICON_MAP[item.iconName] ?? LayoutDashboard;
                  const badgeVal = badges[item.id];
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/admin'}
                        onClick={() => isMobile && onCloseMobile()}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          `group flex min-h-[42px] items-center gap-3 rounded-base px-3 py-2 text-sm font-semibold transition-all ${
                            isActive
                              ? 'bg-primary text-white shadow-sm'
                              : 'text-ink hover:bg-hover hover:text-primary'
                          } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
                        }
                      >
                        <IconComp className="h-4 w-4 shrink-0" />
                        {(!collapsed || isMobile) && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {typeof badgeVal === 'number' && badgeVal > 0 && (
                              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-extrabold text-tertiary">
                                {badgeVal}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-tertiary/45 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside className="h-full w-[272px] max-w-[85vw] shadow-floating">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
