import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  HelpCircle,
  Home,
  LogIn,
  Megaphone,
  MessageCircle,
  Newspaper,
  Phone,
  ShieldCheck,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Button,
  Card,
  CopyButton,
  HeroCard,
  Logo,
  Modal,
  SearchInput,
  SectionHeader,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import {
  isBeritaTampilPublik,
  isPengumumanAktif,
} from '@/services/informasi.service';
import {
  getHijriStripDays,
  getNextPrayerCountdown,
  getTodayPrayerSchedule,
  type PrayerSchedule,
} from '@/services/prayer.service';
import { settingsService } from '@/services/settings.service';
import { HijriCalendarSection } from '@/components/public/HijriCalendarSection';
import { MonthlyPrayerModal } from '@/components/public/MonthlyPrayerModal';
import { QuranReaderSection } from '@/components/public/QuranReaderSection';
import type {
  Berita,
  DoaHarian,
  KalenderAgenda,
  LembagaSettings,
  Pengumuman,
  SystemSettings,
} from '@/types';
import { formatTanggalID, normalizeWA, toISOJakarta } from '@/utils/formatters';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const FAQ_ITEMS = [
  {
    q: 'Bagaimana cara masuk ke Portal Wali Santri?',
    a: 'Tekan tombol "Portal Wali", lalu ikuti 3 langkah: Pilih Kelas, Pilih Nama Santri, dan masukkan NIS 8 digit santri sebagai kunci verifikasi.',
  },
  {
    q: 'Bagaimana cara membayar tagihan pendidikan dari rumah?',
    a: 'Masuk ke Portal Wali → menu Pembayaran. Anda dapat melihat tagihan terbuka dan mengunggah bukti transfer bank atau QRIS statis sesuai unit Putra/Putri.',
  },
  {
    q: 'Bagaimana cara mengajukan izin keluar/pulang santri?',
    a: 'Masuk ke Portal Wali → menu Perizinan → tombol Ajukan Izin Baru. Pengajuan akan diverifikasi oleh Pengurus Keamanan Putra/Putri.',
  },
  {
    q: 'Mengapa buku tabungan santri belum aktif di Portal Wali?',
    a: 'Layanan tabungan santri menggunakan sistem Opt-In. Wali dapat mengajukan buka buku tabungan melalui menu Pembayaran → Tabungan untuk disetujui petugas.',
  },
];

