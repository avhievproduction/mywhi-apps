import React, { useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  QrCode,
  Send,
  Upload,
} from 'lucide-react';
import {
  KartuEIDPreview,
  KwitansiA5Preview,
  RaporPreview,
  StrukThermalPreview,
} from '@/components/print';
import {
  Button,
  Card,
  HeroCard,
  ImportExcelModal,
  QrScannerModal,
  SantriQuickFind,
  SectionHeader,
  StatusBadge,
  Tabs,
  WaComposeModal,
} from '@/components/shared';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type { Kelas, LembagaSettings, Santri } from '@/types';
import {
  buildPembayaranReceipt,
  buildTestPrintReceipt,
  isWebBluetoothSupported,
} from '@/utils/bluetooth.printer';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import {
  generateDaftarAbsensiPDF,
  generateFormulirBiodataPDF,
  generateLaporanTablePDF,
  generateSuratTagihanPDF,
} from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

const SANTRI_DEMO_TEMPLATE: ExcelTemplateConfig = {
  fileName: 'Template_Impor_Santri_MyWHI.xlsx',
  sheetName: 'Santri',
  columns: [
    { key: 'nis', header: 'NIS', kind: 'digits', required: true, exactDigits: 8, example: '26270099', description: 'Tepat 8 digit angka unik' },
    { key: 'nama', header: 'Nama Lengkap', kind: 'upper_name', required: true, example: 'Ahmad Fauzan', description: 'Otomatis menjadi HURUF KAPITAL' },
    { key: 'gender', header: 'Gender', kind: 'enum', required: true, enumValues: ['L', 'P'], example: 'L', description: 'L atau P' },
    { key: 'tanggal_lahir', header: 'Tanggal Lahir', kind: 'date_id', required: true, example: '15/05/2010', description: 'Format dd/mm/yyyy' },
    { key: 'nik', header: 'NIK', kind: 'digits', required: true, exactDigits: 16, example: '3508121505100001', description: 'Tepat 16 digit angka' },
    { key: 'no_wa_wali', header: 'No WA Wali', kind: 'wa', required: true, example: '081234567890', description: 'Minimal 10 digit, dinormalisasi ke 628...' },
  ],
  sampleRows: [
    {
      nis: '26270099',
      nama: 'ahmad fauzan al-ghozali',
      gender: 'L',
      tanggal_lahir: '15/05/2010',
      nik: '3508121505100001',
      no_wa_wali: '081234567890',
    },
    {
      nis: '1234',
      nama: 'contoh baris error',
      gender: 'X',
      tanggal_lahir: '99/99/2010',
      nik: '123',
      no_wa_wali: '0812',
    },
  ],
};

const SANTRI_DEMO_SCHEMA: ExcelImportSchema = {
  columns: SANTRI_DEMO_TEMPLATE.columns,
  uniqueKeys: ['nis'],
};

