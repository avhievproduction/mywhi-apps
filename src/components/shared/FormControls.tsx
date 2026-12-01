import React, { useEffect, useState } from 'react';
import { CheckCircle2, Search, X, XCircle } from 'lucide-react';
import { toUpperName } from '@/utils/formatters';
import { Button } from './Button';

const BASE_INPUT_CLASSES =
  'w-full rounded-base bg-card border-[1.5px] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 transition-all focus:outline-none focus:shadow-focus disabled:bg-canvas disabled:text-muted disabled:cursor-not-allowed min-h-[44px]';

function getBorderClass(state?: 'valid' | 'invalid' | 'neutral'): string {
  if (state === 'invalid') {
    return 'border-critical focus:border-critical';
  }
  if (state === 'valid') {
    return 'border-primary focus:border-primary';
  }
  return 'border-line focus:border-primary';
}

export interface ValidationFeedbackProps {
  state?: 'valid' | 'invalid' | 'neutral';
  message?: string;
  helperText?: string;
}

export const ValidationFeedback: React.FC<ValidationFeedbackProps> = ({
  state = 'neutral',
  message,
  helperText,
}) => {
  if (message) {
    if (state === 'valid') {
      return (
        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{message}</span>
        </p>
      );
    }
    if (state === 'invalid') {
      return (
        <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-critical">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{message}</span>
        </p>
      );
    }
    return <p className="mt-1 text-xs text-muted">{message}</p>;
  }
  if (helperText) {
    return <p className="mt-1 text-xs text-muted">{helperText}</p>;
  }
  return null;
};

// 1. Input
export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  requiredMark?: boolean;
  validationState?: 'valid' | 'invalid' | 'neutral';
  validationMessage?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  autoUppercase?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  requiredMark,
  validationState = 'neutral',
  validationMessage,
  helperText,
  leftIcon,
  rightElement,
  autoUppercase = false,
  className = '',
  id,
  onChange,
  ...props
}) => {
  const inputId = id ?? (label ? `inp-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (autoUppercase) {
      e.target.value = toUpperName(e.target.value);
    }
    onChange?.(e);
  };

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          {label}
          {requiredMark && <span className="ml-1 text-critical">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-muted">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          onChange={handleChange}
          className={`${BASE_INPUT_CLASSES} ${getBorderClass(validationState)} ${
            leftIcon ? 'pl-10' : ''
          } ${rightElement ? 'pr-10' : ''} ${
            autoUppercase ? 'uppercase' : ''
          } ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>
      <ValidationFeedback
        state={validationState}
        message={validationMessage}
        helperText={helperText}
      />
    </div>
  );
};

// 2. Select
export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  requiredMark?: boolean;
  options: SelectOption[];
  placeholder?: string;
  validationState?: 'valid' | 'invalid' | 'neutral';
  validationMessage?: string;
  helperText?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  requiredMark,
  options,
  placeholder,
  validationState = 'neutral',
  validationMessage,
  helperText,
  className = '',
  id,
  ...props
}) => {
  const selectId = id ?? (label ? `sel-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          {label}
          {requiredMark && <span className="ml-1 text-critical">*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={`${BASE_INPUT_CLASSES} ${getBorderClass(validationState)} ${className}`}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      <ValidationFeedback
        state={validationState}
        message={validationMessage}
        helperText={helperText}
      />
    </div>
  );
};

// 3. Textarea
export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  requiredMark?: boolean;
  validationState?: 'valid' | 'invalid' | 'neutral';
  validationMessage?: string;
  helperText?: string;
}

export const Textarea: React.FC<TextareaProps> = ({
  label,
  requiredMark,
  validationState = 'neutral',
  validationMessage,
  helperText,
  className = '',
  id,
  rows = 3,
  ...props
}) => {
  const areaId = id ?? (label ? `txt-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={areaId}
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          {label}
          {requiredMark && <span className="ml-1 text-critical">*</span>}
        </label>
      )}
      <textarea
        id={areaId}
        rows={rows}
        className={`${BASE_INPUT_CLASSES} ${getBorderClass(validationState)} min-h-[88px] ${className}`}
        {...props}
      />
      <ValidationFeedback
        state={validationState}
        message={validationMessage}
        helperText={helperText}
      />
    </div>
  );
};

