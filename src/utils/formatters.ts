import type { HariBelajar } from '@/types';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const HARI_BELAJAR_LIST: readonly HariBelajar[] = [
  'AHAD',
  'SENIN',
  'SELASA',
  'RABU',
  'KAMIS',
  'JUMAT',
  'SABTU',
] as const;

const HARI_LABEL_MAP: Record<HariBelajar, string> = {
  AHAD: 'Ahad',
  SENIN: 'Senin',
  SELASA: 'Selasa',
  RABU: 'Rabu',
  KAMIS: 'Kamis',
  JUMAT: "Jum'at",
  SABTU: 'Sabtu',
};

export function getHariLabel(hari: HariBelajar): string {
  return HARI_LABEL_MAP[hari] ?? hari;
}

export function getHariIndex(hari: HariBelajar): number {
  return HARI_BELAJAR_LIST.indexOf(hari);
}

export function getHariFromDate(date: Date): HariBelajar {
  return HARI_BELAJAR_LIST[date.getDay()] ?? 'AHAD';
}

export function toUpperName(value: string): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
}

export function formatRupiah(nominal: number): string {
  const safe = Number.isFinite(nominal) ? Math.round(nominal) : 0;
  const sign = safe < 0 ? '-' : '';
  const absFormatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${absFormatted}`;
}

const SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

function terbilangRaw(n: number): string {
  if (n < 12) return SATUAN[n] ?? '';
  if (n < 20) return `${terbilangRaw(n - 10)} belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    return `${terbilangRaw(puluh)} puluh${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 200) {
    const sisa = n - 100;
    return `seratus${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 1000) {
    const ratus = Math.floor(n / 100);
    const sisa = n % 100;
    return `${terbilangRaw(ratus)} ratus${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 2000) {
    const sisa = n - 1000;
    return `seribu${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 1_000_000) {
    const ribu = Math.floor(n / 1000);
    const sisa = n % 1000;
    return `${terbilangRaw(ribu)} ribu${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 1_000_000_000) {
    const juta = Math.floor(n / 1_000_000);
    const sisa = n % 1_000_000;
    return `${terbilangRaw(juta)} juta${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  if (n < 1_000_000_000_000) {
    const miliar = Math.floor(n / 1_000_000_000);
    const sisa = n % 1_000_000_000;
    return `${terbilangRaw(miliar)} miliar${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
  }
  const triliun = Math.floor(n / 1_000_000_000_000);
  const sisa = n % 1_000_000_000_000;
  return `${terbilangRaw(triliun)} triliun${sisa > 0 ? ` ${terbilangRaw(sisa)}` : ''}`;
}

export function terbilang(nominal: number): string {
  const safe = Number.isFinite(nominal) ? Math.round(nominal) : 0;
  if (safe === 0) return 'Nol rupiah';
  const prefix = safe < 0 ? 'Minus ' : '';
  const words = terbilangRaw(Math.abs(safe)).trim().replace(/\s+/g, ' ');
  const full = `${prefix}${words} rupiah`;
  return full.charAt(0).toUpperCase() + full.slice(1);
}

/** Extract date/time parts in Asia/Jakarta (UTC+7) */
function getJakartaParts(input: Date | string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} | null {
  if (!input) return null;

  // Handle pure YYYY-MM-DD without timezone drift
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split('-').map(Number);
    if (!y || !m || !d) return null;
    return { year: y, month: m, day: d, hour: 0, minute: 0, second: 0 };
  }

  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = fmt.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
}

export function formatTanggalID(input: Date | string): string {
  const parts = getJakartaParts(input);
  if (!parts) return '-';
  const monthName = BULAN_ID[parts.month - 1] ?? '';
  return `${parts.day} ${monthName} ${parts.year}`;
}

export function formatTanggalInput(input: Date | string): string {
  const parts = getJakartaParts(input);
  if (!parts) return '';
  const dd = String(parts.day).padStart(2, '0');
  const mm = String(parts.month).padStart(2, '0');
  return `${dd}/${mm}/${parts.year}`;
}

/** Parse "dd/mm/yyyy" -> "YYYY-MM-DD" or null if invalid */
export function parseTanggalInput(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value ?? '').trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatWaktuWIB(input: Date | string): string {
  const parts = getJakartaParts(input);
  if (!parts) return '-';
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

export function formatTanggalWaktuWIB(input: Date | string): string {
  const tgl = formatTanggalID(input);
  const wkt = formatWaktuWIB(input);
  if (tgl === '-') return '-';
  return `${tgl}, ${wkt}`;
}

/** Format a Date into ISO-8601 string with Asia/Jakarta (+07:00) offset */
export function toISOJakarta(date: Date = new Date()): string {
  const parts = getJakartaParts(date);
  if (!parts) return new Date().toISOString();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}+07:00`;
}

export function fromISO(iso: string): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function normalizeWA(raw: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function hitungUmur(tanggalLahir: string, refDate: Date = new Date()): number | null {
  const parts = getJakartaParts(tanggalLahir);
  if (!parts) return null;
  const refParts = getJakartaParts(refDate);
  if (!refParts) return null;
  let age = refParts.year - parts.year;
  if (
    refParts.month < parts.month ||
    (refParts.month === parts.month && refParts.day < parts.day)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function formatHijriDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(date);
  } catch {
    return '';
  }
}

export type DocPrefix = 'TRX' | 'INV' | 'DND' | 'TX';

export function buildDocumentNumber(
  prefix: DocPrefix,
  sequence: number,
  date: Date = new Date()
): string {
  if (prefix === 'TX') {
    return `TX-${String(sequence).padStart(7, '0')}`;
  }
  const parts = getJakartaParts(date);
  const ym = parts
    ? `${parts.year}${String(parts.month).padStart(2, '0')}`
    : '202612';
  return `${prefix}-${ym}-${String(sequence).padStart(4, '0')}`;
}

export function getSequenceKey(prefix: DocPrefix, date: Date = new Date()): string {
  if (prefix === 'TX') return 'TX';
  const parts = getJakartaParts(date);
  const ym = parts
    ? `${parts.year}${String(parts.month).padStart(2, '0')}`
    : '202612';
  return `${prefix}-${ym}`;
}

export async function generateNextDocNumber(
  prefix: DocPrefix,
  nextSequenceFn: (key: string) => Promise<number>,
  date: Date = new Date()
): Promise<string> {
  const key = getSequenceKey(prefix, date);
  const seq = await nextSequenceFn(key);
  return buildDocumentNumber(prefix, seq, date);
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash only if SubtleCrypto is unavailable in test env
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
