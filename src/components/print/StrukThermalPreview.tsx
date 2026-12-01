import React, { useState } from 'react';
import { FileDown, Printer, Smartphone } from 'lucide-react';
import { usePrinterStore } from '@/stores/printer.store';
import { useToastStore } from '@/stores/toast.store';
import {
  buildRawBtUrl,
  isWebBluetoothSupported,
  type ReceiptBuilder,
} from '@/utils/bluetooth.printer';
import { generateThermal58mmPDF, printViaBrowser } from '@/utils/pdf.generator';
import { Button } from '../shared';

export interface StrukThermalPreviewProps {
  builder: ReceiptBuilder;
  fileName?: string;
  showActions?: boolean;
}

/**
 * Pratinjau Struk 58mm (32 kolom monospace) yang identik dengan keluaran byte ESC/POS.
 * Menggunakan <strong> asli untuk cetak tebal, TANPA tag mentah [B]...[/B].
 */
export const StrukThermalPreview: React.FC<StrukThermalPreviewProps> = ({
  builder,
  fileName = 'Struk_58mm.pdf',
  showActions = true,
}) => {
  const { status, connect, printReceipt } = usePrinterStore();
  const showToast = useToastStore((s) => s.showToast);
  const [printing, setPrinting] = useState(false);

  const tokens = builder.getTokens();
  const btSupported = isWebBluetoothSupported();

  const handleBluetoothPrint = async () => {
    setPrinting(true);
    try {
      if (status !== 'terhubung') {
        const ok = await connect();
        if (!ok) {
          showToast({
            type: 'warning',
            title: 'Printer Bluetooth Belum Tersambung',
            description:
              'Gunakan tombol PDF 58mm atau Cetak Browser sebagai alternatif.',
          });
          return;
        }
      }
      await printReceipt(builder);
      showToast({
        type: 'success',
        title: 'Struk Terkirim ke Printer',
        description: 'Cetakan 58mm ESC/POS berhasil dikirim.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal Mencetak via Bluetooth',
        description:
          err instanceof Error
            ? err.message
            : 'Periksa koneksi printer BLE 58mm Anda.',
      });
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Kertas Thermal 58mm */}
      <div className="mx-auto w-full max-w-[300px] rounded-card border border-line bg-white p-4 shadow-card font-mono text-[11.5px] leading-[1.45] text-ink">
        {tokens.map((t, idx) => {
          const alignClass =
            t.align === 'center'
              ? 'text-center'
              : t.align === 'right'
                ? 'text-right'
                : 'text-left';
          return (
            <div
              key={idx}
              className={`whitespace-pre ${alignClass} ${
                t.bold ? 'font-bold text-black' : 'font-normal'
              } ${t.doubleSize ? 'text-[13px]' : ''}`}
            >
              {t.text || '\u00A0'}
            </div>
          );
        })}
      </div>

      {!btSupported && (
        <div className="rounded-base border border-warning/30 bg-warning-bg px-3 py-2 text-xs text-warning-text">
          Web Bluetooth tidak tersedia di browser ini (mis. Safari iOS/macOS
          atau Firefox). Gunakan <strong>Unduh PDF 58mm</strong>,{' '}
          <strong>Cetak Browser</strong>, atau buka via aplikasi{' '}
          <strong>RawBT</strong> di Android.
        </div>
      )}

      {showActions && (
        <div className="no-print flex flex-wrap items-center justify-center gap-2">
          <Button
            size="sm"
            variant="primary"
            loading={printing}
            disabled={!btSupported}
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => void handleBluetoothPrint()}
          >
            {status === 'terhubung'
              ? 'Cetak Thermal 58mm'
              : 'Hubungkan & Cetak BLE'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<FileDown className="h-4 w-4" />}
            onClick={() => generateThermal58mmPDF(builder, fileName)}
          >
            PDF 58mm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => printViaBrowser()}
          >
            Cetak Browser
          </Button>
          <a
            href={buildRawBtUrl(builder)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-base border-[1.5px] border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink hover:bg-hover"
          >
            <Smartphone className="h-3.5 w-3.5 text-primary" />
            <span>RawBT</span>
          </a>
        </div>
      )}
    </div>
  );
};
