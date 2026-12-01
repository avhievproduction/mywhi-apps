export interface QuranSurahMeta {
  nomor: number;
  nama: string; // Arab
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
}

export interface QuranAyat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audioUrl?: string;
  surahNomor?: number;
  surahNamaLatin?: string;
}

export interface QuranSurahDetail extends QuranSurahMeta {
  ayat: QuranAyat[];
}

export interface JuzBoundary {
  juz: number;
  label: string;
  startSurah: number;
  startAyat: number;
  endSurah: number;
  endAyat: number;
}

// Pemetaan standar Mushaf Uthmani 30 Juz
export const JUZ_BOUNDARIES: JuzBoundary[] = [
  { juz: 1, label: 'Al-Fatihah 1 – Al-Baqarah 141', startSurah: 1, startAyat: 1, endSurah: 2, endAyat: 141 },
  { juz: 2, label: 'Al-Baqarah 142 – Al-Baqarah 252', startSurah: 2, startAyat: 142, endSurah: 2, endAyat: 252 },
  { juz: 3, label: 'Al-Baqarah 253 – Ali Imran 92', startSurah: 2, startAyat: 253, endSurah: 3, endAyat: 92 },
  { juz: 4, label: 'Ali Imran 93 – An-Nisa 23', startSurah: 3, startAyat: 93, endSurah: 4, endAyat: 23 },
  { juz: 5, label: 'An-Nisa 24 – An-Nisa 147', startSurah: 4, startAyat: 24, endSurah: 4, endAyat: 147 },
  { juz: 6, label: 'An-Nisa 148 – Al-Maidah 81', startSurah: 4, startAyat: 148, endSurah: 5, endAyat: 81 },
  { juz: 7, label: "Al-Maidah 82 – Al-An'am 110", startSurah: 5, startAyat: 82, endSurah: 6, endAyat: 110 },
  { juz: 8, label: "Al-An'am 111 – Al-A'raf 87", startSurah: 6, startAyat: 111, endSurah: 7, endAyat: 87 },
  { juz: 9, label: "Al-A'raf 88 – Al-Anfal 40", startSurah: 7, startAyat: 88, endSurah: 8, endAyat: 40 },
  { juz: 10, label: 'Al-Anfal 41 – At-Taubah 92', startSurah: 8, startAyat: 41, endSurah: 9, endAyat: 92 },
  { juz: 11, label: 'At-Taubah 93 – Hud 5', startSurah: 9, startAyat: 93, endSurah: 11, endAyat: 5 },
  { juz: 12, label: 'Hud 6 – Yusuf 52', startSurah: 11, startAyat: 6, endSurah: 12, endAyat: 52 },
  { juz: 13, label: 'Yusuf 53 – Ibrahim 52', startSurah: 12, startAyat: 53, endSurah: 14, endAyat: 52 },
  { juz: 14, label: 'Al-Hijr 1 – An-Nahl 128', startSurah: 15, startAyat: 1, endSurah: 16, endAyat: 128 },
  { juz: 15, label: 'Al-Isra 1 – Al-Kahfi 74', startSurah: 17, startAyat: 1, endSurah: 18, endAyat: 74 },
  { juz: 16, label: 'Al-Kahfi 75 – Taha 135', startSurah: 18, startAyat: 75, endSurah: 20, endAyat: 135 },
  { juz: 17, label: 'Al-Anbiya 1 – Al-Hajj 78', startSurah: 21, startAyat: 1, endSurah: 22, endAyat: 78 },
  { juz: 18, label: "Al-Mu'minun 1 – Al-Furqan 20", startSurah: 23, startAyat: 1, endSurah: 25, endAyat: 20 },
  { juz: 19, label: 'Al-Furqan 21 – An-Naml 55', startSurah: 25, startAyat: 21, endSurah: 27, endAyat: 55 },
  { juz: 20, label: 'An-Naml 56 – Al-Ankabut 45', startSurah: 27, startAyat: 56, endSurah: 29, endAyat: 45 },
  { juz: 21, label: 'Al-Ankabut 46 – Al-Ahzab 30', startSurah: 29, startAyat: 46, endSurah: 33, endAyat: 30 },
  { juz: 22, label: 'Al-Ahzab 31 – Yasin 27', startSurah: 33, startAyat: 31, endSurah: 36, endAyat: 27 },
  { juz: 23, label: 'Yasin 28 – Az-Zumar 31', startSurah: 36, startAyat: 28, endSurah: 39, endAyat: 31 },
  { juz: 24, label: 'Az-Zumar 32 – Fussilat 46', startSurah: 39, startAyat: 32, endSurah: 41, endAyat: 46 },
  { juz: 25, label: 'Fussilat 47 – Al-Jasiyah 37', startSurah: 41, startAyat: 47, endSurah: 45, endAyat: 37 },
  { juz: 26, label: 'Al-Ahqaf 1 – Az-Zariyat 30', startSurah: 46, startAyat: 1, endSurah: 51, endAyat: 30 },
  { juz: 27, label: 'Az-Zariyat 31 – Al-Hadid 29', startSurah: 51, startAyat: 31, endSurah: 57, endAyat: 29 },
  { juz: 28, label: 'Al-Mujadalah 1 – At-Tahrim 12', startSurah: 58, startAyat: 1, endSurah: 66, endAyat: 12 },
  { juz: 29, label: 'Al-Mulk 1 – Al-Mursalat 50', startSurah: 67, startAyat: 1, endSurah: 77, endAyat: 50 },
  { juz: 30, label: "An-Naba' 1 – An-Nas 6", startSurah: 78, startAyat: 1, endSurah: 114, endAyat: 6 },
];

