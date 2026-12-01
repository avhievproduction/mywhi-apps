import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LembagaSettings, Santri } from '@/types';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  terbilang,
  toUpperName,
} from './formatters';
import { generateQRDataURL } from './qr.handler';
import type { ReceiptBuilder } from './bluetooth.printer';

const EMERALD_RGB: [number, number, number] = [27, 126, 60];
const DEEP_FOREST_RGB: [number, number, number] = [15, 70, 36];
const SOFT_BG_RGB: [number, number, number] = [244, 249, 244];

async function resolveImageDataUrl(src?: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function renderKopSurat(
  doc: jsPDF,
  lembaga: Pick<
    LembagaSettings,
    'nama_pesantren' | 'alamat' | 'telp_wa' | 'email' | 'logo_url'
  >,
  marginX = 14
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoData = await resolveImageDataUrl(lembaga.logo_url || '/logo-mywhi.png');

  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', marginX, 10, 16, 16);
    } catch {
      // Skip logo if unsupported format
    }
  }

  const textX = logoData ? marginX + 20 : marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text(toUpperName(lembaga.nama_pesantren), textX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(70, 90, 75);
  const alamatLines = doc.splitTextToSize(lembaga.alamat, pageWidth - textX - marginX);
  doc.text(alamatLines, textX, 20);

  const contactY = 20 + alamatLines.length * 3.8;
  doc.text(
    `Telp/WA: ${lembaga.telp_wa || '-'}  |  Email: ${lembaga.email || '-'}`,
    textX,
    contactY
  );

  const lineY = Math.max(29, contactY + 3.5);
  doc.setDrawColor(...EMERALD_RGB);
  doc.setLineWidth(0.7);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.2);
  doc.line(marginX, lineY + 1.2, pageWidth - marginX, lineY + 1.2);

  return lineY + 7;
}

