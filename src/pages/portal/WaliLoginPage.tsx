import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  Input,
  Logo,
  SearchInput,
  Select,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import { waliAuthService } from '@/services/wali-auth.service';
import { useAuthStore } from '@/stores/auth.store';
import type { Kelas, Santri } from '@/types';
import { toUpperName } from '@/utils/formatters';

export const WaliLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAddingChild = searchParams.get('add') === '1';
  const { waliSession, setWaliSession } = useAuthStore();

  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [kelasId, setKelasId] = useState('');
  const [santriSearch, setSantriSearch] = useState('');
  const [santriId, setSantriId] = useState('');
  const [nis, setNis] = useState('');
  const [showNis, setShowNis] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (waliSession && !isAddingChild) {
      navigate('/portal', { replace: true });
    }
  }, [waliSession, isAddingChild, navigate]);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const [kls, snt] = await Promise.all([
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
        repo.list('santri', {
          where: [{ field: 'status_santri', op: '==', value: 'AKTIF' }],
          orderBy: { field: 'nama', direction: 'asc' },
        }),
      ]);
      setKelasList(kls);
      setSantriList(snt);
    })();
  }, []);

  const santriInKelas = useMemo(() => {
    const q = santriSearch.trim().toLowerCase();
    return santriList.filter((s) => {
      if (s.kelas_id !== kelasId) return false;
      if (!q) return true;
      return s.nama.toLowerCase().includes(q);
    });
  }, [santriList, kelasId, santriSearch]);

  const nisDigits = nis.replace(/\D/g, '');
  const currentStep = !kelasId ? 1 : !santriId ? 2 : 3;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await waliAuthService.verifyWaliLogin({
        santriId,
        nisInput: nisDigits,
      });
      if (!res.ok || !res.session) {
        setError(res.error ?? 'Verifikasi gagal.');
      } else {
        setWaliSession(res.session);
        navigate('/portal', { replace: true });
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
            to={isAddingChild && waliSession ? '/portal' : '/'}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>
              {isAddingChild && waliSession
                ? 'Kembali ke Portal'
                : 'Portal Publik'}
            </span>
          </Link>

          <div className="grid grid-cols-2 rounded-full border border-line bg-surface p-1 shadow-xs">
            <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-extrabold text-white shadow-xs">
              <Users className="h-3.5 w-3.5" />
              <span>Wali Santri / Santri</span>
            </div>
            <Link
              to="/admin/login"
              className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-muted hover:text-primary transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Pengurus / Admin</span>
            </Link>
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
                  label="Portal Wali"
                  variant="lime"
                />
              </div>

              <div>
                <h1 className="text-xl font-extrabold leading-snug">
                  {isAddingChild
                    ? 'Tambah Akun Santri Lainnya'
                    : 'Portal Wali Santri & Santri'}
                </h1>
                <p className="mt-1.5 text-xs text-white/85 leading-relaxed">
                  Pantau perkembangan putra-putri Anda di pesantren secara
                  real-time, aman, dan terintegrasi.
                </p>
              </div>
            </div>

            <ul className="space-y-2.5 text-xs text-white/90">
              {[
                'Pembayaran tagihan & unggah bukti QRIS / transfer',
                'Pantau saldo & ajukan setor Tabungan Santri (Opt-In)',
                'Pengajuan izin keluar/pulang & Kartu Digital E-ID',
                'Jadwal pelajaran Diniyah & unduh Rapor PDF',
              ].map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-secondary mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Form Login 3 Langkah */}
          <Card className="lg:col-span-7 p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-tertiary">
                Verifikasi Masuk 3 Langkah
              </h2>
              <p className="text-xs text-muted">
                Pilih Kelas, pilih Nama Santri, lalu masukkan NIS 8 digit sebagai
                kunci akses.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { step: 1, label: '1. Kelas' },
                { step: 2, label: '2. Santri' },
                { step: 3, label: '3. NIS 8 Digit' },
              ].map((it) => (
                <div
                  key={it.step}
                  className={`rounded-base py-1.5 px-2 text-center text-[11px] font-bold border transition-colors ${
                    currentStep === it.step
                      ? 'bg-primary text-white border-primary'
                      : currentStep > it.step
                        ? 'bg-hover text-primary border-primary/30'
                        : 'bg-canvas text-muted border-line'
                  }`}
                >
                  {it.label}
                </div>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-base border border-critical/30 bg-critical-bg px-3.5 py-2.5 text-xs font-semibold text-critical-text"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Select
                label="1. Pilih Kelas Santri"
                requiredMark
                placeholder="-- Pilih Kelas --"
                value={kelasId}
                onChange={(e) => {
                  setKelasId(e.target.value);
                  setSantriSearch('');
                  setSantriId('');
                  setError(null);
                }}
                options={kelasList.map((k) => ({
                  value: k.id,
                  label: k.nama_kelas,
                }))}
              />

              {kelasId && (
                <div className="space-y-2">
                  <SearchInput
                    value={santriSearch}
                    onChange={setSantriSearch}
                    placeholder="Cari cepat nama santri di kelas ini..."
                  />
                  <Select
                    label="2. Pilih Nama Santri"
                    requiredMark
                    placeholder="-- Pilih Nama Santri --"
                    value={santriId}
                    onChange={(e) => {
                      setSantriId(e.target.value);
                      setError(null);
                    }}
                    options={santriInKelas.map((s) => ({
                      value: s.id,
                      label: toUpperName(s.nama),
                    }))}
                  />
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-ink">
                    3. Masukkan NIS (8 Digit){' '}
                    <span className="text-critical">*</span>
                  </label>
                  <span
                    className={`text-xs font-bold flex items-center gap-1 ${
                      nisDigits.length === 8 ? 'text-primary' : 'text-muted'
                    }`}
                  >
                    {nisDigits.length === 8 && (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {nisDigits.length}/8 digit
                  </span>
                </div>
                <Input
                  type={showNis ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Masukkan 8 digit angka NIS"
                  value={nis}
                  onChange={(e) =>
                    setNis(e.target.value.replace(/\D/g, '').slice(0, 8))
                  }
                  disabled={!santriId}
                  required
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowNis((s) => !s)}
                      aria-label={showNis ? 'Sembunyikan NIS' : 'Tampilkan NIS'}
                      className="rounded p-1 text-muted hover:text-ink"
                    >
                      {showNis ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  }
                />
              </div>

              <Button
                type="submit"
                fullWidth
                loading={loading}
                disabled={!santriId || nisDigits.length !== 8}
                leftIcon={<LogIn className="h-4 w-4" />}
              >
                Masuk Portal Wali
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};
