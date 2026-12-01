import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Logo,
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
      navigate(adminSession.must_change_password ? '/admin/ubah-sandi' : redirectTo, {
        replace: true,
      });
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
    setUsername(u.username);
    setPassword(DEMO_ADMIN_PASSWORD);
    setError(null);
    setLoading(true);
    try {
      const res = await loginAdmin(u.username, DEMO_ADMIN_PASSWORD, remember);
      if (res.ok) {
        navigate(res.mustChangePassword ? '/admin/ubah-sandi' : '/admin', {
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
    <div className="min-h-screen bg-canvas flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Portal Publik</span>
          </Link>
          <div className="grid grid-cols-2 rounded-card border border-line bg-surface p-1 shadow-xs">
            <Link
              to="/portal/login"
              className="rounded-base px-3 py-1.5 text-center text-xs font-bold text-muted hover:text-primary transition-colors"
            >
              Wali Santri
            </Link>
            <div className="rounded-base bg-primary px-3 py-1.5 text-center text-xs font-extrabold text-white shadow-xs">
              Pengurus / Admin
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Form Login */}
          <Card className="lg:col-span-5 p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <Logo variant="full" size="md" />
              <div>
                <h1 className="text-xl font-extrabold text-tertiary">
                  Login Pengurus & Admin
                </h1>
                <p className="mt-1 text-xs text-muted">
                  Masuk menggunakan akun divisi Anda untuk mengelola administrasi
                  Pondok Pesantren Wahyu Hidayatul Islam.
                </p>
              </div>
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
                      showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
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
              >
                Masuk Dashboard Admin
              </Button>
            </form>
          </Card>

          {/* Panel Akun Demo (khusus mode pengembangan) */}
          {import.meta.env.DEV && (
            <Card className="lg:col-span-7 p-6 space-y-4">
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

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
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
                        {cfg.label}
                      </span>
                      <span className="mt-0.5 font-mono text-[11px] text-primary">
                        {u.username}
                      </span>
                      <span className="mt-0.5 truncate w-full text-[10px] text-muted">
                        Scope: {cfg.genderScope}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
