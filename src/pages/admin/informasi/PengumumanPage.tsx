import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, Pin, Plus, Trash2 } from 'lucide-react';
import {
  Button,
  Card,
  Checkbox,
  ConfirmModal,
  DataTable,
  HeroCard,
  Input,
  Modal,
  SearchInput,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import {
  informasiService,
  isPengumumanAktif,
} from '@/services/informasi.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Pengumuman } from '@/types';
import { formatTanggalID, toISOJakarta } from '@/utils/formatters';

const MAX_RINGKAS = 240;

export const PengumumanPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(true);
  const [list, setList] = useState<Pengumuman[]>([]);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [judul, setJudul] = useState('');
  const [isiRingkas, setIsiRingkas] = useState('');
  const [tanggalTayang, setTanggalTayang] = useState(() =>
    toISOJakarta().slice(0, 10)
  );
  const [tanggalBerakhir, setTanggalBerakhir] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Pengumuman | null>(null);
  const todayISO = toISOJakarta().slice(0, 10);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await repo.list('pengumuman');
      rows.sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return b.tanggal_tayang.localeCompare(a.tanggal_tayang);
      });
      setList(rows);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.judul.toLowerCase().includes(q) ||
        p.isi_ringkas.toLowerCase().includes(q)
    );
  }, [list, search]);

  const openCreate = () => {
    setEditingId(null);
    setJudul('');
    setIsiRingkas('');
    setTanggalTayang(todayISO);
    setTanggalBerakhir('');
    setIsPinned(false);
    setFormOpen(true);
  };

  const openEdit = (p: Pengumuman) => {
    setEditingId(p.id);
    setJudul(p.judul);
    setIsiRingkas(p.isi_ringkas);
    setTanggalTayang(p.tanggal_tayang);
    setTanggalBerakhir(p.tanggal_berakhir ?? '');
    setIsPinned(p.is_pinned);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await informasiService.savePengumuman(
        {
          id: editingId ?? undefined,
          judul,
          isi_ringkas: isiRingkas,
          tanggal_tayang: tanggalTayang,
          tanggal_berakhir: tanggalBerakhir || null,
          is_pinned: isPinned,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingId ? 'Pengumuman diperbarui' : 'Pengumuman diterbitkan',
      });
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan pengumuman',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="DIVISI INFORMASI & LAYANAN"
        title="Pengumuman Singkat & Prioritas"
        subtitle="Pengumuman yang disematkan (Pin) tampil di urutan paling atas Portal Publik & Beranda Wali. Tanggal berakhir otomatis menyembunyikan pengumuman kedaluwarsa."
        action={
          <Button
            size="sm"
            variant="accent"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            + Buat Pengumuman
          </Button>
        }
      />

      <Card className="space-y-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Cari judul atau isi pengumuman..."
          className="w-full sm:w-80"
        />

        <DataTable
          loading={loading}
          data={filtered}
          emptyTitle="Belum ada pengumuman"
          columns={[
            {
              key: 'judul',
              header: 'Pengumuman',
              render: (p) => (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {p.is_pinned && (
                      <StatusBadge
                        status=""
                        variant="lime"
                        label="PIN PRIORITAS"
                      />
                    )}
                    <span className="font-bold text-ink">{p.judul}</span>
                  </div>
                  <p className="text-xs text-muted">{p.isi_ringkas}</p>
                </div>
              ),
            },
            {
              key: 'jadwal',
              header: 'Masa Tayang',
              render: (p) => (
                <div className="text-xs">
                  <p className="font-semibold text-ink">
                    Mulai: {formatTanggalID(p.tanggal_tayang)}
                  </p>
                  <p className="text-muted">
                    Berakhir:{' '}
                    {p.tanggal_berakhir
                      ? formatTanggalID(p.tanggal_berakhir)
                      : 'Tidak dibatasi'}
                  </p>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status Portal',
              render: (p) => {
                const aktif = isPengumumanAktif(p, todayISO);
                const expired = Boolean(
                  p.tanggal_berakhir && p.tanggal_berakhir < todayISO
                );
                return (
                  <StatusBadge
                    status={aktif ? 'TAYANG' : expired ? 'DIBATALKAN' : 'MENUNGGU'}
                    label={
                      aktif
                        ? 'Aktif Tayang'
                        : expired
                          ? 'Kedaluwarsa'
                          : 'Terjadwal'
                    }
                  />
                );
              },
            },
          ]}
          rowActions={(p) => (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                title={p.is_pinned ? 'Lepas Pin' : 'Sematkan (Pin)'}
                onClick={async () => {
                  await informasiService.savePengumuman(
                    { ...p, is_pinned: !p.is_pinned },
                    adminSession
                  );
                  await loadData();
                }}
              >
                <Pin
                  className={`h-4 w-4 ${
                    p.is_pinned ? 'text-primary fill-primary' : 'text-muted'
                  }`}
                />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Edit"
                onClick={() => openEdit(p)}
              >
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Hapus"
                onClick={() => setDeleteTarget(p)}
              >
                <Trash2 className="h-4 w-4 text-critical" />
              </Button>
            </div>
          )}
        />
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Pengumuman' : 'Buat Pengumuman Singkat'}
        subtitle="Isi ringkas padat (maksimal 240 karakter) agar mudah dibaca di layar HP wali santri."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Judul Singkat"
            value={judul}
            onChange={(e) => setJudul(e.target.value)}
            placeholder="Mis. Jadwal Libur Awal Ramadhan 1448 H"
            required
          />

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-ink">
                Isi Ringkas
              </label>
              <span
                className={`text-xs font-bold ${
                  isiRingkas.length > MAX_RINGKAS
                    ? 'text-critical'
                    : 'text-muted'
                }`}
              >
                {isiRingkas.length}/{MAX_RINGKAS} karakter
              </span>
            </div>
            <Textarea
              value={isiRingkas}
              maxLength={MAX_RINGKAS}
              onChange={(e) => setIsiRingkas(e.target.value)}
              rows={3}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Tanggal Tayang"
              type="date"
              value={tanggalTayang}
              onChange={(e) => setTanggalTayang(e.target.value)}
              required
            />
            <Input
              label="Tanggal Berakhir (Opsional)"
              type="date"
              value={tanggalBerakhir}
              onChange={(e) => setTanggalBerakhir(e.target.value)}
            />
          </div>

          <Checkbox
            label="Sematkan sebagai Pin / Prioritas di atas"
            checked={isPinned}
            onChange={(e) => setIsPinned(e.target.checked)}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Pengumuman
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Hapus Pengumuman "${deleteTarget?.judul ?? ''}"?`}
        description="Pengumuman ini tidak akan lagi tampil di Portal Publik maupun Portal Wali."
        confirmLabel="Hapus Pengumuman"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await informasiService.deletePengumuman(
            deleteTarget.id,
            adminSession
          );
          showToast({ type: 'success', title: 'Pengumuman dihapus' });
          setDeleteTarget(null);
          await loadData();
        }}
      />
    </div>
  );
};
