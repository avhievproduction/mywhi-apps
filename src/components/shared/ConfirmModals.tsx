import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Button } from './Button';
import { Textarea } from './FormControls';
import { Modal } from './Modal';

// 1. ConfirmModal
export interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  variant = 'danger',
  loading = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant={variant}
          size="sm"
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </>
    }
  >
    <div className="flex items-start gap-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-base ${
          variant === 'danger'
            ? 'bg-critical-bg text-critical'
            : 'bg-hover text-primary'
        }`}
      >
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="text-sm text-ink leading-relaxed">{description}</p>
    </div>
  </Modal>
);

// 2. ConfirmVoidModal
export interface ConfirmVoidModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (alasan: string) => void | Promise<void>;
  docNumber: string;
  summaryText?: string;
  loading?: boolean;
}

export const ConfirmVoidModal: React.FC<ConfirmVoidModalProps> = ({
  open,
  onClose,
  onConfirm,
  docNumber,
  summaryText,
  loading = false,
}) => {
  const [alasan, setAlasan] = useState('');

  useEffect(() => {
    if (open) setAlasan('');
  }, [open]);

  const trimmed = alasan.trim();
  const isValid = trimmed.length >= 5;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Batalkan (Void) ${docNumber}`}
      subtitle="Pembatalan resmi tercatat dalam jejak audit sistem"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={loading}
            disabled={!isValid}
            onClick={() => onConfirm(trimmed)}
          >
            Ya, Void Transaksi
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-base border border-warning/30 bg-warning-bg p-3.5 text-warning-text">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold">Perhatian Audit Anti-Manipulasi</p>
            <p className="mt-0.5">
              Data transaksi <strong>tidak dihapus permanen</strong>, melainkan
              ditandai berstatus <strong>VOID</strong> dan saldo terkait akan
              dikembalikan otomatis. Hanya Super Admin yang berwenang menghapus
              permanen data berstatus Void.
            </p>
          </div>
        </div>

        {summaryText && (
          <div className="rounded-base border border-line bg-canvas px-3.5 py-2.5 text-xs text-ink">
            {summaryText}
          </div>
        )}

        <Textarea
          label="Alasan Pembatalan (Void)"
          requiredMark
          placeholder="Contoh: Salah input nominal atau salah pilih nama santri..."
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          validationState={
            alasan.length === 0 ? 'neutral' : isValid ? 'valid' : 'invalid'
          }
          validationMessage={
            alasan.length === 0
              ? undefined
              : isValid
                ? 'Alasan memenuhi syarat pencatatan audit'
                : 'Alasan void wajib diisi minimal 5 karakter'
          }
        />
      </div>
    </Modal>
  );
};

// 3. ReasonModal (untuk Tolak / Keringanan / Cabut)
export interface ReasonModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (alasan: string) => void | Promise<void>;
  title: string;
  description?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
}

export const ReasonModal: React.FC<ReasonModalProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  label = 'Alasan',
  placeholder = 'Tuliskan alasan yang jelas...',
  confirmLabel = 'Simpan Keputusan',
  variant = 'danger',
  loading = false,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const trimmed = reason.trim();
  const isValid = trimmed.length >= 3;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button
            variant={variant}
            size="sm"
            loading={loading}
            disabled={!isValid}
            onClick={() => onConfirm(trimmed)}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {description && <p className="text-xs text-muted">{description}</p>}
        <Textarea
          label={label}
          requiredMark
          placeholder={placeholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          validationState={
            reason.length === 0 ? 'neutral' : isValid ? 'valid' : 'invalid'
          }
          validationMessage={
            reason.length > 0 && !isValid ? 'Wajib diisi minimal 3 karakter' : undefined
          }
        />
      </div>
    </Modal>
  );
};
