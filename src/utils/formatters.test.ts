import { describe, expect, it } from 'vitest';
import {
  buildDocumentNumber,
  formatRupiah,
  formatTanggalID,
  formatTanggalInput,
  formatWaktuWIB,
  getHariLabel,
  hitungUmur,
  normalizeWA,
  parseTanggalInput,
  terbilang,
  toUpperName,
} from './formatters';

describe('formatters.ts', () => {
  it('memformat Rupiah tanpa desimal dengan pemisah titik', () => {
    expect(formatRupiah(50000)).toBe('Rp 50.000');
    expect(formatRupiah(1250000)).toBe('Rp 1.250.000');
    expect(formatRupiah(0)).toBe('Rp 0');
  });

  it('menghasilkan terbilang Bahasa Indonesia dengan benar', () => {
    expect(terbilang(0)).toBe('Nol rupiah');
    expect(terbilang(125000)).toBe('Seratus dua puluh lima ribu rupiah');
    expect(terbilang(1000000)).toBe('Satu juta rupiah');
    expect(terbilang(350000)).toBe('Tiga ratus lima puluh ribu rupiah');
  });

  it('memformat tanggal Indonesia, input dd/mm/yyyy, dan parser-nya', () => {
    expect(formatTanggalID('2026-11-30')).toBe('30 November 2026');
    expect(formatTanggalInput('2026-12-01')).toBe('01/12/2026');
    expect(parseTanggalInput('01/12/2026')).toBe('2026-12-01');
    expect(parseTanggalInput('31/02/2026')).toBeNull();
  });

  it('memformat waktu WIB sesuai zona Asia/Jakarta', () => {
    expect(formatWaktuWIB('2026-12-01T20:34:00+07:00')).toBe('20:34 WIB');
    expect(formatWaktuWIB('2026-12-01T13:34:00Z')).toBe('20:34 WIB');
  });

  it('menormalisasi nomor WA ke awalan 628...', () => {
    expect(normalizeWA('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeWA('+62 813 5810 0000')).toBe('6281358100000');
    expect(normalizeWA('628123456789')).toBe('628123456789');
  });

  it('mengubah nama menjadi HURUF KAPITAL penuh', () => {
    expect(toUpperName('  ahmad   zaki mubarok ')).toBe('AHMAD ZAKI MUBAROK');
  });

  it('menyusun nomor dokumen berurutan sesuai format', () => {
    const ref = new Date('2026-12-01T10:00:00+07:00');
    expect(buildDocumentNumber('TRX', 1, ref)).toBe('TRX-202612-0001');
    expect(buildDocumentNumber('INV', 12, ref)).toBe('INV-202612-0012');
    expect(buildDocumentNumber('DND', 3, ref)).toBe('DND-202612-0003');
    expect(buildDocumentNumber('TX', 105, ref)).toBe('TX-0000105');
  });

  it('menghitung umur dan label hari Ahad-Sabtu', () => {
    expect(hitungUmur('2010-05-10', new Date('2026-12-01T10:00:00+07:00'))).toBe(16);
    expect(getHariLabel('AHAD')).toBe('Ahad');
    expect(getHariLabel('JUMAT')).toBe("Jum'at");
  });
});
