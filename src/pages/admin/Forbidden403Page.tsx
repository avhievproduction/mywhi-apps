import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldX } from 'lucide-react';
import { Button, Card } from '@/components/shared';
import { getRoleConfig } from '@/config/rbac.config';
import { useAuthStore } from '@/stores/auth.store';

export const Forbidden403Page: React.FC = () => {
  const navigate = useNavigate();
  const adminSession = useAuthStore((s) => s.adminSession);
  const roleLabel = adminSession
    ? getRoleConfig(adminSession.role).label
    : 'Tamu';

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="max-w-md text-center p-8 space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-critical-bg text-critical">
          <ShieldX className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-critical">
            403 — Akses Ditolak
          </p>
          <h1 className="text-xl font-extrabold text-tertiary">
            Anda Tidak Memiliki Hak Akses
          </h1>
          <p className="text-sm text-muted">
            Halaman ini berada di luar cakupan role{' '}
            <strong className="text-ink">{roleLabel}</strong>. Sistem
            memisahkan akses antar-divisi dan unit Putra/Putri secara ketat.
          </p>
        </div>
        <div className="pt-2">
          <Button onClick={() => navigate('/admin', { replace: true })}>
            Kembali ke Beranda Admin
          </Button>
        </div>
      </Card>
    </div>
  );
};
