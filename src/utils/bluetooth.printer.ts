import {
  formatRupiah,
  formatTanggalID,
  formatWaktuWIB,
  toUpperName,
} from './formatters';

export const BT_PRINTER_STORAGE_KEY = 'mywhi_bt_printer_name';
export const BT_PRINTER_ID_KEY = 'mywhi_bt_printer_id';

// Daftar layanan BLE Thermal Printer 58mm umum
export const THERMAL_OPTIONAL_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

export const CHARS_PER_LINE_58MM = 32;
export const RECEIPT_SEPARATOR = '--------------------------------';

export interface ReceiptLineToken {
  text: string;
  align: 'left' | 'center' | 'right';
  bold?: boolean;
  doubleSize?: boolean;
}

/**
 * Mengubah karakter non-ASCII (kutip melengkung, em-dash, simbol khusus)
 * menjadi padanan ASCII agar tidak rusak di printer thermal ESC/POS.
 */
export function sanitizeAscii(input: string): string {
  return (input ?? '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '');
}

/** Membungkus teks panjang menjadi baris maksimal 32 karakter */
export function wrapText32(text: string, width = CHARS_PER_LINE_58MM): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Menyusun kolom kiri-kanan tepat 32 karakter sehingga nominal rata kanan */
export function formatPair32(
  left: string,
  right: string,
  width = CHARS_PER_LINE_58MM
): string {
  const l = sanitizeAscii(left).trim();
  const r = sanitizeAscii(right).trim();
  if (l.length + r.length + 1 <= width) {
    return l.padEnd(width - r.length, ' ') + r;
  }
  const maxLeft = Math.max(4, width - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r}`.padEnd(width, ' ').slice(0, width);
}

export class ReceiptBuilder {
  private tokens: ReceiptLineToken[] = [];

  addLine(
    text: string,
    options: { align?: 'left' | 'center' | 'right'; bold?: boolean; doubleSize?: boolean } = {}
  ): this {
    const wrapped = wrapText32(text, CHARS_PER_LINE_58MM);
    for (const line of wrapped) {
      this.tokens.push({
        text: line,
        align: options.align ?? 'left',
        bold: Boolean(options.bold),
        doubleSize: Boolean(options.doubleSize),
      });
    }
    return this;
  }

  addCenter(text: string, bold = false, doubleSize = false): this {
    return this.addLine(text, { align: 'center', bold, doubleSize });
  }

  addPair(left: string, right: string, bold = false): this {
    const l = sanitizeAscii(left).trim();
    const r = sanitizeAscii(right).trim();
    if (l.length + r.length + 1 <= CHARS_PER_LINE_58MM) {
      this.tokens.push({
        text: formatPair32(l, r),
        align: 'left',
        bold,
      });
    } else {
      this.addLine(l, { bold });
      this.tokens.push({
        text: r.padStart(CHARS_PER_LINE_58MM, ' '),
        align: 'left',
        bold,
      });
    }
    return this;
  }

  addSeparator(): this {
    this.tokens.push({
      text: RECEIPT_SEPARATOR,
      align: 'left',
    });
    return this;
  }

  addBlank(): this {
    this.tokens.push({ text: '', align: 'left' });
    return this;
  }

  getTokens(): ReceiptLineToken[] {
    return [...this.tokens];
  }

  toPlainText(): string {
    return this.tokens
      .map((t) => {
        if (t.align === 'center') {
          const pad = Math.max(
            0,
            Math.floor((CHARS_PER_LINE_58MM - t.text.length) / 2)
          );
          return `${' '.repeat(pad)}${t.text}`;
        }
        if (t.align === 'right') {
          return t.text.padStart(CHARS_PER_LINE_58MM, ' ');
        }
        return t.text;
      })
      .join('\n');
  }

  /** Menghasilkan byte perintah ESC/POS native tanpa tag teks mentah */
  toEscPosBytes(cutPaper = true): Uint8Array {
    const bytes: number[] = [];
    const pushStr = (s: string) => {
      for (let i = 0; i < s.length; i++) {
        bytes.push(s.charCodeAt(i) & 0x7f);
      }
    };

    // ESC @ (Initialize printer)
    bytes.push(0x1b, 0x40);

    for (const token of this.tokens) {
      // Alignment: ESC a n (0=left, 1=center, 2=right)
      const alignCode =
        token.align === 'center' ? 1 : token.align === 'right' ? 2 : 0;
      bytes.push(0x1b, 0x61, alignCode);

      // Bold: ESC E n
      bytes.push(0x1b, 0x45, token.bold ? 1 : 0);

      // Character size: GS ! n (0x00 normal, 0x11 double height+width)
      bytes.push(0x1d, 0x21, token.doubleSize ? 0x01 : 0x00);

      pushStr(sanitizeAscii(token.text));
      bytes.push(0x0a); // LF
    }

    // Reset formatting & feed
    bytes.push(0x1b, 0x45, 0x00);
    bytes.push(0x1d, 0x21, 0x00);
    bytes.push(0x1b, 0x61, 0x00);
    bytes.push(0x1b, 0x64, 0x03); // Feed 3 lines

    if (cutPaper) {
      // GS V A 0 (partial cut)
      bytes.push(0x1d, 0x56, 0x41, 0x00);
    }

    return new Uint8Array(bytes);
  }
}

export interface LembagaReceiptHeader {
  namaPesantren: string;
  alamat?: string;
}

export interface PembayaranReceiptPayload {
  lembaga: LembagaReceiptHeader;
  noTransaksi: string;
  waktuISO: string;
  metode: string;
  kasir: string;
  santriNama: string;
  santriNis: string;
  kelasNama: string;
  items: Array<{ namaBiaya: string; noTagihan?: string; nominal: number }>;
  totalDiterima: number;
  sisaTanggungan?: number;
}

export function buildPembayaranReceipt(
  data: PembayaranReceiptPayload
): ReceiptBuilder {
  const b = new ReceiptBuilder();
  b.addCenter(toUpperName(data.lembaga.namaPesantren), true);
  if (data.lembaga.alamat) {
    b.addCenter(data.lembaga.alamat);
  }
  b.addCenter('BUKTI PEMBAYARAN PENDIDIKAN', true);
  b.addSeparator();
  b.addPair('No. TRX', data.noTransaksi, true);
  b.addPair('Tanggal', formatTanggalID(data.waktuISO));
  b.addPair('Waktu', formatWaktuWIB(data.waktuISO));
  b.addPair('Metode', data.metode);
  b.addPair('Kasir', toUpperName(data.kasir));
  b.addSeparator();
  b.addLine(toUpperName(data.santriNama), { bold: true });
  b.addPair('NIS / Kelas', `${data.santriNis} / ${data.kelasNama}`);
  b.addSeparator();

  for (const item of data.items) {
    b.addPair(item.namaBiaya, formatRupiah(item.nominal));
    if (item.noTagihan) {
      b.addLine(`  ${item.noTagihan}`);
    }
  }

  b.addSeparator();
  b.addPair('TOTAL DITERIMA', formatRupiah(data.totalDiterima), true);
  if (typeof data.sisaTanggungan === 'number') {
    b.addPair('Sisa Tagihan', formatRupiah(data.sisaTanggungan));
  }
  b.addSeparator();
  b.addCenter('Terima kasih atas pembayaran Anda.');
  b.addCenter('Simpan struk sebagai bukti sah.');
  return b;
}

export interface DendaReceiptPayload {
  lembaga: LembagaReceiptHeader;
  noKwitansi: string;
  waktuISO: string;
  petugas: string;
  santriNama: string;
  santriNis: string;
  keterangan: string;
  nominalAwal: number;
  potongan: number;
  nominalAkhir: number;
}

export function buildDendaReceipt(data: DendaReceiptPayload): ReceiptBuilder {
  const b = new ReceiptBuilder();
  b.addCenter(toUpperName(data.lembaga.namaPesantren), true);
  b.addCenter('STRUK KAS DENDA KEAMANAN', true);
  b.addSeparator();
  b.addPair('No. Kwitansi', data.noKwitansi, true);
  b.addPair('Tanggal', formatTanggalID(data.waktuISO));
  b.addPair('Waktu', formatWaktuWIB(data.waktuISO));
  b.addPair('Petugas', toUpperName(data.petugas));
  b.addSeparator();
  b.addLine(toUpperName(data.santriNama), { bold: true });
  b.addPair('NIS', data.santriNis);
  b.addLine(`Ket: ${data.keterangan}`);
  b.addSeparator();
  b.addPair('Denda Awal', formatRupiah(data.nominalAwal));
  if (data.potongan > 0) {
    b.addPair('Keringanan', `-${formatRupiah(data.potongan)}`);
  }
  b.addPair('TOTAL DIBAYAR', formatRupiah(data.nominalAkhir), true);
  b.addSeparator();
  b.addCenter('Semoga menjadi pengingat disiplin.');
  return b;
}

export interface TabunganSlipPayload {
  lembaga: LembagaReceiptHeader;
  kodeTransaksi: string;
  waktuISO: string;
  jenis: 'SETOR' | 'TARIK';
  metode: string;
  petugas: string;
  santriNama: string;
  santriNis: string;
  nominalKotor: number;
  biayaAdmin: number;
  netJumlah: number;
  saldoSesudah: number;
}

export function buildTabunganSlipReceipt(
  data: TabunganSlipPayload
): ReceiptBuilder {
  const b = new ReceiptBuilder();
  b.addCenter(toUpperName(data.lembaga.namaPesantren), true);
  b.addCenter(`SLIP ${data.jenis} TABUNGAN`, true);
  b.addSeparator();
  b.addPair('Kode Mutasi', data.kodeTransaksi, true);
  b.addPair('Tanggal', formatTanggalID(data.waktuISO));
  b.addPair('Waktu', formatWaktuWIB(data.waktuISO));
  b.addPair('Metode', data.metode);
  b.addPair('Petugas', toUpperName(data.petugas));
  b.addSeparator();
  b.addLine(toUpperName(data.santriNama), { bold: true });
  b.addPair('NIS', data.santriNis);
  b.addSeparator();
  b.addPair(
    data.jenis === 'SETOR' ? 'Jumlah Setor' : 'Jumlah Tarik',
    formatRupiah(data.nominalKotor)
  );
  if (data.biayaAdmin > 0) {
    b.addPair('Biaya Admin', formatRupiah(data.biayaAdmin));
  }
  b.addPair('Net Transaksi', formatRupiah(data.netJumlah), true);
  b.addPair('SALDO AKHIR', formatRupiah(data.saldoSesudah), true);
  b.addSeparator();
  b.addCenter('Tabungan Amanah Santri WHI');
  return b;
}

export interface TabunganHistoryReceiptPayload {
  lembaga: LembagaReceiptHeader;
  santriNama: string;
  santriNis: string;
  saldoAkhir: number;
  mutasiList: Array<{
    kode: string;
    tanggal: string;
    jenis: 'SETOR' | 'TARIK';
    nominal: number;
  }>;
}

export function buildTabunganHistoryReceipt(
  data: TabunganHistoryReceiptPayload
): ReceiptBuilder {
  const b = new ReceiptBuilder();
  b.addCenter(toUpperName(data.lembaga.namaPesantren), true);
  b.addCenter('MUTASI BUKU TABUNGAN', true);
  b.addSeparator();
  b.addLine(toUpperName(data.santriNama), { bold: true });
  b.addPair('NIS', data.santriNis);
  b.addSeparator();
  for (const m of data.mutasiList) {
    const sign = m.jenis === 'SETOR' ? '+' : '-';
    b.addPair(
      `${m.jenis} ${m.tanggal}`,
      `${sign}${formatRupiah(m.nominal)}`
    );
  }
  b.addSeparator();
  b.addPair('SALDO TERKINI', formatRupiah(data.saldoAkhir), true);
  return b;
}

export function buildTestPrintReceipt(
  namaPesantren = 'PONDOK PESANTREN WAHYU HIDAYATUL ISLAM'
): ReceiptBuilder {
  const b = new ReceiptBuilder();
  b.addCenter(toUpperName(namaPesantren), true);
  b.addCenter('TES CETAK PRINTER THERMAL 58MM', true);
  b.addSeparator();
  b.addLine('Nama Santri Cetak Tebal:', { bold: false });
  b.addLine('AHMAD ZAKI MUBAROK', { bold: true });
  b.addPair('NIS', '26270001');
  b.addPair('Tanggal', formatTanggalID(new Date()));
  b.addPair('Waktu', formatWaktuWIB(new Date()));
  b.addSeparator();
  b.addPair('SPP Desember 2026', formatRupiah(350000));
  b.addPair('TOTAL', formatRupiah(350000), true);
  b.addSeparator();
  b.addCenter('12345678901234567890123456789012');
  b.addCenter('Printer BLE ESC/POS Siap!');
  return b;
}

// ======================================================
// Web Bluetooth Transport (1x Pairing)
// ======================================================

type BtDevice = BluetoothDevice;
type BtCharacteristic = BluetoothRemoteGATTCharacteristic;

interface ActiveBtSession {
  device: BtDevice;
  characteristic: BtCharacteristic;
}

let activeBtSession: ActiveBtSession | null = null;
let disconnectHandlerRef: (() => void) | null = null;

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.bluetooth !== 'undefined' &&
    typeof navigator.bluetooth.requestDevice === 'function'
  );
}

async function findWritableCharacteristic(
  device: BtDevice
): Promise<BtCharacteristic> {
  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung GATT.');
  }
  const server = device.gatt.connected
    ? device.gatt
    : await device.gatt.connect();

  const services = await server.getPrimaryServices();
  for (const service of services) {
    try {
      const chars = await service.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) {
          return ch;
        }
      }
    } catch {
      // Skip inaccessible service
    }
  }
  throw new Error(
    'Tidak ditemukan karakteristik tulis (writable) pada printer thermal.'
  );
}

export async function pairThermalPrinter(
  onDisconnected?: () => void
): Promise<{ deviceName: string; deviceId: string }> {
  const bt = typeof navigator !== 'undefined' ? navigator.bluetooth : undefined;
  if (!bt || typeof bt.requestDevice !== 'function') {
    throw new Error(
      'Web Bluetooth tidak didukung di browser ini. Gunakan Chrome/Edge desktop atau Android, atau pakai fallback PDF 58mm / RawBT.'
    );
  }

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: THERMAL_OPTIONAL_SERVICES,
  });

  const characteristic = await findWritableCharacteristic(device);
  activeBtSession = { device, characteristic };

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(BT_PRINTER_STORAGE_KEY, device.name || 'Printer-58mm');
    localStorage.setItem(BT_PRINTER_ID_KEY, device.id);
  }

  disconnectHandlerRef = onDisconnected ?? null;
  device.addEventListener('gattserverdisconnected', () => {
    activeBtSession = null;
    disconnectHandlerRef?.();
  });

  return {
    deviceName: device.name || 'Printer Thermal 58mm',
    deviceId: device.id,
  };
}

export async function tryAutoReconnectPrinter(
  onDisconnected?: () => void
): Promise<{ deviceName: string; deviceId: string } | null> {
  if (activeBtSession?.device.gatt?.connected) {
    return {
      deviceName: activeBtSession.device.name || 'Printer Thermal 58mm',
      deviceId: activeBtSession.device.id,
    };
  }
  const bt = typeof navigator !== 'undefined' ? navigator.bluetooth : undefined;
  if (!bt || typeof bt.getDevices !== 'function') {
    return null;
  }

  const savedId =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem(BT_PRINTER_ID_KEY)
      : null;
  const devices = await bt.getDevices();
  const target =
    (savedId && devices.find((d) => d.id === savedId)) || devices[0];
  if (!target) return null;

  const characteristic = await findWritableCharacteristic(target);
  activeBtSession = { device: target, characteristic };
  disconnectHandlerRef = onDisconnected ?? null;
  target.addEventListener('gattserverdisconnected', () => {
    activeBtSession = null;
    disconnectHandlerRef?.();
  });

  return {
    deviceName: target.name || 'Printer Thermal 58mm',
    deviceId: target.id,
  };
}

export async function disconnectThermalPrinter(): Promise<void> {
  if (activeBtSession?.device.gatt?.connected) {
    activeBtSession.device.gatt.disconnect();
  }
  activeBtSession = null;
}

export async function printEscPosReceipt(
  builder: ReceiptBuilder,
  onDisconnected?: () => void
): Promise<void> {
  // Reconnect once if disconnected
  if (!activeBtSession || !activeBtSession.device.gatt?.connected) {
    const reconnected = await tryAutoReconnectPrinter(onDisconnected);
    if (!reconnected || !activeBtSession) {
      throw new Error(
        'Printer thermal belum terhubung. Silakan klik tombol sambungkan printer.'
      );
    }
  }

  const payload = builder.toEscPosBytes(true);
  const chunkSize = 100;
  const ch = activeBtSession.characteristic;

  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const slice = payload.slice(offset, offset + chunkSize);
    if (ch.properties.writeWithoutResponse) {
      await ch.writeValueWithoutResponse(slice);
    } else {
      await ch.writeValueWithResponse(slice);
    }
    await new Promise((res) => setTimeout(res, 25));
  }
}

export function buildRawBtUrl(builder: ReceiptBuilder): string {
  const plain = builder.toPlainText();
  return `rawbt:base64,${btoa(unescape(encodeURIComponent(plain)))}`;
}
