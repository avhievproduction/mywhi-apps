import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bluetooth,
  CheckCircle2,
  MessageCircle,
} from 'lucide-react';
import {
  Button,
  CurrencyInput,
  Input,
  Modal,
  MoneyText,
  RadioCardGroup,
  StatusBadge,
  WaComposeModal,
} from '@/components/shared';
import { settingsService } from '@/services/settings.service';
import {
  computeTotalPotongTarik,
  tabunganService,
} from '@/services/tabungan.service';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  JenisAliranTabungan,
  LembagaSettings,
  MetodeTabungan,
  Santri,
  TabunganMutasi,
  TabunganRekening,
} from '@/types';
import { buildTabunganSlipReceipt } from '@/utils/bluetooth.printer';
import {
  formatRupiah,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import { generateThermal58mmPDF } from '@/utils/pdf.generator';
import { renderWaTemplate } from '@/utils/whatsapp.helper';

export interface SetorTarikModalProps {
  open: boolean;
  onClose: () => void;
  rekening: TabunganRekening | null;
  santri: Santri | null;
  kelasNama: string;
  initialJenis?: JenisAliranTabungan;
  onSuccess?: () => void | Promise<void>;
}

export const SetorTarikModal: React.FC<SetorTarikModalProps> = ({
  open,
  onClose,
  rekening,
  santri,
  kelasNama,
  initialJenis = 'SETOR',
  onSuccess,
}) => {
  const { adminSession } = useAuthStore();
  const {
    status: printerStatus,
    connect: connectPrinter,
    printReceipt,
  } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);

  const [jenis, setJenis] = useState<JenisAliranTabungan>(initialJenis);
  const [metode, setMetode] = useState<MetodeTabungan>('TUNAI');
  const [nominal, setNominal] = useState(50000);
  const [keterangan, setKeterangan] = useState('');
  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [tarifAdmin, setTarifAdmin] = useState(2000);
  const [saldoEndapMin, setSaldoEndapMin] = useState(0);
  const [waTemplates, setWaTemplates] = useState<Record<string, string> | undefined>();
  const [saving, setSaving] = useState(false);

  const [completedMutasi, setCompletedMutasi] = useState<TabunganMutasi | null>(
    null
  );
  const [waOpen, setWaOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setJenis(initialJenis);
      setMetode('TUNAI');
      setNominal(50000);
      setKeterangan('');
      setCompletedMutasi(null);
      setWaOpen(false);
      void (async () => {
        const [lem, sys] = await Promise.all([
          settingsService.getLembagaSettings(),
          settingsService.getSystemSettings(),
        ]);
        setLembaga(lem);
        setTarifAdmin(sys?.tarif_admin_tabungan ?? 2000);
        setSaldoEndapMin(sys?.saldo_endap_minimum_tabungan ?? 0);
        setWaTemplates(sys?.wa_templates);
      })();
    }
  }, [open, initialJenis]);

  if (!rekening || !santri) return null;

  const biayaAdmin = jenis === 'TARIK' ? tarifAdmin : 0;
  const totalPotongTarik =
    jenis === 'TARIK' ? computeTotalPotongTarik(nominal, biayaAdmin) : 0;
  const estimasiSaldoSesudah =
    jenis === 'SETOR'
      ? rekening.saldo_terkini + nominal
      : rekening.saldo_terkini - totalPotongTarik;

  const isInsufficient =
    jenis === 'TARIK' && estimasiSaldoSesudah < saldoEndapMin;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res =
        jenis === 'SETOR'
          ? await tabunganService.setor({
              rekeningId: rekening.id,
              nominal,
              metode,
              keterangan,
              session: adminSession,
            })
          : await tabunganService.tarik({
              rekeningId: rekening.id,
              nominal,
              metode,
              keterangan,
              session: adminSession,
            });

      setCompletedMutasi(res.mutasi);
      showToast({
        type: 'success',
        title: `${jenis === 'SETOR' ? 'Setor' : 'Penarikan'} berhasil (${res.mutasi.kode_transaksi})`,
      });
      await onSuccess?.();
    } catch (err) {
      showToast({
        type: 'error',
        title: `Gagal memproses ${jenis.toLowerCase()} tabungan`,
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSlip58 = async (mutasi: TabunganMutasi) => {
    const builder = buildTabunganSlipReceipt({
      lembaga: {
        namaPesantren:
          lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam',
      },
      kodeTransaksi: mutasi.kode_transaksi,
      waktuISO: mutasi.waktu_transaksi,
      jenis: mutasi.jenis_aliran,
      metode: mutasi.metode,
      petugas: mutasi.petugas_nama,
      santriNama: santri.nama,
      santriNis: santri.nis,
      nominalKotor: mutasi.nominal_kotor,
      biayaAdmin: mutasi.biaya_admin,
      netJumlah: mutasi.net_jumlah,
      saldoSesudah: mutasi.saldo_sesudah,
    });
    try {
      if (printerStatus !== 'terhubung') {
        const ok = await connectPrinter();
        if (!ok) throw new Error('Printer Bluetooth belum tersambung.');
      }
      await printReceipt(builder);
      showToast({ type: 'success', title: 'Slip 58mm dicetak via Bluetooth' });
    } catch {
      generateThermal58mmPDF(builder, `Slip_${mutasi.kode_transaksi}.pdf`);
      showToast({
        type: 'info',
        title: 'Dialihkan ke unduhan PDF 58mm',
      });
    }
  };

  const waMessage = completedMutasi
    ? renderWaTemplate(
        'SLIP_TABUNGAN',
        {
          nama: santri.nama,
          kelas: kelasNama,
          no_transaksi: completedMutasi.kode_transaksi,
          tanggal: formatTanggalWaktuWIB(completedMutasi.waktu_transaksi),
          rincian:
            completedMutasi.jenis_aliran === 'SETOR'
              ? `SETOR ${completedMutasi.metode} sebesar ${formatRupiah(
                  completedMutasi.nominal_kotor
                )}`
              : `TARIK ${completedMutasi.metode} Rp ${completedMutasi.nominal_kotor.toLocaleString(
                  'id-ID'
                )} (Admin ${formatRupiah(completedMutasi.biaya_admin)})`,
          total: completedMutasi.saldo_sesudah,
        },
        waTemplates
      )
    : '';

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={
          completedMutasi
            ? `Transaksi Tabungan Berhasil (${completedMutasi.kode_transaksi})`
            : `Setor / Tarik Tabungan — ${toUpperName(santri.nama)}`
        }
        subtitle={`NIS ${santri.nis} • ${kelasNama} • Saldo Saat Ini: ${formatRupiah(
          completedMutasi ? completedMutasi.saldo_sesudah : rekening.saldo_terkini
        )}`}
        size="md"
      >
        {completedMutasi ? (
          <div className="space-y-4">
            <div className="rounded-card border border-primary/25 bg-hover/60 p-4 text-center space-y-2">
              <CheckCircle2 className="h-10 w-10 text-primary mx-auto" />
              <p className="font-mono text-xs font-extrabold text-primary">
                {completedMutasi.kode_transaksi}
              </p>
              <h4 className="text-base font-extrabold text-tertiary">
                {completedMutasi.jenis_aliran === 'SETOR'
                  ? 'Setoran Tabungan Tercatat'
                  : 'Penarikan Tabungan Tercatat'}
              </h4>
              <p className="text-sm text-ink">
                Net Transaksi:{' '}
                <span className="font-extrabold">
                  {formatRupiah(completedMutasi.net_jumlah)}
                </span>
                {completedMutasi.biaya_admin > 0
                  ? ` (+ Admin ${formatRupiah(completedMutasi.biaya_admin)})`
                  : ''}
              </p>
              <p className="text-xs text-muted">
                Saldo Terkini Rekening:{' '}
                <strong className="text-primary">
                  {formatRupiah(completedMutasi.saldo_sesudah)}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Bluetooth className="h-4 w-4" />}
                onClick={() => void handlePrintSlip58(completedMutasi)}
              >
                Cetak Slip 58mm BT
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<MessageCircle className="h-4 w-4 text-primary" />}
                onClick={() => setWaOpen(true)}
              >
                Kirim Bukti WA
              </Button>
              <Button variant="primary" size="sm" onClick={onClose}>
                Selesai
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">
                Jenis Mutasi
              </label>
              <RadioCardGroup
                name="tabungan-jenis"
                value={jenis}
                onChange={(v) => setJenis(v as JenisAliranTabungan)}
                options={[
                  {
                    value: 'SETOR',
                    title: 'Setor (+) Menabung',
                    description: 'Bebas biaya admin. Saldo bertambah penuh.',
                  },
                  {
                    value: 'TARIK',
                    title: 'Tarik (-) Pengambilan',
                    description: `Dikenai biaya admin ${formatRupiah(
                      tarifAdmin
                    )} per penarikan.`,
                  },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">
                Metode
              </label>
              <RadioCardGroup
                name="tabungan-metode"
                value={metode}
                onChange={(v) => setMetode(v as MetodeTabungan)}
                options={[
                  { value: 'TUNAI', title: 'Tunai Loket' },
                  { value: 'TRANSFER', title: 'Transfer Bank' },
                ]}
              />
            </div>

            <CurrencyInput
              label={
                jenis === 'SETOR'
                  ? 'Nominal Disetor'
                  : 'Nominal Diterima Santri'
              }
              value={nominal}
              onChange={setNominal}
              requiredMark
            />

            <Input
              label="Keterangan / Catatan"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder={
                jenis === 'SETOR'
                  ? 'Mis. Kiriman wali santri bulan ini'
                  : 'Mis. Uang saku pekanan & beli alat tulis'
              }
            />

            {/* Ringkasan Kalkulasi Saldo Sebelum / Sesudah */}
            <div className="rounded-card border border-line bg-canvas p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Saldo Sebelumnya:</span>
                <MoneyText amount={rekening.saldo_terkini} />
              </div>

              {jenis === 'TARIK' ? (
                <div className="rounded-base bg-warning-bg/50 border border-warning/25 p-2.5 text-warning-text font-semibold flex items-center gap-2">
                  <ArrowUpRight className="h-4 w-4 shrink-0" />
                  <span>
                    Ditarik {formatRupiah(nominal)} • Biaya admin{' '}
                    {formatRupiah(biayaAdmin)} • Saldo berkurang{' '}
                    {formatRupiah(totalPotongTarik)}
                  </span>
                </div>
              ) : (
                <div className="rounded-base bg-success-bg/50 border border-primary/20 p-2.5 text-primary font-semibold flex items-center gap-2">
                  <ArrowDownLeft className="h-4 w-4 shrink-0" />
                  <span>
                    Saldo bertambah +{formatRupiah(nominal)} (Admin Rp 0)
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-line flex items-center justify-between">
                <span className="font-bold text-ink">
                  Estimasi Saldo Sesudah:
                </span>
                <div className="flex items-center gap-2">
                  <MoneyText
                    amount={estimasiSaldoSesudah}
                    tone={isInsufficient ? 'danger' : 'primary'}
                    className="text-base font-extrabold"
                  />
                  {isInsufficient && (
                    <StatusBadge
                      status=""
                      variant="danger"
                      label="Saldo Kurang"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="ghost" type="button" onClick={onClose}>
                Batal
              </Button>
              <Button
                variant={jenis === 'SETOR' ? 'primary' : 'danger'}
                type="submit"
                loading={saving}
                disabled={nominal <= 0 || isInsufficient}
              >
                {jenis === 'SETOR'
                  ? 'Konfirmasi Setoran'
                  : 'Konfirmasi Penarikan'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <WaComposeModal
        open={waOpen}
        onClose={() => setWaOpen(false)}
        initialWa={santri.no_wa_wali}
        initialMessage={waMessage}
        title={`Kirim Slip Tabungan WA — ${toUpperName(santri.nama)}`}
      />
    </>
  );
};
