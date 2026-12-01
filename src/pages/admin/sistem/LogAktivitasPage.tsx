import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, History, ShieldCheck, Users } from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  DateRangeInput,
  FilterBar,
  HeroCard,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import { ROLE_CONFIGS } from '@/config/rbac.config';
import { repo } from '@/repositories';
import type { ActivityLog, AdminRole } from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import { formatTanggalWaktuWIB } from '@/utils/formatters';

export const LogAktivitasPage: React.FC = () => {
  const [tab, setTab] = useState<'ADMIN_PENGURUS' | 'WALI_SANTRI'>(
    'ADMIN_PENGURUS'
  );
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterModul, setFilterModul] = useState('ALL');
  const [filterAksi, setFilterAksi] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const all = await repo.list('activity_logs', {
        orderBy: { field: 'created_at', direction: 'desc' },
      });
      setLogs(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roleScopedLogs = useMemo(
    () => logs.filter((l) => l.kategori_actor === tab),
    [logs, tab]
  );

  const modulOptions = useMemo(() => {
    const mods = Array.from(new Set(roleScopedLogs.map((l) => l.modul)));
    return mods.map((m) => ({ value: m, label: m }));
  }, [roleScopedLogs]);

  const aksiOptions = useMemo(() => {
    const acts = Array.from(new Set(roleScopedLogs.map((l) => l.aksi)));
    return acts.map((a) => ({ value: a, label: a }));
  }, [roleScopedLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roleScopedLogs.filter((l) => {
      if (tab === 'ADMIN_PENGURUS' && filterRole !== 'ALL' && l.role !== filterRole) {
        return false;
      }
      if (filterModul !== 'ALL' && l.modul !== filterModul) return false;
      if (filterAksi !== 'ALL' && l.aksi !== filterAksi) return false;
      const d = l.created_at.slice(0, 10);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      if (!q) return true;
      return (
        l.actor_nama.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.aksi.toLowerCase().includes(q)
      );
    });
  }, [
    roleScopedLogs,
    tab,
    filterRole,
    filterModul,
    filterAksi,
    startDate,
    endDate,
    search,
  ]);

  const handleExportExcel = () => {
    exportToExcel({
      fileName: `Log_Aktivitas_${tab}_${new Date().toISOString().slice(0, 10)}`,
      sheetName: 'Log Aktivitas',
      columns: [
        { key: 'Waktu_WIB', header: 'Waktu WIB' },
        { key: 'Kategori', header: 'Kategori Aktor' },
        { key: 'Aktor', header: 'Aktor' },
        { key: 'Role', header: 'Role' },
        { key: 'Modul', header: 'Modul' },
        { key: 'Aksi', header: 'Aksi' },
        { key: 'Detail', header: 'Rincian Perubahan' },
      ],
      rows: filtered.map((l) => ({
        Waktu_WIB: formatTanggalWaktuWIB(l.created_at),
        Kategori: l.kategori_actor,
        Aktor: l.actor_nama,
        Role: l.role,
        Modul: l.modul,
        Aksi: l.aksi,
        Detail: l.detail,
      })),
    });
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="SISTEM & AUDIT KEAMANAN (SUPER ADMIN)"
        title="Log Aktivitas Sistem (Hanya-Baca)"
        subtitle="Jejak audit permanen seluruh aktivitas Admin/Pengurus (15 role) serta Santri/Wali Santri. Log tidak dapat diubah atau dihapus."
        action={
          <Button
            size="sm"
            variant="accent"
            leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            onClick={handleExportExcel}
          >
            Ekspor Excel
          </Button>
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => {
          setTab(id as 'ADMIN_PENGURUS' | 'WALI_SANTRI');
          setFilterRole('ALL');
          setFilterModul('ALL');
          setFilterAksi('ALL');
        }}
        items={[
          {
            id: 'ADMIN_PENGURUS',
            label: 'Aktivitas Admin / Pengurus',
            badge: logs.filter((l) => l.kategori_actor === 'ADMIN_PENGURUS')
              .length,
            icon: <ShieldCheck className="h-4 w-4" />,
          },
          {
            id: 'WALI_SANTRI',
            label: 'Aktivitas Santri / Wali Santri',
            badge: logs.filter((l) => l.kategori_actor === 'WALI_SANTRI').length,
            icon: <Users className="h-4 w-4" />,
          },
        ]}
      />

      <Card className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nama aktor, aksi, atau rincian perubahan..."
            className="w-full sm:w-72"
          />
          {tab === 'ADMIN_PENGURUS' && (
            <Select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua 15 Role Admin' },
                ...(Object.keys(ROLE_CONFIGS) as AdminRole[]).map((r) => ({
                  value: r,
                  label: ROLE_CONFIGS[r].label,
                })),
              ]}
            />
          )}
          <Select
            value={filterModul}
            onChange={(e) => setFilterModul(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Modul' },
              ...modulOptions,
            ]}
          />
          <Select
            value={filterAksi}
            onChange={(e) => setFilterAksi(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Aksi' },
              ...aksiOptions,
            ]}
          />
          <DateRangeInput
            startDate={startDate}
            endDate={endDate}
            onChange={(s, e) => {
              setStartDate(s);
              setEndDate(e);
            }}
          />
        </FilterBar>

        <DataTable
          loading={loading}
          data={filtered}
          emptyTitle="Belum ada catatan log sesuai filter"
          columns={[
            {
              key: 'waktu',
              header: 'Waktu (WIB)',
              render: (l) => (
                <span className="text-xs text-muted whitespace-nowrap">
                  {formatTanggalWaktuWIB(l.created_at)}
                </span>
              ),
            },
            {
              key: 'aktor',
              header: 'Aktor & Role',
              render: (l) => (
                <div>
                  <p className="font-bold text-ink text-xs">{l.actor_nama}</p>
                  <StatusBadge status="" variant="info" label={l.role} />
                </div>
              ),
            },
            {
              key: 'modul',
              header: 'Modul & Aksi',
              render: (l) => (
                <div>
                  <span className="font-bold text-xs text-primary">
                    {l.modul}
                  </span>
                  <p className="font-mono text-[11px] text-muted">{l.aksi}</p>
                </div>
              ),
            },
            {
              key: 'detail',
              header: 'Rincian Perubahan',
              render: (l) => (
                <p className="text-xs text-ink max-w-md">{l.detail}</p>
              ),
            },
          ]}
        />

        <p className="text-[11px] text-muted flex items-center gap-1.5">
          <History className="h-3.5 w-3.5" /> Log bersifat hanya-baca (immutable) untuk menjaga integritas audit sistem.
        </p>
      </Card>
    </div>
  );
};
