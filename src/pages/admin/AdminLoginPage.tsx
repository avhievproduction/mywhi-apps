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
import { useAuthStore } from '@/stores/auth.store';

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
      </div>
    </div>
  );
};
