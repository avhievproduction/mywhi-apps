import React, { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import {
  formatRupiah,
  formatTanggalInput,
  parseTanggalInput,
  terbilang,
} from '@/utils/formatters';
import { ValidationFeedback } from './FormControls';

// 1. DateInput (tampilan dd/mm/yyyy + pemilih kalender)
export interface DateInputProps {
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  requiredMark?: boolean;
  disabled?: boolean;
  helperText?: string;
  error?: string;
}

export const DateInput: React.FC<DateInputProps> = ({
  label,
  value,
  onChange,
  requiredMark,
  disabled = false,
  helperText = 'Format: dd/mm/yyyy (contoh: 01/12/2026)',
  error,
}) => {
  const [text, setText] = useState(() => (value ? formatTanggalInput(value) : ''));
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setText(value ? formatTanggalInput(value) : '');
  }, [value]);

  const handleTextChange = (raw: string) => {
    setText(raw);
    if (!raw.trim()) {
      setLocalError(null);
      onChange('');
      return;
    }
    const parsed = parseTanggalInput(raw);
    if (parsed) {
      setLocalError(null);
      onChange(parsed);
    } else if (raw.length >= 10) {
      setLocalError('Format tanggal tidak valid. Gunakan dd/mm/yyyy.');
    }
  };

  const activeError = error || localError || undefined;

  return (
    <div className="w-full">
      {label && (
        <label className="mb-1.5 block text-sm font-semibold text-ink">
          {label}
          {requiredMark && <span className="ml-1 text-critical">*</span>}
        </label>
      )}
      <div className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={text}
            disabled={disabled}
            placeholder="dd/mm/yyyy"
            maxLength={10}
            onChange={(e) => handleTextChange(e.target.value)}
            className={`min-h-[44px] w-full rounded-base border-[1.5px] bg-card pl-9 pr-3 py-2.5 text-sm text-ink focus:outline-none focus:shadow-focus ${
              activeError
                ? 'border-critical focus:border-critical'
                : 'border-line focus:border-primary'
            }`}
          />
        </div>
        <input
          type="date"
          aria-label={label ? `Pilih tanggal ${label}` : 'Pilih tanggal'}
          value={value || ''}
          disabled={disabled}
          onChange={(e) => {
            setLocalError(null);
            onChange(e.target.value);
          }}
          className="min-h-[44px] w-[46px] shrink-0 cursor-pointer rounded-base border-[1.5px] border-line bg-card px-2 text-xs text-ink focus:border-primary focus:outline-none"
        />
      </div>
      <ValidationFeedback
        state={activeError ? 'invalid' : 'neutral'}
        message={activeError}
        helperText={helperText}
      />
    </div>
  );
};

// 2. DateTimeInput (dd/mm/yyyy + HH:mm WIB)
export interface DateTimeInputProps {
  label?: string;
  dateValue: string; // YYYY-MM-DD
  timeValue: string; // HH:mm
  onChange: (dateIso: string, timeHHmm: string) => void;
  requiredMark?: boolean;
  disabled?: boolean;
}

export const DateTimeInput: React.FC<DateTimeInputProps> = ({
  label,
  dateValue,
  timeValue,
  onChange,
  requiredMark,
  disabled = false,
}) => (
  <div className="w-full space-y-1.5">
    {label && (
      <label className="block text-sm font-semibold text-ink">
        {label}
        {requiredMark && <span className="ml-1 text-critical">*</span>}
      </label>
    )}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <div className="sm:col-span-2">
        <DateInput
          value={dateValue}
          onChange={(d) => onChange(d, timeValue)}
          disabled={disabled}
          helperText=""
        />
      </div>
      <div className="relative flex items-center">
        <Clock className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
        <input
          type="time"
          value={timeValue}
          disabled={disabled}
          onChange={(e) => onChange(dateValue, e.target.value)}
          className="min-h-[44px] w-full rounded-base border-[1.5px] border-line bg-card pl-9 pr-12 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:shadow-focus"
        />
        <span className="pointer-events-none absolute right-3 text-xs font-bold text-muted">
          WIB
        </span>
      </div>
    </div>
  </div>
);

// 3. DateRangeInput
export interface DateRangeInputProps {
  startDate: string;
  endDate: string;
  onChange: (start: string, end: string) => void;
  labelStart?: string;
  labelEnd?: string;
}

export const DateRangeInput: React.FC<DateRangeInputProps> = ({
  startDate,
  endDate,
  onChange,
  labelStart = 'Dari Tanggal',
  labelEnd = 'Sampai Tanggal',
}) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <DateInput
      label={labelStart}
      value={startDate}
      onChange={(v) => onChange(v, endDate)}
      helperText=""
    />
    <DateInput
      label={labelEnd}
      value={endDate}
      onChange={(v) => onChange(startDate, v)}
      helperText=""
    />
  </div>
);

// 4. CurrencyInput (auto Rp + Terbilang)
export interface CurrencyInputProps {
  label?: string;
  value: number;
  onChange: (nominal: number) => void;
  requiredMark?: boolean;
  disabled?: boolean;
  showTerbilang?: boolean;
  error?: string;
  placeholder?: string;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  label,
  value,
  onChange,
  requiredMark,
  disabled = false,
  showTerbilang = true,
  error,
  placeholder = '0',
}) => {
  const formatted =
    value > 0
      ? value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
      : '';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '');
    const num = digits ? Number(digits) : 0;
    onChange(Number.isFinite(num) ? num : 0);
  };

  return (
    <div className="w-full">
      {label && (
        <label className="mb-1.5 block text-sm font-semibold text-ink">
          {label}
          {requiredMark && <span className="ml-1 text-critical">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-sm font-bold text-primary">
          Rp
        </span>
        <input
          type="text"
          inputMode="numeric"
          value={formatted}
          disabled={disabled}
          placeholder={placeholder}
          onChange={handleChange}
          className={`min-h-[44px] w-full rounded-base border-[1.5px] bg-card pl-11 pr-3.5 py-2.5 text-sm font-bold text-ink focus:outline-none focus:shadow-focus ${
            error
              ? 'border-critical focus:border-critical'
              : 'border-line focus:border-primary'
          }`}
        />
      </div>
      {error && <p className="mt-1 text-xs font-semibold text-critical">{error}</p>}
      {showTerbilang && !error && (
        <p className="mt-1 text-xs italic text-muted">
          Terbilang: <span className="font-medium text-ink">{terbilang(value)}</span>
        </p>
      )}
    </div>
  );
};

// 5. MoneyText
export interface MoneyTextProps {
  amount: number;
  className?: string;
  tone?: 'default' | 'primary' | 'danger' | 'muted';
}

export const MoneyText: React.FC<MoneyTextProps> = ({
  amount,
  className = '',
  tone = 'default',
}) => {
  const toneClass =
    tone === 'primary'
      ? 'text-primary'
      : tone === 'danger'
        ? 'text-critical'
        : tone === 'muted'
          ? 'text-muted'
          : 'text-ink';

  return (
    <span className={`font-bold tabular-nums ${toneClass} ${className}`}>
      {formatRupiah(amount)}
    </span>
  );
};
