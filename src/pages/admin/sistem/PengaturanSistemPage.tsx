import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CreditCard,
  MessageSquare,
  Printer,
  Scale,
  Settings,
  ShieldAlert,
  Star,
} from 'lucide-react';
import {
  Button,
  Card,
  CopyButton,
  CurrencyInput,
  HeroCard,
  ImageUploader,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import { sistemService } from '@/services/sistem.service';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  RekeningQrisConfig,
  SemesterType,
  SystemSettings,
  TahunAjaran,
} from '@/types';
import { buildTestPrintReceipt } from '@/utils/bluetooth.printer';
import { generateThermal58mmPDF } from '@/utils/pdf.generator';
import {
  DEFAULT_WA_TEMPLATES,
  renderWaTemplate,
  type WaTemplateKey,
} from '@/utils/whatsapp.helper';

const WA_TEMPLATE_LABELS: Record<WaTemplateKey, string> = {
  BUKTI_PEMBAYARAN: 'Bukti Pembayaran Kasir',
  PESAN_TAGIHAN: 'Pesan Tagihan Pendidikan',
  SLIP_TABUNGAN: 'Slip Mutasi Tabungan',
  KONFIRMASI_IZIN: 'Konfirmasi Perizinan Santri',
  NOTIFIKASI_DENDA: 'Notifikasi Denda Keamanan',
};

