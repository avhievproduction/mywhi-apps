import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmModal,
  DataTable,
  HeroCard,
  Input,
  Modal,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { informasiService } from '@/services/informasi.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  DoaHarian,
  JenisAgenda,
  KalenderAgenda,
  SasaranAgenda,
} from '@/types';
import { formatTanggalID, toISOJakarta } from '@/utils/formatters';

function getHijriDayLabel(date: Date, offsetDays = 0): string {
  try {
    const shifted = new Date(date.getTime() + offsetDays * 86_400_000);
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(shifted);
  } catch {
    return '';
  }
}

export const KalenderAgendaPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'kalender' | 'doa'>('kalender');
  const [loading, setLoading] = useState(true);
  const [agendaAll, setAgendaAll] = useState<KalenderAgenda[]>([]);
  const [doaList, setDoaList] = useState<DoaHarian[]>([]);
  const [hijriOffset, setHijriOffset] = useState(0);

  // Calendar Month Navigator
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Agenda Modal
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [editingAgendaId, setEditingAgendaId] = useState<string | null>(null);
  const [agJudul, setAgJudul] = useState('');
  const [agMulai, setAgMulai] = useState(() => toISOJakarta().slice(0, 10));
  const [agSelesai, setAgSelesai] = useState(() => toISOJakarta().slice(0, 10));
  const [agJenis, setAgJenis] = useState<JenisAgenda>('KEGIATAN');
  const [agSasaran, setAgSasaran] = useState<SasaranAgenda>('SEMUA');
  const [agKet, setAgKet] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteAgendaTarget, setDeleteAgendaTarget] =
    useState<KalenderAgenda | null>(null);

  // Dokumen Kalender Resmi Modal
  const [docJudul, setDocJudul] = useState('Kalender Akademik Resmi PP WHI');
  const [docUrl, setDocUrl] = useState('');
  const [docModalOpen, setDocModalOpen] = useState(false);

  // Doa Harian Modal
  const [doaOpen, setDoaOpen] = useState(false);
  const [editingDoaId, setEditingDoaId] = useState<string | null>(null);
  const [doaJudul, setDoaJudul] = useState('');
  const [doaArab, setDoaArab] = useState('');
  const [doaLatin, setDoaLatin] = useState('');
  const [doaArti, setDoaArti] = useState('');
  const [doaKategori, setDoaKategori] = useState('Harian');
  const [doaUrutan, setDoaUrutan] = useState('1');
  const [deleteDoaTarget, setDeleteDoaTarget] = useState<DoaHarian | null>(null);

  const todayISO = toISOJakarta().slice(0, 10);
  const tomorrowISO = new Date(Date.now() + 86_400_000)
    .toISOString()
    .slice(0, 10);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ag, doa, sys] = await Promise.all([
        repo.list('kalender_agenda'),
        repo.list('doa_harian', {
          orderBy: { field: 'urutan', direction: 'asc' },
        }),
        settingsService.getSystemSettings(),
      ]);
      setAgendaAll(ag);
      setDoaList(doa);
      setHijriOffset(sys?.hijri_offset_days ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const dokumenList = useMemo(
    () => agendaAll.filter((a) => a.tipe === 'KALENDER_DOKUMEN'),
    [agendaAll]
  );

  const jadwalList = useMemo(
    () =>
      agendaAll
        .filter((a) => a.tipe === 'AGENDA_JADWAL')
        .sort((a, b) => a.tanggal_mulai.localeCompare(b.tanggal_mulai)),
    [agendaAll]
  );

  const hariIniAgenda = useMemo(
    () =>
      jadwalList.filter(
        (a) => a.tanggal_mulai <= todayISO && a.tanggal_selesai >= todayISO
      ),
    [jadwalList, todayISO]
  );
  const besokAgenda = useMemo(
    () =>
      jadwalList.filter(
        (a) =>
          a.tanggal_mulai <= tomorrowISO && a.tanggal_selesai >= tomorrowISO
      ),
    [jadwalList, tomorrowISO]
  );
  const mendatangAgenda = useMemo(
    () => jadwalList.filter((a) => a.tanggal_mulai > tomorrowISO),
    [jadwalList, tomorrowISO]
  );

  // Month Grid Cells
  const monthDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{
      dateObj: Date;
      iso: string;
      dayNum: number;
      hijri: string;
      events: KalenderAgenda[];
    } | null> = [];

    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      const events = jadwalList.filter(
        (a) => a.tanggal_mulai <= iso && a.tanggal_selesai >= iso
      );
      cells.push({
        dateObj,
        iso,
        dayNum: d,
        hijri: getHijriDayLabel(dateObj, hijriOffset),
        events,
      });
    }
    return cells;
  }, [viewMonth, jadwalList, hijriOffset]);

  const handleUploadDokumen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: 'Ukuran file maksimal 3 MB untuk pratinjau lokal',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setDocUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5 pb-10">
      <HeroCard
        badge="DIVISI INFORMASI & LAYANAN"
        title="Kalender Akademik, Agenda & Doa Harian"
        subtitle="Atur kalender akademik resmi, jadwal kegiatan pesantren (Putra/Putri/Semua), kalender Hijriah, dan kumpulan Doa Harian Portal Publik."
        action={
          <div className="flex flex-wrap gap-2">
            {tab === 'kalender' ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="bg-white/10 text-white border-white/30 hover:bg-white/20"
                  leftIcon={<Upload className="h-4 w-4" />}
                  onClick={() => {
                    setDocUrl('');
                    setDocModalOpen(true);
                  }}
                >
                  Unggah Kalender PDF/Gambar
                </Button>
                <Button
                  size="sm"
                  variant="accent"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingAgendaId(null);
                    setAgJudul('');
                    setAgMulai(todayISO);
                    setAgSelesai(todayISO);
                    setAgJenis('KEGIATAN');
                    setAgSasaran('SEMUA');
                    setAgKet('');
                    setAgendaOpen(true);
                  }}
                >
                  + Tambah Agenda
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="accent"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingDoaId(null);
                  setDoaJudul('');
                  setDoaArab('');
                  setDoaLatin('');
                  setDoaArti('');
                  setDoaKategori('Harian');
                  setDoaUrutan(String(doaList.length + 1));
                  setDoaOpen(true);
                }}
              >
                + Tambah Doa Harian
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        activeId={tab}
        onChange={(id) => setTab(id as 'kalender' | 'doa')}
        items={[
          {
            id: 'kalender',
            label: 'Kalender Akademik & Agenda',
            badge: jadwalList.length,
            icon: <CalendarDays className="h-4 w-4" />,
          },
          {
            id: 'doa',
            label: 'Doa Harian (Portal Publik)',
            badge: doaList.length,
            icon: <BookOpen className="h-4 w-4" />,
          },
        ]}
      />

      {tab === 'kalender' && (
        <div className="space-y-5">
          {/* Ringkasan Hari Ini, Besok, Mendatang */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="space-y-2 border-primary/25">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                Agenda Hari Ini ({formatTanggalID(todayISO)})
              </h4>
              {hariIniAgenda.length === 0 ? (
                <p className="text-xs text-muted">Tidak ada agenda hari ini.</p>
              ) : (
                hariIniAgenda.map((a) => (
                  <div key={a.id} className="text-xs border-t border-line pt-2">
                    <p className="font-bold text-ink">{a.judul}</p>
                    <p className="text-muted">
                      {a.jenis_agenda ?? 'KEGIATAN'} • {a.sasaran ?? 'SEMUA'}
                    </p>
                  </div>
                ))
              )}
            </Card>

            <Card className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-tertiary">
                Agenda Besok ({formatTanggalID(tomorrowISO)})
              </h4>
              {besokAgenda.length === 0 ? (
                <p className="text-xs text-muted">Tidak ada agenda besok.</p>
              ) : (
                besokAgenda.map((a) => (
                  <div key={a.id} className="text-xs border-t border-line pt-2">
                    <p className="font-bold text-ink">{a.judul}</p>
                    <p className="text-muted">
                      {a.jenis_agenda ?? 'KEGIATAN'} • {a.sasaran ?? 'SEMUA'}
                    </p>
                  </div>
                ))
              )}
            </Card>

            <Card className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Agenda Mendatang ({mendatangAgenda.length})
              </h4>
              {mendatangAgenda.slice(0, 3).map((a) => (
                <div key={a.id} className="text-xs border-t border-line pt-2">
                  <p className="font-bold text-ink">{a.judul}</p>
                  <p className="text-muted">
                    {formatTanggalID(a.tanggal_mulai)} • {a.sasaran ?? 'SEMUA'}
                  </p>
                </div>
              ))}
              {mendatangAgenda.length === 0 && (
                <p className="text-xs text-muted">Belum ada agenda mendatang.</p>
              )}
            </Card>
          </div>

          {/* Kalender Bulanan dengan Tanggal Hijriah */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-extrabold text-tertiary">
                  {viewMonth.toLocaleDateString('id-ID', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </h4>
                <p className="text-[11px] text-muted">
                  Kalender Hijriah menggunakan `islamic-umalqura` (koreksi aktif:{' '}
                  {hijriOffset >= 0 ? `+${hijriOffset}` : hijriOffset} hari). Tanggal Hijriah dapat berbeda 1 hari dengan penetapan Kemenag/pesantren dan dapat dikoreksi di Pengaturan Sistem.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setViewMonth(
                      new Date(
                        viewMonth.getFullYear(),
                        viewMonth.getMonth() - 1,
                        1
                      )
                    )
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setViewMonth(
                      new Date(
                        viewMonth.getFullYear(),
                        viewMonth.getMonth() + 1,
                        1
                      )
                    )
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">
              {['Aha', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthDays.map((cell, idx) =>
                !cell ? (
                  <div key={`empty-${idx}`} className="min-h-[68px]" />
                ) : (
                  <div
                    key={cell.iso}
                    className={`min-h-[68px] rounded-base border p-1.5 text-left ${
                      cell.iso === todayISO
                        ? 'border-primary bg-hover/70'
                        : 'border-line bg-card'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-xs font-extrabold text-ink">
                        {cell.dayNum}
                      </span>
                      <span className="text-[10px] text-primary font-semibold truncate">
                        {cell.hijri}
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {cell.events.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="truncate rounded bg-secondary-soft px-1 py-0.5 text-[9px] font-bold text-tertiary"
                          title={ev.judul}
                        >
                          {ev.judul}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          </Card>

          {/* File Kalender Akademik Resmi */}
          {dokumenList.length > 0 && (
            <Card className="space-y-3">
              <SectionHeader title="Dokumen Kalender Akademik Resmi" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dokumenList.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-base border border-line p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-5 w-5 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-ink truncate">
                          {doc.judul}
                        </p>
                        <p className="text-xs text-muted">
                          {doc.file_url.startsWith('data:application/pdf')
                            ? 'Berkas PDF'
                            : 'Berkas Gambar'}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {doc.file_url && (
                        <a
                          href={doc.file_url}
                          download={`${doc.judul.replace(/\s+/g, '_')}`}
                          className="rounded-base border border-line px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-hover"
                        >
                          Unduh
                        </a>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteAgendaTarget(doc)}
                      >
                        <Trash2 className="h-4 w-4 text-critical" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Tabel Seluruh Agenda */}
          <Card className="space-y-3">
            <SectionHeader title="Daftar Agenda Jadwal Pesantren" />
            <DataTable
              loading={loading}
              data={jadwalList}
              columns={[
                {
                  key: 'judul',
                  header: 'Agenda',
                  render: (a) => (
                    <div>
                      <p className="font-bold text-ink">{a.judul}</p>
                      <p className="text-xs text-muted">{a.keterangan}</p>
                    </div>
                  ),
                },
                {
                  key: 'jenis',
                  header: 'Jenis & Sasaran',
                  render: (a) => (
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge
                        status=""
                        variant="info"
                        label={a.jenis_agenda ?? 'KEGIATAN'}
                      />
                      <StatusBadge
                        status=""
                        variant="lime"
                        label={a.sasaran ?? 'SEMUA'}
                      />
                    </div>
                  ),
                },
                {
                  key: 'tgl',
                  header: 'Tanggal',
                  render: (a) => (
                    <span className="text-xs">
                      {formatTanggalID(a.tanggal_mulai)}
                      {a.tanggal_selesai !== a.tanggal_mulai
                        ? ` s/d ${formatTanggalID(a.tanggal_selesai)}`
                        : ''}
                    </span>
                  ),
                },
              ]}
              rowActions={(a) => (
                <div className="flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingAgendaId(a.id);
                      setAgJudul(a.judul);
                      setAgMulai(a.tanggal_mulai);
                      setAgSelesai(a.tanggal_selesai);
                      setAgJenis(a.jenis_agenda ?? 'KEGIATAN');
                      setAgSasaran(a.sasaran ?? 'SEMUA');
                      setAgKet(a.keterangan);
                      setAgendaOpen(true);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteAgendaTarget(a)}
                  >
                    <Trash2 className="h-4 w-4 text-critical" />
                  </Button>
                </div>
              )}
            />
          </Card>
        </div>
      )}

      {tab === 'doa' && (
        <div className="space-y-4">
          <Card className="border-warning/40 bg-warning-bg/50">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
              <div className="text-xs text-ink">
                <p className="font-extrabold text-warning-text">
                  Catatan Penting Pengesahan Teks Arab
                </p>
                <p className="mt-0.5">
                  Teks Arab pada daftar doa harian awal (seed) dibuat secara otomatis.{' '}
                  <strong>
                    Harus diperiksa dan disahkan oleh Ustaz / Pengasuh sebelum ditayangkan resmi
                  </strong>{' '}
                  di Portal Publik.
                </p>
              </div>
            </div>
          </Card>

          <Card>
            <DataTable
              loading={loading}
              data={doaList}
              emptyTitle="Belum ada Doa Harian"
              columns={[
                {
                  key: 'urutan',
                  header: '#',
                  render: (d) => <span className="font-bold">{d.urutan}</span>,
                },
                {
                  key: 'judul',
                  header: 'Judul & Kategori',
                  render: (d) => (
                    <div>
                      <p className="font-bold text-ink">{d.judul}</p>
                      <StatusBadge
                        status=""
                        variant="neutral"
                        label={d.kategori}
                      />
                    </div>
                  ),
                },
                {
                  key: 'arab',
                  header: 'Teks Arab & Arti',
                  render: (d) => (
                    <div className="space-y-1 max-w-lg">
                      <p dir="rtl" className="text-base font-semibold text-tertiary">
                        {d.arab}
                      </p>
                      <p className="text-xs italic text-muted">{d.latin}</p>
                      <p className="text-xs text-ink">{d.arti}</p>
                    </div>
                  ),
                },
              ]}
              rowActions={(d) => (
                <div className="flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingDoaId(d.id);
                      setDoaJudul(d.judul);
                      setDoaArab(d.arab);
                      setDoaLatin(d.latin);
                      setDoaArti(d.arti);
                      setDoaKategori(d.kategori);
                      setDoaUrutan(String(d.urutan));
                      setDoaOpen(true);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteDoaTarget(d)}
                  >
                    <Trash2 className="h-4 w-4 text-critical" />
                  </Button>
                </div>
              )}
            />
          </Card>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT AGENDA */}
      <Modal
        open={agendaOpen}
        onClose={() => setAgendaOpen(false)}
        title={editingAgendaId ? 'Edit Agenda Jadwal' : 'Tambah Agenda Baru'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await informasiService.saveKalenderAgenda(
                {
                  id: editingAgendaId ?? undefined,
                  tipe: 'AGENDA_JADWAL',
                  judul: agJudul,
                  file_url: '',
                  tanggal_mulai: agMulai,
                  tanggal_selesai: agSelesai,
                  jenis_agenda: agJenis,
                  sasaran: agSasaran,
                  keterangan: agKet,
                },
                adminSession
              );
              showToast({ type: 'success', title: 'Agenda disimpan' });
              setAgendaOpen(false);
              await loadData();
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <Input
            label="Judul Agenda"
            value={agJudul}
            onChange={(e) => setAgJudul(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Tanggal Mulai"
              type="date"
              value={agMulai}
              onChange={(e) => setAgMulai(e.target.value)}
              required
            />
            <Input
              label="Tanggal Selesai"
              type="date"
              value={agSelesai}
              onChange={(e) => setAgSelesai(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Jenis Agenda"
              value={agJenis}
              onChange={(e) => setAgJenis(e.target.value as JenisAgenda)}
              options={[
                { value: 'UJIAN', label: 'Ujian' },
                { value: 'LIBUR', label: 'Libur' },
                { value: 'KEGIATAN', label: 'Kegiatan' },
                { value: 'RAPAT', label: 'Rapat' },
              ]}
            />
            <Select
              label="Sasaran Unit"
              value={agSasaran}
              onChange={(e) => setAgSasaran(e.target.value as SasaranAgenda)}
              options={[
                { value: 'SEMUA', label: 'Semua (Putra & Putri)' },
                { value: 'PUTRA', label: 'Putra Saja' },
                { value: 'PUTRI', label: 'Putri Saja' },
              ]}
            />
          </div>
          <Textarea
            label="Keterangan"
            value={agKet}
            onChange={(e) => setAgKet(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setAgendaOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Agenda
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL UNGGAH DOKUMEN KALENDER */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Unggah Kalender Akademik Resmi (Gambar/PDF)"
      >
        <div className="space-y-4">
          <Input
            label="Judul Dokumen Kalender"
            value={docJudul}
            onChange={(e) => setDocJudul(e.target.value)}
          />
          <div className="rounded-base border border-dashed border-line p-4 text-center space-y-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => docInputRef.current?.click()}
            >
              Pilih Gambar atau PDF (Maks. 3 MB)
            </Button>
            <input
              ref={docInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleUploadDokumen}
              className="hidden"
            />
            {docUrl && (
              <p className="text-xs font-bold text-primary">
                Berkas berhasil dimuat & siap disimpan.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button variant="ghost" onClick={() => setDocModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              disabled={!docUrl}
              onClick={async () => {
                await informasiService.saveKalenderAgenda(
                  {
                    tipe: 'KALENDER_DOKUMEN',
                    judul: docJudul,
                    file_url: docUrl,
                    tanggal_mulai: todayISO,
                    tanggal_selesai: todayISO,
                    keterangan: 'Dokumen resmi kalender akademik pesantren.',
                  },
                  adminSession
                );
                showToast({
                  type: 'success',
                  title: 'Dokumen kalender diunggah',
                });
                setDocModalOpen(false);
                await loadData();
              }}
            >
              Simpan Dokumen
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL DOA HARIAN */}
      <Modal
        open={doaOpen}
        onClose={() => setDoaOpen(false)}
        title={editingDoaId ? 'Edit Doa Harian' : 'Tambah Doa Harian'}
        size="lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await informasiService.saveDoaHarian(
                {
                  id: editingDoaId ?? undefined,
                  judul: doaJudul,
                  arab: doaArab,
                  latin: doaLatin,
                  arti: doaArti,
                  kategori: doaKategori,
                  urutan: Number(doaUrutan) || 1,
                },
                adminSession
              );
              showToast({ type: 'success', title: 'Doa harian disimpan' });
              setDoaOpen(false);
              await loadData();
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Judul Doa"
                value={doaJudul}
                onChange={(e) => setDoaJudul(e.target.value)}
                required
              />
            </div>
            <Input
              label="Kategori"
              value={doaKategori}
              onChange={(e) => setDoaKategori(e.target.value)}
            />
          </div>
          <Textarea
            label="Teks Arab"
            dir="rtl"
            value={doaArab}
            onChange={(e) => setDoaArab(e.target.value)}
            rows={2}
            required
          />
          <Textarea
            label="Teks Latin"
            value={doaLatin}
            onChange={(e) => setDoaLatin(e.target.value)}
            rows={2}
          />
          <Textarea
            label="Arti / Terjemahan"
            value={doaArti}
            onChange={(e) => setDoaArti(e.target.value)}
            rows={2}
          />
          <Input
            label="Urutan Tampil"
            type="number"
            min={1}
            value={doaUrutan}
            onChange={(e) => setDoaUrutan(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setDoaOpen(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Simpan Doa
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteAgendaTarget)}
        onClose={() => setDeleteAgendaTarget(null)}
        title={`Hapus "${deleteAgendaTarget?.judul ?? ''}"?`}
        description="Agenda atau dokumen kalender akan dihapus."
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteAgendaTarget) return;
          await informasiService.deleteKalenderAgenda(
            deleteAgendaTarget.id,
            adminSession
          );
          setDeleteAgendaTarget(null);
          await loadData();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteDoaTarget)}
        onClose={() => setDeleteDoaTarget(null)}
        title={`Hapus Doa "${deleteDoaTarget?.judul ?? ''}"?`}
        description="Doa ini tidak akan lagi tampil di Portal Publik."
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (!deleteDoaTarget) return;
          await informasiService.deleteDoaHarian(
            deleteDoaTarget.id,
            adminSession
          );
          setDeleteDoaTarget(null);
          await loadData();
        }}
      />
    </div>
  );
};
