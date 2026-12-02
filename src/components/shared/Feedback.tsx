import React, { Component, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Info,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useToastStore, type ToastType } from '@/stores/toast.store';
import type { UnitGender } from '@/types';
import { Button } from './Button';

// 1. ToastContainer
const TOAST_STYLE: Record<
  ToastType,
  { icon: React.ReactNode; classes: string }
> = {
  success: {
    icon: <CheckCircle2 className="h-5 w-5 text-success shrink-0" />,
    classes: 'border-success/30 bg-card text-ink',
  },
  error: {
    icon: <AlertCircle className="h-5 w-5 text-critical shrink-0" />,
    classes: 'border-critical/30 bg-card text-ink',
  },
  warning: {
    icon: <TriangleAlert className="h-5 w-5 text-warning shrink-0" />,
    classes: 'border-warning/30 bg-card text-ink',
  },
  info: {
    icon: <Info className="h-5 w-5 text-primary shrink-0" />,
    classes: 'border-primary/30 bg-card text-ink',
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-0 right-0 z-[100] mx-auto flex w-full max-w-sm flex-col gap-2 px-4 md:bottom-5 md:left-auto md:right-5 md:mx-0 md:px-0"
    >
      {toasts.map((toast) => {
        const st = TOAST_STYLE[toast.type];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-card border p-3.5 shadow-floating ${st.classes}`}
          >
            {st.icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-muted">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="rounded-base p-1 text-muted hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

// 2. Skeleton
export interface SkeletonProps {
  className?: string;
}
export const Skeleton: React.FC<SkeletonProps> = ({ className = 'h-5 w-full' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-base bg-line/60 ${className}`}
  />
);

// 3. EmptyState
export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => (
  <div
    className={`flex flex-col items-center justify-center rounded-card border border-dashed border-line bg-canvas/70 px-6 py-10 text-center ${className}`}
  >
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-hover text-primary">
      {icon ?? <Info className="h-6 w-6" />}
    </div>
    <h4 className="text-sm font-bold text-ink">{title}</h4>
    {description && (
      <p className="mt-1 max-w-md text-xs text-muted">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

// 4. ErrorBoundary
interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<
  { children: React.ReactNode; fallbackTitle?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; fallbackTitle?: string }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan tidak terduga.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-card border border-critical/30 bg-critical-bg/40 p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-critical" />
          <h3 className="mt-2 text-base font-bold text-ink">
            {this.props.fallbackTitle ?? 'Terjadi Gangguan Tampilan'}
          </h3>
          <p className="mt-1 text-xs text-muted">{this.state.errorMessage}</p>
          <div className="mt-4">
            <Button
              size="sm"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            >
              Muat Ulang Bagian Ini
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// 5. ProgressBar (single & multi-segment lime)
export interface ProgressBarProps {
  value: number; // 0..100
  label?: string;
  segments?: number;
  showPercent?: boolean;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  label,
  segments,
  showPercent = true,
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between text-xs">
          {label && <span className="font-semibold text-ink">{label}</span>}
          {showPercent && (
            <span className="font-bold text-primary">{clamped}%</span>
          )}
        </div>
      )}
      {segments && segments > 1 ? (
        <div className="flex gap-1.5" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
          {Array.from({ length: segments }).map((_, idx) => {
            const threshold = ((idx + 1) / segments) * 100;
            const filled = clamped >= threshold - 100 / segments / 2;
            return (
              <div
                key={idx}
                className={`h-2.5 flex-1 rounded-full transition-colors ${
                  filled ? 'bg-secondary' : 'bg-tertiary/15'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-hover"
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-300"
            style={{ width: `${clamped}%` }}
          />
        </div>
      )}
    </div>
  );
};

// 6. Avatar
export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const AVATAR_SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'md',
  className = '',
}) => {
  const initials = (name || 'WH')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${AVATAR_SIZES[size]} rounded-full object-cover border border-line shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${AVATAR_SIZES[size]} inline-flex items-center justify-center rounded-full bg-primary/15 font-bold text-primary border border-primary/20 shrink-0 ${className}`}
    >
      {initials}
    </div>
  );
};

// 7. CopyButton
export interface CopyButtonProps {
  text: string;
  label?: string;
  className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  label = 'Salin',
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 rounded-base border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-hover transition-colors ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-success" />
          <span className="text-success-text">Tersalin</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-muted" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
};

// 8. UnitSwitcher (PUTRA / PUTRI)
export interface UnitSwitcherProps {
  value: UnitGender;
  onChange: (unit: UnitGender) => void;
  className?: string;
}

export const UnitSwitcher: React.FC<UnitSwitcherProps> = ({
  value,
  onChange,
  className = '',
}) => {
  return (
    <div
      role="group"
      aria-label="Pemilih Unit Gender"
      className={`inline-flex rounded-base border border-line bg-canvas p-0.5 ${className}`}
    >
      {(['PUTRA', 'PUTRI'] as const).map((unit) => {
        const active = value === unit;
        return (
          <button
            key={unit}
            type="button"
            onClick={() => onChange(unit)}
            className={`min-h-[34px] rounded-[6px] px-3 py-1 text-xs font-bold transition-all ${
              active
                ? unit === 'PUTRA'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-pink-600 text-white shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            Unit {unit === 'PUTRA' ? 'Putra' : 'Putri'}
          </button>
        );
      })}
    </div>
  );
};

// 9. ImageUploader (canvas compress max 1280px JPEG 0.8, max 2 MB)
export interface ImageUploaderProps {
  label?: string;
  value?: string;
  onChange: (dataUrl: string) => void;
  maxSizeMB?: number;
  helperText?: string;
}

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kanvas browser tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  label = 'Unggah Gambar',
  value,
  onChange,
  maxSizeMB = 2,
  helperText = 'Format JPG/PNG/WEBP, otomatis dikompres maksimal 1280px (batas 2 MB).',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setError('Format gambar tidak didukung. Gunakan JPG, PNG, atau WEBP.');
      e.target.value = '';
      return;
    }

    if (file.size > maxSizeMB * 1024 * 1024 * 2) {
      // Allow up to 4MB pre-compression, verify <= 2MB post-compression
      setError(`Ukuran berkas asli terlalu besar. Maksimal ${maxSizeMB} MB.`);
      e.target.value = '';
      return;
    }

    setProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      const approxBytes = Math.round((compressed.length * 3) / 4);
      if (approxBytes > maxSizeMB * 1024 * 1024) {
        setError(`Hasil kompresi melebihi batas ${maxSizeMB} MB.`);
      } else {
        onChange(compressed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessing(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-semibold text-ink">{label}</label>}
      <div className="rounded-card border border-dashed border-line bg-canvas/60 p-4">
        {value ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <img
              src={value}
              alt="Pratinjau"
              className="h-24 w-24 rounded-base border border-line object-cover bg-white"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => inputRef.current?.click()}
                loading={processing}
              >
                Ganti Gambar
              </Button>
              <Button
                size="sm"
                variant="danger"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => onChange('')}
              >
                Hapus
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
            className="flex w-full flex-col items-center justify-center gap-2 py-3 text-center text-muted hover:text-primary transition-colors"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-base bg-hover text-primary">
              <ImagePlus className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold text-ink">
              {processing ? 'Mengompres gambar...' : 'Pilih gambar dari perangkat'}
            </span>
            <span className="text-xs text-muted">{helperText}</span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
      {error && <p className="text-xs font-semibold text-critical">{error}</p>}
    </div>
  );
};
