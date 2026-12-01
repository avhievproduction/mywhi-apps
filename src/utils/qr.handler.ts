import QRCode from 'qrcode';

export async function generateQRDataURL(
  nis: string,
  size = 240
): Promise<string> {
  const clean = (nis ?? '').trim();
  return QRCode.toDataURL(clean, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F2617',
      light: '#FFFFFF',
    },
  });
}

export async function generateQRSVG(
  nis: string,
  size = 240
): Promise<string> {
  const clean = (nis ?? '').trim();
  return QRCode.toString(clean, {
    type: 'svg',
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F2617',
      light: '#FFFFFF',
    },
  });
}

export function extractNisFromQr(rawText: string): string | null {
  const trimmed = (rawText ?? '').trim();
  if (/^\d{8}$/.test(trimmed)) return trimmed;
  const match = /\b(\d{8})\b/.exec(trimmed);
  return match ? match[1]! : null;
}

export function playScanBeep(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(80);
    }
    if (typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        void ctx.close();
      }, 110);
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}