// 4. Checkbox
export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  label,
  description,
  className = '',
  ...props
}) => (
  <label
    className={`inline-flex min-h-[44px] cursor-pointer items-start gap-2.5 select-none ${className}`}
  >
    <input
      type="checkbox"
      className="mt-1 h-4 w-4 rounded border-line text-primary accent-primary focus:ring-2 focus:ring-secondary/40"
      {...props}
    />
    <span className="leading-snug">
      <span className="block text-sm font-semibold text-ink">{label}</span>
      {description && (
        <span className="block text-xs text-muted">{description}</span>
      )}
    </span>
  </label>
);

// 5. RadioCard
export interface RadioCardOption {
  value: string;
  title: string;
  description?: string;
  badge?: string;
}

export interface RadioCardGroupProps {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioCardOption[];
  columns?: 1 | 2 | 3;
}

export const RadioCardGroup: React.FC<RadioCardGroupProps> = ({
  name,
  value,
  onChange,
  options,
  columns = 2,
}) => {
  const colsClass =
    columns === 1
      ? 'grid-cols-1'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div className={`grid gap-3 ${colsClass}`}>
      {options.map((opt) => {
        const checked = value === opt.value;
        return (
          <label
            key={opt.value}
            className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-card border-[1.5px] p-3.5 transition-all ${
              checked
                ? 'border-primary bg-hover/60 shadow-sm'
                : 'border-line bg-card hover:border-primary/40'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={checked}
              onChange={() => onChange(opt.value)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink">{opt.title}</span>
                {opt.badge && (
                  <span className="rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-bold text-secondary-dark">
                    {opt.badge}
                  </span>
                )}
              </div>
              {opt.description && (
                <p className="mt-0.5 text-xs text-muted">{opt.description}</p>
              )}
            </div>
          </label>
        );
      })}
    </div>
  );
};

// 6. Switch
export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="inline-flex min-h-[44px] items-center gap-3 text-left disabled:opacity-50"
  >
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-primary' : 'bg-line'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </span>
    {(label || description) && (
      <span>
        {label && <span className="block text-sm font-semibold text-ink">{label}</span>}
        {description && (
          <span className="block text-xs text-muted">{description}</span>
        )}
      </span>
    )}
  </button>
);

// 7. SearchInput (debounced)
export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  delayMs?: number;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Cari data...',
  delayMs = 250,
  className = '',
}) => {
  const [local, setLocal] = useState(value);

  useEffect(() => {
    setLocal(value);
  }, [value]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (local !== value) {
        onChange(local);
      }
    }, delayMs);
    return () => clearTimeout(t);
  }, [local, delayMs, onChange, value]);

  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
      <input
        type="search"
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={placeholder}
        className={`${BASE_INPUT_CLASSES} border-line pl-9 pr-9 focus:border-primary`}
      />
      {local && (
        <button
          type="button"
          onClick={() => {
            setLocal('');
            onChange('');
          }}
          aria-label="Bersihkan pencarian"
          className="absolute right-2.5 rounded-full p-1 text-muted hover:bg-hover hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

// 8. FilterChip
export interface FilterChipProps {
  label: string;
  active: boolean;
  count?: number;
  onClick: () => void;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  active,
  count,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-base border px-3 py-1.5 text-xs font-semibold transition-all ${
      active
        ? 'border-primary bg-primary text-white shadow-sm'
        : 'border-line bg-card text-ink hover:bg-hover'
    }`}
  >
    <span>{label}</span>
    {typeof count === 'number' && (
      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
          active ? 'bg-white/20 text-white' : 'bg-hover text-primary'
        }`}
      >
        {count}
      </span>
    )}
  </button>
);

