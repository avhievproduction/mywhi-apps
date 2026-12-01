import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  Lock,
  Plus,
  Power,
  ShieldCheck,
  Unlock,
  UserCog,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  CopyButton,
  DataTable,
  FilterBar,
  GenderBadge,
  HeroCard,
  Input,
  Modal,
  ReasonModal,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import { ROLE_CONFIGS } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { sistemService } from '@/services/sistem.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { AdminRole, Kelas, Pengurus, Santri, User } from '@/types';
import { formatTanggalWaktuWIB, toUpperName } from '@/utils/formatters';

export const ManajemenUserPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [tab, setTab] = useState<'admin' | 'wali'>('admin');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [pengurusList, setPengurusList] = useState<Pengurus[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);

  const [searchAdmin, setSearchAdmin] = useState('');
  const [searchWali, setSearchWali] = useState('');
  const [filterKelasWali, setFilterKelasWali] = useState('ALL');

  // Create Admin Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPengurusId, setSelectedPengurusId] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newNamaTampil, setNewNamaTampil] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('PEMBAYARAN_PUTRA');
  const [newPassword, setNewPassword] = useState('whi2026');
  const [saving, setSaving] = useState(false);

  // Edit Role Modal
  const [editUserTarget, setEditUserTarget] = useState<User | null>(null);
  const [editRole, setEditRole] = useState<AdminRole>('PEMBAYARAN_PUTRA');

  // One-time Temporary Password Display Modal
  const [tempPwdModal, setTempPwdModal] = useState<{
    username: string;
    tempPassword: string;
  } | null>(null);

  // Block/Unblock Wali Reason Modal
  const [blockTarget, setBlockTarget] = useState<{
    santri: Santri;
    nextBlocked: boolean;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [us, pg, sn, kl] = await Promise.all([
        repo.list('users'),
        repo.list('pengurus'),
        repo.list('santri'),
        repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
      ]);
      setUsers(us);
      setPengurusList(pg);
      setSantriList(sn);
      setKelasList(kl);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );

  // Pengurus yang belum memiliki akun admin
  const availablePengurus = useMemo(() => {
    const takenIds = new Set(
      users.map((u) => u.pengurus_id).filter(Boolean) as string[]
    );
    return pengurusList.filter((p) => p.aktif && !takenIds.has(p.id));
  }, [pengurusList, users]);

  const filteredAdmins = useMemo(() => {
    const q = searchAdmin.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.nama_tampil.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, searchAdmin]);

  const filteredWali = useMemo(() => {
    const q = searchWali.trim().toLowerCase();
    return santriList.filter((s) => {
      if (filterKelasWali !== 'ALL' && s.kelas_id !== filterKelasWali)
        return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nis.includes(q) ||
        s.nama_wali.toLowerCase().includes(q)
      );
    });
  }, [santriList, searchWali, filterKelasWali]);

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="SISTEM & AKSES PENGGUNA (SUPER ADMIN)"
        title="Manajemen Pengguna Admin & Portal Wali"
        subtitle="Kelola 15 role pengurus pesantren (tarik dari Data Pengurus, reset sandi sementara) dan pantau kontrol akses login Portal Wali Santri."
        action={
          tab === 'admin' ? (
            <Button
              size="sm"
              variant="accent"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setSelectedPengurusId('');
                setNewUsername('');
                setNewNamaTampil('');
                setNewRole('PEMBAYARAN_PUTRA');
                setNewPassword('whi2026');
                setCreateOpen(true);
              }}
            >
              + Buat Akun Pengurus
            </Button>
          ) : undefined
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as 'admin' | 'wali')}
        items={[
          {
            id: 'admin',
            label: 'Admin / Pengurus (15 Role)',
            badge: users.length,
            icon: <UserCog className="h-4 w-4" />,
          },
          {
            id: 'wali',
            label: 'Santri / Wali Santri (Portal)',
            badge: santriList.length,
            icon: <Users className="h-4 w-4" />,
          },
        ]}
      />

      {/* TAB 1: ADMIN / PENGURUS */}
      {tab === 'admin' && (
        <Card className="space-y-4">
          <SearchInput
            value={searchAdmin}
            onChange={setSearchAdmin}
            placeholder="Cari username, nama tampil, atau role..."
            className="w-full sm:w-80"
          />

          <DataTable
            loading={loading}
            data={filteredAdmins}
            columns={[
              {
                key: 'user',
                header: 'Username & Nama Tampil',
                render: (u) => (
                  <div>
                    <p className="font-bold text-ink">{u.nama_tampil}</p>
                    <p className="font-mono text-xs text-primary">
                      @{u.username}
                    </p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role Divisi',
                render: (u) => (
                  <StatusBadge
                    status=""
                    variant={u.role === 'SUPER_ADMIN' ? 'lime' : 'info'}
                    label={ROLE_CONFIGS[u.role]?.label ?? u.role}
                  />
                ),
              },
              {
                key: 'login',
                header: 'Login Terakhir',
                render: (u) => (
                  <span className="text-xs text-muted">
                    {u.last_login_at
                      ? formatTanggalWaktuWIB(u.last_login_at)
                      : 'Belum pernah login'}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (u) => (
                  <div className="space-y-1">
                    <StatusBadge
                      status={u.is_active ? 'AKTIF' : 'NON_AKTIF'}
                    />
                    {u.must_change_password && (
                      <div>
                        <StatusBadge
                          status=""
                          variant="warning"
                          label="Wajib Ganti Sandi"
                        />
                      </div>
                    )}
                  </div>
                ),
              },
            ]}
            rowActions={(u) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  title="Ubah Role"
                  onClick={() => {
                    setEditUserTarget(u);
                    setEditRole(u.role);
                  }}
                >
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title="Reset Password (Sandi Sementara)"
                  onClick={async () => {
                    const res = await sistemService.resetAdminPassword(
                      u.id,
                      adminSession
                    );
                    setTempPwdModal({
                      username: res.user.username,
                      tempPassword: res.tempPassword,
                    });
                    await loadData();
                  }}
                >
                  <KeyRound className="h-4 w-4 text-warning" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title={u.is_active ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                  onClick={async () => {
                    try {
                      await sistemService.updateAdminUserRoleOrStatus(
                        u.id,
                        { is_active: !u.is_active },
                        adminSession
                      );
                      showToast({
                        type: 'info',
                        title: `Akun @${u.username} ${
                          !u.is_active ? 'diaktifkan' : 'dinonaktifkan'
                        }`,
                      });
                      await loadData();
                    } catch (err) {
                      showToast({
                        type: 'error',
                        title: 'Aksi ditolak',
                        description:
                          err instanceof Error ? err.message : undefined,
                      });
                    }
                  }}
                >
                  <Power
                    className={`h-4 w-4 ${
                      u.is_active ? 'text-critical' : 'text-success'
                    }`}
                  />
                </Button>
              </div>
            )}
          />
        </Card>
      )}

      {/* TAB 2: SANTRI / WALI SANTRI */}
      {tab === 'wali' && (
        <Card className="space-y-4">
          <FilterBar>
            <SearchInput
              value={searchWali}
              onChange={setSearchWali}
              placeholder="Cari Nama Santri / NIS 8 digit / Nama Wali..."
              className="w-full sm:w-72"
            />
            <Select
              value={filterKelasWali}
              onChange={(e) => setFilterKelasWali(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Kelas' },
                ...kelasList.map((k) => ({ value: k.id, label: k.nama_kelas })),
              ]}
            />
          </FilterBar>

          <DataTable
            loading={loading}
            data={filteredWali}
            columns={[
              {
                key: 'santri',
                header: 'Kredensial Portal (Kelas + Nama + NIS)',
                render: (s) => (
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">
                        {toUpperName(s.nama)}
                      </span>
                      <GenderBadge kategori={s.unit_gender} />
                    </div>
                    <p className="text-xs text-muted">
                      Kelas: <strong>{kelasMap.get(s.kelas_id ?? '') ?? '-'}</strong> •
                      NIS: <span className="font-mono font-bold">{s.nis}</span>
                    </p>
                  </div>
                ),
              },
              {
                key: 'wali',
                header: 'Wali & Login Terakhir',
                render: (s) => (
                  <div className="text-xs">
                    <p className="font-semibold text-ink">{s.nama_wali}</p>
                    <p className="text-muted">
                      {s.portal_last_login_at
                        ? formatTanggalWaktuWIB(s.portal_last_login_at)
                        : 'Belum tercatat login'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'akses',
                header: 'Status Akses Portal',
                render: (s) => (
                  <div className="space-y-1">
                    <StatusBadge
                      status={s.portal_blocked ? 'DITOLAK' : 'AKTIF'}
                      label={s.portal_blocked ? 'Diblokir' : 'Akses Aktif'}
                    />
                    {s.portal_block_reason && (
                      <p className="text-[11px] text-critical">
                        {s.portal_block_reason}
                      </p>
                    )}
                    {s.portal_locked_until && (
                      <StatusBadge
                        status=""
                        variant="warning"
                        label="Lockout Aktif"
                      />
                    )}
                  </div>
                ),
              },
            ]}
            rowActions={(s) => (
              <div className="flex items-center justify-end gap-1.5">
                {s.portal_locked_until && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Unlock className="h-3.5 w-3.5 text-warning" />}
                    onClick={async () => {
                      await sistemService.unlockWaliLockout(s.id, adminSession);
                      showToast({
                        type: 'success',
                        title: `Lockout dibuka untuk ${toUpperName(s.nama)}`,
                      });
                      await loadData();
                    }}
                  >
                    Buka Kunci
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={s.portal_blocked ? 'primary' : 'danger'}
                  leftIcon={
                    s.portal_blocked ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )
                  }
                  onClick={() =>
                    setBlockTarget({
                      santri: s,
                      nextBlocked: !s.portal_blocked,
                    })
                  }
                >
                  {s.portal_blocked ? 'Buka Blokir' : 'Blokir Akses'}
                </Button>
              </div>
            )}
          />
        </Card>
      )}

      {/* MODAL BUAT AKUN ADMIN */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Akun Admin / Pengurus"
        subtitle="Bisa menarik langsung dari Data Pengurus yang belum memiliki akun."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await sistemService.createAdminUser(
                {
                  username: newUsername,
                  nama_tampil: newNamaTampil,
                  role: newRole,
                  pengurus_id: selectedPengurusId || null,
                  password: newPassword,
                },
                adminSession
              );
              showToast({
                type: 'success',
                title: `Akun @${newUsername.toLowerCase()} berhasil dibuat`,
              });
              setCreateOpen(false);
              await loadData();
            } catch (err) {
              showToast({
                type: 'error',
                title: 'Gagal membuat akun',
                description: err instanceof Error ? err.message : undefined,
              });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <Select
            label="Tarik dari Data Pengurus (Opsional)"
            value={selectedPengurusId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedPengurusId(id);
              const pg = pengurusList.find((p) => p.id === id);
              if (pg) {
                setNewNamaTampil(pg.nama);
                setNewUsername(
                  pg.nama
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '')
                    .slice(0, 14)
                );
              }
            }}
            options={[
              { value: '', label: '-- Input Manual Tanpa Tautan Pengurus --' },
              ...availablePengurus.map((p) => ({
                value: p.id,
                label: `${p.nama} (${p.jabatan})`,
              })),
            ]}
          />

          <Input
            label="Username Login"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            required
          />
          <Input
            label="Nama Tampil"
            value={newNamaTampil}
            onChange={(e) => setNewNamaTampil(e.target.value)}
            required
          />
          <Select
            label="Role Divisi"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as AdminRole)}
            options={(Object.keys(ROLE_CONFIGS) as AdminRole[]).map((r) => ({
              value: r,
              label: `${ROLE_CONFIGS[r].label} (${ROLE_CONFIGS[r].division})`,
            }))}
          />
          <Input
            label="Kata Sandi Awal (Minimal 6 Karakter)"
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Akun
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL UBAH ROLE */}
      <Modal
        open={Boolean(editUserTarget)}
        onClose={() => setEditUserTarget(null)}
        title={`Ubah Role — @${editUserTarget?.username ?? ''}`}
      >
        <div className="space-y-4">
          <Select
            label="Pilih Role Baru"
            value={editRole}
            onChange={(e) => setEditRole(e.target.value as AdminRole)}
            options={(Object.keys(ROLE_CONFIGS) as AdminRole[]).map((r) => ({
              value: r,
              label: ROLE_CONFIGS[r].label,
            }))}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button variant="ghost" onClick={() => setEditUserTarget(null)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!editUserTarget) return;
                try {
                  await sistemService.updateAdminUserRoleOrStatus(
                    editUserTarget.id,
                    { role: editRole },
                    adminSession
                  );
                  showToast({ type: 'success', title: 'Role diperbarui' });
                  setEditUserTarget(null);
                  await loadData();
                } catch (err) {
                  showToast({
                    type: 'error',
                    title: 'Gagal mengubah role',
                    description: err instanceof Error ? err.message : undefined,
                  });
                }
              }}
            >
              Simpan Role
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL SANDI SEMENTARA SEKALI TAMPIL */}
      <Modal
        open={Boolean(tempPwdModal)}
        onClose={() => setTempPwdModal(null)}
        title="Reset Kata Sandi Berhasil"
        subtitle="Catat atau salin sandi sementara ini. Hanya ditampilkan satu kali!"
      >
        {tempPwdModal && (
          <div className="space-y-4">
            <div className="rounded-card border border-warning/35 bg-warning-bg/50 p-4 text-center space-y-2">
              <p className="text-xs text-muted">
                Sandi sementara untuk akun <strong>@{tempPwdModal.username}</strong>:
              </p>
              <p className="font-mono text-2xl font-extrabold text-tertiary tracking-wider">
                {tempPwdModal.tempPassword}
              </p>
              <CopyButton text={tempPwdModal.tempPassword} label="Salin Sandi" />
              <p className="text-[11px] text-warning-text pt-1">
                Pengguna wajib mengganti kata sandi ini saat login pertama kali.
              </p>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setTempPwdModal(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* REASON MODAL BLOKIR / BUKA BLOKIR WALI */}
      <ReasonModal
        open={Boolean(blockTarget)}
        onClose={() => setBlockTarget(null)}
        title={
          blockTarget?.nextBlocked
            ? `Blokir Akses Portal Wali (${toUpperName(
                blockTarget.santri.nama
              )})`
            : `Buka Blokir Portal Wali (${toUpperName(
                blockTarget?.santri.nama ?? ''
              )})`
        }
        description="Masukkan alasan resmi yang tercatat di Log Aktivitas sistem."
        confirmLabel={
          blockTarget?.nextBlocked ? 'Blokir Akses' : 'Buka Blokir'
        }
        onConfirm={async (reason) => {
          if (!blockTarget) return;
          await sistemService.setWaliPortalBlock(
            blockTarget.santri.id,
            blockTarget.nextBlocked,
            reason,
            adminSession
          );
          showToast({
            type: 'info',
            title: blockTarget.nextBlocked
              ? 'Akses portal wali diblokir'
              : 'Akses portal wali dibuka kembali',
          });
          setBlockTarget(null);
          await loadData();
        }}
      />
    </div>
  );
};
