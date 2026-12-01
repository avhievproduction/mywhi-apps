import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Button,
  Card,
  SearchInput,
  SectionHeader,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/shared';
import {
  JUZ_BOUNDARIES,
  quranService,
  type QuranAyat,
  type QuranLastRead,
  type QuranSurahMeta,
} from '@/services/quran.service';

export const QuranReaderSection: React.FC = () => {
  const [mode, setMode] = useState<'SURAH' | 'JUZ'>('SURAH');
  const [surahList, setSurahList] = useState<QuranSurahMeta[]>([]);
  const [surahSearch, setSurahSearch] = useState('');
  const [selectedSurah, setSelectedSurah] = useState<number>(1);
  const [selectedJuz, setSelectedJuz] = useState<number>(30);
  const [ayatList, setAyatList] = useState<QuranAyat[]>([]);
  const [jumpAyat, setJumpAyat] = useState('');
  const [arabScale, setArabScale] = useState(1.1);
  const [showLatin, setShowLatin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastRead, setLastRead] = useState<QuranLastRead | null>(() =>
    quranService.getLastRead()
  );

  // Audio player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const list = await quranService.listSurah();
        setSurahList(list);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat daftar surah.'
        );
      }
    })();
  }, []);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (mode === 'SURAH') {
        const detail = await quranService.getSurahDetail(selectedSurah);
        setAyatList(detail.ayat);
      } else {
        const { ayat } = await quranService.getJuzAyat(selectedJuz);
        setAyatList(ayat);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat ayat Al-Qur\'an. Periksa koneksi internet Anda.'
      );
    } finally {
      setLoading(false);
    }
  }, [mode, selectedSurah, selectedJuz]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const filteredSurah = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return surahList;
    return surahList.filter(
      (s) =>
        s.namaLatin.toLowerCase().includes(q) ||
        s.arti.toLowerCase().includes(q) ||
        String(s.nomor) === q
    );
  }, [surahList, surahSearch]);

  const currentSurahMeta = useMemo(
    () => surahList.find((s) => s.nomor === selectedSurah) ?? null,
    [surahList, selectedSurah]
  );

  const visibleAyat = useMemo(() => {
    const target = Number(jumpAyat.trim());
    if (!jumpAyat.trim() || Number.isNaN(target) || target <= 0) {
      return ayatList;
    }
    return ayatList.filter((a) => a.nomorAyat >= target);
  }, [ayatList, jumpAyat]);

  const handleToggleAudio = (key: string, url?: string) => {
    if (!url) return;
    if (playingKey === key) {
      audioRef.current?.pause();
      setPlayingKey(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingKey(key);
    audio.onended = () => setPlayingKey(null);
    void audio.play().catch(() => setPlayingKey(null));
  };

  const handleBookmark = (a: QuranAyat) => {
    const entry: QuranLastRead = {
      mode,
      surahNomor: a.surahNomor ?? selectedSurah,
      juzNomor: selectedJuz,
      ayatNomor: a.nomorAyat,
      label: `${a.surahNamaLatin ?? currentSurahMeta?.namaLatin ?? 'Surah'} Ayat ${a.nomorAyat}`,
    };
    quranService.saveLastRead(entry);
    setLastRead(entry);
  };

  return (
    <Card id="publik-alquran" className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader
          title="Al-Qur'an Digital (114 Surah & 30 Juz)"
          description="Teks Arab Uthmani, transliterasi Latin, terjemahan Kemenag RI, dan audio murattal."
        />
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            title="Perkecil Teks Arab"
            onClick={() => setArabScale((s) => Math.max(0.85, s - 0.15))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title="Perbesar Teks Arab"
            onClick={() => setArabScale((s) => Math.min(1.8, s + 0.15))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant={showLatin ? 'primary' : 'ghost'}
            onClick={() => setShowLatin((v) => !v)}
          >
            Latin
          </Button>
        </div>
      </div>

      {lastRead && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary-soft/50 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-tertiary font-semibold">
            <BookmarkCheck className="h-4 w-4 text-primary" />
            <span>Terakhir dibaca: {lastRead.label}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setMode(lastRead.mode);
              setSelectedSurah(lastRead.surahNomor);
              setSelectedJuz(lastRead.juzNomor);
              setJumpAyat(String(lastRead.ayatNomor));
            }}
          >
            Lanjutkan
          </Button>
        </div>
      )}

      <Tabs
        activeId={mode}
        onChange={(v) => {
          setJumpAyat('');
          setMode(v as 'SURAH' | 'JUZ');
        }}
        items={[
          {
            id: 'SURAH',
            label: 'Pilih Surah (1–114)',
            icon: <BookOpen className="h-4 w-4" />,
          },
          {
            id: 'JUZ',
            label: 'Pilih Juz (1–30)',
            icon: <BookOpen className="h-4 w-4" />,
          },
        ]}
      />

      {mode === 'SURAH' ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <SearchInput
            value={surahSearch}
            onChange={setSurahSearch}
            placeholder="Cari nama/nomor surah..."
          />
          <Select
            value={String(selectedSurah)}
            onChange={(e) => {
              setJumpAyat('');
              setSelectedSurah(Number(e.target.value));
            }}
            options={
              filteredSurah.length > 0
                ? filteredSurah.map((s) => ({
                    value: String(s.nomor),
                    label: `${s.nomor}. ${s.namaLatin} (${s.jumlahAyat} ayat)`,
                  }))
                : [{ value: String(selectedSurah), label: `Surah ${selectedSurah}` }]
            }
          />
          <SearchInput
            value={jumpAyat}
            onChange={setJumpAyat}
            placeholder="Mulai dari ayat ke-..."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Select
            value={String(selectedJuz)}
            onChange={(e) => {
              setJumpAyat('');
              setSelectedJuz(Number(e.target.value));
            }}
            options={JUZ_BOUNDARIES.map((j) => ({
              value: String(j.juz),
              label: `Juz ${j.juz} — ${j.label}`,
            }))}
          />
          <SearchInput
            value={jumpAyat}
            onChange={setJumpAyat}
            placeholder="Filter mulai ayat ke-..."
          />
        </div>
      )}

      {mode === 'SURAH' && currentSurahMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-extrabold text-tertiary">
              {currentSurahMeta.nomor}. {currentSurahMeta.namaLatin} (
              {currentSurahMeta.nama})
            </span>{' '}
            <span className="text-muted">• {currentSurahMeta.arti}</span>
          </div>
          <StatusBadge
            status="SURAH"
            label={`${currentSurahMeta.tempatTurun} • ${currentSurahMeta.jumlahAyat} Ayat`}
            variant="info"
          />
        </div>
      )}

      {loading ? (
        <p className="py-8 text-center text-xs text-muted">
          Memuat ayat Al-Qur'an...
        </p>
      ) : errorMsg ? (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-center space-y-2">
          <p className="text-xs text-danger">{errorMsg}</p>
          <Button size="sm" variant="primary" onClick={() => void loadContent()}>
            Coba Muat Ulang
          </Button>
        </div>
      ) : (
        <div className="max-h-[520px] space-y-3 overflow-y-auto pr-1">
          {visibleAyat.slice(0, 120).map((a) => {
            const key = `${a.surahNomor ?? selectedSurah}:${a.nomorAyat}`;
            const isPlaying = playingKey === key;
            return (
              <div
                key={key}
                className="rounded-base border border-line bg-canvas/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge
                    status="AYAT"
                    label={
                      mode === 'JUZ' && a.surahNamaLatin
                        ? `${a.surahNamaLatin} : ${a.nomorAyat}`
                        : `Ayat ${a.nomorAyat}`
                    }
                    variant="lime"
                  />
                  <div className="flex items-center gap-1">
                    {a.audioUrl && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleToggleAudio(key, a.audioUrl)}
                        leftIcon={
                          isPlaying ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {isPlaying ? 'Jeda' : 'Putar'}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Tandai terakhir dibaca"
                      onClick={() => handleBookmark(a)}
                      leftIcon={<Bookmark className="h-3.5 w-3.5" />}
                    >
                      Tandai
                    </Button>
                  </div>
                </div>

                <p
                  dir="rtl"
                  className="text-right font-semibold leading-loose text-tertiary"
                  style={{ fontSize: `${Math.round(22 * arabScale)}px` }}
                >
                  {a.teksArab}
                </p>

                {showLatin && (
                  <p className="text-xs italic text-primary">{a.teksLatin}</p>
                )}

                <p className="text-xs leading-relaxed text-ink">
                  {a.teksIndonesia}
                </p>
              </div>
            );
          })}
          {visibleAyat.length > 120 && (
            <p className="py-2 text-center text-[11px] text-muted">
              Menampilkan 120 ayat pertama. Gunakan kolom &quot;Mulai dari ayat
              ke-...&quot; untuk melompat ke ayat berikutnya.
            </p>
          )}
        </div>
      )}
    </Card>
  );
};