// 9. Tabs & SubTabs
export interface TabItem {
  id: string;
  label: string;
  badge?: number | string;
  icon?: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  items,
  activeId,
  onChange,
  className = '',
}) => (
  <div
    role="tablist"
    className={`flex gap-1 overflow-x-auto border-b border-line pb-px ${className}`}
  >
    {items.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            active
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.badge !== undefined && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                active
                  ? 'bg-primary/10 text-primary'
                  : 'bg-hover text-muted'
              }`}
            >
              {tab.badge}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export const SubTabs: React.FC<TabsProps> = ({
  items,
  activeId,
  onChange,
  className = '',
}) => (
  <div
    role="tablist"
    className={`inline-flex flex-wrap gap-1.5 rounded-card bg-hover/70 p-1 ${className}`}
  >
    {items.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-base px-3.5 py-1.5 text-xs font-bold transition-all ${
            active
              ? 'bg-card text-primary shadow-sm'
              : 'text-muted hover:text-ink'
          }`}
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.badge !== undefined && (
            <span className="rounded-full bg-secondary-soft px-1.5 py-0.5 text-[10px] text-secondary-dark">
              {tab.badge}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

// 10. Stepper
export interface StepperStep {
  id: string;
  title: string;
  description?: string;
}

export interface StepperProps {
  steps: StepperStep[];
  currentStepIndex: number;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStepIndex,
}) => (
  <ol className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
    {steps.map((step, idx) => {
      const isDone = idx < currentStepIndex;
      const isCurrent = idx === currentStepIndex;
      return (
        <li
          key={step.id}
          className="flex flex-1 items-center gap-2.5"
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
              isDone
                ? 'bg-primary text-white'
                : isCurrent
                  ? 'bg-secondary text-tertiary ring-4 ring-secondary/30'
                  : 'bg-hover text-muted'
            }`}
          >
            {isDone ? '✓' : idx + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`truncate text-xs font-bold ${
                isCurrent || isDone ? 'text-ink' : 'text-muted'
              }`}
            >
              {step.title}
            </p>
            {step.description && (
              <p className="truncate text-[11px] text-muted">{step.description}</p>
            )}
          </div>
          {idx < steps.length - 1 && (
            <div className="hidden h-0.5 flex-1 bg-line sm:block" />
          )}
        </li>
      );
    })}
  </ol>
);

// 11. StepWizard (TAMBAHAN Prompt 1)
export interface StepWizardProps {
  steps: Array<StepperStep & { content: React.ReactNode }>;
  currentStep: number;
  onStepChange: (nextStep: number) => void;
  onFinish?: () => void;
  canProceed?: boolean;
  finishLabel?: string;
  loading?: boolean;
}

export const StepWizard: React.FC<StepWizardProps> = ({
  steps,
  currentStep,
  onStepChange,
  onFinish,
  canProceed = true,
  finishLabel = 'Selesai & Simpan',
  loading = false,
}) => {
  const isLast = currentStep >= steps.length - 1;
  const active = steps[currentStep];

  return (
    <div className="space-y-5">
      <Stepper steps={steps} currentStepIndex={currentStep} />
      <div className="rounded-card border border-line bg-card p-5 shadow-card">
        {active?.content}
      </div>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          disabled={currentStep === 0 || loading}
          onClick={() => onStepChange(Math.max(0, currentStep - 1))}
        >
          Kembali
        </Button>
        {isLast ? (
          <Button
            variant="primary"
            disabled={!canProceed}
            loading={loading}
            onClick={onFinish}
          >
            {finishLabel}
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={!canProceed}
            onClick={() =>
              onStepChange(Math.min(steps.length - 1, currentStep + 1))
            }
          >
            Lanjut
          </Button>
        )}
      </div>
    </div>
  );
};

// 12. KeyboardShortcutHint (TAMBAHAN Prompt 1)
export interface KeyboardShortcutHintProps {
  keys: string[];
  label?: string;
  className?: string;
}

export const KeyboardShortcutHint: React.FC<KeyboardShortcutHintProps> = ({
  keys,
  label,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-1.5 text-xs text-muted ${className}`}>
    <span className="inline-flex items-center gap-0.5">
      {keys.map((k, idx) => (
        <kbd
          key={idx}
          className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink shadow-sm"
        >
          {k}
        </kbd>
      ))}
    </span>
    {label && <span>{label}</span>}
  </span>
);