export const PengaturanSistemPage: React.FC = () => {
  const { adminSession } = useAuthStore();
  const {
    status: printerStatus,
    deviceName,
    connect: connectPrinter,
    printReceipt,
  } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);

  const [openSection, setOpenSection] = useState<string>('ta');
  const [sys, setSys] = useState<SystemSettings | null>(null);
  const [taList, setTaList] = useState<TahunAjaran[]>([]);
  const [saving, setSaving] = useState(false);

  // Add Tahun Ajaran modal
  const [taOpen, setTaOpen] = useState(false);
  const [taNama, setTaNama] = useState('2027/2028');
  const [taSemester, setTaSemester] = useState<SemesterType>('GANJIL');
  const [taMulai, setTaMulai] = useState('2027-07-13');
  const [taSelesai, setTaSelesai] = useState('2028-06-20');

  // Danger Zone Confirm
  const [dangerModal, setDangerModal] = useState<'DEMO' | 'EMPTY' | null>(null);
  const [dangerConfirmText, setDangerConfirmText] = useState('');

  // Selected WA template for editing/preview
  const [activeWaKey, setActiveWaKey] =
    useState<WaTemplateKey>('BUKTI_PEMBAYARAN');

  const loadData = useCallback(async () => {
    const [s, ta] = await Promise.all([
      settingsService.getSystemSettings(),
      settingsService.listTahunAjaran(),
    ]);
    setSys(s);
    setTaList(ta);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggle = (key: string) =>
    setOpenSection((prev) => (prev === key ? '' : key));

  const saveSysPatch = async (
    patch: Partial<SystemSettings>,
    label: string
  ) => {
    setSaving(true);
    try {
      const updated = await settingsService.updateSystemSettings(patch);
      setSys(updated);
      await auditService.logActivity({
        kategori_actor: 'ADMIN_PENGURUS',
        role: adminSession?.role ?? 'SUPER_ADMIN',
        actor_id: adminSession?.user_id ?? 'system',
        actor_nama: adminSession?.nama_tampil ?? 'SUPER ADMIN',
        modul: 'SISTEM',
        aksi: 'UBAH_PENGATURAN_SISTEM',
        detail: `Memperbarui pengaturan: ${label}.`,
      });
      showToast({ type: 'success', title: `${label} berhasil disimpan` });
    } finally {
      setSaving(false);
    }
  };

  if (!sys) {
    return (
      <Card>
        <p className="text-sm text-muted">Memuat pengaturan sistem...</p>
      </Card>
    );
  }

  const firebaseConfigured = Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
      import.meta.env.VITE_FIREBASE_PROJECT_ID
  );

  const renderSectionHeader = (
    key: string,
    icon: React.ReactNode,
    title: string,
    subtitle: string
  ) => (
    <button
      type="button"
      onClick={() => toggle(key)}
      className="flex w-full items-center justify-between gap-3 text-left"
    >
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-base bg-hover text-primary flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-extrabold text-tertiary">{title}</h3>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
      </div>
      {openSection === key ? (
        <ChevronUp className="h-5 w-5 text-muted shrink-0" />
      ) : (
        <ChevronDown className="h-5 w-5 text-muted shrink-0" />
      )}
    </button>
  );

  const renderRekeningEditor = (
    title: string,
    fieldKey:
      | 'rekening_qris_pembayaran_putra'
      | 'rekening_qris_pembayaran_putri'
      | 'rekening_qris_tabungan_putra'
      | 'rekening_qris_tabungan_putri',
    cfg: RekeningQrisConfig
  ) => (
    <div className="rounded-base border border-line bg-canvas/50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-extrabold text-xs uppercase tracking-wider text-tertiary">
          {title}
        </h4>
        <CopyButton text={cfg.no_rekening} label="Salin Rek" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <Input
          label="Nama Bank"
          value={cfg.nama_bank}
          onChange={(e) =>
            setSys({ ...sys, [fieldKey]: { ...cfg, nama_bank: e.target.value } })
          }
        />
        <Input
          label="Nomor Rekening"
          value={cfg.no_rekening}
          onChange={(e) =>
            setSys({
              ...sys,
              [fieldKey]: { ...cfg, no_rekening: e.target.value },
            })
          }
        />
        <Input
          label="Atas Nama"
          value={cfg.atas_nama}
          onChange={(e) =>
            setSys({ ...sys, [fieldKey]: { ...cfg, atas_nama: e.target.value } })
          }
        />
      </div>
      <ImageUploader
        label={`Gambar QRIS Statis (${title})`}
        value={cfg.qris_url ?? ''}
        onChange={(url) =>
          setSys({ ...sys, [fieldKey]: { ...cfg, qris_url: url } })
        }
      />
    </div>
  );

  const waCurrentText =
    sys.wa_templates?.[activeWaKey] ?? DEFAULT_WA_TEMPLATES[activeWaKey];

  return (
    <div className="space-y-4 pb-10">
      <HeroCard
        badge="PENGATURAN SISTEM PUSAT (SUPER ADMIN)"
        title="Konfigurasi Lengkap Sistem MyWHI"
        subtitle="Tahun Ajaran, Printer Thermal 58mm, Rekening & QRIS 4 unit terpisah, Tarif Tabungan & Denda, Template WA, Jadwal Sholat, dan Integrasi Cloud."
      />

      {/* 1. TAHUN AJARAN & SKALA NILAI */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'ta',
          <CalendarClock className="h-5 w-5" />,
          '1. Tahun Ajaran, Semester Aktif & Skala Predikat Nilai',
          'Mengatur tahun ajaran berjalan (hanya satu yang aktif).'
        )}
        {openSection === 'ta' && (
          <div className="space-y-4 pt-3 border-t border-line">
            <div className="rounded-base border border-warning/35 bg-warning-bg/50 p-3 text-xs text-warning-text">
              Perhatian: Mengganti Tahun Ajaran aktif memengaruhi filter bawaan Akademik (Jadwal/Rapor), penerbitan tagihan massal, serta status kedaluwarsa Beasiswa tahunan.
            </div>

            <div className="flex justify-end">
              <Button size="sm" variant="primary" onClick={() => setTaOpen(true)}>
                + Tambah Tahun Ajaran
              </Button>
            </div>

            <div className="divide-y divide-line rounded-base border border-line">
              {taList.map((ta) => (
                <div
                  key={ta.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
                >
                  <div>
                    <p className="font-extrabold text-ink flex items-center gap-2">
                      {ta.nama} — {ta.semester_aktif}
                      {ta.is_aktif && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-extrabold text-tertiary">
                          <Star className="h-3 w-3 fill-tertiary" /> AKTIF
                        </span>
                      )}
                    </p>
                    <p className="text-muted">
                      {ta.tanggal_mulai} s/d {ta.tanggal_selesai}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={ta.semester_aktif}
                      onChange={async (e) => {
                        await repo.update('tahun_ajaran', ta.id, {
                          semester_aktif: e.target.value as SemesterType,
                        });
                        if (ta.is_aktif) {
                          await settingsService.updateSystemSettings({
                            semester_aktif: e.target.value as SemesterType,
                          });
                        }
                        await loadData();
                      }}
                      className="!min-h-[34px] !py-1 w-28"
                      options={[
                        { value: 'GANJIL', label: 'GANJIL' },
                        { value: 'GENAP', label: 'GENAP' },
                      ]}
                    />
                    {!ta.is_aktif && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await settingsService.setActiveTahunAjaran(ta.id);
                          showToast({
                            type: 'success',
                            title: `Tahun Ajaran ${ta.nama} diaktifkan`,
                          });
                          await loadData();
                        }}
                      >
                        Aktifkan
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Skala Predikat Nilai */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-tertiary">
                Skala Ambang Predikat Nilai Rapor
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['A', 'B', 'C', 'D'] as const).map((grade) => (
                  <Input
                    key={grade}
                    label={`Minimal Nilai ${grade}`}
                    type="number"
                    value={String(
                      sys.nilai_predikat_scale?.[grade] ??
                        (grade === 'A'
                          ? 85
                          : grade === 'B'
                            ? 75
                            : grade === 'C'
                              ? 65
                              : 50)
                    )}
                    onChange={(e) =>
                      setSys({
                        ...sys,
                        nilai_predikat_scale: {
                          A: sys.nilai_predikat_scale?.A ?? 85,
                          B: sys.nilai_predikat_scale?.B ?? 75,
                          C: sys.nilai_predikat_scale?.C ?? 65,
                          D: sys.nilai_predikat_scale?.D ?? 50,
                          [grade]: Number(e.target.value),
                        },
                      })
                    }
                  />
                ))}
              </div>
              <Button
                size="sm"
                variant="primary"
                loading={saving}
                onClick={() =>
                  void saveSysPatch(
                    { nilai_predikat_scale: sys.nilai_predikat_scale },
                    'Skala Predikat Nilai'
                  )
                }
              >
                Simpan Skala Nilai
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 2. PRINTER THERMAL BLUETOOTH 58MM */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'printer',
          <Printer className="h-5 w-5" />,
          '2. Printer Thermal Bluetooth 58mm (1x Pairing ESC/POS)',
          `Status saat ini: ${
            printerStatus === 'terhubung'
              ? `Terhubung (${deviceName ?? 'Thermal-58mm'})`
              : 'Belum Terhubung'
          }`
        )}
        {openSection === 'printer' && (
          <div className="space-y-4 pt-3 border-t border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-base bg-canvas border border-line p-3">
              <div className="flex items-center gap-2 text-xs">
                <StatusBadge
                  status={
                    printerStatus === 'terhubung'
                      ? 'TERHUBUNG'
                      : 'BELUM_TERHUBUNG'
                  }
                />
                <span className="font-bold text-ink">
                  {deviceName ?? sys.printer_thermal_config.device_name} •{' '}
                  {sys.printer_thermal_config.paper_width_mm}mm /{' '}
                  {sys.printer_thermal_config.chars_per_line} karakter
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Bluetooth className="h-4 w-4" />}
                  onClick={() => void connectPrinter()}
                >
                  Pairing Printer (1x)
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    const b = buildTestPrintReceipt();
                    try {
                      await printReceipt(b);
                      showToast({
                        type: 'success',
                        title: 'Test Print ESC/POS dikirim',
                      });
                    } catch {
                      generateThermal58mmPDF(b, 'Test_Print_58mm.pdf');
                      showToast({
                        type: 'info',
                        title:
                          'Bluetooth tidak terhubung; contoh struk diunduh sebagai PDF 58mm',
                      });
                    }
                  }}
                >
                  Test Print
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted">
              Panduan: Gunakan Google Chrome / Edge di Windows/macOS/Android untuk Web Bluetooth 1x pairing. Di iOS/iPadOS (Safari tidak mendukung Web Bluetooth), gunakan aplikasi RawBT / browser Bluefy atau fallback PDF 58mm.
            </p>
          </div>
        )}
      </Card>

      {/* 3. REKENING BANK & QRIS STATIS 4 UNIT TERPISAH */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'rekening',
          <CreditCard className="h-5 w-5" />,
          '3. Rekening Bank & QRIS Statis (4 Unit Terpisah Mutlak)',
          'Pembayaran Putra, Pembayaran Putri, Tabungan Putra, dan Tabungan Putri.'
        )}
        {openSection === 'rekening' && (
          <div className="space-y-4 pt-3 border-t border-line">
            {renderRekeningEditor(
              'Pembayaran Pendidikan — Putra',
              'rekening_qris_pembayaran_putra',
              sys.rekening_qris_pembayaran_putra
            )}
            {renderRekeningEditor(
              'Pembayaran Pendidikan — Putri',
              'rekening_qris_pembayaran_putri',
              sys.rekening_qris_pembayaran_putri
            )}
            {renderRekeningEditor(
              'Tabungan Santri — Putra',
              'rekening_qris_tabungan_putra',
              sys.rekening_qris_tabungan_putra
            )}
            {renderRekeningEditor(
              'Tabungan Santri — Putri',
              'rekening_qris_tabungan_putri',
              sys.rekening_qris_tabungan_putri
            )}
            <Button
              variant="primary"
              loading={saving}
              onClick={() =>
                void saveSysPatch(
                  {
                    rekening_qris_pembayaran_putra:
                      sys.rekening_qris_pembayaran_putra,
                    rekening_qris_pembayaran_putri:
                      sys.rekening_qris_pembayaran_putri,
                    rekening_qris_tabungan_putra:
                      sys.rekening_qris_tabungan_putra,
                    rekening_qris_tabungan_putri:
                      sys.rekening_qris_tabungan_putri,
                  },
                  'Rekening & QRIS 4 Unit'
                )
              }
            >
              Simpan Semua Rekening & QRIS
            </Button>
          </div>
        )}
      </Card>

      {/* 4. TARIF TABUNGAN & ATURAN DENDA KEAMANAN */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'keuangan_aturan',
          <Scale className="h-5 w-5" />,
          '4. Tarif Admin Tabungan & Aturan Denda Keamanan',
          'Sumber data tunggal yang sinkron dengan modul Tabungan dan Aturan Denda Keamanan.'
        )}
        {openSection === 'keuangan_aturan' && (
          <div className="space-y-4 pt-3 border-t border-line">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <CurrencyInput
                label="Tarif Biaya Admin Tarik Tabungan"
                value={sys.tarif_admin_tabungan}
                onChange={(v) => setSys({ ...sys, tarif_admin_tabungan: v })}
              />
              <CurrencyInput
                label="Saldo Endap Minimum Tabungan"
                value={sys.saldo_endap_minimum_tabungan ?? 0}
                onChange={(v) =>
                  setSys({ ...sys, saldo_endap_minimum_tabungan: v })
                }
              />
              <CurrencyInput
                label="Batas Tarik Harian (0 = Bebas)"
                value={sys.batas_tarik_harian_tabungan ?? 0}
                onChange={(v) =>
                  setSys({ ...sys, batas_tarik_harian_tabungan: v })
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-line">
              <Input
                label="Toleransi Terlambat Izin Keluar (Menit)"
                type="number"
                value={String(sys.aturan_denda_keamanan.toleransi_keluar_menit)}
                onChange={(e) =>
                  setSys({
                    ...sys,
                    aturan_denda_keamanan: {
                      ...sys.aturan_denda_keamanan,
                      toleransi_keluar_menit: Number(e.target.value),
                    },
                  })
                }
              />
              <CurrencyInput
                label="Denda Izin Keluar per Jam"
                value={sys.aturan_denda_keamanan.denda_keluar_per_jam}
                onChange={(v) =>
                  setSys({
                    ...sys,
                    aturan_denda_keamanan: {
                      ...sys.aturan_denda_keamanan,
                      denda_keluar_per_jam: v,
                    },
                  })
                }
              />
              <CurrencyInput
                label="Denda Izin Pulang per Hari"
                value={sys.aturan_denda_keamanan.denda_pulang_per_hari}
                onChange={(v) =>
                  setSys({
                    ...sys,
                    aturan_denda_keamanan: {
                      ...sys.aturan_denda_keamanan,
                      denda_pulang_per_hari: v,
                    },
                  })
                }
              />
            </div>

            <Button
              variant="primary"
              loading={saving}
              onClick={() =>
                void saveSysPatch(
                  {
                    tarif_admin_tabungan: sys.tarif_admin_tabungan,
                    saldo_endap_minimum_tabungan:
                      sys.saldo_endap_minimum_tabungan,
                    batas_tarik_harian_tabungan:
                      sys.batas_tarik_harian_tabungan,
                    aturan_denda_keamanan: sys.aturan_denda_keamanan,
                  },
                  'Tarif Tabungan & Aturan Denda Keamanan'
                )
              }
            >
              Simpan Tarif & Aturan Denda
            </Button>
          </div>
        )}
      </Card>

      {/* 5. TEMPLATE PESAN WHATSAPP */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'wa',
          <MessageSquare className="h-5 w-5" />,
          '5. Template Pesan WhatsApp Otomatis',
          'Menyesuaikan format pesan resmi untuk Kasir, Tagihan, Tabungan, Izin, dan Denda.'
        )}
        {openSection === 'wa' && (
          <div className="space-y-4 pt-3 border-t border-line">
            <Select
              label="Pilih Jenis Template"
              value={activeWaKey}
              onChange={(e) => setActiveWaKey(e.target.value as WaTemplateKey)}
              options={(Object.keys(WA_TEMPLATE_LABELS) as WaTemplateKey[]).map(
                (k) => ({
                  value: k,
                  label: WA_TEMPLATE_LABELS[k],
                })
              )}
            />

            <p className="text-[11px] text-muted">
              Variabel tersedia:{' '}
              <code>
                {'{nama}, {kelas}, {no_transaksi}, {total}, {rincian}, {sisa_tanggungan}, {tanggal}'}
              </code>
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Textarea
                label="Editor Template"
                value={waCurrentText}
                rows={9}
                onChange={(e) =>
                  setSys({
                    ...sys,
                    wa_templates: {
                      ...(sys.wa_templates ?? DEFAULT_WA_TEMPLATES),
                      [activeWaKey]: e.target.value,
                    },
                  })
                }
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">
                  Pratinjau Pesan Jadi
                </label>
                <pre className="rounded-base border border-line bg-canvas p-3 text-xs whitespace-pre-wrap font-sans text-ink min-h-[198px]">
                  {renderWaTemplate(
                    activeWaKey,
                    {
                      nama: 'AHMAD ZAKI MUBAROK',
                      kelas: '1 TSANAWIYAH (PA)',
                      no_transaksi: 'TRX-202612-0001',
                      total: 350000,
                      rincian: 'SPP Desember 2026',
                      sisa_tanggungan: 0,
                      tanggal: '01 Desember 2026',
                    },
                    sys.wa_templates
                  )}
                </pre>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                loading={saving}
                onClick={() =>
                  void saveSysPatch(
                    { wa_templates: sys.wa_templates },
                    'Template Pesan WhatsApp'
                  )
                }
              >
                Simpan Template WA
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setSys({
                    ...sys,
                    wa_templates: {
                      ...(sys.wa_templates ?? DEFAULT_WA_TEMPLATES),
                      [activeWaKey]: DEFAULT_WA_TEMPLATES[activeWaKey],
                    },
                  })
                }
              >
                Reset Template Ini ke Bawaan
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 6. LOKASI JADWAL SHOLAT & KALENDER HIJRIAH */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'sholat',
          <Clock className="h-5 w-5" />,
          '6. Jadwal Sholat Portal Publik & Koreksi Kalender Hijriah',
          `Kota default: ${sys.kota_jadwal_sholat ?? 'Lumajang'} • Koreksi Hijriah: ${
            sys.hijri_offset_days ?? 0
          } hari`
        )}
        {openSection === 'sholat' && (
          <div className="space-y-4 pt-3 border-t border-line">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Kota / Kabupaten"
                value={sys.kota_jadwal_sholat ?? 'Lumajang'}
                onChange={(e) =>
                  setSys({ ...sys, kota_jadwal_sholat: e.target.value })
                }
              />
              <Input
                label="Latitude"
                type="number"
                step="0.0001"
                value={String(sys.koordinat_sholat?.lat ?? -8.1335)}
                onChange={(e) =>
                  setSys({
                    ...sys,
                    koordinat_sholat: {
                      lat: Number(e.target.value),
                      lng: sys.koordinat_sholat?.lng ?? 113.2248,
                    },
                  })
                }
              />
              <Input
                label="Longitude"
                type="number"
                step="0.0001"
                value={String(sys.koordinat_sholat?.lng ?? 113.2248)}
                onChange={(e) =>
                  setSys({
                    ...sys,
                    koordinat_sholat: {
                      lat: sys.koordinat_sholat?.lat ?? -8.1335,
                      lng: Number(e.target.value),
                    },
                  })
                }
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              {(['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'] as const).map(
                (w) => (
                  <Input
                    key={w}
                    label={`Koreksi ${w.toUpperCase()} (mnt)`}
                    type="number"
                    value={String(sys.koreksi_sholat_menit?.[w] ?? 0)}
                    onChange={(e) =>
                      setSys({
                        ...sys,
                        koreksi_sholat_menit: {
                          subuh: sys.koreksi_sholat_menit?.subuh ?? 0,
                          dzuhur: sys.koreksi_sholat_menit?.dzuhur ?? 0,
                          ashar: sys.koreksi_sholat_menit?.ashar ?? 0,
                          maghrib: sys.koreksi_sholat_menit?.maghrib ?? 0,
                          isya: sys.koreksi_sholat_menit?.isya ?? 0,
                          [w]: Number(e.target.value),
                        },
                      })
                    }
                  />
                )
              )}
              <Select
                label="Koreksi Hijriah"
                value={String(sys.hijri_offset_days ?? 0)}
                onChange={(e) =>
                  setSys({ ...sys, hijri_offset_days: Number(e.target.value) })
                }
                options={[
                  { value: '-1', label: '-1 Hari' },
                  { value: '0', label: '0 (Standar)' },
                  { value: '1', label: '+1 Hari' },
                ]}
              />
            </div>

            <p className="text-xs text-muted">
              Catatan: Jadwal sholat Portal Publik tetap harus dicocokkan dengan jadwal resmi Kemenag / ketetapan pengasuh setempat.
            </p>

            <Button
              variant="primary"
              loading={saving}
              onClick={() =>
                void saveSysPatch(
                  {
                    kota_jadwal_sholat: sys.kota_jadwal_sholat,
                    koordinat_sholat: sys.koordinat_sholat,
                    koreksi_sholat_menit: sys.koreksi_sholat_menit,
                    hijri_offset_days: sys.hijri_offset_days,
                  },
                  'Jadwal Sholat & Koreksi Hijriah'
                )
              }
            >
              Simpan Pengaturan Sholat & Hijriah
            </Button>
          </div>
        )}
      </Card>

      {/* 7. KONFIGURASI INTEGRASI FIREBASE & VERCEL */}
      <Card className="space-y-4">
        {renderSectionHeader(
          'cloud',
          <Cloud className="h-5 w-5" />,
          '7. Integrasi Firebase & Deployment Vercel',
          firebaseConfigured
            ? 'Environment Firebase terdeteksi.'
            : 'Status: Belum dikonfigurasi (menggunakan LocalStorage/IndexedDB).'
        )}
        {openSection === 'cloud' && (
          <div className="space-y-3 pt-3 border-t border-line text-xs">
            <div className="flex items-center gap-2">
              <span>Status Koneksi Cloud:</span>
              <StatusBadge
                status={firebaseConfigured ? 'AKTIF' : 'BELUM_TERHUBUNG'}
                label={
                  firebaseConfigured ? 'Siap Terhubung' : 'Belum Dikonfigurasi'
                }
              />
            </div>
            <p className="text-muted">
              Variabel environment yang diperlukan pada <code>.env.local</code> / Vercel Environment Variables (koneksi aktif di Tahap 14):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] bg-canvas p-3 rounded-base border border-line">
              <div>VITE_USE_FIREBASE</div>
              <div>VITE_FIREBASE_API_KEY</div>
              <div>VITE_FIREBASE_AUTH_DOMAIN</div>
              <div>VITE_FIREBASE_PROJECT_ID</div>
              <div>VITE_FIREBASE_STORAGE_BUCKET</div>
              <div>VITE_FIREBASE_APP_ID</div>
            </div>
          </div>
        )}
      </Card>

      {/* 8. ZONA BAHAYA (SUPER ADMIN) */}
      <Card className="space-y-4 border-critical/35">
        {renderSectionHeader(
          'danger',
          <ShieldAlert className="h-5 w-5 text-critical" />,
          '8. Zona Bahaya (Reset Data Demo / Kosongkan Semua Data)',
          'Membuat Restore Point otomatis sebelum menjalankan aksi berisiko tinggi.'
        )}
        {openSection === 'danger' && (
          <div className="flex flex-wrap gap-3 pt-3 border-t border-line">
            <Button
              variant="danger"
              leftIcon={<Settings className="h-4 w-4" />}
              onClick={() => {
                setDangerConfirmText('');
                setDangerModal('DEMO');
              }}
            >
              Reset ke Data Demo Awal
            </Button>
            <Button
              variant="danger"
              leftIcon={<AlertTriangle className="h-4 w-4" />}
              onClick={() => {
                setDangerConfirmText('');
                setDangerModal('EMPTY');
              }}
            >
              Kosongkan Semua Data Operasional
            </Button>
          </div>
        )}
      </Card>

      {/* MODAL TAMBAH TAHUN AJARAN */}
      <Modal
        open={taOpen}
        onClose={() => setTaOpen(false)}
        title="Tambah Tahun Ajaran Baru"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await repo.create('tahun_ajaran', {
              id: `ta-${taNama.replace(/[^a-zA-Z0-9]/g, '-')}`,
              nama: taNama,
              semester_aktif: taSemester,
              tanggal_mulai: taMulai,
              tanggal_selesai: taSelesai,
              is_aktif: false,
            });
            showToast({ type: 'success', title: 'Tahun ajaran ditambahkan' });
            setTaOpen(false);
            await loadData();
          }}
          className="space-y-3"
        >
          <Input
            label="Nama Tahun Ajaran"
            value={taNama}
            onChange={(e) => setTaNama(e.target.value)}
            placeholder="2027/2028"
            required
          />
          <Select
            label="Semester Awal"
            value={taSemester}
            onChange={(e) => setTaSemester(e.target.value as SemesterType)}
            options={[
              { value: 'GANJIL', label: 'GANJIL' },
              { value: 'GENAP', label: 'GENAP' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Mulai"
              type="date"
              value={taMulai}
              onChange={(e) => setTaMulai(e.target.value)}
              required
            />
            <Input
              label="Tanggal Selesai"
              type="date"
              value={taSelesai}
              onChange={(e) => setTaSelesai(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button variant="ghost" type="button" onClick={() => setTaOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL KONFIRMASI ZONA BAHAYA */}
      <Modal
        open={Boolean(dangerModal)}
        onClose={() => setDangerModal(null)}
        title={
          dangerModal === 'DEMO'
            ? 'Konfirmasi Reset ke Data Demo'
            : 'Konfirmasi Kosongkan Semua Data'
        }
      >
        <div className="space-y-4">
          <div className="rounded-base border border-critical/35 bg-critical-bg p-3 text-xs text-critical">
            Sistem akan otomatis membuat Restore Point sebelum menjalankan aksi ini. Ketik{' '}
            <strong>
              {dangerModal === 'DEMO' ? 'RESET DEMO' : 'KOSONGKAN DATA'}
            </strong>{' '}
            untuk melanjutkan.
          </div>
          <Input
            label="Ketik Konfirmasi"
            value={dangerConfirmText}
            onChange={(e) => setDangerConfirmText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDangerModal(null)}>
              Batal
            </Button>
            <Button
              variant="danger"
              disabled={
                dangerConfirmText.trim() !==
                (dangerModal === 'DEMO' ? 'RESET DEMO' : 'KOSONGKAN DATA')
              }
              onClick={async () => {
                if (dangerModal === 'DEMO') {
                  await sistemService.resetToDemoData(adminSession);
                  showToast({
                    type: 'success',
                    title: 'Basis data dikembalikan ke data demo awal',
                  });
                } else {
                  await sistemService.emptyAllNonAuthData(adminSession);
                  showToast({
                    type: 'success',
                    title: 'Seluruh data operasional berhasil dikosongkan',
                  });
                }
                setDangerModal(null);
                await loadData();
              }}
            >
              Eksekusi Sekarang
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
