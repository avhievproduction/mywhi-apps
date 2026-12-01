import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CreditCard,
  Megaphone,
  MessageSquareText,
  Newspaper,
  PiggyBank,
  Send,
} from 'lucide-react';
import {
  Button,
  Card,
  HeroCard,
  Input,
  Modal,
  SectionHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import {
  isBeritaTampilPublik,
  isPengumumanAktif,
} from '@/services/informasi.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Berita,
  KalenderAgenda,
  KeamananPerizinan,
  Notifikasi,
  PengaduanSaran,
  Pengumuman,
  TabunganRekening,
} from '@/types';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  generateUUID,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';

export const WaliInformasiPage: React.FC = () => {
  const { waliSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [kelasNama, setKelasNama] = useState('-');
  const [totalTagihanAktif, setTotalTagihanAktif] = useState(0);
  const [tabunganRek, setTabunganRek] = useState<TabunganRekening | null>(null);
  const [activeIzin, setActiveIzin] = useState<KeamananPerizinan | null>(null);
  const [pengumuman, setPengumuman] = useState<Pengumuman[]>([]);
  const [berita, setBerita] = useState<Berita[]>([]);
  const [agendaAll, setAgendaAll] = useState<KalenderAgenda[]>([]);
  const [pengaduanList, setPengaduanList] = useState<PengaduanSaran[]>([]);

  const [agendaTab, setAgendaTab] = useState<'HARI_INI' | 'BESOK' | 'MENDATANG'>(
    'HARI_INI'
  );
  const [kalenderDocModal, setKalenderDocModal] =
    useState<KalenderAgenda | null>(null);

  // Pengaduan form
  const [aduanOpen, setAduanOpen] = useState(false);
  const [aduanKategori, setAduanKategori] = useState('Layanan & Fasilitas');
  const [aduanJudul, setAduanJudul] = useState('');
  const [aduanPesan, setAduanPesan] = useState('');
  const [aduanSaving, setAduanSaving] = useState(false);

  const todayISO = toISOJakarta().slice(0, 10);
  const tomorrowISO = new Date(Date.now() + 86_400_000)
    .toISOString()
    .slice(0, 10);

  const loadData = useCallback(async () => {
    if (!waliSession) return;
    await repo.init();
    const [kls, tagihan, rekList, izinList, png, brt, ag, aduan] =
      await Promise.all([
        repo.get('kelas', waliSession.kelas_id),
        repo.list('tagihan_santri', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('tabungan_rekening', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
          limit: 1,
        }),
        repo.list('keamanan_perizinan', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
        repo.list('pengumuman'),
        repo.list('berita'),
        repo.list('kalender_agenda'),
        repo.list('pengaduan_saran', {
          where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
        }),
      ]);

    setKelasNama(kls?.nama_kelas ?? '-');
    setTotalTagihanAktif(
      tagihan
        .filter((t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN')
        .reduce((s, t) => s + t.sisa, 0)
    );
    setTabunganRek(rekList[0] ?? null);

    const openIzin =
      izinList.find(
        (i) => i.status === 'SEDANG_IZIN' || i.status === 'TERLAMBAT'
      ) ?? null;
    setActiveIzin(openIzin);

    setPengumuman(
      png
        .filter((p) => isPengumumanAktif(p, todayISO))
        .sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          return b.tanggal_tayang.localeCompare(a.tanggal_tayang);
        })
    );
    setBerita(
      brt
        .filter((b) => isBeritaTampilPublik(b, todayISO))
        .sort((a, b) => b.tanggal_terbit.localeCompare(a.tanggal_terbit))
    );
    setAgendaAll(ag);
    setPengaduanList(
      [...aduan].sort((a, b) => b.created_at.localeCompare(a.created_at))
    );
  }, [waliSession, todayISO]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const kalenderDokumen = useMemo(
    () => agendaAll.find((a) => a.tipe === 'KALENDER_DOKUMEN') ?? null,
    [agendaAll]
  );

  const filteredAgenda = useMemo(() => {
    const unit = waliSession?.unit_gender;
    const jadwal = agendaAll
      .filter(
        (a) =>
          a.tipe === 'AGENDA_JADWAL' &&
          (!a.sasaran || a.sasaran === 'SEMUA' || a.sasaran === unit)
      )
      .sort((a, b) => a.tanggal_mulai.localeCompare(b.tanggal_mulai));

    if (agendaTab === 'HARI_INI') {
      return jadwal.filter(
        (a) => a.tanggal_mulai <= todayISO && a.tanggal_selesai >= todayISO
      );
    }
    if (agendaTab === 'BESOK') {
      return jadwal.filter(
        (a) =>
          a.tanggal_mulai <= tomorrowISO && a.tanggal_selesai >= tomorrowISO
      );
    }
    return jadwal.filter((a) => a.tanggal_mulai > tomorrowISO);
  }, [agendaAll, agendaTab, todayISO, tomorrowISO, waliSession?.unit_gender]);

  if (!waliSession) return null;

  const handleKirimPengaduan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aduanJudul.trim() || !aduanPesan.trim()) return;
    setAduanSaving(true);
    try {
      const now = toISOJakarta();
      await repo.create('pengaduan_saran', {
        id: generateUUID(),
        santri_id: waliSession.santri_id,
        unit_gender: waliSession.unit_gender,
        kategori: aduanKategori,
        judul: aduanJudul.trim(),
        isi_pesan: aduanPesan.trim(),
        status: 'MENUNGGU',
        balasan_admin: null,
        catatan_internal: null,
        replied_by: null,
        replied_at: null,
        created_at: now,
      });

      await repo.create('notifikasi', {
        id: generateUUID(),
        penerima_tipe: 'ADMIN',
        penerima_id: 'ADMIN_INFORMASI',
        judul: 'Pengaduan Baru dari Wali Santri',
        isi: `${toUpperName(waliSession.nama)}: "${aduanJudul.trim()}"`,
        tautan: '/admin/informasi/pengaduan',
        dibaca: false,
        created_at: now,
      } as Notifikasi);

      await auditService.logActivity({
        kategori_actor: 'WALI_SANTRI',
        role: 'WALI_SANTRI',
        actor_id: waliSession.santri_id,
        actor_nama: waliSession.nama,
        modul: 'INFORMASI',
        aksi: 'KIRIM_PENGADUAN',
        detail: `Mengirim pengaduan/saran: "${aduanJudul.trim()}".`,
      });

      showToast({
        type: 'success',
        title: 'Pengaduan / saran berhasil dikirim ke pengurus',
      });
      setAduanJudul('');
      setAduanPesan('');
      setAduanOpen(false);
      await loadData();
    } finally {
      setAduanSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* HERO CARD RINGKASAN SANTRI */}
      <HeroCard
        badge={
          activeIzin
            ? activeIzin.status === 'TERLAMBAT'
              ? 'Perlu Perhatian: Terlambat Kembali'
              : 'Status: Sedang Izin'
            : 'Di Pesantren'
        }
        title={toUpperName(waliSession.nama)}
        subtitle={`${kelasNama} • NIS ${waliSession.nis}`}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to="/portal/pembayaran"
            className="rounded-card bg-white/12 p-3 hover:bg-white/20 transition-colors"
          >
            <p className="text-[11px] text-white/75 flex items-center gap-1">
              <CreditCard className="h-3.5 w-3.5" /> Total Tagihan Aktif
            </p>
            <p className="text-base font-extrabold mt-0.5">
              {formatRupiah(totalTagihanAktif)}
            </p>
          </Link>
          <Link
            to="/portal/pembayaran"
            className="rounded-card bg-white/12 p-3 hover:bg-white/20 transition-colors"
          >
            <p className="text-[11px] text-white/75 flex items-center gap-1">
              <PiggyBank className="h-3.5 w-3.5" /> Saldo Tabungan
            </p>
            <p className="text-base font-extrabold mt-0.5">
              {tabunganRek?.status === 'AKTIF'
                ? formatRupiah(tabunganRek.saldo_terkini)
                : tabunganRek?.status === 'MENUNGGU_PERSETUJUAN'
                  ? 'Menunggu ACC'
                  : 'Belum Aktif'}
            </p>
          </Link>
        </div>
      </HeroCard>

      {/* PENGUMUMAN SINGKAT */}
      <Card className="space-y-3">
        <SectionHeader
          title="Pengumuman Singkat"
          action={<Megaphone className="h-4 w-4 text-primary" />}
        />
        {pengumuman.length === 0 ? (
          <p className="text-xs text-muted">Belum ada pengumuman aktif.</p>
        ) : (
          <div className="space-y-2">
            {pengumuman.slice(0, 4).map((p) => (
              <div
                key={p.id}
                className="rounded-base border border-line bg-canvas/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-ink">{p.judul}</p>
                  {p.is_pinned && (
                    <StatusBadge status="DISETUJUI" label="Penting" />
                  )}
                </div>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  {p.isi_ringkas}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* BERITA PESANTREN */}
      <Card className="space-y-3">
        <SectionHeader
          title="Berita & Artikel"
          action={<Newspaper className="h-4 w-4 text-primary" />}
        />
        {berita.length === 0 ? (
          <p className="text-xs text-muted">Belum ada berita tayang.</p>
        ) : (
          <div className="space-y-2.5">
            {berita.slice(0, 4).map((b) => (
              <Link
                key={b.id}
                to={`/berita/${b.id}`}
                className="flex items-center gap-3 rounded-base border border-line p-2.5 hover:bg-hover/50 transition-colors"
              >
                <img
                  src={b.gambar_url || '/logo-mywhi.png'}
                  alt={b.judul}
                  className="h-14 w-16 rounded-base object-cover bg-white border border-line shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-ink line-clamp-2">
                    {b.judul}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {b.penulis} • {formatTanggalID(b.tanggal_terbit)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {/* KALENDER AKADEMIK & AGENDA */}
      <Card className="space-y-3">
        <SectionHeader
          title="Agenda & Kalender"
          action={
            kalenderDokumen ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Calendar className="h-3.5 w-3.5" />}
                onClick={() => setKalenderDocModal(kalenderDokumen)}
              >
                Kalender Resmi
              </Button>
            ) : undefined
          }
        />

        <div className="grid grid-cols-3 gap-1 rounded-base bg-canvas p-1 border border-line">
          {(
            [
              { id: 'HARI_INI', label: 'Hari Ini' },
              { id: 'BESOK', label: 'Besok' },
              { id: 'MENDATANG', label: 'Mendatang' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAgendaTab(t.id)}
              className={`min-h-[36px] rounded-base text-xs font-bold ${
                agendaTab === t.id
                  ? 'bg-primary text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {filteredAgenda.length === 0 ? (
          <p className="text-xs text-muted text-center py-3">
            Tidak ada agenda pada kategori ini.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredAgenda.slice(0, 5).map((a) => (
              <div
                key={a.id}
                className="rounded-base border border-line p-3 text-xs"
              >
                <p className="font-bold text-ink">{a.judul}</p>
                <p className="text-primary font-semibold mt-0.5">
                  {formatTanggalID(a.tanggal_mulai)}
                </p>
                {a.keterangan && (
                  <p className="text-muted mt-0.5">{a.keterangan}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* LAYANAN PENGADUAN & SARAN */}
      <Card className="space-y-3">
        <SectionHeader
          title="Layanan Pengaduan & Saran"
          description="Sampaikan aspirasi langsung kepada pengurus pesantren."
          action={
            <Button
              size="sm"
              variant="primary"
              leftIcon={<MessageSquareText className="h-3.5 w-3.5" />}
              onClick={() => setAduanOpen(true)}
            >
              Tulis Aduan
            </Button>
          }
        />

        {pengaduanList.length === 0 ? (
          <p className="text-xs text-muted">
            Belum ada riwayat pengaduan yang Anda kirim.
          </p>
        ) : (
          <div className="space-y-2.5">
            {pengaduanList.map((pg) => (
              <div
                key={pg.id}
                className="rounded-base border border-line bg-canvas/60 p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-ink">{pg.judul}</span>
                  <StatusBadge status={pg.status} />
                </div>
                <p className="text-muted">{pg.isi_pesan}</p>
                {pg.balasan_admin && (
                  <div className="rounded-base bg-hover/70 border border-primary/20 p-2.5 text-ink">
                    <p className="font-bold text-primary text-[11px]">
                      Balasan Resmi Pengurus ({pg.replied_by ?? 'Admin'}):
                    </p>
                    <p className="mt-0.5">{pg.balasan_admin}</p>
                  </div>
                )}
                <p className="text-[10px] text-muted">
                  {formatTanggalWaktuWIB(pg.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* MODAL FORM PENGADUAN */}
      <Modal
        open={aduanOpen}
        onClose={() => setAduanOpen(false)}
        title="Kirim Pengaduan / Saran"
        size="md"
      >
        <form onSubmit={handleKirimPengaduan} className="space-y-3">
          <Select
            label="Kategori"
            value={aduanKategori}
            onChange={(e) => setAduanKategori(e.target.value)}
            options={[
              { value: 'Layanan & Fasilitas', label: 'Layanan & Fasilitas' },
              { value: 'Akademik & Kitab', label: 'Akademik & Kitab' },
              { value: 'Keamanan & Perizinan', label: 'Keamanan & Perizinan' },
              { value: 'Keuangan & Administrasi', label: 'Keuangan & Administrasi' },
              { value: 'Lainnya', label: 'Lainnya' },
            ]}
          />
          <Input
            label="Judul Singkat"
            value={aduanJudul}
            onChange={(e) => setAduanJudul(e.target.value)}
            placeholder="Mis. Mohon info jadwal penjengukan"
            required
          />
          <Textarea
            label="Isi Pengaduan / Saran"
            value={aduanPesan}
            onChange={(e) => setAduanPesan(e.target.value)}
            rows={4}
            required
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setAduanOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              loading={aduanSaving}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              Kirim Pengaduan
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL KALENDER RESMI */}
      <Modal
        open={Boolean(kalenderDocModal)}
        onClose={() => setKalenderDocModal(null)}
        title={kalenderDocModal?.judul ?? 'Kalender Akademik'}
        size="lg"
      >
        {kalenderDocModal && (
          <img
            src={kalenderDocModal.file_url}
            alt={kalenderDocModal.judul}
            className="w-full rounded-base border border-line object-contain max-h-[70vh]"
          />
        )}
      </Modal>
    </div>
  );
};
