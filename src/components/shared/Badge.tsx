import React from 'react';
import type { KategoriGenderKelas } from '@/types';

export type BadgeVariant =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'lime';

export interface StatusStyle {
  variant: BadgeVariant;
  label: string;
}

const STATUS_MAP: Record<string, StatusStyle> = {
  AKTIF: { variant: 'success', label: 'Aktif' },
  HADIR: { variant: 'success', label: 'Hadir' },
  VALID: { variant: 'success', label: 'Valid' },
  LUNAS: { variant: 'success', label: 'Lunas' },
  DISETUJUI: { variant: 'success', label: 'Disetujui' },
  MEMENUHI: { variant: 'success', label: 'Memenuhi' },
  TAYANG: { variant: 'success', label: 'Tayang' },
  SELESAI: { variant: 'success', label: 'Selesai' },
  KEMBALI_TEPAT_WAKTU: { variant: 'success', label: 'Kembali Tepat Waktu' },
  TERHUBUNG: { variant: 'success', label: 'Terhubung' },
  ONLINE: { variant: 'success', label: 'Online' },
  DIBEBASKAN: { variant: 'lime', label: 'Dibebaskan' },
  MUTQIN: { variant: 'lime', label: 'Mutqin' },

  TERLAMBAT: { variant: 'warning', label: 'Terlambat' },
  IZIN: { variant: 'warning', label: 'Sedang Izin' },
  SEDANG_IZIN: { variant: 'warning', label: 'Sedang Izin' },
  MENUNGGU: { variant: 'warning', label: 'Menunggu' },
  MENUNGGU_PERSETUJUAN: { variant: 'warning', label: 'Menunggu Persetujuan' },
  MENUNGGU_VERIFIKASI: { variant: 'warning', label: 'Menunggu Verifikasi' },
  DIPROSES: { variant: 'info', label: 'Diproses' },
  SEBAGIAN: { variant: 'warning', label: 'Sebagian' },
  BELUM_TERHUBUNG: { variant: 'warning', label: 'Belum Terhubung' },

  RESIDU: { variant: 'danger', label: 'Residu' },
  BELUM_BAYAR: { variant: 'danger', label: 'Belum Bayar' },
  BELUM_LUNAS: { variant: 'danger', label: 'Belum Lunas' },
  DITOLAK: { variant: 'danger', label: 'Ditolak' },
  VOID: { variant: 'danger', label: 'Void' },
  BELUM_MEMENUHI: { variant: 'danger', label: 'Belum Memenuhi' },
  OFFLINE: { variant: 'danger', label: 'Offline' },

  DIBATALKAN: { variant: 'neutral', label: 'Dibatalkan' },
  DICABUT: { variant: 'neutral', label: 'Dicabut' },
  MUTASI: { variant: 'info', label: 'Mutasi' },
  LULUS: { variant: 'info', label: 'Lulus' },
  DRAF: { variant: 'neutral', label: 'Draf' },
  NON_AKTIF: { variant: 'neutral', label: 'Non-Aktif' },
};

export function getStatusStyle(status: string): StatusStyle {
  const key = (status ?? '').trim().toUpperCase().replace(/\s+/g, '_');
  if (STATUS_MAP[key]) {
    return STATUS_MAP[key];
  }
  return {
    variant: 'neutral',
    label: status || '-',
  };
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-success-bg text-success-text border border-primary/15',
  warning: 'bg-warning-bg text-warning-text border border-warning/20',
  danger: 'bg-critical-bg text-critical-text border border-critical/20',
  info: 'bg-sky-50 text-sky-700 border border-sky-200',
  neutral: 'bg-slate-100 text-slate-700 border border-slate-200',
  lime: 'bg-secondary-soft text-secondary-dark border border-secondary/50',
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  variant?: BadgeVariant;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  variant,
  className = '',
}) => {
  const mapped = getStatusStyle(status);
  const resolvedVariant = variant ?? mapped.variant;
  const resolvedLabel = label ?? mapped.label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${VARIANT_CLASSES[resolvedVariant]} ${className}`}
    >
      {resolvedLabel}
    </span>
  );
};

export interface GenderBadgeProps {
  kategori: KategoriGenderKelas | 'PUTRA' | 'PUTRI' | 'UMUM';
  className?: string;
}

const GENDER_STYLE_MAP: Record<string, { label: string; classes: string }> = {
  PUTRA_SAJA: {
    label: 'PUTRA SAJA',
    classes: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  PUTRA: {
    label: 'PUTRA',
    classes: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  PUTRI_SAJA: {
    label: 'PUTRI SAJA',
    classes: 'bg-pink-50 text-pink-700 border border-pink-200',
  },
  PUTRI: {
    label: 'PUTRI',
    classes: 'bg-pink-50 text-pink-700 border border-pink-200',
  },
  PUTRA_PUTRI: {
    label: 'PUTRA & PUTRI',
    classes: 'bg-success-bg text-success-text border border-primary/20',
  },
  UMUM: {
    label: 'UMUM',
    classes: 'bg-success-bg text-success-text border border-primary/20',
  },
};

export const GenderBadge: React.FC<GenderBadgeProps> = ({
  kategori,
  className = '',
}) => {
  const info = GENDER_STYLE_MAP[kategori] ?? {
    label: kategori,
    classes: 'bg-slate-100 text-slate-700 border border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap ${info.classes} ${className}`}
    >
      {info.label}
    </span>
  );
};
