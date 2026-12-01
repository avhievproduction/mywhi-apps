import {
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
} from 'adhan';
import type { SystemSettings } from '@/types';

export interface PrayerSchedule {
  dateISO: string;
  kota: string;
  subuh: string; // HH:mm
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  source: 'ALADHAN_KEMENAG' | 'PERKIRAAN_OFFLINE';
}

export interface NextPrayerInfo {
  key: 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';
  label: string;
  timeHHmm: string;
  countdownText: string;
}

const CACHE_KEY_PREFIX = 'mywhi_prayer_cache_';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function addMinutesToDate(date: Date, mins: number): Date {
  return new Date(date.getTime() + mins * 60_000);
}

function formatDateHHmmWIB(date: Date): string {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return fmt.format(date).replace(/^24:/, '00:');
}

function applyCorrectionHHmm(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = ((h * 60 + m + deltaMinutes) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/**
 * Menghitung jadwal sholat lokal offline memakai library "adhan":
 * Parameter Kemenag RI (Subuh 20°, Isya 18°) + ihtiyati +2 menit.
 */
export function calculateOfflinePrayerSchedule(
  date: Date,
  sys?: SystemSettings | null
): PrayerSchedule {
  const lat = sys?.koordinat_sholat?.lat ?? -8.1335; // Default Lumajang
  const lng = sys?.koordinat_sholat?.lng ?? 113.2248;
  const kota = sys?.kota_jadwal_sholat ?? 'Lumajang';
  const kor = sys?.koreksi_sholat_menit;

  const coords = new Coordinates(lat, lng);
  const params = new CalculationParameters('Other', 20, 18);
  params.madhab = Madhab.Shafi;

  const pt = new PrayerTimes(coords, date, params);
  const ihtiyati = 2;

  return {
    dateISO: date.toISOString().slice(0, 10),
    kota,
    subuh: formatDateHHmmWIB(addMinutesToDate(pt.fajr, ihtiyati + (kor?.subuh ?? 0))),
    dzuhur: formatDateHHmmWIB(addMinutesToDate(pt.dhuhr, ihtiyati + (kor?.dzuhur ?? 0))),
    ashar: formatDateHHmmWIB(addMinutesToDate(pt.asr, ihtiyati + (kor?.ashar ?? 0))),
    maghrib: formatDateHHmmWIB(addMinutesToDate(pt.maghrib, ihtiyati + (kor?.maghrib ?? 0))),
    isya: formatDateHHmmWIB(addMinutesToDate(pt.isha, ihtiyati + (kor?.isya ?? 0))),
    source: 'PERKIRAAN_OFFLINE',
  };
}

export async function getTodayPrayerSchedule(
  sys?: SystemSettings | null,
  now: Date = new Date()
): Promise<PrayerSchedule> {
  const dateISO = now.toISOString().slice(0, 10);
  const kota = sys?.kota_jadwal_sholat ?? 'Lumajang';
  const cacheKey = `${CACHE_KEY_PREFIX}${dateISO}_${kota}`;

  if (typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached) as PrayerSchedule;
      }
    } catch {
      // ignore storage read error
    }
  }

  const lat = sys?.koordinat_sholat?.lat ?? -8.1335;
  const lng = sys?.koordinat_sholat?.lng ?? 113.2248;
  const kor = sys?.koreksi_sholat_menit;

  try {
    const [y, m, d] = dateISO.split('-');
    const url = `https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=${lat}&longitude=${lng}&method=20`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          timings?: {
            Fajr?: string;
            Dhuhr?: string;
            Asr?: string;
            Maghrib?: string;
            Isha?: string;
          };
        };
      };
      const t = json.data?.timings;
      if (t?.Fajr && t.Dhuhr && t.Asr && t.Maghrib && t.Isha) {
        const cleanTime = (raw: string) => raw.slice(0, 5);
        const schedule: PrayerSchedule = {
          dateISO,
          kota,
          subuh: applyCorrectionHHmm(cleanTime(t.Fajr), kor?.subuh ?? 0),
          dzuhur: applyCorrectionHHmm(cleanTime(t.Dhuhr), kor?.dzuhur ?? 0),
          ashar: applyCorrectionHHmm(cleanTime(t.Asr), kor?.ashar ?? 0),
          maghrib: applyCorrectionHHmm(cleanTime(t.Maghrib), kor?.maghrib ?? 0),
          isya: applyCorrectionHHmm(cleanTime(t.Isha), kor?.isya ?? 0),
          source: 'ALADHAN_KEMENAG',
        };
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(schedule));
          } catch {
            // ignore quota
          }
        }
        return schedule;
      }
    }
  } catch {
    // Offline or network timeout -> fallback to local adhan calculation
  }

  return calculateOfflinePrayerSchedule(now, sys);
}

