import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Flashlight, Keyboard, RefreshCw } from 'lucide-react';
import { extractNisFromQr, playScanBeep } from '@/utils/qr.handler';
import { Button } from './Button';
import { Input } from './FormControls';
import { Modal } from './Modal';

export interface QrValidationResult {
  ok: boolean;
  message?: string;
}

export interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (nis: string) => void | Promise<void>;
  validator?: (nis: string) => QrValidationResult | Promise<QrValidationResult>;
  title?: string;
}

interface CameraInfo {
  id: string;
  label: string;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  onScan,
  validator,
  title = 'Pindai QR E-ID Santri',
}) => {
  const rawId = useId().replace(/:/g, '');
  const readerElementId = `mywhi-qr-reader-${rawId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [cameras, setCameras] = useState<CameraInfo[]>([]);
  const [selectedCamIdx, setSelectedCamIdx] = useState(0);
  const [camError, setCamError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualNis, setManualNis] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);

  const stopScanner = useCallback(async () => {
    const sc = scannerRef.current;
    if (!sc) return;
    try {
      if (sc.isScanning) {
        await sc.stop();
      }
      sc.clear();
    } catch {
      // Ignore cleanup errors
    } finally {
      scannerRef.current = null;
      setTorchOn(false);
      setTorchSupported(false);
    }
  }, []);

  const processNis = useCallback(
    async (nis: string) => {
      setScanError(null);
      if (validator) {
        const res = await validator(nis);
        if (!res.ok) {
          setScanError(res.message ?? 'Santri tidak memenuhi syarat unit.');
          return;
        }
      }
      playScanBeep();
      await stopScanner();
      await onScan(nis);
      onClose();
    },
    [validator, onScan, onClose, stopScanner]
  );

  useEffect(() => {
    if (!open) {
      void stopScanner();
      return;
    }

    let cancelled = false;
    setCamError(null);
    setScanError(null);
    setManualNis('');

    const startCamera = async () => {
      try {
        const list = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (!list || list.length === 0) {
          setCamError(
            'Tidak ada kamera terdeteksi di perangkat ini. Gunakan input NIS manual di bawah.'
          );
          return;
        }
        setCameras(list.map((c) => ({ id: c.id, label: c.label || 'Kamera' })));

        // Prefer back camera on first open if label contains back/environment
        const backIdx = list.findIndex((c) =>
          /back|rear|environment|belakang/i.test(c.label)
        );
        const idxToUse =
          selectedCamIdx < list.length
            ? selectedCamIdx
            : backIdx >= 0
              ? backIdx
              : 0;
        const camId = list[idxToUse]!.id;

        const scanner = new Html5Qrcode(readerElementId);
        scannerRef.current = scanner;

        await scanner.start(
          camId,
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const nis = extractNisFromQr(decodedText);
            if (!nis) {
              setScanError('QR tidak berisi NIS 8 digit yang valid.');
              return;
            }
            void processNis(nis);
          },
          () => {
            // Ignore per-frame decode miss
          }
        );

        try {
          const caps = scanner.getRunningTrackCameraCapabilities();
          if (caps?.torchFeature?.()?.isSupported()) {
            setTorchSupported(true);
          }
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/permission|NotAllowedError|denied/i.test(msg)) {
          setCamError(
            'Izin kamera ditolak browser. Aktifkan izin kamera pada ikon gembok di bilah alamat browser, atau ketik NIS 8 digit secara manual di bawah.'
          );
        } else {
          setCamError(
            `Kamera tidak dapat dimulai (${msg}). Anda tetap dapat mengetik NIS 8 digit secara manual.`
          );
        }
      }
    };

    const timer = setTimeout(() => {
      void startCamera();
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      void stopScanner();
    };
  }, [open, selectedCamIdx, readerElementId, processNis, stopScanner]);

  const toggleTorch = async () => {
    const sc = scannerRef.current;
    if (!sc || !torchSupported) return;
    try {
      const next = !torchOn;
      await sc.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualNis.trim();
    if (!/^\d{8}$/.test(clean)) {
      setScanError('NIS manual harus tepat 8 digit angka.');
      return;
    }
    void processNis(clean);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        void stopScanner();
        onClose();
      }}
      title={title}
      subtitle="Arahkan kamera ke QR Code pada Kartu E-ID Santri (isi: NIS 8 digit)"
      size="md"
    >
      <div className="space-y-4">
        {/* Camera controls */}
        {cameras.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Camera className="h-4 w-4 text-primary" />
              {cameras[selectedCamIdx]?.label ?? 'Kamera Aktif'}
            </span>
            <div className="flex items-center gap-2">
              {cameras.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setSelectedCamIdx((idx) => (idx + 1) % cameras.length)
                  }
                >
                  Ganti Kamera
                </Button>
              )}
              {torchSupported && (
                <Button
                  size="sm"
                  variant={torchOn ? 'accent' : 'ghost'}
                  leftIcon={<Flashlight className="h-3.5 w-3.5" />}
                  onClick={() => void toggleTorch()}
                >
                  {torchOn ? 'Senter Hidup' : 'Senter'}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Video preview */}
        {camError ? (
          <div className="rounded-card border border-warning/30 bg-warning-bg p-4 text-xs font-medium text-warning-text leading-relaxed">
            {camError}
          </div>
        ) : (
          <div className="overflow-hidden rounded-card border border-line bg-tertiary/5">
            <div id={readerElementId} className="w-full min-h-[240px]" />
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="rounded-base border border-critical/30 bg-critical-bg px-3.5 py-2.5 text-xs font-bold text-critical-text"
          >
            {scanError}
          </div>
        )}

        {/* Fallback manual NIS */}
        <form
          onSubmit={handleManualSubmit}
          className="border-t border-line pt-4 space-y-2.5"
        >
          <p className="flex items-center gap-1.5 text-xs font-bold text-tertiary">
            <Keyboard className="h-4 w-4 text-primary" />
            Alternatif: Ketik NIS 8 Digit Manual
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Contoh: 26270001"
              value={manualNis}
              inputMode="numeric"
              maxLength={8}
              onChange={(e) =>
                setManualNis(e.target.value.replace(/\D/g, '').slice(0, 8))
              }
            />
            <Button
              type="submit"
              disabled={!/^\d{8}$/.test(manualNis)}
              className="shrink-0"
            >
              Gunakan NIS
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
