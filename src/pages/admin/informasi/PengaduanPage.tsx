import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquareText,
  Send,
} from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  FilterBar,
  GenderBadge,
  HeroCard,
  MetricTile,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { informasiService } from '@/services/informasi.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  PengaduanSaran,
  Santri,
  StatusPengaduan,
} from '@/types';
import { formatTanggalWaktuWIB, toUpperName } from '@/utils/formatters';

export const PengaduanPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(true);
  const [list, setList] = useState<PengaduanSaran[]>([]);
  const [santriAll, setSantriAll] = useState<Santri[]>([]);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StatusPengaduan>(
    'ALL'
  );
  const [filterKategori, setFilterKategori] = useState('ALL');

  const [activeTarget, setActiveTarget] = useState<PengaduanSaran | null>(null);
  const [nextStatus, setNextStatus] = useState<StatusPengaduan>('DIPROSES');
  const [balasan, setBalasan] = useState('');
  const [catatanInternal, setCatatanInternal] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pg, sn] = await Promise.all([
        repo.list('pengaduan_saran', {
          orderBy: { field: 'created_at', direction: 'desc' },
        }),
        repo.list('santri'),
      ]);
      setList(pg);
      setSantriAll(sn);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const santriMap = useMemo(
    () => new Map(santriAll.map((s) => [s.id, s])),
    [santriAll]
  );

  const kategoriOptions = useMemo(() => {
    const cats = Array.from(
      new Set(list.map((p) => p.kategori || 'Umum'))
    );
    return cats.map((c) => ({ value: c, label: c }));
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((p) => {
      if (filterStatus !== 'ALL' && p.status !== filterStatus) return false;
      if (filterKategori !== 'ALL' && (p.kategori || 'Umum') !== filterKategori)
        return false;
      if (!q) return true;
      const s = santriMap.get(p.santri_id);
      return (
        p.judul.toLowerCase().includes(q) ||
        p.isi_pesan.toLowerCase().includes(q) ||
        (s?.nama ?? '').toLowerCase().includes(q) ||
        (s?.nis ?? '').includes(q)
      );
    });
  }, [list, filterStatus, filterKategori, search, santriMap]);

  const counts = useMemo(
    () => ({
      menunggu: list.filter((p) => p.status === 'MENUNGGU').length,
      diproses: list.filter((p) => p.status === 'DIPROSES').length,
      selesai: list.filter((p) => p.status === 'SELESAI').length,
    }),
    [list]
  );

  const openModal = (p: PengaduanSaran) => {
    setActiveTarget(p);
    setNextStatus(p.status === 'MENUNGGU' ? 'DIPROSES' : p.status);
    setBalasan(p.balasan_admin ?? '');
    setCatatanInternal(p.catatan_internal ?? '');
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="DIVISI INFORMASI & LAYANAN"
        title="Kotak Masuk Pengaduan & Saran Wali"
        subtitle="Verifikasi aspirasi Wali Santri Putra & Putri, simpan catatan internal antar pengurus, serta kirim Balasan Resmi yang langsung memicu notifikasi ke HP wali."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricTile
          label="Menunggu Verifikasi"
          value={counts.menunggu}
          icon={<Clock className="h-5 w-5 text-warning" />}
          onClick={() => setFilterStatus('MENUNGGU')}
        />
        <MetricTile
          label="Sedang Diproses"
          value={counts.diproses}
          icon={<MessageSquareText className="h-5 w-5 text-primary" />}
          onClick={() => setFilterStatus('DIPROSES')}
        />
        <MetricTile
          label="Selesai Ditindaklanjuti"
          value={counts.selesai}
          icon={<CheckCircle2 className="h-5 w-5 text-success" />}
          onClick={() => setFilterStatus('SELESAI')}
        />
      </div>

      <Card className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari judul, isi aduan, nama santri, atau NIS..."
            className="w-full sm:w-72"
          />
          <Select
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | StatusPengaduan)
            }
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'MENUNGGU', label: 'Menunggu' },
              { value: 'DIPROSES', label: 'Diproses' },
              { value: 'SELESAI', label: 'Selesai' },
            ]}
          />
          <Select
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Kategori' },
              ...kategoriOptions,
            ]}
          />
        </FilterBar>

        <DataTable
          loading={loading}
          data={filtered}
          emptyTitle="Kotak masuk pengaduan masih kosong"
          emptyDescription="Pengaduan atau saran yang dikirim Wali Santri melalui Portal Wali akan masuk di sini."
          columns={[
            {
              key: 'waktu',
              header: 'Waktu Masuk',
              render: (p) => (
                <span className="text-xs text-muted whitespace-nowrap">
                  {formatTanggalWaktuWIB(p.created_at)}
                </span>
              ),
            },
            {
              key: 'pengirim',
              header: 'Wali / Santri',
              render: (p) => {
                const s = santriMap.get(p.santri_id);
                return (
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">
                        {toUpperName(s?.nama ?? p.santri_id)}
                      </span>
                      <GenderBadge kategori={p.unit_gender} />
                    </div>
                    <p className="text-xs text-muted">
                      NIS {s?.nis ?? '-'} • Wali: {s?.nama_wali ?? '-'}
                    </p>
                  </div>
                );
              },
            },
            {
              key: 'isi',
              header: 'Judul & Pesan',
              render: (p) => (
                <div className="max-w-md space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      status=""
                      variant="neutral"
                      label={p.kategori || 'Umum'}
                    />
                    <span className="font-bold text-ink text-sm">
                      {p.judul}
                    </span>
                  </div>
                  <p className="text-xs text-muted line-clamp-2">
                    {p.isi_pesan}
                  </p>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (p) => <StatusBadge status={p.status} />,
            },
          ]}
          rowActions={(p) => (
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => openModal(p)}
            >
              Tindak Lanjuti
            </Button>
          )}
        />
      </Card>

      <Modal
        open={Boolean(activeTarget)}
        onClose={() => setActiveTarget(null)}
        title={`Tindak Lanjuti Pengaduan — ${activeTarget?.judul ?? ''}`}
        size="lg"
      >
        {activeTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await informasiService.prosesPengaduan({
                  id: activeTarget.id,
                  status: nextStatus,
                  balasanAdmin: balasan,
                  catatanInternal,
                  session: adminSession,
                });
                showToast({
                  type: 'success',
                  title: 'Tindak lanjut disimpan & notifikasi dikirim ke wali',
                });
                setActiveTarget(null);
                await loadData();
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-4"
          >
            <div className="rounded-base border border-line bg-canvas p-3.5 space-y-1 text-xs">
              <p className="font-bold text-muted uppercase">Pesan Wali Santri:</p>
              <p className="text-sm text-ink whitespace-pre-wrap">
                {activeTarget.isi_pesan}
              </p>
            </div>

            <Select
              label="Status Penanganan"
              value={nextStatus}
              onChange={(e) =>
                setNextStatus(e.target.value as StatusPengaduan)
              }
              options={[
                { value: 'MENUNGGU', label: 'Menunggu' },
                { value: 'DIPROSES', label: 'Diproses' },
                { value: 'SELESAI', label: 'Selesai' },
              ]}
            />

            <Textarea
              label="Balasan Resmi (Terlihat di Portal Wali & Notifikasi)"
              value={balasan}
              onChange={(e) => setBalasan(e.target.value)}
              rows={4}
              placeholder="Tulis tanggapan resmi pesantren kepada Wali Santri..."
            />

            <div className="space-y-1">
              <label className="text-sm font-semibold text-ink flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-warning" /> Catatan Internal
                Pengurus (Rahasia — Tidak Terlihat Wali)
              </label>
              <Textarea
                value={catatanInternal}
                onChange={(e) => setCatatanInternal(e.target.value)}
                rows={2}
                placeholder="Catatan koordinasi internal antar pengurus..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button
                variant="ghost"
                type="button"
                onClick={() => setActiveTarget(null)}
              >
                Batal
              </Button>
              <Button variant="primary" type="submit" loading={saving}>
                Simpan & Kirim Notifikasi Wali
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
