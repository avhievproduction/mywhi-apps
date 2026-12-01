import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import type {
  Guru,
  HariBelajar,
  Kelas,
  LembagaSettings,
  NilaiRapor,
  Pembelajaran,
  SemesterType,
  TahunAjaran,
  UjianPersyaratan,
  UjianSyaratMaster,
} from '@/types';
import {
  getHariFromDate,
  getHariLabel,
  HARI_BELAJAR_LIST,
} from '@/utils/formatters';
import { generateRaporPDF } from '@/utils/pdf.generator';

function extractStartTimeHHmm(sesiLabel: string): string | null {
  const m = /(\d{2})[.:](\d{2})/.exec(sesiLabel);
  if (!m) return null;
  return `${m[1]}:${m[2]}`;
}

export const WaliAkademikPage: React.FC = () => {
  const { waliSession } = useAuthStore();

  const [subTab, setSubTab] = useState<'jadwal' | 'syarat' | 'rapor'>('jadwal');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [taList, setTaList] = useState<TahunAjaran[]>([]);
  const [selectedTaId, setSelectedTaId] = useState('');
  const [selectedSemester, setSelectedSemester] =
    useState<SemesterType>('GANJIL');

  const [kelas, setKelas] = useState<Kelas | null>(null);
  const [guruMap, setGuruMap] = useState<Map<string, string>>(new Map());
  const [pembelajaranList, setPembelajaranList] = useState<Pembelajaran[]>([]);
  const [syaratMaster, setSyaratMaster] = useState<UjianSyaratMaster[]>([]);
  const [syaratSantri, setSyaratSantri] = useState<UjianPersyaratan[]>([]);
  const [raporList, setRaporList] = useState<NilaiRapor[]>([]);

  const todayHari: HariBelajar = getHariFromDate(new Date());
  const [selectedHari, setSelectedHari] = useState<HariBelajar>(todayHari);

  const loadData = useCallback(async () => {
    if (!waliSession) return;
    await repo.init();
    const [lem, taAll, kls, gurus, pbm, usm, usp, nrp] = await Promise.all([
      settingsService.getLembagaSettings(),
      settingsService.listTahunAjaran(),
      repo.get('kelas', waliSession.kelas_id),
      repo.list('guru'),
      repo.list('pembelajaran', {
        where: [{ field: 'kelas_id', op: '==', value: waliSession.kelas_id }],
      }),
      repo.list('ujian_syarat_master'),
      repo.list('ujian_persyaratan', {
        where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
      }),
      repo.list('nilai_rapor', {
        where: [{ field: 'santri_id', op: '==', value: waliSession.santri_id }],
      }),
    ]);

    setLembaga(lem);
    setTaList(taAll);
    const activeTa = taAll.find((t) => t.is_aktif) ?? taAll[0];
    if (activeTa && !selectedTaId) {
      setSelectedTaId(activeTa.id);
      setSelectedSemester(activeTa.semester_aktif);
    }
    setKelas(kls);
    setGuruMap(new Map(gurus.map((g: Guru) => [g.id, g.nama])));
    setPembelajaranList(pbm);
    setSyaratMaster(usm);
    setSyaratSantri(usp);
    setRaporList(nrp);
  }, [waliSession, selectedTaId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const jadwalForDay = useMemo(
    () =>
      pembelajaranList
        .filter(
          (p) =>
            p.hari === selectedHari &&
            (!selectedTaId || p.tahun_ajaran_id === selectedTaId)
        )
        .sort((a, b) => a.sesi_jam.localeCompare(b.sesi_jam)),
    [pembelajaranList, selectedHari, selectedTaId]
  );

  const nextLessonToday = useMemo(() => {
    const nowHHmm = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const todayLessons = pembelajaranList
      .filter(
        (p) =>
          p.hari === todayHari &&
          (!selectedTaId || p.tahun_ajaran_id === selectedTaId)
      )
      .sort((a, b) => a.sesi_jam.localeCompare(b.sesi_jam));

    return (
      todayLessons.find((p) => {
        const start = extractStartTimeHHmm(p.sesi_jam);
        return start ? start >= nowHHmm : true;
      }) ?? todayLessons[0] ?? null
    );
  }, [pembelajaranList, todayHari, selectedTaId]);

  const activeSyarat = useMemo(
    () =>
      syaratSantri.find(
        (u) =>
          u.tahun_ajaran_id === selectedTaId && u.semester === selectedSemester
      ) ?? null,
    [syaratSantri, selectedTaId, selectedSemester]
  );

  const masterSyaratForPeriod = useMemo(
    () =>
      syaratMaster.filter(
        (m) =>
          m.tahun_ajaran_id === selectedTaId && m.semester === selectedSemester
      ),
    [syaratMaster, selectedTaId, selectedSemester]
  );

  const activeRapor = useMemo(
    () =>
      raporList.find(
        (r) =>
          r.tahun_ajaran_id === selectedTaId && r.semester === selectedSemester
      ) ?? null,
    [raporList, selectedTaId, selectedSemester]
  );

  if (!waliSession) return null;

  const selectedTaLabel =
    taList.find((t) => t.id === selectedTaId)?.nama ?? '2026/2027';

  return (
    <div className="space-y-4">
      <SectionHeader
        title={`Akademik — ${kelas?.nama_kelas ?? 'Kelas Santri'}`}
        description="Pantau jadwal belajar kitab, kelayakan ujian, serta rapor nilai resmi."
      />

      <Tabs
        activeId={subTab}
        onChange={(id) => setSubTab(id as 'jadwal' | 'syarat' | 'rapor')}
        items={[
          {
            id: 'jadwal',
            label: 'Jadwal',
            icon: <BookOpen className="h-4 w-4" />,
          },
          {
            id: 'syarat',
            label: 'Syarat Ujian',
            icon: <ClipboardCheck className="h-4 w-4" />,
          },
          {
            id: 'rapor',
            label: 'Nilai & Rapor',
            icon: <Award className="h-4 w-4" />,
          },
        ]}
      />

      {/* SUB-TAB 1: JADWAL PEMBELAJARAN */}
      {subTab === 'jadwal' && (
        <div className="space-y-4">
          {nextLessonToday && (
            <div className="rounded-card bg-gradient-to-br from-primary to-tertiary text-white p-4 space-y-1.5 shadow-card">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" /> Pelajaran Berikutnya (Hari{' '}
                {getHariLabel(todayHari)})
              </p>
              <h4 className="text-base font-extrabold">
                {nextLessonToday.kitab} — {nextLessonToday.mapel}
              </h4>
              <p className="text-xs text-white/85">
                {nextLessonToday.sesi_jam} • Pengampu:{' '}
                {guruMap.get(nextLessonToday.guru_id) ?? '-'}
              </p>
            </div>
          )}

          {/* Strip Pilih Hari Ahad - Sabtu */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {HARI_BELAJAR_LIST.map((h) => {
              const active = selectedHari === h;
              const isToday = h === todayHari;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSelectedHari(h)}
                  className={`min-h-[40px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-primary text-white border-primary'
                      : isToday
                        ? 'bg-hover text-primary border-primary/40'
                        : 'bg-card text-ink border-line'
                  }`}
                >
                  {getHariLabel(h)}
                  {isToday ? ' •' : ''}
                </button>
              );
            })}
          </div>

          {jadwalForDay.length === 0 ? (
            <EmptyState
              title={`Tidak ada jadwal di hari ${getHariLabel(selectedHari)}`}
              description="Pilih hari lain di atas untuk melihat jadwal belajar kitab kelas ini."
            />
          ) : (
            <div className="space-y-2.5">
              {jadwalForDay.map((p) => (
                <Card key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      status=""
                      variant="info"
                      label={p.bidang}
                    />
                    <span className="text-xs font-bold text-primary flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {p.sesi_jam}
                    </span>
                  </div>
                  <h4 className="font-extrabold text-sm text-ink">
                    {p.kitab} ({p.mapel})
                  </h4>
                  <p className="text-xs text-muted">
                    Pengampu: {guruMap.get(p.guru_id) ?? '-'}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FILTER TAHUN AJARAN & SEMESTER UNTUK SYARAT UJIAN & RAPOR */}
      {(subTab === 'syarat' || subTab === 'rapor') && (
        <Card>
          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Tahun Ajaran"
              value={selectedTaId}
              onChange={(e) => setSelectedTaId(e.target.value)}
              options={taList.map((t) => ({
                value: t.id,
                label: t.nama,
              }))}
            />
            <Select
              label="Semester"
              value={selectedSemester}
              onChange={(e) =>
                setSelectedSemester(e.target.value as SemesterType)
              }
              options={[
                { value: 'GANJIL', label: 'Ganjil' },
                { value: 'GENAP', label: 'Genap' },
              ]}
            />
          </div>
        </Card>
      )}

      {/* SUB-TAB 2: PERSYARATAN UJIAN */}
      {subTab === 'syarat' && (
        <div className="space-y-3">
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-tertiary">
                Status Kelayakan Ujian
              </h4>
              <StatusBadge
                status={activeSyarat?.status_layak ?? 'BELUM_MEMENUHI'}
                label={
                  activeSyarat?.status_layak === 'MEMENUHI'
                    ? 'Layak Mengikuti Ujian'
                    : 'Belum Memenuhi'
                }
              />
            </div>

            {activeSyarat?.status_layak === 'MEMENUHI' ? (
              <div className="rounded-base bg-success-bg/60 border border-primary/20 p-3 text-xs text-primary flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Alhamdulillah, ananda telah memenuhi seluruh persyaratan ujian untuk semester {selectedSemester} Tahun Ajaran {selectedTaLabel}.
                </span>
              </div>
            ) : (
              <div className="rounded-base bg-warning-bg/60 border border-warning/30 p-3 text-xs text-warning-text">
                {activeSyarat?.catatan_kekurangan
                  ? `Catatan pengurus: ${activeSyarat.catatan_kekurangan}`
                  : 'Persyaratan ujian sedang dalam pemeriksaan atau terdapat tanggungan yang belum diselesaikan. Silakan hubungi wali kelas / bagian administrasi bila perlu konfirmasi.'}
              </div>
            )}

            {masterSyaratForPeriod.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-line">
                <p className="text-xs font-bold text-muted">
                  Daftar Syarat Ujian Semester Ini:
                </p>
                {masterSyaratForPeriod.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between text-xs py-1"
                  >
                    <span className="text-ink">{m.nama_syarat}</span>
                    <StatusBadge
                      status=""
                      variant="neutral"
                      label={m.wajib ? 'Wajib' : 'Opsional'}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* SUB-TAB 3: NILAI & RAPOR */}
      {subTab === 'rapor' && (
        <div className="space-y-4">
          {!activeRapor || !activeRapor.is_published_portal ? (
            <Card className="p-6 text-center space-y-2">
              <Lock className="h-8 w-8 text-muted mx-auto" />
              <h4 className="text-sm font-extrabold text-tertiary">
                Rapor Belum Ditayangkan
              </h4>
              <p className="text-xs text-muted leading-relaxed">
                Nilai & rapor semester {selectedSemester} Tahun Ajaran{' '}
                {selectedTaLabel} belum dipublikasikan ke Portal Wali oleh bagian Akademik.
              </p>
            </Card>
          ) : (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-extrabold text-tertiary">
                    Rapor Semester {activeRapor.semester} ({selectedTaLabel})
                  </h4>
                  <p className="text-xs text-muted">
                    Rata-rata:{' '}
                    <strong className="text-primary">
                      {activeRapor.rata_rata.toFixed(2)}
                    </strong>{' '}
                    • Peringkat:{' '}
                    <strong>
                      {activeRapor.peringkat
                        ? `Ke-${activeRapor.peringkat}`
                        : '-'}
                    </strong>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<FileDown className="h-4 w-4" />}
                  onClick={async () => {
                    if (!lembaga) return;
                    await generateRaporPDF({
                      lembaga,
                      santriNama: waliSession.nama,
                      santriNis: waliSession.nis,
                      kelasNama: kelas?.nama_kelas ?? '-',
                      waliKelasNama: kelas?.wali_kelas_nama ?? undefined,
                      tahunAjaran: selectedTaLabel,
                      semester: activeRapor.semester,
                      items: activeRapor.daftar_nilai.map((it) => ({
                        kitab: it.kitab,
                        mapel: it.mapel,
                        nilai: it.nilai_angka,
                        predikat: it.predikat,
                      })),
                      rataRata: activeRapor.rata_rata,
                      peringkat: activeRapor.peringkat,
                      sakit: activeRapor.sakit,
                      izin: activeRapor.izin,
                      alfa: activeRapor.alfa,
                      catatanWaliKelas:
                        activeRapor.catatan_wali_kelas ?? undefined,
                    });
                  }}
                >
                  Unduh Rapor (PDF)
                </Button>
              </div>

              <div className="divide-y divide-line rounded-base border border-line">
                {activeRapor.daftar_nilai.map((it) => (
                  <div
                    key={it.pembelajaran_id}
                    className="flex items-center justify-between p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">{it.kitab}</p>
                      <p className="text-muted">{it.mapel}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-ink">
                        {it.nilai_angka}
                      </span>
                      <StatusBadge status="" variant="lime" label={it.predikat} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs rounded-base bg-canvas p-3 border border-line">
                <div>
                  <p className="text-muted">Sakit</p>
                  <p className="font-extrabold text-ink">
                    {activeRapor.sakit} hari
                  </p>
                </div>
                <div>
                  <p className="text-muted">Izin</p>
                  <p className="font-extrabold text-ink">
                    {activeRapor.izin} hari
                  </p>
                </div>
                <div>
                  <p className="text-muted">Alfa</p>
                  <p className="font-extrabold text-ink">
                    {activeRapor.alfa} hari
                  </p>
                </div>
              </div>

              {activeRapor.catatan_wali_kelas && (
                <div className="rounded-base bg-hover/50 border border-primary/20 p-3 text-xs">
                  <p className="font-bold text-tertiary">Catatan Wali Kelas:</p>
                  <p className="mt-0.5 text-ink">
                    {activeRapor.catatan_wali_kelas}
                  </p>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