export function getNextPrayerCountdown(
  schedule: PrayerSchedule,
  now: Date = new Date()
): NextPrayerInfo {
  const nowHHmm = formatDateHHmmWIB(now);
  const [nh, nm] = nowHHmm.split(':').map(Number);
  const nowTotalSec = (nh ?? 0) * 3600 + (nm ?? 0) * 60 + now.getSeconds();

  const entries: Array<{
    key: NextPrayerInfo['key'];
    label: string;
    time: string;
  }> = [
    { key: 'subuh', label: 'Subuh', time: schedule.subuh },
    { key: 'dzuhur', label: 'Dzuhur', time: schedule.dzuhur },
    { key: 'ashar', label: 'Ashar', time: schedule.ashar },
    { key: 'maghrib', label: 'Maghrib', time: schedule.maghrib },
    { key: 'isya', label: 'Isya', time: schedule.isya },
  ];

  for (const item of entries) {
    const [h, m] = item.time.split(':').map(Number);
    const targetSec = (h ?? 0) * 3600 + (m ?? 0) * 60;
    if (targetSec > nowTotalSec) {
      const diff = targetSec - nowTotalSec;
      const hrs = Math.floor(diff / 3600);
      const mins = Math.floor((diff % 3600) / 60);
      const secs = diff % 60;
      return {
        key: item.key,
        label: item.label,
        timeHHmm: item.time,
        countdownText: `${pad2(hrs)}j ${pad2(mins)}m ${pad2(secs)}d`,
      };
    }
  }

  // Setelah Isya -> menuju Subuh besok
  const [sh, sm] = schedule.subuh.split(':').map(Number);
  const subuhTomorrowSec = ((sh ?? 4) * 3600 + (sm ?? 30) * 60) + 86400;
  const diff = subuhTomorrowSec - nowTotalSec;
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  return {
    key: 'subuh',
    label: 'Subuh (Besok)',
    timeHHmm: schedule.subuh,
    countdownText: `${pad2(hrs)}j ${pad2(mins)}m ${pad2(secs)}d`,
  };
}

export interface HijriStripDay {
  iso: string;
  dayName: string;
  masehiLabel: string;
  hijriLabel: string;
  isToday: boolean;
}

export function getHijriStripDays(
  centerDate: Date = new Date(),
  hijriOffsetDays = 0,
  rangeHalf = 3
): HijriStripDay[] {
  const todayIso = centerDate.toISOString().slice(0, 10);
  const result: HijriStripDay[] = [];

  for (let delta = -rangeHalf; delta <= rangeHalf; delta++) {
    const d = new Date(centerDate.getTime() + delta * 86_400_000);
    const hijriD = new Date(d.getTime() + hijriOffsetDays * 86_400_000);
    let hijriLabel = '';
    try {
      hijriLabel = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(hijriD);
    } catch {
      hijriLabel = '';
    }

    result.push({
      iso: d.toISOString().slice(0, 10),
      dayName: d.toLocaleDateString('id-ID', { weekday: 'short' }),
      masehiLabel: d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
      }),
      hijriLabel,
      isToday: d.toISOString().slice(0, 10) === todayIso,
    });
  }

  return result;
}

export interface MonthlyPrayerDay extends PrayerSchedule {
  dayNum: number;
  dayName: string;
  imsak: string;
  terbit: string;
}

export function getMonthlyPrayerSchedule(
  year: number,
  month1to12: number,
  sys?: SystemSettings | null
): MonthlyPrayerDay[] {
  const lat = sys?.koordinat_sholat?.lat ?? -8.1335;
  const lng = sys?.koordinat_sholat?.lng ?? 113.2248;
  const kota = sys?.kota_jadwal_sholat ?? 'Lumajang';
  const kor = sys?.koreksi_sholat_menit;

  const coords = new Coordinates(lat, lng);
  const params = new CalculationParameters('Other', 20, 18);
  params.madhab = Madhab.Shafi;
  const ihtiyati = 2;

  const daysInMonth = new Date(year, month1to12, 0).getDate();
  const rows: MonthlyPrayerDay[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(Date.UTC(year, month1to12 - 1, day, 5, 0, 0));
    const pt = new PrayerTimes(coords, date, params);
    const subuh = formatDateHHmmWIB(
      addMinutesToDate(pt.fajr, ihtiyati + (kor?.subuh ?? 0))
    );
    const imsak = applyCorrectionHHmm(subuh, -10);
    const terbit = formatDateHHmmWIB(pt.sunrise);
    const dateISO = `${year}-${pad2(month1to12)}-${pad2(day)}`;
    const localDate = new Date(year, month1to12 - 1, day);

    rows.push({
      dateISO,
      dayNum: day,
      dayName: localDate.toLocaleDateString('id-ID', { weekday: 'short' }),
      kota,
      imsak,
      subuh,
      terbit,
      dzuhur: formatDateHHmmWIB(
        addMinutesToDate(pt.dhuhr, ihtiyati + (kor?.dzuhur ?? 0))
      ),
      ashar: formatDateHHmmWIB(
        addMinutesToDate(pt.asr, ihtiyati + (kor?.ashar ?? 0))
      ),
      maghrib: formatDateHHmmWIB(
        addMinutesToDate(pt.maghrib, ihtiyati + (kor?.maghrib ?? 0))
      ),
      isya: formatDateHHmmWIB(
        addMinutesToDate(pt.isha, ihtiyati + (kor?.isya ?? 0))
      ),
      source: 'PERKIRAAN_OFFLINE',
    });
  }

  return rows;
}

