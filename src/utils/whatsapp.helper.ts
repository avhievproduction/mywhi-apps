import { formatRupiah, normalizeWA, toUpperName } from './formatters';

export type WaTemplateKey =
  | 'BUKTI_PEMBAYARAN'
  | 'PESAN_TAGIHAN'
  | 'SLIP_TABUNGAN'
  | 'KONFIRMASI_IZIN'
  | 'NOTIFIKASI_DENDA';

export const DEFAULT_WA_TEMPLATES: Record<WaTemplateKey, string> = {
  BUKTI_PEMBAYARAN: [
    'Assalamu\'alaikum Wr. Wb.',
    'Yth. Bapak/Ibu Wali Santri *{nama}* ({kelas}),',
    '',
    'Berikut bukti pembayaran pendidikan PP. Wahyu Hidayatul Islam:',
    '- No. Transaksi: {no_transaksi}',
    '- Tanggal: {tanggal}',
    '- Rincian: {rincian}',
    '- Total Diterima: *{total}*',
    '- Sisa Tanggungan: {sisa_tanggungan}',
    '',
    'Terima kasih atas perhatian dan kerja samanya.',
    'Wassalamu\'alaikum Wr. Wb.',
  ].join('\n'),

  PESAN_TAGIHAN: [
    'Assalamu\'alaikum Wr. Wb.',
    'Yth. Bapak/Ibu Wali Santri *{nama}* ({kelas}),',
    '',
    'Menginformasikan rincian tagihan pendidikan yang masih terbuka:',
    '{rincian}',
    'Total Tagihan: *{total}*',
    'Jatuh Tempo: {tanggal}',
    '',
    'Pembayaran dapat dilakukan melalui loket kasir pesantren atau Portal Wali Santri MyWHI.',
    'Wassalamu\'alaikum Wr. Wb.',
  ].join('\n'),

  SLIP_TABUNGAN: [
    'Assalamu\'alaikum Wr. Wb.',
    'Info Tabungan Santri *{nama}* ({kelas}):',
    '- Kode Mutasi: {no_transaksi}',
    '- Tanggal: {tanggal}',
    '- Jenis & Nominal: {rincian}',
    '- Saldo Terkini: *{total}*',
    '',
    'Wassalamu\'alaikum Wr. Wb.',
  ].join('\n'),

  KONFIRMASI_IZIN: [
    'Assalamu\'alaikum Wr. Wb.',
    'Informasi Perizinan Santri *{nama}* ({kelas}):',
    '- Status: {rincian}',
    '- Jadwal: {tanggal}',
    '',
    'Mohon memastikan santri kembali tepat waktu sesuai ketentuan pesantren.',
    'Wassalamu\'alaikum Wr. Wb.',
  ].join('\n'),

  NOTIFIKASI_DENDA: [
    'Assalamu\'alaikum Wr. Wb.',
    'Pemberitahuan Keamanan Santri *{nama}* ({kelas}):',
    '- No. Kwitansi Denda: {no_transaksi}',
    '- Keterangan: {rincian}',
    '- Nominal Denda: *{total}*',
    '- Tanggal: {tanggal}',
    '',
    'Wassalamu\'alaikum Wr. Wb.',
  ].join('\n'),
};

export interface WaTemplateVariables {
  nama?: string;
  kelas?: string;
  no_transaksi?: string;
  total?: string | number;
  rincian?: string;
  sisa_tanggungan?: string | number;
  tanggal?: string;
  [key: string]: string | number | undefined;
}

export function cleanWaText(raw: string): string {
  // Remove replacement char \uFFFD and raw [B]...[/B] markers
  return (raw ?? '')
    .replace(/\uFFFD/g, '')
    .replace(/\[\/?B\]/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function renderWaTemplate(
  templateKey: WaTemplateKey,
  vars: WaTemplateVariables,
  customTemplates?: Record<string, string>
): string {
  const rawTemplate =
    customTemplates?.[templateKey] ?? DEFAULT_WA_TEMPLATES[templateKey];

  let out = rawTemplate;
  const resolved: Record<string, string> = {
    nama: vars.nama ? toUpperName(vars.nama) : '-',
    kelas: vars.kelas ?? '-',
    no_transaksi: vars.no_transaksi ?? '-',
    total:
      typeof vars.total === 'number'
        ? formatRupiah(vars.total)
        : (vars.total ?? 'Rp 0'),
    rincian: vars.rincian ?? '-',
    sisa_tanggungan:
      typeof vars.sisa_tanggungan === 'number'
        ? formatRupiah(vars.sisa_tanggungan)
        : (vars.sisa_tanggungan ?? 'Rp 0'),
    tanggal: vars.tanggal ?? '-',
  };

  for (const [k, v] of Object.entries(vars)) {
    if (k in resolved || v === undefined) continue;
    resolved[k] = String(v);
  }

  for (const [key, val] of Object.entries(resolved)) {
    out = out.split(`{${key}}`).join(val);
  }

  return cleanWaText(out);
}

export function isValidWaNumber(noWa: string): boolean {
  const normalized = normalizeWA(noWa);
  return /^\d{10,15}$/.test(normalized);
}

export function buildWhatsAppUrl(noWa: string, message: string): string {
  const normalized = normalizeWA(noWa);
  if (!/^\d{10,15}$/.test(normalized)) {
    throw new Error('Nomor WhatsApp tidak valid (minimal 10 digit angka).');
  }
  const cleanMessage = cleanWaText(message);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(cleanMessage)}`;
}
