import React from 'react';
import { FileDown, Printer } from 'lucide-react';
import {
  formatRupiah,
  formatTanggalID,
  formatTanggalWaktuWIB,
  terbilang,
  toUpperName,
} from '@/utils/formatters';
import {
  generateKwitansiA5PDF,
  printViaBrowser,
  type KwitansiA5Payload,
} from '@/utils/pdf.generator';
import { Button } from '../shared';

export interface KwitansiA5PreviewProps {
  data: KwitansiA5Payload;
  showActions?: boolean;
}

export const KwitansiA5Preview: React.FC<KwitansiA5PreviewProps> = ({
  data,
  showActions = true,
}) => {
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-card border border-line bg-white shadow-card">
        {/* Kop Hijau Tua */}
        <div className="bg-tertiary px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src={data.lembaga.logo_url || '/logo-mywhi.png'}
              alt="Logo"
              className="h-10 w-10 rounded-lg bg-white/10 object-cover"
            />
            <div>
              <h4 className="text-sm font-extrabold">
                {toUpperName(data.lembaga.nama_pesantren)}
              </h4>
              <p className="text-[11px] text-white/80">{data.lembaga.alamat}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-extrabold tracking-wide text-secondary">
              KWITANSI PEMBAYARAN
            </p>
            <p className="font-mono text-xs font-bold">{data.noTransaksi}</p>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-base bg-canvas p-3 border border-line">
            <div>
              <p className="text-muted">
                Nama Santri:{' '}
                <strong className="text-ink">
                  {toUpperName(data.santriNama)}
                </strong>
              </p>
              <p className="text-muted">
                NIS / Kelas:{' '}
                <strong className="text-ink">
                  {data.santriNis} / {data.kelasNama}
                </strong>
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-muted">
                Waktu:{' '}
                <strong className="text-ink">
                  {formatTanggalWaktuWIB(data.waktuISO)}
                </strong>
              </p>
              <p className="text-muted">
                Metode: <strong className="text-ink">{data.metode}</strong>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-primary text-white">
                  <th className="px-3 py-2">No</th>
                  <th className="px-3 py-2">No. Tagihan</th>
                  <th className="px-3 py-2">Uraian Biaya</th>
                  <th className="px-3 py-2 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">{idx + 1}</td>
                    <td className="px-3 py-2 font-mono">{item.noTagihan}</td>
                    <td className="px-3 py-2 font-medium">{item.namaBiaya}</td>
                    <td className="px-3 py-2 text-right font-bold">
                      {formatRupiah(item.nominal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
            <div className="sm:col-span-8 rounded-base border border-primary/30 bg-canvas p-3.5 space-y-1">
              <div className="flex items-center justify-between text-sm font-extrabold text-tertiary">
                <span>TOTAL DITERIMA KASIR</span>
                <span>{formatRupiah(data.totalDiterima)}</span>
              </div>
              <p className="text-[11px] italic text-muted">
                Terbilang: {terbilang(data.totalDiterima)}
              </p>
              <p className="pt-1 text-xs font-bold text-critical">
                Sisa Tanggungan Biaya Pendidikan Terbuka Saat Ini:{' '}
                {formatRupiah(data.sisaTanggunganTerbuka)}
              </p>
            </div>
            <div className="sm:col-span-4 text-center space-y-6 pt-2">
              <div>
                <p className="text-muted">
                  Lumajang, {formatTanggalID(data.waktuISO)}
                </p>
                <p className="text-muted">Petugas Kasir,</p>
              </div>
              <p className="font-bold text-ink underline">
                {toUpperName(data.kasir)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {showActions && (
        <div className="no-print flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => printViaBrowser()}
          >
            Cetak Browser
          </Button>
          <Button
            size="sm"
            leftIcon={<FileDown className="h-4 w-4" />}
            onClick={() => void generateKwitansiA5PDF(data)}
          >
            Unduh Kwitansi A5 (PDF)
          </Button>
        </div>
      )}
    </div>
  );
};
