import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Banknote,
  GraduationCap,
  School,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  canAccessPath,
  filterByRoleScope,
  getRoleConfig,
} from '@/config/rbac.config';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import { Input, Modal, StatusBadge } from '../shared';

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  path: string;
  icon: React.ReactNode;
}

export interface AdminGlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const AdminGlobalSearchModal: React.FC<AdminGlobalSearchModalProps> = ({
  open,
  onClose,
}) => {
  const navigate = useNavigate();
  const { adminSession, activeUnitGender } = useAuthStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);

  const role = adminSession?.role ?? 'SUPER_ADMIN';
  const roleCfg = useMemo(() => getRoleConfig(role), [role]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !adminSession) return;
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          await repo.init();
          const items: SearchResultItem[] = [];

          // 1. Santri (difilter isolasi gender sesuai role)
          if (canAccessPath(role, '/admin/master/santri')) {
            const santriAll = filterByRoleScope(
              await repo.list('santri'),
              role,
              activeUnitGender
            );
            for (const s of santriAll) {
              if (
                s.nama.toLowerCase().includes(q) ||
                s.nis.toLowerCase().includes(q)
              ) {
                items.push({
                  id: `s-${s.id}`,
                  category: 'Santri',
                  title: s.nama,
                  subtitle: `NIS ${s.nis} • ${s.unit_gender} • ${s.status_santri}`,
                  path: '/admin/master/santri',
                  icon: <Users className="h-4 w-4 text-primary" />,
                });
              }
              if (items.length >= 25) break;
            }
          }

          // 2. Kelas
          if (canAccessPath(role, '/admin/master/kelas')) {
            const kelasAll = await repo.list('kelas');
            for (const k of kelasAll) {
              if (k.nama_kelas.toLowerCase().includes(q)) {
                items.push({
                  id: `k-${k.id}`,
                  category: 'Kelas',
                  title: k.nama_kelas,
                  subtitle: `Kategori ${k.kategori_gender}`,
                  path: '/admin/master/kelas',
                  icon: <School className="h-4 w-4 text-primary" />,
                });
              }
            }
          }

          // 3. Guru & Pengurus
          if (canAccessPath(role, '/admin/master/guru')) {
            const guruAll = await repo.list('guru');
            for (const g of guruAll) {
              if (
                g.nama.toLowerCase().includes(q) ||
                g.bidang_keahlian.toLowerCase().includes(q)
              ) {
                items.push({
                  id: `g-${g.id}`,
                  category: 'Guru',
                  title: g.nama,
                  subtitle: g.bidang_keahlian || 'Guru Diniyah',
                  path: '/admin/master/guru',
                  icon: <GraduationCap className="h-4 w-4 text-primary" />,
                });
              }
            }
          }
          if (canAccessPath(role, '/admin/master/pengurus')) {
            const pengurusAll = await repo.list('pengurus');
            for (const p of pengurusAll) {
              if (
                p.nama.toLowerCase().includes(q) ||
                p.jabatan.toLowerCase().includes(q)
              ) {
                items.push({
                  id: `p-${p.id}`,
                  category: 'Pengurus',
                  title: p.nama,
                  subtitle: p.jabatan,
                  path: '/admin/master/pengurus',
                  icon: <UserCheck className="h-4 w-4 text-primary" />,
                });
              }
            }
          }

          // 4. Transaksi Pembayaran (terisolasi gender)
          if (canAccessPath(role, '/admin/pembayaran/kasir')) {
            const trxAll = filterByRoleScope(
              await repo.list('pembayaran_transaksi'),
              role,
              activeUnitGender
            );
            for (const t of trxAll) {
              if (t.no_transaksi.toLowerCase().includes(q)) {
                items.push({
                  id: `t-${t.id}`,
                  category: 'Transaksi',
                  title: t.no_transaksi,
                  subtitle: `Rp ${t.total_nominal.toLocaleString('id-ID')} • ${t.unit_gender} • ${t.status}`,
                  path: '/admin/pembayaran/kasir',
                  icon: <Banknote className="h-4 w-4 text-primary" />,
                });
              }
            }
          }

          // 5. Mutasi Tabungan (terisolasi gender)
          if (canAccessPath(role, '/admin/tabungan/mutasi')) {
            const mutAll = filterByRoleScope(
              await repo.list('tabungan_mutasi'),
              role,
              activeUnitGender
            );
            for (const m of mutAll) {
              if (m.kode_transaksi.toLowerCase().includes(q)) {
                items.push({
                  id: `m-${m.id}`,
                  category: 'Mutasi Tabungan',
                  title: m.kode_transaksi,
                  subtitle: `${m.jenis_aliran} Rp ${m.nominal_kotor.toLocaleString('id-ID')} • ${m.unit_gender}`,
                  path: '/admin/tabungan/mutasi',
                  icon: <Banknote className="h-4 w-4 text-primary" />,
                });
              }
            }
          }

          setResults(items.slice(0, 20));
        } finally {
          setLoading(false);
        }
      })();
    }, 250);

    return () => clearTimeout(timer);
  }, [open, query, adminSession, role, activeUnitGender]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pencarian Global Admin (Ctrl+K)"
      size="lg"
    >
      <div className="space-y-3">
        <Input
          placeholder={`Cari santri, kelas, guru, pengurus, atau nomor transaksi (${roleCfg.shortLabel})...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          leftIcon={<Search className="h-4 w-4 text-muted" />}
          autoFocus
        />

        {query.trim().length < 2 ? (
          <p className="py-6 text-center text-xs text-muted">
            Ketik minimal 2 karakter untuk mencari data sesuai hak akses role
            Anda.
          </p>
        ) : loading ? (
          <p className="py-6 text-center text-xs text-muted">Mencari...</p>
        ) : results.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            Tidak ditemukan hasil yang cocok dengan "{query}".
          </p>
        ) : (
          <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  navigate(item.path);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left hover:bg-hover transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-tertiary">
                      {item.title}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  status={item.category}
                  label={item.category}
                  variant="info"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