export const HardwareLabPage: React.FC = () => {
  const showToast = useToastStore((s) => s.showToast);
  const { status: btStatus, deviceName, connect, disconnect, printReceipt } =
    usePrinterStore();

  const [activeTab, setActiveTab] = useState<string>('excel');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [selectedSantri, setSelectedSantri] = useState<Santri | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importedSample, setImportedSample] = useState<Record<string, unknown>[]>([]);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [lastScannedNis, setLastScannedNis] = useState<string>('');
  const [waModalOpen, setWaModalOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      await repo.init();
      const [lem, snt, kls] = await Promise.all([
        settingsService.getLembagaSettings(),
        repo.list('santri', { orderBy: { field: 'nis', direction: 'asc' } }),
        repo.list('kelas'),
      ]);
      setLembaga(lem);
      setSantriList(snt);
      setKelasList(kls);
      setSelectedSantri(snt[0] ?? null);
    })();
  }, []);

  const kelasMap = new Map(kelasList.map((k) => [k.id, k.nama_kelas]));
  const sampleSantri = selectedSantri ?? santriList[0];

  const sampleReceipt = lembaga && sampleSantri
    ? buildPembayaranReceipt({
        lembaga: {
          namaPesantren: lembaga.nama_pesantren,
          alamat: lembaga.alamat,
        },
        noTransaksi: 'TRX-202612-0001',
        waktuISO: '2026-12-01T20:34:00+07:00',
        metode: 'TUNAI',
        kasir: 'UST. LUTFI HAKIM',
        santriNama: sampleSantri.nama,
        santriNis: sampleSantri.nis,
        kelasNama: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '1 TSANAWIYAH',
        items: [
          { namaBiaya: 'SPP Desember 2026', noTagihan: 'INV-202612-0001', nominal: 350000 },
          { namaBiaya: 'Kitab Diniyah', noTagihan: 'INV-202612-0008', nominal: 180000 },
        ],
        totalDiterima: 530000,
        sisaTanggungan: 250000,
      })
    : buildTestPrintReceipt();

  const testPrintBuilder = buildTestPrintReceipt(lembaga?.nama_pesantren);

  const sampleWaText = sampleSantri
    ? renderWaTemplate('BUKTI_PEMBAYARAN', {
        nama: sampleSantri.nama,
        kelas: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '1 TSANAWIYAH',
        no_transaksi: 'TRX-202612-0001',
        tanggal: '1 Desember 2026, 20:34 WIB',
        rincian: 'SPP Desember 2026 (Rp 350.000)',
        total: 350000,
        sisa_tanggungan: 0,
      })
    : '';

  return (
    <div className="space-y-6 pb-10">
      <HeroCard
        badge="Tahap 2 — Utilitas Perangkat & Dokumen"
        title="Hardware & Document Lab"
        subtitle="Uji langsung Excel (.xlsx), QR Scanner E-ID, PDF Kop Lembaga & Kwitansi A5, Web Bluetooth Thermal 58mm, dan WhatsApp UTF-8."
      />

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'excel', label: 'Excel (.xlsx)', icon: <FileSpreadsheet className="h-4 w-4" /> },
          { id: 'qr', label: 'QR & QuickFind', icon: <QrCode className="h-4 w-4" /> },
          { id: 'pdf', label: 'PDF & Kartu E-ID', icon: <Download className="h-4 w-4" /> },
          { id: 'bluetooth', label: 'Printer Thermal 58mm', icon: <Printer className="h-4 w-4" /> },
          { id: 'whatsapp', label: 'WhatsApp Helper', icon: <MessageCircle className="h-4 w-4" /> },
        ]}
      />

      {/* 1. EXCEL */}
      {activeTab === 'excel' && (
        <Card className="space-y-4">
          <SectionHeader
            title="Uji Template, Impor Validasi & Ekspor Excel (SheetJS)"
            description="Mengubah nama ke HURUF KAPITAL, menormalisasi WA ke 628..., mengonversi tanggal dd/mm/yyyy, dan memulihkan nol depan angka."
          />
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => generateTemplate(SANTRI_DEMO_TEMPLATE)}
            >
              1. Unduh Template Contoh (berisi 1 valid & 1 error)
            </Button>
            <Button
              size="sm"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => setImportOpen(true)}
            >
              2. Uji ImportExcelModal
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => {
                exportToExcel({
                  fileName: 'Ekspor_Santri_MyWHI.xlsx',
                  sheetName: 'Santri',
                  columns: [
                    { key: 'nis', header: 'NIS', width: 12 },
                    { key: 'nama', header: 'Nama Santri', width: 28 },
                    { key: 'unit_gender', header: 'Unit', width: 10 },
                    { key: 'no_wa_wali', header: 'No WA Wali', width: 18 },
                  ],
                  rows: santriList.slice(0, 20),
                });
                showToast({ type: 'success', title: 'Ekspor Excel Selesai' });
              }}
            >
              3. Ekspor 20 Santri (.xlsx)
            </Button>
          </div>

          {importedSample.length > 0 && (
            <div className="rounded-base border border-primary/25 bg-canvas p-4 text-xs space-y-2">
              <p className="font-bold text-primary">
                Hasil Impor Terakhir ({importedSample.length} baris valid):
              </p>
              <pre className="overflow-x-auto text-[11px] text-ink">
                {JSON.stringify(importedSample, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      )}

      {/* 2. QR & QUICKFIND */}
      {activeTab === 'qr' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <SectionHeader
              title="SantriQuickFind (Cari & Scan QR E-ID)"
              description="Otomatis mengikuti hak akses role dan Unit Putra/Putri."
            />
            <SantriQuickFind
              selectedSantri={selectedSantri}
              onSelect={(s) => {
                setSelectedSantri(s);
                showToast({
                  type: 'success',
                  title: 'Santri Dipilih',
                  description: `${s.nama} (${s.nis})`,
                });
              }}
              onClear={() => setSelectedSantri(null)}
            />
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<QrCode className="h-4 w-4" />}
                onClick={() => setQrModalOpen(true)}
              >
                Buka QrScannerModal Langsung
              </Button>
              {lastScannedNis && (
                <StatusBadge
                  status="VALID"
                  label={`Terakhir dipindai: ${lastScannedNis}`}
                />
              )}
            </div>
          </Card>

          {lembaga && sampleSantri && (
            <Card className="space-y-3">
              <SectionHeader
                title="Pratinjau Kartu E-ID (Isi QR = NIS 8 Digit)"
                description="Scan QR di kartu ini memakai ponsel atau kamera lain untuk uji."
              />
              <KartuEIDPreview
                lembaga={lembaga}
                santri={sampleSantri}
                kelasNama={kelasMap.get(sampleSantri.kelas_id ?? '') ?? '-'}
                asramaNama={sampleSantri.asrama_id ?? 'Asrama WHI'}
              />
            </Card>
          )}
        </div>
      )}

      {/* 3. PDF & PRATINJAU */}
      {activeTab === 'pdf' && lembaga && sampleSantri && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <SectionHeader
              title="Uji Generator Dokumen PDF (Kop Otomatis Lembaga)"
              description="Seluruh nama dicetak HURUF KAPITAL dengan waktu WIB."
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() =>
                  void generateLaporanTablePDF({
                    lembaga,
                    title: 'Daftar Santri Aktif Contoh',
                    subtitle: 'Diambil dari basis data lokal MyWHI',
                    headers: ['NIS', 'Nama Santri', 'Unit', 'Kelas', 'No WA Wali'],
                    rows: santriList
                      .slice(0, 15)
                      .map((s) => [
                        s.nis,
                        s.nama,
                        s.unit_gender,
                        kelasMap.get(s.kelas_id ?? '') ?? '-',
                        s.no_wa_wali,
                      ]),
                    fileName: 'Laporan_Santri_Contoh.pdf',
                  })
                }
              >
                Unduh Laporan A4
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void generateFormulirBiodataPDF(
                    lembaga,
                    sampleSantri,
                    kelasMap.get(sampleSantri.kelas_id ?? '') ?? '-',
                    sampleSantri.asrama_id ?? '-'
                  )
                }
              >
                Formulir Biodata
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void generateSuratTagihanPDF({
                    lembaga,
                    santriNama: sampleSantri.nama,
                    santriNis: sampleSantri.nis,
                    kelasNama: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '-',
                    tagihanList: [
                      {
                        noTagihan: 'INV-202612-0002',
                        namaBiaya: 'SPP Desember 2026',
                        jatuhTempo: '2026-12-10',
                        sisa: 350000,
                      },
                    ],
                  })
                }
              >
                Surat Tagihan
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void generateDaftarAbsensiPDF({
                    lembaga,
                    judul: 'Daftar Hadir Muhafadzoh',
                    kelasNama: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '1 TSANAWIYAH',
                    santriList: santriList.slice(0, 10).map((s) => ({
                      nis: s.nis,
                      nama: s.nama,
                    })),
                  })
                }
              >
                Daftar Absensi / TTD
              </Button>
            </div>
          </Card>

          <Card className="space-y-3">
            <SectionHeader title="Pratinjau Kwitansi A5" />
            <KwitansiA5Preview
              data={{
                lembaga,
                noTransaksi: 'TRX-202612-0001',
                waktuISO: '2026-12-01T20:34:00+07:00',
                metode: 'TUNAI',
                kasir: 'UST. LUTFI HAKIM',
                santriNama: sampleSantri.nama,
                santriNis: sampleSantri.nis,
                kelasNama: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '-',
                items: [
                  {
                    noTagihan: 'INV-202612-0001',
                    namaBiaya: 'SPP Bulanan Pesantren — Desember 2026',
                    nominal: 350000,
                  },
                ],
                totalDiterima: 350000,
                sisaTanggunganTerbuka: 150000,
              }}
            />
          </Card>

          <Card className="space-y-3">
            <SectionHeader title="Kerangka Pratinjau Rapor Santri" />
            <RaporPreview
              data={{
                lembaga,
                santriNama: sampleSantri.nama,
                santriNis: sampleSantri.nis,
                kelasNama: kelasMap.get(sampleSantri.kelas_id ?? '') ?? '-',
                tahunAjaran: '2026/2027',
                semester: 'GANJIL',
                items: [
                  { kitab: 'Matan Al-Jurumiyyah', mapel: 'Nahwu Dasar', nilai: 90, predikat: 'Mumtaz' },
                  { kitab: "Mabadi' Fiqih Juz 2", mapel: 'Fiqih Ibadah', nilai: 86, predikat: 'Jayyid Jiddan' },
                ],
                rataRata: 88,
                peringkat: 2,
                catatanWaliKelas: 'Pertahankan kedisiplinan muthalaah.',
              }}
            />
          </Card>
        </div>
      )}

      {/* 4. BLUETOOTH 58MM */}
      {activeTab === 'bluetooth' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
          <Card className="space-y-4">
            <SectionHeader
              title="Koneksi Printer Thermal 58mm (BLE 1x Pairing)"
              description="Menggunakan perintah ESC/POS native (\x1B\x45\x01) tanpa tag mentah [B]."
            />
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                status={btStatus === 'terhubung' ? 'TERHUBUNG' : 'BELUM_TERHUBUNG'}
                label={
                  btStatus === 'terhubung'
                    ? `Terhubung: ${deviceName}`
                    : 'Printer Belum Terhubung'
                }
              />
              {!isWebBluetoothSupported() && (
                <StatusBadge status="TERLAMBAT" label="Browser Non-BLE (Pakai Fallback)" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={!isWebBluetoothSupported()}
                onClick={() => void connect()}
              >
                Pairing Printer BLE
              </Button>
              {btStatus === 'terhubung' && (
                <>
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() => void printReceipt(testPrintBuilder)}
                  >
                    Tes Cetak Sekarang
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void disconnect()}>
                    Putuskan
                  </Button>
                </>
              )}
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Catatan: Web Bluetooth hanya mendukung printer thermal bertipe{' '}
              <strong>BLE</strong> di Chrome/Edge desktop & Android. Untuk
              printer Bluetooth Classic atau iOS Safari, gunakan tombol{' '}
              <strong>PDF 58mm</strong>, <strong>Cetak Browser</strong>, atau{' '}
              <strong>RawBT</strong>.
            </p>
          </Card>

          <Card className="space-y-3">
            <SectionHeader
              title="Pratinjau Struk 58mm (32 Kolom)"
              description="Identik dengan hasil byte ESC/POS, nominal rata kanan."
            />
            <StrukThermalPreview builder={sampleReceipt} />
          </Card>
        </div>
      )}

      {/* 5. WHATSAPP */}
      {activeTab === 'whatsapp' && (
        <Card className="space-y-4">
          <SectionHeader
            title="Uji Pesan WhatsApp Bersih (UTF-8)"
            description="Nama otomatis HURUF KAPITAL, nomor dinormalisasi ke 628..., bebas karakter rusak atau tag [B]."
          />
          <pre className="whitespace-pre-wrap rounded-base border border-line bg-canvas p-4 text-xs text-ink font-sans">
            {sampleWaText}
          </pre>
          <Button
            size="sm"
            leftIcon={<Send className="h-4 w-4" />}
            onClick={() => setWaModalOpen(true)}
          >
            Buka WaComposeModal
          </Button>
        </Card>
      )}

      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Uji Impor Excel Santri"
        templateConfig={SANTRI_DEMO_TEMPLATE}
        importSchema={SANTRI_DEMO_SCHEMA}
        onConfirmImport={(rows) => {
          setImportedSample(rows);
          showToast({
            type: 'success',
            title: 'Simulasi Impor Berhasil',
            description: `${rows.length} baris valid diterima.`,
          });
        }}
      />

      <QrScannerModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        onScan={(nis) => {
          setLastScannedNis(nis);
          const found = santriList.find((s) => s.nis === nis);
          if (found) setSelectedSantri(found);
          showToast({
            type: 'success',
            title: 'QR NIS Terbaca',
            description: `NIS: ${nis}`,
          });
        }}
      />

      <WaComposeModal
        open={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        initialWa={sampleSantri?.no_wa_wali ?? '081234567890'}
        initialMessage={sampleWaText}
      />
    </div>
  );
};
