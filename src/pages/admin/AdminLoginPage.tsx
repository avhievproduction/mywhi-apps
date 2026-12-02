import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Logo,
  StatusBadge,
} from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { DEMO_ADMIN_PASSWORD, repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import type { User as UserEntity } from '@/types';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { adminSession, loginAdmin } = useAuthStore();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoUsers, setDemoUsers] = useState<UserEntity[]>([]);

  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? '/admin';

  useEffect(() => {
    if (adminSession) {
      navigate(
        adminSession.must_change_password ? '/admin/ubah-sandi' : redirectTo,
        { replace: true }
      );
    }
  }, [adminSession, navigate, redirectTo]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      void repo.list('users').then(setDemoUsers);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginAdmin(username, password, remember);
      if (!res.ok) {
        setError(res.error ?? 'Gagal masuk ke sistem.');
      } else if (res.mustChangePassword) {
        navigate('/admin/ubah-sandi', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (u: UserEntity) => {
    setError(null);
    setLoading(true);
    try {
      const res = await loginAdmin(u.username, DEMO_ADMIN_PASSWORD, true);
      if (res.ok) {
        navigate(res.mustChangePassword ? '/admin/ubah-sandi' : redirectTo, {
          replace: true,
        });
      } else {
        setError(res.error ?? 'Gagal login akun demo.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        {/* Top Bar + Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Portal Publik</span>
          </Link>

          <div className="grid grid-cols-2 rounded-full border border-line bg-surface p-1 shadow-xs">
            <Link
              to="/portal/login"
              className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-muted hover:text-primary transition-colors"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Wali Santri / Santri</span>
            </Link>
            <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-extrabold text-white shadow-xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Pengurus / Admin</span>
            </div>
          </div>
        </div>

        {/* Split Card */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
          {/* Panel Info Hijau Emerald */}
          <div className="lg:col-span-5 rounded-hero bg-gradient-to-br from-tertiary to-primary text-white p-6 shadow-floating flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Logo
                  variant="on-dark"
                  size="sm"
                  subtitle="PP. Wahyu Hidayatul Islam"
                />
                <StatusBadge
                  status="AKTIF"
                  label="Staff & Admin"
                  variant="lime"
                />
              </div>

              <div>
                <h1 className="text-xl font-extrabold leading-snug">
                  Dashboard Pengurus &amp; Admin
                </h1>
                <p className="mt-1.5 text-xs text-white/85 leading-relaxed">
                  Kelola administrasi Pondok Pesantren Wahyu Hidayatul Islam
                  sesuai hak akses divisi Anda.
                </p>
              </div>
            </div>

            <ul className="space-y-2.5 text-xs text-white/90">
              {[
                'Akses RBAC terisolasi 15 Role & unit Putra / Putri',
                'Loket Kasir, Tabungan, & cetak struk thermal / PDF A5',
                'Perizinan santri, pelanggaran, & perhitungan denda otomatis',
                'Log Aktivitas audit, Cek Integritas, & Backup terpadu',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-secondary mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Form Login Admin */}
          <Card className="lg:col-span-7 p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-tertiary">
                Masuk Akun Pengurus / Admin
              </h2>
              <p className="text-xs text-muted">
                Gunakan username dan kata sandi divisi yang terdaftar di sistem.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-base border border-critical/30 bg-critical-bg px-3.5 py-2.5 text-xs font-semibold text-critical-text"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Username"
                requiredMark
                placeholder="Contoh: superadmin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                leftIcon={<User className="h-4 w-4" />}
                autoComplete="username"
              />

              <Input
                label="Kata Sandi"
                requiredMark
                type={showPass ? 'text' : 'password'}
                placeholder="Masukkan kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" />}
                autoComplete="current-password"
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={
                      showPass
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    className="rounded p-1 text-muted hover:text-ink"
                  >
                    {showPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                }
              />

              <Checkbox
                label="Ingat sesi di perangkat ini"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />

              <Button
                type="submit"
                fullWidth
                loading={loading}
                disabled={!username.trim() || !password}
                leftIcon={<LogIn className="h-4 w-4" />}
              >
                Masuk Dashboard Admin
              </Button>
            </form>
          </Card>
        </div>

        {/* Panel Akun Demo (khusus mode pengembangan) */}
        {import.meta.env.DEV && (
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-base bg-secondary-soft text-secondary-dark">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-tertiary">
                    Akun Demo Pengembang (15 Role)
                  </h2>
                  <p className="text-[11px] text-muted">
                    Hanya tampil di mode pengembangan • Sandi default:{' '}
                    <code className="font-mono font-bold text-primary">
                      {DEMO_ADMIN_PASSWORD}
                    </code>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:grid-cols-5">
              {demoUsers.map((u) => {
                const cfg = getRoleConfig(u.role);
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={loading}
                    onClick={() => void handleQuickDemoLogin(u)}
                    className="flex flex-col items-start rounded-base border border-line bg-canvas/70 px-3 py-2 text-left transition-all hover:border-primary hover:bg-hover focus:outline-none focus:ring-2 focus:ring-secondary/40"
                  >
                    <span className="text-xs font-extrabold text-tertiary">
                      {cfg.shortLabel}
                    </span>
                    <span className="mt-0.5 font-mono text-[11px] text-primary">
                      {u.username}
                    </span>
                    <span className="mt-0.5 truncate w-full text-[10px] text-muted">
                      {cfg.genderScope}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
