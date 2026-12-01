import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  buildPembayaranReceipt,
  CHARS_PER_LINE_58MM,
  formatPair32,
  sanitizeAscii,
} from './bluetooth.printer';
import { parseImport, type ExcelImportSchema } from './excel.handler';
import { extractNisFromQr, generateQRSVG } from './qr.handler';
import {
  buildWhatsAppUrl,
  isValidWaNumber,
  renderWaTemplate,
} from './whatsapp.helper';

describe('Utilitas Perangkat & Dokumen (Tahap 2)', () => {
  it('ReceiptBuilder menyusun 32 kolom rata kanan dan tanpa tag [B]', () => {
    const line = formatPair32('SPP Desember', 'Rp 350.000');
    expect(line).toHaveLength(CHARS_PER_LINE_58MM);
    expect(line.endsWith('Rp 350.000')).toBe(true);

    const builder = buildPembayaranReceipt({
      lembaga: { namaPesantren: 'PP. Wahyu Hidayatul Islam' },
      noTransaksi: 'TRX-202612-0001',
      waktuISO: '2026-12-01T20:34:00+07:00',
      metode: 'TUNAI',
      kasir: 'ust. lutfi',
      santriNama: 'ahmad zaki mubarok',
      santriNis: '26270001',
      kelasNama: '1 TSANAWIYAH',
      items: [{ namaBiaya: 'SPP Desember 2026', nominal: 350000 }],
      totalDiterima: 350000,
      sisaTanggungan: 0,
    });

    const plain = builder.toPlainText();
    expect(plain).not.toContain('[B]');
    expect(plain).not.toContain('[/B]');
    expect(plain).toContain('AHMAD ZAKI MUBAROK');

    const bytes = builder.toEscPosBytes();
    // Mengandung perintah ESC E 1 (0x1B 0x45 0x01) untuk bold native
    const hasBoldCmd = bytes.some(
      (b, idx) => b === 0x1b && bytes[idx + 1] === 0x45 && bytes[idx + 2] === 1
    );
    expect(hasBoldCmd).toBe(true);

    expect(sanitizeAscii('“Santri — WHI”')).toBe('"Santri - WHI"');
  });

  it('whatsapp.helper menghasilkan URL wa.me UTF-8 bersih tanpa [B] atau karakter rusak', () => {
    const msg = renderWaTemplate('BUKTI_PEMBAYARAN', {
      nama: 'ahmad zaki \uFFFD [B]mubarok[/B]',
      kelas: '1 TSANAWIYAH',
      no_transaksi: 'TRX-202612-0001',
      tanggal: '1 Desember 2026',
      rincian: 'SPP Desember 2026',
      total: 350000,
      sisa_tanggungan: 0,
    });
    expect(msg).toContain('AHMAD ZAKI');
    expect(msg).not.toContain('\uFFFD');
    expect(msg).not.toContain('[B]');

    const url = buildWhatsAppUrl('0812-3456-7890', msg);
    expect(url.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
    expect(isValidWaNumber('08123')).toBe(false);
    expect(() => buildWhatsAppUrl('08123', msg)).toThrow();
  });

  it('excel.handler parseImport memvalidasi, padStart nol depan, dan mendeteksi duplikat', async () => {
    const schema: ExcelImportSchema = {
      columns: [
        { key: 'nis', header: 'NIS', kind: 'digits', required: true, exactDigits: 8 },
        { key: 'nama', header: 'Nama', kind: 'upper_name', required: true },
        { key: 'tgl', header: 'Tgl Lahir', kind: 'date_id', required: true },
        { key: 'wa', header: 'WA', kind: 'wa', required: true },
      ],
      uniqueKeys: ['nis'],
    };

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['NIS', 'Nama', 'Tgl Lahir', 'WA'],
      [6270001, 'ahmad zaki', '01/12/2010', '081234567890'], // numeric 7 digit -> recovered to 06270001
      [6270001, 'duplikat nis', '02/12/2010', '081234567891'], // duplicate NIS
      ['123', 'baris salah', '99/99/2010', '0812'], // invalid digits, date, WA
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const res = await parseImport<{
      nis: string;
      nama: string;
      tgl: string;
      wa: string;
    }>(arr, schema);

    expect(res.validRows).toHaveLength(1);
    expect(res.validRows[0]).toEqual({
      nis: '06270001',
      nama: 'AHMAD ZAKI',
      tgl: '2010-12-01',
      wa: '6281234567890',
    });
    expect(res.stats.duplicateCount).toBe(1);
    expect(res.errorRows.length).toBeGreaterThanOrEqual(4);
  });

  it('qr.handler mengekstrak NIS 8 digit dan membuat SVG QR', async () => {
    expect(extractNisFromQr('26270001')).toBe('26270001');
    expect(extractNisFromQr('abc')).toBeNull();
    const svg = await generateQRSVG('26270001');
    expect(svg).toContain('<svg');
  });
});
