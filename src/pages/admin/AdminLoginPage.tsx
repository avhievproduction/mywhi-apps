import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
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
} from '@/components/shared';
import { AuthBackdrop } from '@/components/shared/AuthBackdrop';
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
    <AuthBackdrop>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-primary shadow-xs backdrop-blur-sm hover:bg-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Portal Publik</span>
          </Link>
        </div>

        {/* Switcher Terpusat */}
        <div className="grid grid-cols-2 rounded-full border border-line bg-white/90 p-1 shadow-sm backdrop-blur-md">
          <Link
            to="/portal/login"
            className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-muted hover:text-primary transition-colors"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Wali Santri / Santri</span>
          </Link>
          <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-2 text-xs font-extrabold text-white shadow-xs transition-all">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Pengurus / Admin</span>
          </div>
        </div>

        {/* Kartu Login Minimalis */}
        <Card className="p-6 sm:p-7 space-y-5 bg-white/95 backdrop-blur-md shadow-floating border-white/80">
          <div className="flex flex-col items-center text-center space-y-2">
            <Logo
              variant="full"
              size="md"
              subtitle="PP. Wahyu Hidayatul Islam"
            />
            <h1 className="text-lg font-extrabold text-tertiary">
              Masuk Akun Pengurus &amp; Admin
            </h1>
            <p className="text-xs text-muted">
              Gunakan username dan kata sandi divisi Anda.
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
              leftIcon={<LogIn className="h-4 w-4" />}
            >
              Masuk Dashboard Admin
            </Button>
          </form>
        </Card>
      </div>
    </AuthBackdrop>
  );
};