export interface HijriCalendarCell {
  dateISO: string;
  masehiDay: number;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthName: string;
  hijriYear: number;
  isToday: boolean;
  isFriday: boolean;
  isAyyamulBidh: boolean;
  islamicHoliday?: string;
}

const ISLAMIC_HOLIDAYS: Record<string, string> = {
  '1-1': 'Tahun Baru Islam (1 Muharram)',
  '1-10': 'Hari Asyura (10 Muharram)',
  '3-12': 'Maulid Nabi Muhammad SAW',
  '7-27': "Isra Mi'raj Nabi Muhammad SAW",
  '9-1': 'Awal Ramadhan',
  '9-17': "Nuzulul Qur'an",
  '10-1': 'Idul Fitri (1 Syawal)',
  '12-9': 'Hari Arafah (9 Dzulhijjah)',
  '12-10': 'Idul Adha (10 Dzulhijjah)',
};

export function getMonthlyHijriCalendar(
  year: number,
  month1to12: number,
  hijriOffsetDays = 0,
  nowDate: Date = new Date()
): {
  masehiMonthLabel: string;
  hijriMonthRange: string;
  firstWeekdaySunday0: number;
  cells: HijriCalendarCell[];
} {
  const todayIso = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}`;
  const daysInMonth = new Date(year, month1to12, 0).getDate();
  const firstWeekdaySunday0 = new Date(year, month1to12 - 1, 1).getDay();
  const masehiMonthLabel = new Date(year, month1to12 - 1, 1).toLocaleDateString(
    'id-ID',
    { month: 'long', year: 'numeric' }
  );

  const cells: HijriCalendarCell[] = [];
  const monthNamesSeen: string[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month1to12 - 1, day, 12, 0, 0);
    const hijriD = new Date(d.getTime() + hijriOffsetDays * 86_400_000);
    const dateISO = `${year}-${pad2(month1to12)}-${pad2(day)}`;

    let hijriDay = 1;
    let hijriMonth = 1;
    let hijriYear = 1448;
    let hijriMonthName = '';

    try {
      const numParts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      }).formatToParts(hijriD);
      hijriDay = Number(
        numParts.find((p) => p.type === 'day')?.value ?? '1'
      );
      hijriMonth = Number(
        numParts.find((p) => p.type === 'month')?.value ?? '1'
      );
      hijriYear = Number(
        numParts.find((p) => p.type === 'year')?.value ?? '1448'
      );

      const idParts = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
        month: 'long',
        year: 'numeric',
      }).formatToParts(hijriD);
      const mName = idParts.find((p) => p.type === 'month')?.value ?? '';
      hijriMonthName = mName;
      const fullLabel = `${mName} ${hijriYear} H`;
      if (mName && !monthNamesSeen.includes(fullLabel)) {
        monthNamesSeen.push(fullLabel);
      }
    } catch {
      hijriMonthName = '-';
    }

    const holiday = ISLAMIC_HOLIDAYS[`${hijriMonth}-${hijriDay}`];

    cells.push({
      dateISO,
      masehiDay: day,
      hijriDay,
      hijriMonth,
      hijriMonthName,
      hijriYear,
      isToday: dateISO === todayIso,
      isFriday: d.getDay() === 5,
      isAyyamulBidh: hijriDay === 13 || hijriDay === 14 || hijriDay === 15,
      islamicHoliday: holiday,
    });
  }

  return {
    masehiMonthLabel,
    hijriMonthRange: monthNamesSeen.join(' — '),
    firstWeekdaySunday0,
    cells,
  };
}