export const PortalPublikPage: React.FC = () => {
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [berita, setBerita] = useState<Berita[]>([]);
  const [pengumuman, setPengumuman] = useState<Pengumuman[]>([]);
  const [agendaAll, setAgendaAll] = useState<KalenderAgenda[]>([]);
  const [doaList, setDoaList] = useState<DoaHarian[]>([]);
  const [hijriOffset, setHijriOffset] = useState(0);
  const [sysSettings, setSysSettings] = useState<SystemSettings | null>(null);
  const [monthlyPrayerOpen, setMonthlyPrayerOpen] = useState(false);

  const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule | null>(
    null
  );
  const [nowTick, setNowTick] = useState(() => new Date());

  // Doa Harian UI state
  const [doaSearch, setDoaSearch] = useState('');
  const [doaKategori, setDoaKategori] = useState('SEMUA');
  const [arabFontScale, setArabFontScale] = useState(1);

  // Agenda tab & modal kalender dokumen
  const [agendaTab, setAgendaTab] = useState<'HARI_INI' | 'BESOK' | 'MENDATANG'>(
    'HARI_INI'
  );
  const [kalenderDocModal, setKalenderDocModal] =
    useState<KalenderAgenda | null>(null);
  const [activeMobileNav, setActiveMobileNav] = useState<
    'beranda' | 'alquran' | 'sholat' | 'hijriyah'
  >('beranda');

  const scrollToSection = (
    sectionId: string,
    navKey: 'beranda' | 'alquran' | 'sholat' | 'hijriyah'
  ) => {
    setActiveMobileNav(navKey);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // FAQ accordion
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const todayISO = toISOJakarta().slice(0, 10);
  const tomorrowISO = new Date(Date.now() + 86_400_000)
    .toISOString()
    .slice(0, 10);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const [lem, sys, brt, png, ag, doa] = await Promise.all([
        settingsService.getLembagaSettings(),
        settingsService.getSystemSettings(),
        repo.list('berita'),
        repo.list('pengumuman'),
        repo.list('kalender_agenda'),
        repo.list('doa_harian', {
          orderBy: { field: 'urutan', direction: 'asc' },
        }),
      ]);
      setLembaga(lem);
      setSysSettings(sys);
      setHijriOffset(sys?.hijri_offset_days ?? 0);

      const publishedBerita = brt
        .filter((b) => isBeritaTampilPublik(b, todayISO))
        .sort((a, b) => b.tanggal_terbit.localeCompare(a.tanggal_terbit));
      setBerita(publishedBerita);

      const activePengumuman = png
        .filter((p) => isPengumumanAktif(p, todayISO))
        .sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          return b.tanggal_tayang.localeCompare(a.tanggal_tayang);
        });
      setPengumuman(activePengumuman);

      setAgendaAll(ag);
      setDoaList(doa);

      const sched = await getTodayPrayerSchedule(sys);
      setPrayerSchedule(sched);
    })();
  }, [todayISO]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const nextPrayer = useMemo(
    () =>
      prayerSchedule ? getNextPrayerCountdown(prayerSchedule, nowTick) : null,
    [prayerSchedule, nowTick]
  );

  const hijriStrip = useMemo(
    () => getHijriStripDays(nowTick, hijriOffset, 3),
    [nowTick, hijriOffset]
  );

  const kalenderDokumen = useMemo(
    () => agendaAll.find((a) => a.tipe === 'KALENDER_DOKUMEN') ?? null,
    [agendaAll]
  );

  const agendaJadwal = useMemo(
    () =>
      agendaAll
        .filter((a) => a.tipe === 'AGENDA_JADWAL')
        .sort((a, b) => a.tanggal_mulai.localeCompare(b.tanggal_mulai)),
    [agendaAll]
  );

  const filteredAgenda = useMemo(() => {
    if (agendaTab === 'HARI_INI') {
      return agendaJadwal.filter(
        (a) => a.tanggal_mulai <= todayISO && a.tanggal_selesai >= todayISO
      );
    }
    if (agendaTab === 'BESOK') {
      return agendaJadwal.filter(
        (a) =>
          a.tanggal_mulai <= tomorrowISO && a.tanggal_selesai >= tomorrowISO
      );
    }
    return agendaJadwal.filter((a) => a.tanggal_mulai > tomorrowISO);
  }, [agendaJadwal, agendaTab, todayISO, tomorrowISO]);

  const doaCategories = useMemo(
    () => ['SEMUA', ...Array.from(new Set(doaList.map((d) => d.kategori)))],
    [doaList]
  );

  const filteredDoa = useMemo(() => {
    const q = doaSearch.trim().toLowerCase();
    return doaList.filter((d) => {
      if (doaKategori !== 'SEMUA' && d.kategori !== doaKategori) return false;
      if (!q) return true;
      return (
        d.judul.toLowerCase().includes(q) ||
        d.latin.toLowerCase().includes(q) ||
        d.arti.toLowerCase().includes(q)
      );
    });
  }, [doaList, doaKategori, doaSearch]);

  const waUrl = lembaga?.telp_wa
    ? `https://wa.me/${normalizeWA(lembaga.telp_wa)}`
    : null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas text-ink">
      {/* Header Glass */}
      <header className="sticky top-0 z-30 glass-header border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <Logo
              variant="full"
              size="sm"
              subtitle={
                lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam'
              }
            />
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <Link to="/portal/login">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<LogIn className="h-4 w-4" />}
              >
                Portal Wali
              </Button>
            </Link>
            <Link to="/admin/login">
              <Button
                size="sm"
                variant="primary"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
              >
                Admin
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main
        id="publik-beranda"
        className="mx-auto max-w-5xl space-y-6 px-4 py-5 pb-24 md:pb-16"
      >
        {/* Banner PWA Install */}
        {installPrompt && (
          <Card className="border-primary/30 bg-hover/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/logo-mywhi.png"
                alt="MyWHI"
                className="h-10 w-10 rounded-base object-contain bg-white p-1 border border-line"
              />
              <div>
                <p className="text-sm font-extrabold text-tertiary">
                  Pasang MyWHI di Layar Utama
                </p>
                <p className="text-xs text-muted">
                  Akses cepat Portal Wali & jadwal sholat langsung dari HP Anda.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={async () => {
                await installPrompt.prompt();
                setInstallPrompt(null);
              }}
            >
              Pasang Aplikasi
            </Button>
          </Card>
        )}

        {/* Profil Lembaga + Aksi Masuk */}
        <HeroCard
          badge="Portal Resmi Pesantren"
          title={
            lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam'
          }
          subtitle={
            lembaga?.alamat ??
            'Kunir, Kab. Lumajang, Jawa Timur — Sistem Informasi Manajemen Pesantren Terpadu.'
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/portal/login">
                <Button
                  variant="accent"
                  size="sm"
                  leftIcon={<Sparkles className="h-4 w-4" />}
                >
                  Masuk Portal Wali Santri
                </Button>
              </Link>
              <Link to="/admin/login">
                <Button
                  variant="ghost"
                  size="sm"
                  className="!border-white/50 !text-white hover:!bg-white/10"
                >
                  Login Pengurus
                </Button>
              </Link>
            </div>
          }
        />

        {/* JADWAL SHOLAT OTOMATIS + HITUNG MUNDUR */}
        {prayerSchedule && nextPrayer && (
          <div
            id="publik-sholat"
            className="scroll-mt-20 rounded-hero bg-gradient-to-br from-tertiary to-primary text-white p-5 shadow-floating space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/85">
                <Clock className="h-4 w-4 text-secondary" />
                <span>Jadwal Sholat — {prayerSchedule.kota}</span>
              </div>
              <div className="flex items-center gap-2">
                {prayerSchedule.source === 'PERKIRAAN_OFFLINE' && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                    Perkiraan Offline
                  </span>
                )}
                <span className="rounded-full bg-secondary px-3 py-0.5 text-xs font-extrabold text-tertiary">
                  Terdekat: {nextPrayer.label}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 rounded-card bg-white/10 px-4 py-3">
              <div>
                <p className="text-xs text-white/75">
                  Menuju Waktu {nextPrayer.label}
                </p>
                <p className="text-2xl font-extrabold">{nextPrayer.timeHHmm} WIB</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-white/75">Hitung Mundur</p>
                <p className="font-mono text-lg font-extrabold text-secondary">
                  {nextPrayer.countdownText}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {(
                [
                  { key: 'subuh', label: 'Subuh', val: prayerSchedule.subuh },
                  { key: 'dzuhur', label: 'Dzuhur', val: prayerSchedule.dzuhur },
                  { key: 'ashar', label: 'Ashar', val: prayerSchedule.ashar },
                  { key: 'maghrib', label: 'Maghrib', val: prayerSchedule.maghrib },
                  { key: 'isya', label: 'Isya', val: prayerSchedule.isya },
                ] as const
              ).map((item) => {
                const isNext = nextPrayer.key === item.key;
                return (
                  <div
                    key={item.key}
                    className={`rounded-card p-2.5 text-center transition-all ${
                      isNext
                        ? 'bg-secondary text-tertiary font-extrabold shadow-sm'
                        : 'bg-white/10 text-white'
                    }`}
                  >
                    <p className="text-[11px] opacity-85">{item.label}</p>
                    <p className="text-xs sm:text-sm font-extrabold mt-0.5">
                      {item.val}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button
                size="sm"
                variant="accent"
                leftIcon={<Calendar className="h-4 w-4" />}
                onClick={() => setMonthlyPrayerOpen(true)}
              >
                Lihat Jadwal Sholat 1 Bulan
              </Button>
            </div>
          </div>
        )}

        {/* STRIP TANGGAL HIJRIAH + MASEHI BERGULIR HORIZONTAL */}
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {hijriStrip.map((d) => (
            <div
              key={d.iso}
              className={`min-w-[116px] shrink-0 rounded-card border p-3 text-center ${
                d.isToday
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-line bg-hover/60 text-ink'
              }`}
            >
              <p
                className={`text-[10px] font-bold uppercase ${
                  d.isToday ? 'text-secondary' : 'text-muted'
                }`}
              >
                {d.isToday ? 'Hari Ini' : d.dayName}
              </p>
              <p className="text-sm font-extrabold mt-0.5">{d.masehiLabel}</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  d.isToday ? 'text-white/90' : 'text-primary font-semibold'
                }`}
              >
                {d.hijriLabel}
              </p>
            </div>
          ))}
        </div>

        {/* KALENDER HIJRIYAH & MASEHI BULANAN LENGKAP */}
        <HijriCalendarSection
          hijriOffsetDays={hijriOffset}
          agendaJadwal={agendaJadwal}
        />

        {/* PENGUMUMAN & AGENDA */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card className="space-y-3">
            <SectionHeader
              title="Pengumuman Singkat"
              action={<Megaphone className="h-5 w-5 text-primary" />}
            />
            {pengumuman.length === 0 ? (
              <p className="text-xs text-muted">
                Belum ada pengumuman aktif saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pengumuman.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-base border border-line bg-canvas/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-ink">{p.judul}</p>
                      {p.is_pinned && (
                        <StatusBadge status="DISETUJUI" label="Penting" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      {p.isi_ringkas}
                    </p>
                    <p className="mt-1 text-[10px] text-muted">
                      {formatTanggalID(p.tanggal_tayang)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <SectionHeader
              title="Agenda Terdekat"
              action={
                kalenderDokumen ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Calendar className="h-3.5 w-3.5" />}
                    onClick={() => setKalenderDocModal(kalenderDokumen)}
                  >
                    Lihat Kalender
                  </Button>
                ) : (
                  <Calendar className="h-5 w-5 text-primary" />
                )
              }
            />

            <div className="grid grid-cols-3 gap-1.5 rounded-base bg-canvas p-1 border border-line">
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
                  className={`min-h-[38px] rounded-base text-xs font-bold transition-colors ${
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
              <p className="text-xs text-muted py-4 text-center">
                Belum ada agenda terjadwal pada kategori ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredAgenda.slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-base border border-line bg-canvas/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-ink">{a.judul}</p>
                      <StatusBadge
                        status=""
                        variant="info"
                        label={a.jenis_agenda ?? 'KEGIATAN'}
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-primary font-semibold">
                      {formatTanggalID(a.tanggal_mulai)}
                      {a.tanggal_selesai !== a.tanggal_mulai
                        ? ` – ${formatTanggalID(a.tanggal_selesai)}`
                        : ''}
                    </p>
                    {a.keterangan && (
                      <p className="mt-1 text-xs text-muted">{a.keterangan}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* BERITA & ARTIKEL */}
        <Card className="space-y-4">
          <SectionHeader
            title="Berita & Artikel Pesantren"
            action={<Newspaper className="h-5 w-5 text-primary" />}
          />
          {berita.length === 0 ? (
            <p className="text-xs text-muted">Belum ada berita tayang.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {berita.map((b) => (
                <Link
                  key={b.id}
                  to={`/berita/${b.id}`}
                  className="group rounded-card border border-line bg-canvas/50 overflow-hidden hover:border-primary/40 hover:shadow-card transition-all flex flex-col"
                >
                  <img
                    src={b.gambar_url || '/logo-mywhi.png'}
                    alt={b.judul}
                    className="h-36 w-full object-cover bg-white"
                  />
                  <div className="p-3.5 space-y-1.5 flex-1">
                    <p className="text-[11px] text-muted">
                      {b.penulis} • {formatTanggalID(b.tanggal_terbit)}
                    </p>
                    <h4 className="text-sm font-extrabold text-ink group-hover:text-primary line-clamp-2">
                      {b.judul}
                    </h4>
                    <p className="text-xs text-muted line-clamp-2">{b.konten}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* AL-QUR'AN DIGITAL (114 SURAH & 30 JUZ) */}
        <QuranReaderSection />

        {/* KUMPULAN DOA HARIAN */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionHeader
              title="Kumpulan Doa Harian Santri"
              description="Tersedia pencarian, salin doa, dan pengatur ukuran teks Arab."
            />
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                title="Perkecil Teks Arab"
                onClick={() =>
                  setArabFontScale((s) => Math.max(0.85, s - 0.15))
                }
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Perbesar Teks Arab"
                onClick={() =>
                  setArabFontScale((s) => Math.min(1.6, s + 0.15))
                }
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={doaSearch}
              onChange={setDoaSearch}
              placeholder="Cari judul doa atau arti..."
              className="w-full sm:w-64"
            />
            <div className="flex flex-wrap gap-1.5">
              {doaCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDoaKategori(cat)}
                  className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold border transition-colors ${
                    doaKategori === cat
                      ? 'bg-primary text-white border-primary'
                      : 'bg-card text-ink border-line hover:bg-hover'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredDoa.map((d) => (
              <div
                key={d.id}
                className="rounded-card border border-line bg-canvas/60 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-primary shrink-0" />
                    <h4 className="font-extrabold text-sm text-tertiary">
                      {d.judul}
                    </h4>
                  </div>
                  <CopyButton
                    text={`${d.judul}\n${d.arab}\n${d.latin}\nArtinya: ${d.arti}`}
                    label="Salin"
                  />
                </div>
                <p
                  dir="rtl"
                  style={{ fontSize: `${1.25 * arabFontScale}rem` }}
                  className="text-right font-semibold leading-loose text-ink"
                >
                  {d.arab}
                </p>
                <p className="text-xs italic text-primary">{d.latin}</p>
                <p className="text-xs text-muted leading-relaxed">
                  Artinya: &ldquo;{d.arti}&rdquo;
                </p>
              </div>
            ))}
          </div>
        </Card>

        {/* PUSAT BANTUAN & FAQ */}
        <Card className="space-y-4">
          <SectionHeader
            title="Pusat Bantuan & Layanan Resmi"
            action={<HelpCircle className="h-5 w-5 text-primary" />}
          />

          <div className="divide-y divide-line rounded-base border border-line">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="p-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-2 text-left text-sm font-bold text-ink"
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-muted shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs text-muted leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-base bg-hover/60 border border-primary/20 p-4">
            <div>
              <p className="text-xs font-bold text-tertiary">
                Sekretariat & Layanan Wali Santri
              </p>
              <p className="text-xs text-muted">
                {lembaga?.telp_wa || '-'} • {lembaga?.email || '-'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {waUrl && (
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<MessageCircle className="h-4 w-4" />}
                  >
                    Chat WhatsApp Resmi
                  </Button>
                </a>
              )}
              {lembaga?.telp_wa && (
                <a href={`tel:${lembaga.telp_wa}`}>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Phone className="h-4 w-4" />}
                  >
                    Telepon
                  </Button>
                </a>
              )}
            </div>
          </div>
        </Card>
      </main>

      <MonthlyPrayerModal
        open={monthlyPrayerOpen}
        onClose={() => setMonthlyPrayerOpen(false)}
        sysSettings={sysSettings}
      />

      {/* Modal Pratinjau Kalender Akademik Resmi */}
      <Modal
        open={Boolean(kalenderDocModal)}
        onClose={() => setKalenderDocModal(null)}
        title={kalenderDocModal?.judul ?? 'Kalender Akademik Resmi'}
        size="lg"
      >
        {kalenderDocModal && (
          <div className="space-y-3">
            {kalenderDocModal.file_url.startsWith('data:application/pdf') ? (
              <div className="space-y-3 text-center py-4">
                <p className="text-xs text-muted">
                  Dokumen Kalender Akademik berbentuk PDF. Unduh untuk melihat ukuran penuh.
                </p>
                <a
                  href={kalenderDocModal.file_url}
                  download={`${kalenderDocModal.judul.replace(/\s+/g, '_')}.pdf`}
                  className="inline-flex items-center gap-2 rounded-base bg-primary px-4 py-2.5 text-sm font-bold text-white"
                >
                  <Download className="h-4 w-4" /> Unduh Kalender PDF
                </a>
              </div>
            ) : (
              <img
                src={kalenderDocModal.file_url}
                alt={kalenderDocModal.judul}
                className="w-full rounded-base border border-line object-contain max-h-[70vh]"
              />
            )}
          </div>
        )}
      </Modal>

      {/* Bottom Navigation Bar (Khusus Mode HP / Mobile) */}
      <nav
        aria-label="Navigasi Utama Portal Publik"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {[
            {
              key: 'beranda' as const,
              label: 'Beranda',
              icon: Home,
              onClick: () => scrollToSection('publik-beranda', 'beranda'),
            },
            {
              key: 'alquran' as const,
              label: "Al-Qur'an",
              icon: BookOpen,
              onClick: () => scrollToSection('publik-alquran', 'alquran'),
            },
            {
              key: 'sholat' as const,
              label: 'Sholat',
              icon: Clock,
              onClick: () => scrollToSection('publik-sholat', 'sholat'),
            },
            {
              key: 'hijriyah' as const,
              label: 'Hijriyah',
              icon: Calendar,
              onClick: () => scrollToSection('publik-hijriyah', 'hijriyah'),
            },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeMobileNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold transition-colors ${
                  isActive
                    ? 'text-primary'
                    : 'text-muted hover:text-tertiary'
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-primary' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <Link
            to="/portal/login"
            className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold text-muted hover:text-primary transition-colors"
          >
            <LogIn className="h-5 w-5" />
            <span className="truncate">Login</span>
          </Link>
        </div>
      </nav>
    </div>
  );
};