export function addPdfFooter(doc: jsPDF, marginX = 14): void {
  const totalPages = doc.getNumberOfPages();
  const printedAt = formatTanggalWaktuWIB(new Date());
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 125, 115);
    doc.text(`Dicetak melalui MyWHI pada ${printedAt}`, marginX, pageHeight - 8);
    doc.text(
      `Halaman ${i} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }
}

// 1. Laporan Tabel Generik (A4 portrait/landscape)
export interface LaporanTablePDFConfig {
  lembaga: LembagaSettings;
  title: string;
  subtitle?: string;
  orientation?: 'portrait' | 'landscape';
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
}

export async function generateLaporanTablePDF(
  cfg: LaporanTablePDFConfig
): Promise<void> {
  const doc = new jsPDF({
    orientation: cfg.orientation ?? 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  let y = await renderKopSurat(doc, cfg.lembaga);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 38, 23);
  doc.text(cfg.title.toUpperCase(), 14, y);
  y += 5;

  if (cfg.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(77, 106, 85);
    doc.text(cfg.subtitle, 14, y);
    y += 5;
  }

  autoTable(doc, {
    startY: y + 1,
    head: [cfg.headers],
    body: cfg.rows,
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: EMERALD_RGB, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SOFT_BG_RGB },
    margin: { left: 14, right: 14 },
  });

  addPdfFooter(doc);
  doc.save(cfg.fileName.endsWith('.pdf') ? cfg.fileName : `${cfg.fileName}.pdf`);
}

// 2. Kwitansi A5
export interface KwitansiA5Payload {
  lembaga: LembagaSettings;
  noTransaksi: string;
  waktuISO: string;
  metode: string;
  kasir: string;
  santriNama: string;
  santriNis: string;
  kelasNama: string;
  items: Array<{
    noTagihan: string;
    namaBiaya: string;
    nominal: number;
  }>;
  totalDiterima: number;
  sisaTanggunganTerbuka: number;
  catatan?: string;
}

export async function generateKwitansiA5PDF(
  data: KwitansiA5Payload
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5', // 210 x 148 mm
  });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header strip hijau tua
  doc.setFillColor(...DEEP_FOREST_RGB);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(toUpperName(data.lembaga.nama_pesantren), 12, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(data.lembaga.alamat, 12, 15.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('KWITANSI PEMBAYARAN', pageWidth - 12, 10, { align: 'right' });
  doc.setFontSize(9);
  doc.text(data.noTransaksi, pageWidth - 12, 16, { align: 'right' });

  // Info santri & transaksi
  doc.setTextColor(15, 38, 23);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Nama Santri : ${toUpperName(data.santriNama)}`, 12, 31);
  doc.text(`NIS / Kelas  : ${data.santriNis} / ${data.kelasNama}`, 12, 36);
  doc.text(
    `Tanggal/Jam : ${formatTanggalWaktuWIB(data.waktuISO)}`,
    pageWidth - 12,
    31,
    { align: 'right' }
  );
  doc.text(`Metode      : ${data.metode}`, pageWidth - 12, 36, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 41,
    head: [['No', 'No. Tagihan', 'Uraian Pembayaran', 'Nominal']],
    body: data.items.map((it, idx) => [
      idx + 1,
      it.noTagihan,
      it.namaBiaya,
      formatRupiah(it.nominal),
    ]),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2 },
    headStyles: { fillColor: EMERALD_RGB, textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      3: { halign: 'right', cellWidth: 38, fontStyle: 'bold' },
    },
    margin: { left: 12, right: 12 },
  });

  const afterTableY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 85) + 4;

  // Box Total Diterima & Sisa Tanggungan
  doc.setFillColor(...SOFT_BG_RGB);
  doc.setDrawColor(...EMERALD_RGB);
  doc.roundedRect(12, afterTableY, 118, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text('TOTAL DITERIMA KASIR:', 16, afterTableY + 6.5);
  doc.setFontSize(12);
  doc.text(formatRupiah(data.totalDiterima), 126, afterTableY + 6.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(70, 90, 75);
  doc.text(`Terbilang: ${terbilang(data.totalDiterima)}`, 16, afterTableY + 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(180, 60, 20);
  doc.text(
    `Sisa Tanggungan Biaya Pendidikan Terbuka Saat Ini: ${formatRupiah(data.sisaTanggunganTerbuka)}`,
    16,
    afterTableY + 18.5
  );

  // Tanda tangan kasir
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(15, 38, 23);
  doc.text('Lumajang, ' + formatTanggalID(data.waktuISO), pageWidth - 42, afterTableY + 4, {
    align: 'center',
  });
  doc.text('Petugas Kasir,', pageWidth - 42, afterTableY + 9, {
    align: 'center',
  });
  doc.setFont('helvetica', 'bold');
  doc.text(toUpperName(data.kasir), pageWidth - 42, afterTableY + 23, {
    align: 'center',
  });

  doc.save(`Kwitansi_${data.noTransaksi}.pdf`);
}

// 3. Formulir Biodata Santri (6 Blok Lengkap + Tanda Tangan)
export async function generateFormulirBiodataPDF(
  lembaga: LembagaSettings,
  santri: Santri,
  kelasNama = '-',
  asramaNama = '-'
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = await renderKopSurat(doc, lembaga);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text('FORMULIR BIODATA INDUK SANTRI (6 BLOK)', 14, y);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Status Data: ${santri.is_valid ? 'VALID (100%)' : 'RESIDU'}  |  Status Santri: ${santri.status_santri}`,
    14,
    y + 5
  );
  y += 8;

  const rows: Array<[string, string]> = [
    ['1. IDENTITAS SANTRI', ''],
    ['NIS (8 Digit)', santri.nis],
    ['Nama Lengkap', toUpperName(santri.nama)],
    ['Tempat, Tanggal Lahir', `${santri.tempat_lahir || '-'}, ${formatTanggalID(santri.tanggal_lahir)}`],
    ['Jenis Kelamin / Unit', `${santri.gender === 'L' ? 'LAKI-LAKI' : 'PEREMPUAN'} (${santri.unit_gender})`],
    ['Anak Ke / Jml Saudara', `${santri.anak_ke ?? '-'} dari ${santri.jumlah_saudara ?? '-'} bersaudara`],
    ['NIK (16 Digit)', santri.nik || '-'],
    ['No. KK (16 Digit)', santri.no_kk || '-'],
    ['2. KEPESANTRENAN', ''],
    ['Tanggal Masuk', formatTanggalID(santri.tanggal_masuk)],
    ['Kelas Diniyah', kelasNama],
    ['Asrama Kesantrian', asramaNama],
    ['3. KELEMBAGAAN FORMAL', ''],
    ['Jenjang Pendidikan', santri.jenjang_formal],
    ['NISN / Kelas Formal', `${santri.nisn || '-'} / ${santri.kelas_formal || '-'}`],
    ['Asal Sekolah (NPSN)', `${santri.asal_sekolah || '-'} (${santri.npsn_asal || '-'})`],
    ['4. ALAMAT LENGKAP', ''],
    ['Jalan / Dusun, RT/RW', `${santri.alamat_jalan || '-'}, RT/RW ${santri.rt_rw || '-'}`],
    ['Desa / Kecamatan', `${santri.desa_kelurahan || '-'}, ${santri.kecamatan || '-'}`],
    ['Kabupaten / Provinsi', `${santri.kabupaten_kota || '-'}, ${santri.provinsi || '-'}`],
    ['5. DATA ORANG TUA / WALI', ''],
    ['Nama Ayah / Ibu', `${toUpperName(santri.nama_ayah) || '-'} / ${toUpperName(santri.nama_ibu) || '-'}`],
    ['Nama Wali / Pekerjaan', `${toUpperName(santri.nama_wali) || '-'} (${santri.pekerjaan_wali || '-'})`],
    ['Penghasilan / No. WA Aktif', `${santri.penghasilan_wali || '-'} / ${santri.no_wa_wali || '-'}`],
    ['6. DATA PENDUKUNG LAINNYA', ''],
    ['Catatan Khusus', santri.catatan_lainnya || '-'],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Kolom Biodata', 'Isian Data']],
    body: rows,
    styles: { font: 'helvetica', fontSize: 8.2, cellPadding: 2.1 },
    headStyles: { fillColor: EMERALD_RGB, textColor: 255 },
    columnStyles: { 0: { cellWidth: 58, fontStyle: 'bold' } },
    didParseCell: (hookData) => {
      const txt = String(hookData.cell.raw ?? '');
      if (/^[1-6]\.\s/.test(txt)) {
        hookData.cell.styles.fillColor = SOFT_BG_RGB;
        hookData.cell.styles.textColor = DEEP_FOREST_RGB;
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    margin: { left: 14, right: 14 },
  });

  const endY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 220) + 8;

  const signY = endY > 250 ? 250 : endY;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 38, 23);
  doc.text('Mengetahui,', 42, signY, { align: 'center' });
  doc.text('Wali Santri,', 42, signY + 4.5, { align: 'center' });
  doc.text('Lumajang, ' + formatTanggalID(new Date()), 160, signY, { align: 'center' });
  doc.text('Pengurus / Admin Data Master,', 160, signY + 4.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text(`( ${toUpperName(santri.nama_wali) || '....................'} )`, 42, signY + 21, { align: 'center' });
  doc.text('( ................................. )', 160, signY + 21, { align: 'center' });

  addPdfFooter(doc);
  doc.save(`Biodata_${santri.nis}_${toUpperName(santri.nama)}.pdf`);
}

// 4. Rapor Lengkap (Satuan & Massal)
export interface RaporPDFPayload {
  lembaga: LembagaSettings;
  santriNama: string;
  santriNis: string;
  kelasNama: string;
  waliKelasNama?: string;
  tahunAjaran: string;
  semester: string;
  items: Array<{
    kitab: string;
    mapel: string;
    nilai: number;
    predikat: string;
  }>;
  rataRata: number;
  peringkat?: number | null;
  sakit?: number;
  izin?: number;
  alfa?: number;
  catatanWaliKelas?: string;
}

async function renderRaporPage(
  doc: jsPDF,
  data: RaporPDFPayload
): Promise<void> {
  let y = await renderKopSurat(doc, data.lembaga);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text('LAPORAN HASIL BELAJAR SANTRI (RAPOR)', 105, y, { align: 'center' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 38, 23);
  doc.text(`Nama Santri : ${toUpperName(data.santriNama)}`, 14, y);
  doc.text(`Tahun Ajaran : ${data.tahunAjaran}`, 130, y);
  y += 5;
  doc.text(`NIS / Kelas  : ${data.santriNis} / ${data.kelasNama}`, 14, y);
  doc.text(`Semester     : ${data.semester}`, 130, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    head: [['No', 'Nama Kitab', 'Mata Pelajaran', 'Nilai', 'Predikat']],
    body: data.items.map((it, idx) => [
      idx + 1,
      it.kitab,
      it.mapel,
      it.nilai,
      it.predikat,
    ]),
    headStyles: { fillColor: EMERALD_RGB, textColor: 255 },
    styles: { fontSize: 9, cellPadding: 2.3 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      3: { halign: 'right', cellWidth: 20, fontStyle: 'bold' },
      4: { halign: 'center', cellWidth: 22, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const afterTableY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 150) + 6;

  // Ringkasan rata-rata, peringkat, dan ketidakhadiran
  autoTable(doc, {
    startY: afterTableY,
    head: [['Rata-Rata Nilai', 'Peringkat Kelas', 'Sakit', 'Izin', 'Alfa']],
    body: [
      [
        data.rataRata.toFixed(2),
        data.peringkat ? `Peringkat ${data.peringkat}` : '-',
        `${data.sakit ?? 0} hari`,
        `${data.izin ?? 0} hari`,
        `${data.alfa ?? 0} hari`,
      ],
    ],
    headStyles: { fillColor: SOFT_BG_RGB, textColor: DEEP_FOREST_RGB },
    styles: { fontSize: 8.5, halign: 'center', fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  let endY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? afterTableY + 20) + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Catatan Wali Kelas:', 14, endY);
  doc.setFont('helvetica', 'normal');
  const noteLines = doc.splitTextToSize(
    data.catatanWaliKelas || 'Terus tingkatkan semangat belajar dan akhlaqul karimah.',
    180
  );
  doc.text(noteLines, 14, endY + 4.5);
  endY += 8 + noteLines.length * 4;

  const signY = Math.min(252, endY + 4);
  doc.setFontSize(8.5);
  doc.text('Mengetahui,', 45, signY, { align: 'center' });
  doc.text('Pengasuh / Pimpinan Pondok,', 45, signY + 4.5, { align: 'center' });
  doc.text('Lumajang, ' + formatTanggalID(new Date()), 160, signY, {
    align: 'center',
  });
  doc.text('Wali Kelas,', 160, signY + 4.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text(
    toUpperName(data.lembaga.nama_pengasuh || 'PIMPINAN PESANTREN'),
    45,
    signY + 21,
    { align: 'center' }
  );
  doc.text(
    toUpperName(data.waliKelasNama || 'WALI KELAS'),
    160,
    signY + 21,
    { align: 'center' }
  );
}

export async function generateRaporPDF(data: RaporPDFPayload): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  await renderRaporPage(doc, data);
  addPdfFooter(doc);
  doc.save(`Rapor_${data.santriNis}_${toUpperName(data.santriNama)}.pdf`);
}

export async function generateRaporMassalPDF(
  items: RaporPDFPayload[],
  fileName = 'Rapor_Massal_Kelas.pdf'
): Promise<void> {
  if (items.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  for (let i = 0; i < items.length; i++) {
    if (i > 0) doc.addPage();
    await renderRaporPage(doc, items[i]!);
  }
  addPdfFooter(doc);
  doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

// 5. Cetak Buku Tabungan Standar (A4 / mendukung nomor baris lanjutan buku fisik)
export async function generateBukuTabunganPDF(params: {
  lembaga: LembagaSettings;
  santriNama: string;
  santriNis: string;
  kelasNama: string;
  saldoTerkini: number;
  startRowNumber?: number;
  mutasiList: Array<{
    kodeTransaksi: string;
    waktuISO: string;
    jenis: 'SETOR' | 'TARIK';
    nominalKotor: number;
    biayaAdmin: number;
    saldoSesudah: number;
    petugasNama: string;
    keterangan: string | null;
  }>;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = await renderKopSurat(doc, params.lembaga);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text('BUKU TABUNGAN SANTRI (CETAK STANDAR)', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 90, 75);
  doc.text(
    `Nama: ${toUpperName(params.santriNama)}  •  NIS: ${params.santriNis}  •  Kelas: ${params.kelasNama}`,
    14,
    y
  );
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...EMERALD_RGB);
  doc.text(
    `Saldo Terkini: ${formatRupiah(params.saldoTerkini)}  (${terbilang(params.saldoTerkini)})`,
    14,
    y
  );
  y += 5;

  const startNo = Math.max(1, params.startRowNumber ?? 1);
  autoTable(doc, {
    startY: y,
    head: [['No', 'Kode TX', 'Waktu (WIB)', 'Kredit (+)', 'Debit (-)', 'Admin', 'Saldo', 'Keterangan']],
    body: params.mutasiList.map((m, idx) => [
      startNo + idx,
      m.kodeTransaksi,
      formatTanggalWaktuWIB(m.waktuISO),
      m.jenis === 'SETOR' ? formatRupiah(m.nominalKotor) : '-',
      m.jenis === 'TARIK' ? formatRupiah(m.nominalKotor) : '-',
      m.biayaAdmin > 0 ? formatRupiah(m.biayaAdmin) : '-',
      formatRupiah(m.saldoSesudah),
      m.keterangan || '-',
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: EMERALD_RGB, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SOFT_BG_RGB },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  addPdfFooter(doc);
  doc.save(`Buku_Tabungan_${params.santriNis}.pdf`);
}

// 6. Kartu E-ID (85.6 x 54 mm)
export async function generateKartuEIDPDF(params: {
  lembaga: LembagaSettings;
  santri: Pick<Santri, 'nis' | 'nama' | 'unit_gender'>;
  kelasNama: string;
  asramaNama: string;
}): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [85.6, 54],
  });

  // Latar lembut & header hijau
  doc.setFillColor(...SOFT_BG_RGB);
  doc.rect(0, 0, 85.6, 54, 'F');
  doc.setFillColor(...EMERALD_RGB);
  doc.rect(0, 0, 85.6, 13, 'F');
  doc.setFillColor(132, 211, 37);
  doc.rect(0, 13, 85.6, 1.2, 'F');

  const logoData = await resolveImageDataUrl(
    params.lembaga.logo_url || '/logo-mywhi.png'
  );
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', 3, 2, 9, 9);
    } catch {
      // skip
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('KARTU IDENTITAS DIGITAL (E-ID)', 14, 5.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.text(toUpperName(params.lembaga.nama_pesantren), 14, 10);

  // Info santri
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const nameLines = doc.splitTextToSize(toUpperName(params.santri.nama), 49);
  doc.text(nameLines, 4, 20);

  const infoY = 20 + nameLines.length * 4 + 1;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(60, 80, 65);
  doc.text(`NIS       : ${params.santri.nis}`, 4, infoY);
  doc.text(`Kelas    : ${params.kelasNama}`, 4, infoY + 4.2);
  doc.text(`Asrama : ${params.asramaNama}`, 4, infoY + 8.4);
  doc.text(`Unit     : ${params.santri.unit_gender}`, 4, infoY + 12.6);

  // QR Code NIS besar
  const qrUrl = await generateQRDataURL(params.santri.nis, 220);
  doc.addImage(qrUrl, 'PNG', 56.5, 17, 25, 25);
  doc.setFontSize(5.5);
  doc.text(params.santri.nis, 69, 44.5, { align: 'center' });

  doc.save(`EID_${params.santri.nis}_${toUpperName(params.santri.nama)}.pdf`);
}

// 6b. Cetak Kartu E-ID Massal (A4, 8 kartu per halaman dengan garis potong)
export async function generateKartuEIDMassalPDF(params: {
  lembaga: LembagaSettings;
  items: Array<{
    santri: Pick<Santri, 'nis' | 'nama' | 'unit_gender'>;
    kelasNama: string;
    asramaNama: string;
  }>;
  fileName?: string;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoData = await resolveImageDataUrl(
    params.lembaga.logo_url || '/logo-mywhi.png'
  );

  const cardW = 85.6;
  const cardH = 54;
  const marginX = 15;
  const marginY = 18;
  const gapX = 8;
  const gapY = 12;

  for (let i = 0; i < params.items.length; i++) {
    const slot = i % 8;
    if (i > 0 && slot === 0) {
      doc.addPage();
    }
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const item = params.items[i]!;
    // Kartu background & header
    doc.setFillColor(...SOFT_BG_RGB);
    doc.rect(x, y, cardW, cardH, 'F');
    doc.setFillColor(...EMERALD_RGB);
    doc.rect(x, y, cardW, 12.5, 'F');
    doc.setFillColor(132, 211, 37);
    doc.rect(x, y + 12.5, cardW, 1.2, 'F');

    if (logoData) {
      try {
        doc.addImage(logoData, 'PNG', x + 3, y + 1.8, 8.5, 8.5);
      } catch {
        // skip
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('KARTU E-ID SANTRI', x + 13.5, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.text(toUpperName(params.lembaga.nama_pesantren).slice(0, 42), x + 13.5, y + 9.5);

    doc.setTextColor(...DEEP_FOREST_RGB);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const nameLines = doc.splitTextToSize(toUpperName(item.santri.nama), 48);
    doc.text(nameLines, x + 4, y + 19.5);

    const infoY = y + 19.5 + nameLines.length * 3.8 + 1;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(60, 80, 65);
    doc.text(`NIS     : ${item.santri.nis}`, x + 4, infoY);
    doc.text(`Kelas   : ${item.kelasNama}`, x + 4, infoY + 4);
    doc.text(`Asrama  : ${item.asramaNama}`, x + 4, infoY + 8);
    doc.text(`Unit    : ${item.santri.unit_gender}`, x + 4, infoY + 12);

    const qrUrl = await generateQRDataURL(item.santri.nis, 180);
    doc.addImage(qrUrl, 'PNG', x + 56.5, y + 16.5, 25, 25);
    doc.setFontSize(5.5);
    doc.text(item.santri.nis, x + 69, y + 44.5, { align: 'center' });

    // Garis potong putus-putus
    doc.setDrawColor(160, 175, 165);
    doc.setLineDashPattern([1.8, 1.8], 0);
    doc.rect(x, y, cardW, cardH, 'S');
    doc.setLineDashPattern([], 0);
  }

  addPdfFooter(doc);
  doc.save(params.fileName ?? 'Kartu_EID_Massal_MyWHI.pdf');
}

// 7. Surat Tagihan
export async function generateSuratTagihanPDF(params: {
  lembaga: LembagaSettings;
  santriNama: string;
  santriNis: string;
  kelasNama: string;
  tagihanList: Array<{
    noTagihan: string;
    namaBiaya: string;
    jatuhTempo: string;
    sisa: number;
  }>;
}): Promise<void> {
  const total = params.tagihanList.reduce((s, t) => s + t.sisa, 0);
  await generateLaporanTablePDF({
    lembaga: params.lembaga,
    title: `SURAT PEMBERITAHUAN TAGIHAN — ${toUpperName(params.santriNama)}`,
    subtitle: `NIS: ${params.santriNis} • Kelas: ${params.kelasNama} • Total Tagihan Terbuka: ${formatRupiah(total)}`,
    headers: ['No', 'No. Tagihan', 'Nama Biaya', 'Jatuh Tempo', 'Sisa Tagihan'],
    rows: params.tagihanList.map((t, idx) => [
      idx + 1,
      t.noTagihan,
      t.namaBiaya,
      formatTanggalID(t.jatuhTempo),
      formatRupiah(t.sisa),
    ]),
    fileName: `Surat_Tagihan_${params.santriNis}.pdf`,
  });
}

// 8. Daftar Absensi / Tanda Tangan
export async function generateDaftarAbsensiPDF(params: {
  lembaga: LembagaSettings;
  judul: string;
  kelasNama: string;
  santriList: Array<{ nis: string; nama: string }>;
}): Promise<void> {
  await generateLaporanTablePDF({
    lembaga: params.lembaga,
    title: params.judul.toUpperCase(),
    subtitle: `Kelas: ${params.kelasNama} • Jumlah Santri: ${params.santriList.length}`,
    headers: ['No', 'NIS', 'Nama Santri', 'Keterangan', 'Tanda Tangan'],
    rows: params.santriList.map((s, idx) => [
      idx + 1,
      s.nis,
      toUpperName(s.nama),
      '',
      `${idx + 1}. ..............`,
    ]),
    fileName: `Absensi_${params.kelasNama.replace(/\s+/g, '_')}.pdf`,
  });
}

// 9. Fallback Struk Thermal 58mm ke PDF
export function generateThermal58mmPDF(
  builder: ReceiptBuilder,
  fileName = 'Struk_58mm.pdf'
): void {
  const tokens = builder.getTokens();
  const estHeight = Math.max(80, tokens.length * 4.5 + 16);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [58, estHeight],
  });

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  let y = 7;

  for (const t of tokens) {
    doc.setFont('courier', t.bold ? 'bold' : 'normal');
    if (t.align === 'center') {
      doc.text(t.text, 29, y, { align: 'center' });
    } else if (t.align === 'right') {
      doc.text(t.text, 55, y, { align: 'right' });
    } else {
      doc.text(t.text, 3, y);
    }
    y += 4;
  }

  doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

// 10. Kartu Peserta Ujian (A4, 8 kartu/halaman dengan QR NIS)
export async function generateKartuPesertaUjianPDF(params: {
  lembaga: LembagaSettings;
  tahunAjaran: string;
  semester: string;
  kelasNama: string;
  peserta: Array<{ nis: string; nama: string; unit_gender: string }>;
  fileName?: string;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cardW = 85.6;
  const cardH = 54;
  const marginX = 15;
  const marginY = 18;
  const gapX = 8;
  const gapY = 12;

  for (let i = 0; i < params.peserta.length; i++) {
    const slot = i % 8;
    if (i > 0 && slot === 0) doc.addPage();
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const p = params.peserta[i]!;
    doc.setFillColor(...SOFT_BG_RGB);
    doc.rect(x, y, cardW, cardH, 'F');
    doc.setFillColor(...DEEP_FOREST_RGB);
    doc.rect(x, y, cardW, 12, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(
      `KARTU PESERTA UJIAN (${params.semester} ${params.tahunAjaran})`,
      x + 4,
      y + 5.2
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.text(toUpperName(params.lembaga.nama_pesantren).slice(0, 46), x + 4, y + 9.2);

    doc.setTextColor(15, 38, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const lines = doc.splitTextToSize(toUpperName(p.nama), 49);
    doc.text(lines, x + 4, y + 19);

    const infoY = y + 19 + lines.length * 3.8 + 1;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(`NIS     : ${p.nis}`, x + 4, infoY);
    doc.text(`Kelas   : ${params.kelasNama}`, x + 4, infoY + 4);
    doc.text(`Unit    : ${p.unit_gender}`, x + 4, infoY + 8);
    doc.setTextColor(...EMERALD_RGB);
    doc.setFont('helvetica', 'bold');
    doc.text('STATUS  : LAYAK UJIAN', x + 4, infoY + 12.5);

    const qr = await generateQRDataURL(p.nis, 180);
    doc.addImage(qr, 'PNG', x + 56.5, y + 16.5, 25, 25);

    doc.setDrawColor(150, 170, 155);
    doc.setLineDashPattern([1.8, 1.8], 0);
    doc.rect(x, y, cardW, cardH, 'S');
    doc.setLineDashPattern([], 0);
  }

  addPdfFooter(doc);
  doc.save(params.fileName ?? `Kartu_Ujian_${params.kelasNama.replace(/\s+/g, '_')}.pdf`);
}

// 11. Berita Acara Serah Terima & Tutup Kas Harian (A4)
export async function generateBeritaAcaraKasPDF(params: {
  lembaga: LembagaSettings;
  unitGender: string;
  tanggalISO: string;
  kasirNama: string;
  penerimaNama: string;
  totalSistemTunai: number;
  uangFisikDihitung: number;
  selisih: number;
  totalTransfer: number;
  totalQris: number;
  jumlahTransaksi: number;
  catatan?: string;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = await renderKopSurat(doc, params.lembaga);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...DEEP_FOREST_RGB);
  doc.text(
    `BERITA ACARA TUTUP KAS & SERAH TERIMA — UNIT ${params.unitGender}`,
    14,
    y
  );
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 90, 75);
  doc.text(
    `Tanggal Kas: ${formatTanggalID(params.tanggalISO)}  •  Petugas Kasir: ${toUpperName(params.kasirNama)}`,
    14,
    y
  );
  y += 6;

  autoTable(doc, {
    startY: y,
    head: [['Komponen Kas Harian', 'Keterangan / Jumlah', 'Nominal']],
    body: [
      ['Total Transaksi Valid', `${params.jumlahTransaksi} transaksi`, '-'],
      ['Penerimaan Tunai (Sistem)', 'Kas tunai tercatat di sistem', formatRupiah(params.totalSistemTunai)],
      ['Uang Tunai Fisik Dihitung', 'Hasil penghitungan laci kasir', formatRupiah(params.uangFisikDihitung)],
      [
        'Selisih Kas Tunai (Fisik - Sistem)',
        params.selisih === 0 ? 'COCOK / BALANCE' : params.selisih > 0 ? 'LEBIH' : 'KURANG',
        formatRupiah(params.selisih),
      ],
      ['Penerimaan Transfer Bank', 'Non-tunai rekening pesantren', formatRupiah(params.totalTransfer)],
      ['Penerimaan QRIS / Digital', 'Non-tunai QRIS pesantren', formatRupiah(params.totalQris)],
      [
        'TOTAL PENERIMAAN BERSIH',
        'Tunai Sistem + Transfer + QRIS',
        formatRupiah(params.totalSistemTunai + params.totalTransfer + params.totalQris),
      ],
    ],
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: EMERALD_RGB, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SOFT_BG_RGB },
    columnStyles: {
      2: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const afterY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 130) + 8;

  if (params.catatan) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 38, 23);
    doc.text(`Catatan Tutup Kas: ${params.catatan}`, 14, afterY);
  }

  const sigY = afterY + 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 38, 23);

  doc.text('Yang Menyerahkan (Kasir),', 42, sigY, { align: 'center' });
  doc.text('Yang Menerima (Bendahara),', pageWidth - 42, sigY, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.text(`( ${toUpperName(params.kasirNama)} )`, 42, sigY + 22, {
    align: 'center',
  });
  doc.text(`( ${toUpperName(params.penerimaNama || 'BENDAHARA YAYASAN')} )`, pageWidth - 42, sigY + 22, {
    align: 'center',
  });

  addPdfFooter(doc);
  doc.save(`Berita_Acara_Tutup_Kas_${params.unitGender}_${params.tanggalISO.slice(0, 10)}.pdf`);
}

// 12. Cetak via browser
export function printViaBrowser(): void {
  if (typeof window !== 'undefined') {
    window.print();
  }
}
