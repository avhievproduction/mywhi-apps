import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ChevronRight } from 'lucide-react';
import { canAccessPath, filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import { Modal, StatusBadge } from '../shared';

export interface AdminQueueAlert {
  id: string;
  label: string;
  count: number;
  path: string;
}

export function useAdminQueueAlerts(): {
  alerts: AdminQueueAlert[];
  totalCount: number;
} {
  const { adminSession, activeUnitGender } = useAuthStore();
  const [alerts, setAlerts] = useState<AdminQueueAlert[]>([]);

  useEffect(() => {
    if (!adminSession) return;
    let active = true;

    const refresh = async () => {
      await repo.init();
      const role = adminSession.role;
      const next: AdminQueueAlert[] = [];

      if (canAccessPath(role, '/admin/pembayaran/kasir')) {
        const verif = filterByRoleScope(
          await repo.list('pembayaran_verifikasi_wali'),
          role,
          activeUnitGender
        ).filter((v) => v.status === 'MENUNGGU');
        if (verif.length > 0) {
          next.push({
            id: 'q-verif-bayar',
            label: 'Verifikasi Pembayaran Wali',
            count: verif.length,
            path: '/admin/pembayaran/kasir',
          });
        }
      }

      if (canAccessPath(role, '/admin/pembayaran/beasiswa')) {
        const bea = filterByRoleScope(
          await repo.list('beasiswa'),
          role,
          activeUnitGender
        ).filter((b) => b.status === 'MENUNGGU_PERSETUJUAN');
        if (bea.length > 0) {
          next.push({
            id: 'q-beasiswa',
            label: 'Pengajuan Beasiswa Menunggu',
            count: bea.length,
            path: '/admin/pembayaran/beasiswa',
          });
        }
      }

      if (canAccessPath(role, '/admin/tabungan/nasabah')) {
        const [rek, setor] = await Promise.all([
          repo.list('tabungan_rekening'),
          repo.list('tabungan_pengajuan_setor'),
        ]);
        const cRek = filterByRoleScope(rek, role, activeUnitGender).filter(
          (r) => r.status === 'MENUNGGU_PERSETUJUAN'
        ).length;
        const cSetor = filterByRoleScope(setor, role, activeUnitGender).filter(
          (s) => s.status === 'MENUNGGU'
        ).length;
        if (cRek > 0) {
          next.push({
            id: 'q-tab-rek',
            label: 'Pengajuan Buka Buku Tabungan',
            count: cRek,
            path: '/admin/tabungan/nasabah',
          });
        }
        if (cSetor > 0) {
          next.push({
            id: 'q-tab-setor',
            label: 'Verifikasi Setor Transfer Tabungan',
            count: cSetor,
            path: '/admin/tabungan/mutasi',
          });
        }
      }

      if (canAccessPath(role, '/admin/keamanan/perizinan')) {
        const izin = filterByRoleScope(
          await repo.list('keamanan_perizinan'),
          role,
          activeUnitGender
        ).filter(
          (i) =>
            i.status === 'MENUNGGU_PERSETUJUAN' ||
            (i.status === 'TERLAMBAT' && !i.waktu_kembali_aktual)
        );
        if (izin.length > 0) {
          next.push({
            id: 'q-izin',
            label: 'Perizinan Menunggu / Terlambat',
            count: izin.length,
            path: '/admin/keamanan/perizinan',
          });
        }
      }

      if (canAccessPath(role, '/admin/master/santri')) {
        const verifData = (await repo.list('santri_verifikasi_data')).filter(
          (v) => v.status === 'MENUNGGU'
        );
        if (verifData.length > 0) {
          next.push({
            id: 'q-verif-data',
            label: 'Pengajuan Perbaikan Biodata Santri',
            count: verifData.length,
            path: '/admin/master/santri',
          });
        }
      }

      if (canAccessPath(role, '/admin/informasi/pengaduan')) {
        const pengaduan = (await repo.list('pengaduan_saran')).filter(
          (p) => p.status === 'MENUNGGU'
        );
        if (pengaduan.length > 0) {
          next.push({
            id: 'q-pengaduan',
            label: 'Pengaduan / Saran Wali Baru',
            count: pengaduan.length,
            path: '/admin/informasi/pengaduan',
          });
        }
      }

      if (active) setAlerts(next);
    };

    void refresh();
    const unsubs = [
      repo.subscribe('pembayaran_verifikasi_wali', () => void refresh()),
      repo.subscribe('beasiswa', () => void refresh()),
      repo.subscribe('tabungan_rekening', () => void refresh()),
      repo.subscribe('tabungan_pengajuan_setor', () => void refresh()),
      repo.subscribe('keamanan_perizinan', () => void refresh()),
      repo.subscribe('santri_verifikasi_data', () => void refresh()),
      repo.subscribe('pengaduan_saran', () => void refresh()),
    ];

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [adminSession, activeUnitGender]);

  const totalCount = alerts.reduce((s, a) => s + a.count, 0);
  return { alerts, totalCount };
}

export const AdminNotifModal: React.FC<{
  open: boolean;
  onClose: () => void;
  alerts: AdminQueueAlert[];
}> = ({ open, onClose, alerts }) => {
  const navigate = useNavigate();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pusat Notifikasi & Antrean Tugas"
      size="md"
    >
      {alerts.length === 0 ? (
        <div className="py-8 text-center space-y-2">
          <Bell className="mx-auto h-8 w-8 text-muted" />
          <p className="text-xs text-muted">
            Tidak ada antrean persetujuan yang menunggu untuk role Anda saat
            ini.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {alerts.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                onClose();
                navigate(a.path);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-3 text-left hover:bg-hover transition"
            >
              <span className="text-xs font-bold text-tertiary">{a.label}</span>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status="ANTREAN"
                  label={`${a.count} antrean`}
                  variant="warning"
                />
                <ChevronRight className="h-4 w-4 text-muted" />
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
};
