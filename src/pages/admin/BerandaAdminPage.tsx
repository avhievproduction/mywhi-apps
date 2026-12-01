import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpen,
  DoorOpen,
  Megaphone,
  PiggyBank,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Button,
  Card,
  GenderBadge,
  HeroCard,
  MetricTile,
  MoneyText,
  SectionHeader,
  Skeleton,
  StatusBadge,
} from '@/components/shared';
import {
  filterByRoleScope,
  getMenuForRole,
  getRoleConfig,
} from '@/config/rbac.config';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import { formatHijriDate, formatTanggalID } from '@/utils/formatters';

interface DashboardStats {
  totalSantri: number;
  santriPutra: number;
  santriPutri: number;
  residuCount: number;
  kelasCount: number;
  guruCount: number;
  pembelajaranCount: number;
  sedangIzinCount: number;
  dendaBelumLunasCount: number;
  penerimaanPembayaranValid: number;
  tagihanBelumLunasCount: number;
  saldoTabunganTotal: number;
  rekeningAktifCount: number;
  beritaTayangCount: number;
  pengumumanCount: number;
}

export const BerandaAdminPage: React.FC = () => {
  const navigate = useNavigate();
  const { adminSession, activeUnitGender } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    if (!adminSession) return;
    let active = true;

    void (async () => {
      setLoading(true);
      const role = adminSession.role;
      const [
        santriAll,
        kelasAll,
        guruAll,
        pbmAll,
        izinAll,
        dendaAll,
        trxAll,
        tagihanAll,
        rekAll,
        beritaAll,
        pengumumanAll,
      ] = await Promise.all([
        repo.list('santri'),
        repo.list('kelas'),
        repo.list('guru'),
        repo.list('pembelajaran'),
        repo.list('keamanan_perizinan'),
        repo.list('keamanan_denda'),
        repo.list('pembayaran_transaksi'),
        repo.list('tagihan_santri'),
        repo.list('tabungan_rekening'),
        repo.list('berita'),
        repo.list('pengumuman'),
      ]);

      const scopedSantri = filterByRoleScope(santriAll, role, activeUnitGender);
      const scopedIzin = filterByRoleScope(izinAll, role, activeUnitGender);
      const scopedDenda = filterByRoleScope(dendaAll, role, activeUnitGender);
      const scopedTrx = filterByRoleScope(trxAll, role, activeUnitGender);
      const scopedTagihan = filterByRoleScope(tagihanAll, role, activeUnitGender);
      const scopedRek = filterByRoleScope(rekAll, role, activeUnitGender);

      if (!active) return;

      setStats({
        totalSantri: santriAll.filter((s) => s.status_santri === 'AKTIF').length,
        santriPutra: santriAll.filter((s) => s.unit_gender === 'PUTRA' && s.status_santri === 'AKTIF').length,
        santriPutri: santriAll.filter((s) => s.unit_gender === 'PUTRI' && s.status_santri === 'AKTIF').length,
        residuCount: santriAll.filter((s) => !s.is_valid).length,
        kelasCount: kelasAll.length,
        guruCount: guruAll.filter((g) => g.aktif).length,
        pembelajaranCount: pbmAll.length,
        sedangIzinCount: scopedIzin.filter((i) => i.status === 'SEDANG_IZIN').length,
        dendaBelumLunasCount: scopedDenda.filter((d) => d.status === 'BELUM_LUNAS').length,
        penerimaanPembayaranValid: scopedTrx
          .filter((t) => t.status === 'VALID')
          .reduce((sum, t) => sum + t.total_nominal, 0),
        tagihanBelumLunasCount: scopedTagihan.filter(
          (t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN'
        ).length,
        saldoTabunganTotal: scopedRek
          .filter((r) => r.status === 'AKTIF')
          .reduce((sum, r) => sum + r.saldo_terkini, 0),
        rekeningAktifCount: scopedRek.filter((r) => r.status === 'AKTIF').length,
        beritaTayangCount: beritaAll.filter((b) => b.status === 'TAYANG').length,
        pengumumanCount: pengumumanAll.length,
        ...(scopedSantri.length >= 0 ? {} : {}),
      });
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [adminSession, activeUnitGender]);

  if (!adminSession) return null;

  const roleCfg = getRoleConfig(adminSession.role);
  const roleMenus = getMenuForRole(adminSession.role).filter(
    (m) => m.path !== '/admin'
  );
  const today = new Date();
  const hijriStr = formatHijriDate(today);
  const masehiStr = formatTanggalID(today);

  const activeScopeBadge =
    roleCfg.needsUnitSwitcher
      ? `Unit Aktif: ${activeUnitGender}`
      : roleCfg.genderScope === 'SEMUA'
        ? 'Cakupan: Semua Unit'
        : `Cakupan: Khusus ${roleCfg.genderScope}`;

  return (
    <div className="space-y-6">
      <HeroCard
        badge={`${roleCfg.label} • ${activeScopeBadge}`}
        title={`Assalamu'alaikum, ${adminSession.nama_tampil}`}
        subtitle={`${hijriStr ? `${hijriStr} • ` : ''}${masehiStr} — Selamat bertugas di sistem administrasi MyWHI.`}
        action={
          roleMenus[0] && (
            <Button
              variant="accent"
              size="sm"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate(roleMenus[0]!.path)}
            >
              Buka {roleMenus[0]!.label}
            </Button>
          )
        }
      />

      {/* KPI Ringkas sesuai Role */}
      <div className="space-y-3">
        <SectionHeader
          title="Ringkasan Operasional"
          description="Data langsung dari basis data MyWHI (terisolasi sesuai hak akses role)."
        />

        {loading || !stats ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Card key={idx} className="p-4">
                <Skeleton className="h-14 w-full" />
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role === 'ADMIN_DATA_MASTER') && (
              <>
                <MetricTile
                  label="Santri Aktif"
                  value={`${stats.totalSantri} Santri`}
                  sublabel={`${stats.santriPutra} Putra • ${stats.santriPutri} Putri`}
                  icon={<Users className="h-5 w-5" />}
                />
                <MetricTile
                  label="Data Residu"
                  value={`${stats.residuCount} Santri`}
                  sublabel="NIK / KK / NISN / WA belum sesuai"
                  icon={<AlertTriangle className="h-5 w-5" />}
                  trend={{
                    text: stats.residuCount > 0 ? 'Perlu perbaikan' : '100% Valid',
                    tone: stats.residuCount > 0 ? 'negative' : 'positive',
                  }}
                />
                <MetricTile
                  label="Kelas & Guru"
                  value={`${stats.kelasCount} Kelas`}
                  sublabel={`${stats.guruCount} Guru aktif`}
                  icon={<BookOpen className="h-5 w-5" />}
                />
              </>
            )}

            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role.startsWith('AKADEMIK_')) && (
              <MetricTile
                label="Jadwal Pembelajaran"
                value={`${stats.pembelajaranCount} Mapel`}
                sublabel={`${stats.kelasCount} Kelas Diniyah`}
                icon={<BookOpen className="h-5 w-5" />}
              />
            )}

            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role.startsWith('KEAMANAN_')) && (
              <>
                <MetricTile
                  label="Santri Sedang Izin"
                  value={`${stats.sedangIzinCount} Santri`}
                  sublabel={activeScopeBadge}
                  icon={<DoorOpen className="h-5 w-5" />}
                />
                <MetricTile
                  label="Denda Belum Lunas"
                  value={`${stats.dendaBelumLunasCount} Tagihan`}
                  sublabel="Kas Denda Keamanan mandiri"
                  icon={<ShieldCheck className="h-5 w-5" />}
                />
              </>
            )}

            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role.startsWith('PEMBAYARAN_')) && (
              <>
                <MetricTile
                  label="Penerimaan Pendidikan"
                  value={<MoneyText amount={stats.penerimaanPembayaranValid} tone="primary" />}
                  sublabel={activeScopeBadge}
                  icon={<Banknote className="h-5 w-5" />}
                />
                <MetricTile
                  label="Tagihan Terbuka"
                  value={`${stats.tagihanBelumLunasCount} Tagihan`}
                  sublabel="Belum lunas / sebagian"
                  icon={<Banknote className="h-5 w-5" />}
                />
              </>
            )}

            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role.startsWith('TABUNGAN_')) && (
              <MetricTile
                label="Total Saldo Tabungan"
                value={<MoneyText amount={stats.saldoTabunganTotal} tone="primary" />}
                sublabel={`${stats.rekeningAktifCount} rekening aktif (${activeScopeBadge})`}
                icon={<PiggyBank className="h-5 w-5" />}
              />
            )}

            {(adminSession.role === 'SUPER_ADMIN' ||
              adminSession.role === 'ADMIN_INFORMASI') && (
              <MetricTile
                label="Publikasi Informasi"
                value={`${stats.beritaTayangCount} Berita`}
                sublabel={`${stats.pengumumanCount} pengumuman aktif`}
                icon={<Megaphone className="h-5 w-5" />}
              />
            )}
          </div>
        )}
      </div>

      {/* Pintasan Modul Sesuai Role */}
      <div className="space-y-3">
        <SectionHeader
          title="Pintasan Menu Divisi"
          description="Hanya modul yang sesuai wewenang akun Anda yang ditampilkan."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roleMenus.map((menu) => (
            <Card
              key={menu.id}
              hoverable
              className="flex items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{menu.label}</p>
                <div className="mt-1 flex items-center gap-2">
                  {menu.todoStage ? (
                    <StatusBadge
                      status="MENUNGGU"
                      label={`Jadwal: ${menu.todoStage.toUpperCase()}`}
                    />
                  ) : (
                    <StatusBadge status="AKTIF" label="Tersedia" />
                  )}
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => navigate(menu.path)}
              >
                Buka
              </Button>
            </Card>
          ))}
        </div>
      </div>

      {/* Info Isolasi Role */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-canvas">
        <div className="text-xs text-muted">
          <strong className="text-tertiary">Kebijakan Isolasi Data:</strong>{' '}
          Pembukuan divisi Pembayaran, Tabungan, dan Keamanan dipisahkan mutlak
          antara unit Putra dan Putri.
        </div>
        <div className="flex items-center gap-2">
          <GenderBadge
            kategori={
              roleCfg.needsUnitSwitcher
                ? activeUnitGender
                : roleCfg.genderScope === 'SEMUA'
                  ? 'UMUM'
                  : roleCfg.genderScope
            }
          />
        </div>
      </Card>
    </div>
  );
};
