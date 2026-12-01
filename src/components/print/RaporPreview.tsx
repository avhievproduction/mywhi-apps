import React from 'react';
import { FileDown } from 'lucide-react';
import {
  generateRaporPDF,
  type RaporPDFPayload,
} from '@/utils/pdf.generator';
import { toUpperName } from '@/utils/formatters';
import { Button } from '../shared';

export interface RaporPreviewProps {
  data: RaporPDFPayload;
  showActions?: boolean;
}

/** Kerangka pratinjau Rapor Santri (dilengkapi penuh di Tahap 5). */
export const RaporPreview: React.FC<RaporPreviewProps> = ({
  data,
  showActions = true,
}) => {
  return (
    <div className="space-y-3">
      <div className="rounded-card border border-line bg-white p-5 shadow-card space-y-4 text-xs">
        <div className="border-b-2 border-primary pb-3 text-center">
          <h4 className="text-sm font-extrabold text-tertiary">
            {toUpperName(data.lembaga.nama_pesantren)}
          </h4>
          <p className="text-[11px] text-muted">{data.lembaga.alamat}</p>
          <p className="mt-1.5 text-xs font-extrabold text-primary">
            LAPORAN HASIL BELAJAR SANTRI ({data.semester} • {data.tahunAjaran})
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <p>
            Nama: <strong>{toUpperName(data.santriNama)}</strong>
          </p>
          <p className="text-right">
            NIS: <strong className="font-mono">{data.santriNis}</strong>
          </p>
          <p>
            Kelas: <strong>{data.kelasNama}</strong>
          </p>
          <p className="text-right">
            Peringkat: <strong>{data.peringkat ?? '-'}</strong>
          </p>
        </div>

        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-hover text-tertiary">
              <th className="px-2.5 py-1.5">Kitab</th>
              <th className="px-2.5 py-1.5">Mapel</th>
              <th className="px-2.5 py-1.5 text-right">Nilai</th>
              <th className="px-2.5 py-1.5 text-center">Predikat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hover">
            {data.items.map((it, idx) => (
              <tr key={idx}>
                <td className="px-2.5 py-1.5 font-medium">{it.kitab}</td>
                <td className="px-2.5 py-1.5 text-muted">{it.mapel}</td>
                <td className="px-2.5 py-1.5 text-right font-bold">{it.nilai}</td>
                <td className="px-2.5 py-1.5 text-center font-bold text-primary">
                  {it.predikat}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-base border border-line bg-canvas p-2.5 text-center">
          <div>
            <p className="text-[10px] text-muted">Rata-Rata</p>
            <p className="font-extrabold text-primary">{data.rataRata.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Peringkat</p>
            <p className="font-extrabold text-tertiary">{data.peringkat ?? '-'}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Sakit</p>
            <p className="font-bold">{data.sakit ?? 0}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Izin</p>
            <p className="font-bold">{data.izin ?? 0}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Alfa</p>
            <p className="font-bold">{data.alfa ?? 0}</p>
          </div>
        </div>

        {data.catatanWaliKelas && (
          <div className="rounded-base border border-line bg-canvas/60 p-2.5">
            <p className="text-[10px] font-bold text-muted">Catatan Wali Kelas:</p>
            <p className="mt-0.5 text-xs text-ink">{data.catatanWaliKelas}</p>
          </div>
        )}
      </div>

      {showActions && (
        <div className="no-print flex justify-end">
          <Button
            size="sm"
            leftIcon={<FileDown className="h-4 w-4" />}
            onClick={() => void generateRaporPDF(data)}
          >
            Unduh Rapor (PDF)
          </Button>
        </div>
      )}
    </div>
  );
};