const SURAH_LIST_CACHE_KEY = 'mywhi_quran_surah_list_v1';
const SURAH_DETAIL_CACHE_PREFIX = 'mywhi_quran_surah_';
const LAST_READ_KEY = 'mywhi_quran_last_read';

export interface QuranLastRead {
  mode: 'SURAH' | 'JUZ';
  surahNomor: number;
  juzNomor: number;
  ayatNomor: number;
  label: string;
}

function readCache<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

export const quranService = {
  getLastRead(): QuranLastRead | null {
    return readCache<QuranLastRead>(LAST_READ_KEY);
  },

  saveLastRead(entry: QuranLastRead): void {
    writeCache(LAST_READ_KEY, entry);
  },

  async listSurah(): Promise<QuranSurahMeta[]> {
    const cached = readCache<QuranSurahMeta[]>(SURAH_LIST_CACHE_KEY);
    if (cached && cached.length === 114) return cached;

    const res = await fetch('https://equran.id/api/v2/surat');
    if (!res.ok) {
      throw new Error('Gagal memuat daftar surah Al-Qur\'an.');
    }
    const json = (await res.json()) as {
      data?: Array<{
        nomor: number;
        nama: string;
        namaLatin: string;
        jumlahAyat: number;
        tempatTurun: string;
        arti: string;
      }>;
    };
    const list: QuranSurahMeta[] = (json.data ?? []).map((s) => ({
      nomor: s.nomor,
      nama: s.nama,
      namaLatin: s.namaLatin,
      jumlahAyat: s.jumlahAyat,
      tempatTurun: s.tempatTurun,
      arti: s.arti,
    }));
    if (list.length > 0) writeCache(SURAH_LIST_CACHE_KEY, list);
    return list;
  },

  async getSurahDetail(nomor: number): Promise<QuranSurahDetail> {
    const cacheKey = `${SURAH_DETAIL_CACHE_PREFIX}${nomor}`;
    const cached = readCache<QuranSurahDetail>(cacheKey);
    if (cached && cached.ayat.length > 0) return cached;

    const res = await fetch(`https://equran.id/api/v2/surat/${nomor}`);
    if (!res.ok) {
      throw new Error(`Gagal memuat Surah ke-${nomor}.`);
    }
    const json = (await res.json()) as {
      data?: {
        nomor: number;
        nama: string;
        namaLatin: string;
        jumlahAyat: number;
        tempatTurun: string;
        arti: string;
        ayat: Array<{
          nomorAyat: number;
          teksArab: string;
          teksLatin: string;
          teksIndonesia: string;
          audio?: Record<string, string>;
        }>;
      };
    };
    const d = json.data;
    if (!d) throw new Error(`Data Surah ke-${nomor} kosong.`);

    const detail: QuranSurahDetail = {
      nomor: d.nomor,
      nama: d.nama,
      namaLatin: d.namaLatin,
      jumlahAyat: d.jumlahAyat,
      tempatTurun: d.tempatTurun,
      arti: d.arti,
      ayat: (d.ayat ?? []).map((a) => ({
        nomorAyat: a.nomorAyat,
        teksArab: a.teksArab,
        teksLatin: a.teksLatin,
        teksIndonesia: a.teksIndonesia,
        audioUrl: a.audio?.['05'] ?? a.audio?.['01'] ?? Object.values(a.audio ?? {})[0],
        surahNomor: d.nomor,
        surahNamaLatin: d.namaLatin,
      })),
    };
    writeCache(cacheKey, detail);
    return detail;
  },

  async getJuzAyat(juzNomor: number): Promise<{
    boundary: JuzBoundary;
    ayat: QuranAyat[];
  }> {
    const boundary =
      JUZ_BOUNDARIES.find((j) => j.juz === juzNomor) ?? JUZ_BOUNDARIES[0]!;
    const surahNums: number[] = [];
    for (let s = boundary.startSurah; s <= boundary.endSurah; s++) {
      surahNums.push(s);
    }

    const details = await Promise.all(
      surahNums.map((s) => this.getSurahDetail(s))
    );

    const ayat: QuranAyat[] = [];
    for (const surah of details) {
      for (const a of surah.ayat) {
        if (surah.nomor === boundary.startSurah && a.nomorAyat < boundary.startAyat) {
          continue;
        }
        if (surah.nomor === boundary.endSurah && a.nomorAyat > boundary.endAyat) {
          continue;
        }
        ayat.push({
          ...a,
          surahNomor: surah.nomor,
          surahNamaLatin: surah.namaLatin,
        });
      }
    }

    return { boundary, ayat };
  },
};
