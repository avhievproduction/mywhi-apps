import React, { useEffect, useState } from 'react';
import { FileDown, ImageDown } from 'lucide-react';
import type { LembagaSettings, Santri } from '@/types';
import { toUpperName } from '@/utils/formatters';
import { generateKartuEIDPDF } from '@/utils/pdf.generator';
import { generateQRDataURL } from '@/utils/qr.handler';
import { Avatar, Button } from '../shared';

export interface KartuEIDPreviewProps {
  lembaga: LembagaSettings;
  santri: Pick<Santri, 'nis' | 'nama' | 'unit_gender' | 'foto_url'>;
  kelasNama: string;
  asramaNama: string;
  showActions?: boolean;
}

export const KartuEIDPreview: React.FC<KartuEIDPreviewProps> = ({
  lembaga,
  santri,
  kelasNama,
  asramaNama,
  showActions = true,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    void generateQRDataURL(santri.nis, 220).then(setQrDataUrl);
  }, [santri.nis]);

  const handleDownloadPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 856;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background & green header
    ctx.fillStyle = '#F4F9F4';
    ctx.fillRect(0, 0, 856, 540);
    const grad = ctx.createLinearGradient(0, 0, 856, 130);
    grad.addColorStop(0, '#1B7E3C');
    grad.addColorStop(1, '#0F4624');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 856, 135);
    ctx.fillStyle = '#84D325';
    ctx.fillRect(0, 135, 856, 12);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('KARTU IDENTITAS DIGITAL (E-ID)', 40, 58);
    ctx.font = '19px sans-serif';
    ctx.fillText(toUpperName(lembaga.nama_pesantren), 40, 96);

    ctx.fillStyle = '#0F4624';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(toUpperName(santri.nama).slice(0, 30), 40, 215);

    ctx.fillStyle = '#3F493F';
    ctx.font = '22px sans-serif';
    ctx.fillText(`NIS     : ${santri.nis}`, 40, 275);
    ctx.fillText(`Kelas   : ${kelasNama}`, 40, 320);
    ctx.fillText(`Asrama  : ${asramaNama}`, 40, 365);
    ctx.fillText(`Unit    : ${santri.unit_gender}`, 40, 410);

    if (qrDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(555, 175, 260, 290);
        ctx.drawImage(img, 570, 185, 230, 230);
        ctx.fillStyle = '#0F2617';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(santri.nis, 685, 445);

        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `EID_${santri.nis}_${toUpperName(santri.nama)}.png`;
        a.click();
      };
      img.src = qrDataUrl;
    }
  };

  return (
    <div className="space-y-3">
      <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-hero border border-line bg-canvas shadow-floating">
        <div className="bg-gradient-to-r from-primary to-tertiary px-4 py-3 text-white flex items-center gap-3 border-b-4 border-secondary">
          <img
            src={lembaga.logo_url || '/logo-mywhi.png'}
            alt="Logo WHI"
            className="h-9 w-9 rounded-lg object-cover bg-white/10 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wider text-secondary">
              KARTU IDENTITAS DIGITAL (E-ID)
            </p>
            <p className="truncate text-xs font-bold">
              {toUpperName(lembaga.nama_pesantren)}
            </p>
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2.5">
              <Avatar name={santri.nama} src={santri.foto_url} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-tertiary">
                  {toUpperName(santri.nama)}
                </p>
                <p className="font-mono text-xs font-bold text-primary">
                  NIS {santri.nis}
                </p>
              </div>
            </div>

            <div className="space-y-0.5 text-[11px] text-muted">
              <p>
                Kelas: <strong className="text-ink">{kelasNama}</strong>
              </p>
              <p>
                Asrama: <strong className="text-ink">{asramaNama}</strong>
              </p>
              <p>
                Unit: <strong className="text-ink">{santri.unit_gender}</strong>
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-card border border-line bg-white p-2 text-center shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR NIS ${santri.nis}`}
                className="h-24 w-24 object-contain"
              />
            ) : (
              <div className="h-24 w-24 animate-pulse rounded bg-hover" />
            )}
            <p className="mt-1 font-mono text-[10px] font-bold text-ink">
              {santri.nis}
            </p>
          </div>
        </div>
      </div>

      {showActions && (
        <div className="no-print flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ImageDown className="h-4 w-4" />}
            onClick={() => void handleDownloadPng()}
          >
            Unduh PNG
          </Button>
          <Button
            size="sm"
            leftIcon={<FileDown className="h-4 w-4" />}
            onClick={() =>
              void generateKartuEIDPDF({
                lembaga,
                santri,
                kelasNama,
                asramaNama,
              })
            }
          >
            Unduh PDF (E-ID)
          </Button>
        </div>
      )}
    </div>
  );
};
