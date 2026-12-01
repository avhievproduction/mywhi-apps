import { create } from 'zustand';
import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type { AdminSession, UnitGender, User, WaliSession } from '@/types';
import { sha256Hex, toISOJakarta } from '@/utils/formatters';

const ADMIN_SESSION_KEY = 'mywhi_admin_session';
const WALI_SESSION_KEY = 'mywhi_wali_session';
const WALI_ACCOUNTS_KEY = 'mywhi_wali_accounts';
const UNIT_KEY = 'mywhi_active_unit';
export const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 menit
export const INACTIVITY_WARNING_MS = 29 * 60 * 1000; // peringatan 1 menit sebelum auto-logout

function readJson<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveSession(key: string, value: unknown, remember: boolean): void {
  if (typeof localStorage === 'undefined') return;
  const serialized = JSON.stringify(value);
  if (remember) {
    localStorage.setItem(key, serialized);
    sessionStorage.removeItem(key);
  } else {
    sessionStorage.setItem(key, serialized);
    localStorage.removeItem(key);
  }
}

function clearSessionStorage(key: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(key);
  sessionStorage.removeItem(key);
}

interface AuthState {
  adminSession: AdminSession | null;
  waliSession: WaliSession | null;
  waliAccounts: WaliSession[];
  activeUnitGender: UnitGender;
  rememberAdmin: boolean;
  showInactivityWarning: boolean;
  loginAdmin: (
    username: string,
    password: string,
    remember?: boolean
  ) => Promise<{ ok: boolean; error?: string; mustChangePassword?: boolean }>;
  logoutAdmin: (reason?: string) => Promise<void>;
  touchActivity: () => void;
  dismissInactivityWarning: () => void;
  setActiveUnitGender: (unit: UnitGender) => void;
  changeAdminPassword: (
    oldPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  setWaliSession: (session: WaliSession | null) => void;
  switchWaliAccount: (santriId: string) => void;
  logoutWali: () => Promise<void>;
  logoutAllWali: () => Promise<void>;
}

const initialAdmin = readJson<AdminSession>(ADMIN_SESSION_KEY);
const initialWali = readJson<WaliSession>(WALI_SESSION_KEY);
const initialWaliAccounts = readJson<WaliSession[]>(WALI_ACCOUNTS_KEY) ?? (initialWali ? [initialWali] : []);
const initialUnit =
  (typeof localStorage !== 'undefined' &&
    (localStorage.getItem(UNIT_KEY) as UnitGender | null)) ||
  'PUTRA';

export const useAuthStore = create<AuthState>((set, get) => ({
  adminSession: initialAdmin,
  waliSession: initialWali,
  waliAccounts: initialWaliAccounts,
  activeUnitGender: initialUnit === 'PUTRI' ? 'PUTRI' : 'PUTRA',
  rememberAdmin:
    typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(ADMIN_SESSION_KEY)),
  showInactivityWarning: false,

  loginAdmin: async (username, password, remember = true) => {
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername || !password) {
      return { ok: false, error: 'Username dan kata sandi wajib diisi.' };
    }

    const users = await repo.list('users', {
      where: [{ field: 'username', op: '==', value: cleanUsername }],
      limit: 1,
    });
    const user: User | undefined = users[0];

    if (!user) {
      return { ok: false, error: 'Username tidak ditemukan.' };
    }
    if (!user.is_active) {
      return {
        ok: false,
        error: 'Akun Anda berstatus non-aktif. Hubungi Super Admin.',
      };
    }

    const hash = await sha256Hex(password);
    if (hash !== user.password_hash) {
      return { ok: false, error: 'Kata sandi tidak sesuai.' };
    }

    const now = toISOJakarta();
    await repo.update('users', user.id, { last_login_at: now });

    const session: AdminSession = {
      user_id: user.id,
      username: user.username,
      nama_tampil: user.nama_tampil,
      role: user.role,
      pengurus_id: user.pengurus_id,
      must_change_password: Boolean(user.must_change_password),
      login_at: now,
      last_activity_at: now,
    };

    const roleCfg = getRoleConfig(user.role);
    const defaultUnit: UnitGender =
      roleCfg.genderScope === 'PUTRI' ? 'PUTRI' : get().activeUnitGender;

    saveSession(ADMIN_SESSION_KEY, session, remember);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(UNIT_KEY, defaultUnit);
    }

    set({
      adminSession: session,
      rememberAdmin: remember,
      activeUnitGender: defaultUnit,
      showInactivityWarning: false,
    });

    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: user.role,
      actor_id: user.id,
      actor_nama: user.nama_tampil,
      modul: 'AUTH',
      aksi: 'LOGIN_ADMIN',
      detail: `Pengurus ${user.username} (${roleCfg.label}) berhasil masuk.`,
    });

    return {
      ok: true,
      mustChangePassword: Boolean(user.must_change_password),
    };
  },

  logoutAdmin: async (reason) => {
    const current = get().adminSession;
    clearSessionStorage(ADMIN_SESSION_KEY);
    set({ adminSession: null, showInactivityWarning: false });

    if (current) {
      await auditService.logActivity({
        kategori_actor: 'ADMIN_PENGURUS',
        role: current.role,
        actor_id: current.user_id,
        actor_nama: current.nama_tampil,
        modul: 'AUTH',
        aksi: 'LOGOUT_ADMIN',
        detail: reason
          ? `Logout otomatis/sistem: ${reason}`
          : `Pengurus ${current.username} keluar dari sistem.`,
      });
    }
  },

  touchActivity: () => {
    const { adminSession, rememberAdmin, showInactivityWarning } = get();
    if (!adminSession) return;
    const now = toISOJakarta();
    const updated: AdminSession = { ...adminSession, last_activity_at: now };
    saveSession(ADMIN_SESSION_KEY, updated, rememberAdmin);
    if (showInactivityWarning) {
      set({ adminSession: updated, showInactivityWarning: false });
    } else {
      set({ adminSession: updated });
    }
  },

  dismissInactivityWarning: () => {
    get().touchActivity();
    set({ showInactivityWarning: false });
  },

  setActiveUnitGender: (unit) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(UNIT_KEY, unit);
    }
    set({ activeUnitGender: unit });
  },

  changeAdminPassword: async (oldPassword, newPassword) => {
    const session = get().adminSession;
    if (!session) return { ok: false, error: 'Sesi admin tidak ditemukan.' };
    if (newPassword.length < 6) {
      return { ok: false, error: 'Kata sandi baru minimal 6 karakter.' };
    }
    const user = await repo.get('users', session.user_id);
    if (!user) return { ok: false, error: 'Akun pengguna tidak ditemukan.' };

    const oldHash = await sha256Hex(oldPassword);
    if (oldHash !== user.password_hash) {
      return { ok: false, error: 'Kata sandi lama tidak sesuai.' };
    }

    const newHash = await sha256Hex(newPassword);
    await repo.update('users', user.id, {
      password_hash: newHash,
      must_change_password: false,
    });

    const updatedSession: AdminSession = {
      ...session,
      must_change_password: false,
    };
    saveSession(ADMIN_SESSION_KEY, updatedSession, get().rememberAdmin);
    set({ adminSession: updatedSession });

    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: session.role,
      actor_id: session.user_id,
      actor_nama: session.nama_tampil,
      modul: 'AUTH',
      aksi: 'UBAH_SANDI',
      detail: `Pengurus ${session.username} memperbarui kata sandi.`,
    });

    return { ok: true };
  },

  setWaliSession: (session) => {
    if (session) {
      saveSession(WALI_SESSION_KEY, session, true);
      const nextList = [
        session,
        ...get().waliAccounts.filter((a) => a.santri_id !== session.santri_id),
      ];
      saveSession(WALI_ACCOUNTS_KEY, nextList, true);
      set({ waliSession: session, waliAccounts: nextList });
    } else {
      clearSessionStorage(WALI_SESSION_KEY);
      set({ waliSession: null });
    }
  },

  switchWaliAccount: (santriId) => {
    const found = get().waliAccounts.find((a) => a.santri_id === santriId);
    if (!found) return;
    saveSession(WALI_SESSION_KEY, found, true);
    set({ waliSession: found });
  },

  logoutWali: async () => {
    const current = get().waliSession;
    const remaining = current
      ? get().waliAccounts.filter((a) => a.santri_id !== current.santri_id)
      : [];
    saveSession(WALI_ACCOUNTS_KEY, remaining, true);
    if (remaining[0]) {
      saveSession(WALI_SESSION_KEY, remaining[0], true);
      set({ waliSession: remaining[0], waliAccounts: remaining });
    } else {
      clearSessionStorage(WALI_SESSION_KEY);
      clearSessionStorage(WALI_ACCOUNTS_KEY);
      set({ waliSession: null, waliAccounts: [] });
    }
    if (current) {
      await auditService.logActivity({
        kategori_actor: 'WALI_SANTRI',
        role: 'WALI_SANTRI',
        actor_id: current.santri_id,
        actor_nama: current.nama,
        modul: 'AUTH',
        aksi: 'LOGOUT_WALI',
        detail: `Wali santri NIS ${current.nis} keluar dari portal.`,
      });
    }
  },

  logoutAllWali: async () => {
    const current = get().waliSession;
    clearSessionStorage(WALI_SESSION_KEY);
    clearSessionStorage(WALI_ACCOUNTS_KEY);
    set({ waliSession: null, waliAccounts: [] });
    if (current) {
      await auditService.logActivity({
        kategori_actor: 'WALI_SANTRI',
        role: 'WALI_SANTRI',
        actor_id: current.santri_id,
        actor_nama: current.nama,
        modul: 'AUTH',
        aksi: 'LOGOUT_ALL_WALI',
        detail: 'Keluar dari semua akun santri yang tersimpan di perangkat.',
      });
    }
  },
}));
