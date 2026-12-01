import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bold,
  Calendar,
  Edit3,
  Eye,
  Italic,
  Link as LinkIcon,
  List,
  Newspaper,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  DataTable,
  FilterBar,
  HeroCard,
  ImageUploader,
  Input,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import {
  informasiService,
  isBeritaTampilPublik,
} from '@/services/informasi.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Berita, StatusBerita } from '@/types';
import { formatTanggalID, toISOJakarta } from '@/utils/formatters';

export const BeritaPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [loading, setLoading] = useState(true);
  const [list, setList] = useState<Berita[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StatusBerita>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [judul, setJudul] = useState('');
  const [gambarUrl, setGambarUrl] = useState('/logo-mywhi.png');
  const [konten, setKonten] = useState('');
  const [penulis, setPenulis] = useState('');
  const [tanggalTerbit, setTanggalTerbit] = useState(() =>
    toISOJakarta().slice(0, 10)
  );
  const [status, setStatus] = useState<StatusBerita>('TAYANG');
  const [saving, setSaving] = useState(false);

  const [previewTarget, setPreviewTarget] = useState<Berita | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Berita | null>(null);

  const todayISO = toISOJakarta().slice(0, 10);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await repo.list('berita', {
        orderBy: { field: 'tanggal_terbit', direction: 'desc' },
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
    return list.filter((b) => {
      if (filterStatus !== 'ALL' && b.status !== filterStatus) return false;
      if (!q) return true;
      return (
        b.judul.toLowerCase().includes(q) ||
        b.penulis.toLowerCase().includes(q) ||
        b.konten.toLowerCase().includes(q)
      );
    });
  }, [list, search, filterStatus]);

  const openCreate = () => {
    setEditingId(null);
    setJudul('');
    setGambarUrl('/logo-mywhi.png');
    setKonten('');
    setPenulis(adminSession?.nama_tampil ?? 'Redaksi Media WHI');
    setTanggalTerbit(todayISO);
    setStatus('TAYANG');
    setFormOpen(true);
  };

  const openEdit = (b: Berita) => {
    setEditingId(b.id);
    setJudul(b.judul);
    setGambarUrl(b.gambar_url);
    setKonten(b.konten);
    setPenulis(b.penulis);
    setTanggalTerbit(b.tanggal_terbit);
    setStatus(b.status);
    setFormOpen(true);
  };

  const appendMarkup = (snippet: string) => {
    setKonten((prev) => (prev ? `${prev}\n${snippet}` : snippet));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await informasiService.saveBerita(
        {
          id: editingId ?? undefined,
          judul,
          gambar_url: gambarUrl,
          konten,
          penulis,
          tanggal_terbit: tanggalTerbit,
          status,
        },
        adminSession
      );
      showToast({
        type: 'success',
        title: editingId ? 'Berita diperbarui' : 'Berita berhasil disimpan',
      });
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan berita',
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
        title="Berita & Artikel Pesantren"
        subtitle="Kelola berita kegiatan pesantren (Putra & Putri terpadu). Berita berstatus Tayang dengan tanggal ≤ hari ini otomatis tampil di Portal Publik & Wali."
        action={
          <Button
            size="sm"
            variant="accent"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            + Tulis Berita Baru
          </Button>
        }
      />

      <Card className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari judul, penulis, atau isi berita..."
            className="w-full sm:w-72"
          />
          <Select
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | StatusBerita)
            }
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'TAYANG', label: 'Tayang' },
              { value: 'DRAF', label: 'Draf' },
            ]}
          />
        </FilterBar>

        <DataTable
          loading={loading}
          data={filtered}
          emptyTitle="Belum ada berita"
          emptyDescription='Klik "+ Tulis Berita Baru" untuk mempublikasikan artikel pertama.'
          columns={[
            {
              key: 'judul',
              header: 'Artikel & Gambar',
              render: (b) => {
                const scheduled =
                  b.status === 'TAYANG' && b.tanggal_terbit > todayISO;
                return (
                  <div className="flex items-start gap-3">
                    <img
                      src={b.gambar_url || '/logo-mywhi.png'}
                      alt={b.judul}
                      className="h-12 w-16 rounded-base object-cover border border-line shrink-0 bg-canvas"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-ink line-clamp-1">
                        {b.judul}
                      </p>
                      <p className="text-xs text-muted line-clamp-1">
                        {b.konten}
                      </p>
                      {scheduled && (
                        <div className="mt-1">
                          <StatusBadge
                            status=""
                            variant="info"
                            label={`Terjadwal (${formatTanggalID(
                              b.tanggal_terbit
                            )})`}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              },
            },
            {
              key: 'penulis',
              header: 'Penulis & Tanggal',
              render: (b) => (
                <div className="text-xs">
                  <p className="font-semibold text-ink">{b.penulis}</p>
                  <p className="text-muted flex items-center gap-1 mt-0.5">
                    <Calendar className="h-3 w-3" />
                    {formatTanggalID(b.tanggal_terbit)}
                  </p>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status Portal',
              render: (b) => (
                <StatusBadge
                  status={b.status}
                  label={
                    isBeritaTampilPublik(b, todayISO)
                      ? 'Tayang di Portal'
                      : b.status === 'TAYANG'
                        ? 'Terjadwal'
                        : 'Draf'
                  }
                />
              ),
            },
          ]}
          rowActions={(b) => (
            <div className="flex items-center justify-end gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="Pratinjau Tampilan Portal"
                onClick={() => setPreviewTarget(b)}
              >
                <Eye className="h-4 w-4 text-primary" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Edit"
                onClick={() => openEdit(b)}
              >
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Hapus"
                onClick={() => setDeleteTarget(b)}
              >
                <Trash2 className="h-4 w-4 text-critical" />
              </Button>
            </div>
          )}
        />
      </Card>

      {/* FORM TAMBAH / EDIT BERITA */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Berita / Artikel' : 'Tulis Berita Baru'}
        subtitle="Konten disanitasi otomatis dari tag HTML berbahaya (anti-XSS)."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Judul Berita"
            value={judul}
            onChange={(e) => setJudul(e.target.value)}
            placeholder="Mis. Pembukaan Tahun Ajaran Baru 2026/2027"
            required
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input
              label="Nama Penulis"
              value={penulis}
              onChange={(e) => setPenulis(e.target.value)}
              required
            />
            <Input
              label="Tanggal Terbit (Bisa Dijadwalkan)"
              type="date"
              value={tanggalTerbit}
              onChange={(e) => setTanggalTerbit(e.target.value)}
              required
            />
            <Select
              label="Status Publikasi"
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusBerita)}
              options={[
                { value: 'TAYANG', label: 'Tayang (Publikasikan)' },
                { value: 'DRAF', label: 'Draf (Simpan Sementara)' },
              ]}
            />
          </div>

          <ImageUploader
            label="Gambar Utama Berita"
            value={gambarUrl}
            onChange={setGambarUrl}
          />

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold text-ink">
                Isi Artikel (Teks Terformat Aman)
              </label>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => appendMarkup('**Teks Tebal**')}
                  title="Tebal"
                >
                  <Bold className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => appendMarkup('_Teks Miring_')}
                  title="Miring"
                >
                  <Italic className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => appendMarkup('- Poin daftar')}
                  title="Daftar"
                >
                  <List className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    appendMarkup('[Teks Tautan](https://whi-lumajang.ponpes.id)')
                  }
                  title="Tautan"
                >
                  <LinkIcon className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <Textarea
              value={konten}
              onChange={(e) => setKonten(e.target.value)}
              rows={7}
              placeholder="Tulis isi artikel berita secara lengkap..."
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Berita
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL PRATINJAU TAMPILAN PORTAL */}
      <Modal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title="Pratinjau Tampilan Portal Publik"
        size="lg"
      >
        {previewTarget && (
          <article className="space-y-4">
            <img
              src={previewTarget.gambar_url || '/logo-mywhi.png'}
              alt={previewTarget.judul}
              className="w-full max-h-64 object-cover rounded-card border border-line"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-muted">
                <Newspaper className="h-3.5 w-3.5 text-primary" />
                <span>{previewTarget.penulis}</span>
                <span>•</span>
                <span>{formatTanggalID(previewTarget.tanggal_terbit)}</span>
              </div>
              <h2 className="text-xl font-extrabold text-tertiary">
                {previewTarget.judul}
              </h2>
            </div>
            <div className="space-y-2 text-sm text-ink leading-relaxed whitespace-pre-wrap">
              {previewTarget.konten}
            </div>
          </article>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Hapus Berita "${deleteTarget?.judul ?? ''}"?`}
        description="Berita akan dihapus permanen dari Portal Publik dan Portal Wali."
        confirmLabel="Hapus Berita"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await informasiService.deleteBerita(deleteTarget.id, adminSession);
          showToast({ type: 'success', title: 'Berita dihapus' });
          setDeleteTarget(null);
          await loadData();
        }}
      />
    </div>
  );
};
