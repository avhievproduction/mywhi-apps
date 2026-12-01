import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Bluetooth,
  BookOpen,
  Check,
  FileDown,
  History,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  Button,
  ConfirmModal,
  ConfirmVoidModal,
  EmptyState,
  Modal,
  MoneyText,
  ReasonModal,
  Select,
  StatusBadge,
} from '@/components/shared';
import { repo } from '@/repositories';
import { settingsService } from '@/services/settings.service';
import {
  sortMutasiKronologis,
  tabunganService,
} from '@/services/tabungan.service';
import { useAuthStore } from '@/stores/auth.store';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  LembagaSettings,
  Santri,
  TabunganMutasi,
  TabunganPengajuanSetor,
  TabunganRekening,
} from '@/types';
import {
  buildTabunganHistoryReceipt,
  buildTabunganSlipReceipt,
} from '@/utils/bluetooth.printer';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  toUpperName,
} from '@/utils/formatters';
import {
  generateBukuTabunganPDF,
  generateThermal58mmPDF,
} from '@/utils/pdf.generator';

export interface BukuTabunganModalProps {
  open: boolean;
  onClose: () => void;
  rekeningId: string | null;
  santri: Santri | null;
  kelasNama: string;
  onChanged?: () => void | Promise<void>;
}

export const BukuTabunganModal: React.FC<BukuTabunganModalProps> = ({
  open,
  onClose,
  rekeningId,
  santri,
  kelasNama,
  onChanged,
}) => {
  const { adminSession } = useAuthStore();
  const {
    status: printerStatus,
    connect: connectPrinter,
    printReceipt,
  } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [rekening, setRekening] = useState<TabunganRekening | null>(null);
  const [mutasiList, setMutasiList] = useState<TabunganMutasi[]>([]);
  const [pengajuanList, setPengajuanList] = useState<TabunganPengajuanSetor[]>(
    []
  );
  const [historyLimit, setHistoryLimit] = useState('10');

  const [voidTarget, setVoidTarget] = useState<TabunganMutasi | null>(null);
  const [voidLoading, setVoidLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TabunganMutasi | null>(null);
  const [rejectSetorTarget, setRejectSetorTarget] =
    useState<TabunganPengajuanSetor | null>(null);
  const [zoomImg, setZoomImg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!rekeningId) return;
    const [lem, rek, muts, sets] = await Promise.all([
      settingsService.getLembagaSettings(),
      repo.get('tabungan_rekening', rekeningId),
      repo.list('tabungan_mutasi', {
        where: [{ field: 'rekening_id', op: '==', value: rekeningId }],
      }),
      repo.list('tabungan_pengajuan_setor', {
        where: [{ field: 'rekening_id', op: '==', value: rekeningId }],
      }),
    ]);
    setLembaga(lem);
    setRekening(rek);
    setMutasiList(sortMutasiKronologis(muts));
    setPengajuanList(
      [...sets].sort((a, b) => b.created_at.localeCompare(a.created_at))
    );
  }, [rekeningId]);

  useEffect(() => {
    if (open && rekeningId) {
      void loadDetail();
    }
  }, [open, rekeningId, loadDetail]);

  const validMutasi = useMemo(
    () => mutasiList.filter((m) => m.status === 'VALID'),
    [mutasiList]
  );

  const latestValidMutasi =
    validMutasi.length > 0 ? validMutasi[validMutasi.length - 1]! : null;

  if (!rekening || !santri) return null;

  const printOrFallback = async (
    builder: ReturnType<typeof buildTabunganSlipReceipt>,
    fallbackName: string,
    successTitle: string
  ) => {
    try {
      if (printerStatus !== 'terhubung') {
        const ok = await connectPrinter();
        if (!ok) throw new Error('Printer Bluetooth tidak terhubung.');
      }
      await printReceipt(builder);
      showToast({ type: 'success', title: successTitle });
    } catch {
      generateThermal58mmPDF(builder, fallbackName);
      showToast({
        type: 'info',
        title: 'Bluetooth tidak tersedia, diunduh sebagai PDF 58mm',
      });
    }
  };

  const handleCetakSlipTerakhir = async () => {
    if (!latestValidMutasi) {
      showToast({ type: 'warning', title: 'Belum ada mutasi valid untuk dicetak' });
      return;
    }
    const builder = buildTabunganSlipReceipt({
      lembaga: {
        namaPesantren:
          lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam',
      },
      kodeTransaksi: latestValidMutasi.kode_transaksi,
      waktuISO: latestValidMutasi.waktu_transaksi,
      jenis: latestValidMutasi.jenis_aliran,
      metode: latestValidMutasi.metode,
      petugas: latestValidMutasi.petugas_nama,
      santriNama: santri.nama,
      santriNis: santri.nis,
      nominalKotor: latestValidMutasi.nominal_kotor,
      biayaAdmin: latestValidMutasi.biaya_admin,
      netJumlah: latestValidMutasi.net_jumlah,
      saldoSesudah: latestValidMutasi.saldo_sesudah,
    });
    await printOrFallback(
      builder,
      `Slip_${latestValidMutasi.kode_transaksi}.pdf`,
      'Slip transaksi terakhir dicetak (58mm BT)'
    );
  };

  const handleCetakRiwayat58 = async () => {
    if (validMutasi.length === 0) {
      showToast({ type: 'warning', title: 'Belum ada riwayat mutasi valid' });
      return;
    }
    const n = historyLimit === 'ALL' ? validMutasi.length : Number(historyLimit);
    const slice = validMutasi.slice(-n);
    const builder = buildTabunganHistoryReceipt({
      lembaga: {
        namaPesantren:
          lembaga?.nama_pesantren ?? 'Pondok Pesantren Wahyu Hidayatul Islam',
      },
      santriNama: santri.nama,
      santriNis: santri.nis,
      saldoAkhir: rekening.saldo_terkini,
      mutasiList: slice.map((m) => ({
        kode: m.kode_transaksi,
        tanggal: formatTanggalID(m.waktu_transaksi),
        jenis: m.jenis_aliran,
        nominal: m.nominal_kotor,
      })),
    });
    await printOrFallback(
      builder,
      `Riwayat_Tabungan_${santri.nis}.pdf`,
      `Riwayat (${slice.length} baris) dicetak (58mm BT)`
    );
  };

  const handleCetakBukuStandarPdf = async () => {
    if (!lembaga) return;
    const printedLine = rekening.last_printed_line ?? 0;
    const slice =
      printedLine > 0 && printedLine < validMutasi.length
        ? validMutasi.slice(printedLine)
        : validMutasi;

    if (slice.length === 0) {
      showToast({
        type: 'info',
        title: 'Semua mutasi valid sudah tercetak pada buku fisik',
        description: 'Klik "Mulai Halaman Baru" jika ingin mencetak ulang dari baris 1.',
      });
      return;
    }

    await generateBukuTabunganPDF({
      lembaga,
      santriNama: santri.nama,
      santriNis: santri.nis,
      kelasNama,
      saldoTerkini: rekening.saldo_terkini,
      startRowNumber:
        printedLine > 0 && printedLine < validMutasi.length ? printedLine + 1 : 1,
      mutasiList: slice.map((m) => ({
        kodeTransaksi: m.kode_transaksi,
        waktuISO: m.waktu_transaksi,
        jenis: m.jenis_aliran,
        nominalKotor: m.nominal_kotor,
        biayaAdmin: m.biaya_admin,
        saldoSesudah: m.saldo_sesudah,
        petugasNama: m.petugas_nama,
        keterangan: m.keterangan,
      })),
    });

    await repo.update('tabungan_rekening', rekening.id, {
      last_printed_line: validMutasi.length,
    });
    await loadDetail();
    showToast({
      type: 'success',
      title: `Buku Tabungan PDF dicetak (baris tersimpan hingga ke-${validMutasi.length})`,
    });
  };

  const handleResetPrintLine = async () => {
    await repo.update('tabungan_rekening', rekening.id, {
      last_printed_line: 0,
    });
    await loadDetail();
    showToast({
      type: 'info',
      title: 'Posisi baris cetak direset ke baris 1 (Halaman Baru)',
    });
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Buku Tabungan Santri — ${toUpperName(santri.nama)}`}
        subtitle={`NIS ${santri.nis} • ${kelasNama} • Unit ${rekening.unit_gender}`}
        size="xl"
      >
        <div className="space-y-5">
          {/* Header CETAK BUKU SANTRI */}
          <div className="rounded-card bg-gradient-to-br from-primary to-tertiary text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-extrabold text-tertiary">
                <BookOpen className="h-3.5 w-3.5" /> CETAK BUKU SANTRI
              </span>
              <h3 className="text-lg font-extrabold tracking-tight">
                {toUpperName(santri.nama)}
              </h3>
              <p className="text-xs text-white/80">
                NIS {santri.nis} • {kelasNama} • {validMutasi.length} Mutasi Valid
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-white/75">
                Saldo Terkini Rekening
              </p>
              <p className="text-2xl font-extrabold text-secondary">
                {formatRupiah(rekening.saldo_terkini)}
              </p>
            </div>
          </div>

          {/* 3 Tombol Cetak + Kontrol Baris Buku Fisik */}
          <div className="rounded-base border border-line bg-canvas p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<Bluetooth className="h-4 w-4" />}
                  onClick={() => void handleCetakSlipTerakhir()}
                >
                  Cetak Tabungan (58mm BT)
                </Button>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<History className="h-4 w-4" />}
                    onClick={() => void handleCetakRiwayat58()}
                  >
                    Cetak Riwayat (58mm BT)
                  </Button>
                  <Select
                    value={historyLimit}
                    onChange={(e) => setHistoryLimit(e.target.value)}
                    className="!min-h-[36px] !py-1 w-28"
                    options={[
                      { value: '5', label: '5 baris' },
                      { value: '10', label: '10 baris' },
                      { value: '20', label: '20 baris' },
                      { value: 'ALL', label: 'Semua' },
                    ]}
                  />
                </div>
                <Button
                  size="sm"
                  variant="accent"
                  leftIcon={<FileDown className="h-4 w-4" />}
                  onClick={() => void handleCetakBukuStandarPdf()}
                >
                  Cetak Buku Tabungan Standar (PDF)
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-xs">
              <span className="text-muted">
                Posisi cetak buku fisik terakhir:{' '}
                <strong className="text-ink">
                  Baris ke-{rekening.last_printed_line ?? 0}
                </strong>{' '}
                (dari {validMutasi.length} mutasi valid)
              </span>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => void handleResetPrintLine()}
              >
                Mulai Halaman Baru
              </Button>
            </div>
          </div>

          {/* Tabel Riwayat Mutasi */}
          <div className="space-y-2">
            <h4 className="text-sm font-extrabold text-tertiary">
              Riwayat Mutasi Buku Tabungan
            </h4>
            {mutasiList.length === 0 ? (
              <EmptyState title="Belum ada mutasi transaksi pada buku ini" />
            ) : (
              <div className="overflow-x-auto rounded-base border border-line max-h-64">
                <table className="w-full text-xs">
                  <thead className="bg-canvas border-b border-line sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2 text-left">ID Transaksi</th>
                      <th className="px-2.5 py-2 text-left">Waktu WIB</th>
                      <th className="px-2.5 py-2 text-right">Kredit (+)</th>
                      <th className="px-2.5 py-2 text-right">Debit (-)</th>
                      <th className="px-2.5 py-2 text-right">Saldo</th>
                      <th className="px-2.5 py-2 text-left">Admin / Ket.</th>
                      <th className="px-2.5 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...mutasiList].reverse().map((m) => (
                      <tr
                        key={m.id}
                        className={m.status === 'VOID' ? 'bg-critical-bg/25 opacity-75' : ''}
                      >
                        <td className="px-2.5 py-2">
                          <span className="font-mono font-bold text-primary">
                            {m.kode_transaksi}
                          </span>
                          {m.status === 'VOID' && (
                            <div>
                              <StatusBadge status="VOID" />
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-muted whitespace-nowrap">
                          {formatTanggalWaktuWIB(m.waktu_transaksi)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-primary whitespace-nowrap">
                          {m.jenis_aliran === 'SETOR'
                            ? `+${formatRupiah(m.nominal_kotor)}`
                            : '-'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-critical whitespace-nowrap">
                          {m.jenis_aliran === 'TARIK' ? (
                            <div>
                              <span>-{formatRupiah(m.nominal_kotor)}</span>
                              {m.biaya_admin > 0 && (
                                <p className="text-[10px] text-muted">
                                  Adm {formatRupiah(m.biaya_admin)}
                                </p>
                              )}
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right font-extrabold whitespace-nowrap">
                          {m.status === 'VOID' ? (
                            <span className="line-through text-muted">VOID</span>
                          ) : (
                            <MoneyText amount={m.saldo_sesudah} />
                          )}
                        </td>
                        <td className="px-2.5 py-2">
                          <p className="font-semibold text-ink">{m.metode}</p>
                          <p className="text-[11px] text-muted">
                            {m.petugas_nama} • {m.keterangan || '-'}
                            {m.alasan_void ? ` [VOID: ${m.alasan_void}]` : ''}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                          {m.status === 'VALID' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Void Mutasi"
                              onClick={() => setVoidTarget(m)}
                            >
                              <Ban className="h-3.5 w-3.5 text-critical" />
                            </Button>
                          ) : (
                            adminSession?.role === 'SUPER_ADMIN' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Hapus Permanen (Super Admin)"
                                onClick={() => setDeleteTarget(m)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-critical" />
                              </Button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Riwayat Pengajuan Setor Transfer Wali */}
          <div className="space-y-2">
            <h4 className="text-sm font-extrabold text-tertiary">
              Riwayat Pengajuan Setor Tabungan (Dari HP Wali)
            </h4>
            {pengajuanList.length === 0 ? (
              <p className="text-xs text-muted italic">
                Belum ada pengajuan setor transfer/QRIS dari Wali Santri.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-base border border-line">
                <table className="w-full text-xs">
                  <thead className="bg-canvas border-b border-line">
                    <tr>
                      <th className="px-2.5 py-2 text-left">Tanggal</th>
                      <th className="px-2.5 py-2 text-right">Nominal</th>
                      <th className="px-2.5 py-2 text-left">Bukti</th>
                      <th className="px-2.5 py-2 text-left">Status & Ket.</th>
                      <th className="px-2.5 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pengajuanList.map((p) => (
                      <tr key={p.id}>
                        <td className="px-2.5 py-2 whitespace-nowrap text-muted">
                          {formatTanggalWaktuWIB(p.created_at)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold text-primary">
                          {formatRupiah(p.nominal)}
                        </td>
                        <td className="px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() => setZoomImg(p.bukti_url)}
                            className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-[11px] font-semibold text-primary hover:bg-hover"
                          >
                            <ZoomIn className="h-3.5 w-3.5" /> Lihat Bukti
                          </button>
                        </td>
                        <td className="px-2.5 py-2">
                          <StatusBadge status={p.status} />
                          <p className="text-[11px] text-muted mt-0.5">
                            {p.catatan || '-'}
                            {p.alasan_tolak ? ` (Tolak: ${p.alasan_tolak})` : ''}
                          </p>
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                          {p.status === 'MENUNGGU' && (
                            <div className="inline-flex gap-1">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={async () => {
                                  await tabunganService.approvePengajuanSetor(
                                    p.id,
                                    adminSession
                                  );
                                  showToast({
                                    type: 'success',
                                    title: 'Setoran transfer diverifikasi & masuk saldo',
                                  });
                                  await loadDetail();
                                  await onChanged?.();
                                }}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => setRejectSetorTarget(p)}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmVoidModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        docNumber={voidTarget?.kode_transaksi ?? ''}
        summaryText={
          voidTarget
            ? `${voidTarget.jenis_aliran} ${formatRupiah(
                voidTarget.nominal_kotor
              )} — Saldo seluruh mutasi berikutnya akan dihitung ulang kronologis.`
            : undefined
        }
        loading={voidLoading}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          setVoidLoading(true);
          try {
            await tabunganService.voidMutasi(
              voidTarget.id,
              alasan,
              adminSession
            );
            showToast({
              type: 'success',
              title: 'Mutasi berhasil di-Void & saldo dihitung ulang',
            });
            setVoidTarget(null);
            await loadDetail();
            await onChanged?.();
          } catch (err) {
            showToast({
              type: 'error',
              title: 'Void Ditolak',
              description: err instanceof Error ? err.message : undefined,
            });
          } finally {
            setVoidLoading(false);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Hapus Permanen ${deleteTarget?.kode_transaksi ?? ''}?`}
        description="Khusus Super Admin: arsip Void ini akan dihapus permanen dari database."
        confirmLabel="Hapus Permanen"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await tabunganService.hapusPermanenVoidMutasi(
            deleteTarget.id,
            adminSession
          );
          showToast({ type: 'success', title: 'Mutasi Void dihapus permanen' });
          setDeleteTarget(null);
          await loadDetail();
          await onChanged?.();
        }}
      />

      <ReasonModal
        open={Boolean(rejectSetorTarget)}
        onClose={() => setRejectSetorTarget(null)}
        title="Tolak Pengajuan Setor Transfer"
        description="Masukkan alasan penolakan agar Wali Santri menerima notifikasi yang jelas."
        confirmLabel="Tolak Setoran"
        onConfirm={async (reason) => {
          if (!rejectSetorTarget) return;
          await tabunganService.rejectPengajuanSetor(
            rejectSetorTarget.id,
            reason,
            adminSession
          );
          showToast({ type: 'info', title: 'Pengajuan setor ditolak' });
          setRejectSetorTarget(null);
          await loadDetail();
          await onChanged?.();
        }}
      />

      <Modal
        open={Boolean(zoomImg)}
        onClose={() => setZoomImg(null)}
        title="Pratinjau Bukti Transfer Wali"
        size="md"
      >
        {zoomImg && (
          <img
            src={zoomImg}
            alt="Bukti Transfer Tabungan"
            className="w-full max-h-[65vh] object-contain rounded-base border border-line"
          />
        )}
      </Modal>
    </>
  );
};
