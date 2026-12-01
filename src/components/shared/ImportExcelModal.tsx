import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  exportErrorsToExcel,
  generateTemplate,
  parseImport,
  type ExcelImportResult,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import { Button } from './Button';
import { EmptyState } from './Feedback';
import { RadioCardGroup, Stepper, Tabs } from './FormControls';
import { Modal } from './Modal';
import { StatusBadge } from './Badge';

export interface ImportExcelModalProps<T = Record<string, unknown>> {
  open: boolean;
  onClose: () => void;
  title: string;
  templateConfig: ExcelTemplateConfig;
  importSchema: ExcelImportSchema;
  onConfirmImport: (validRows: T[]) => Promise<void> | void;
}

export function ImportExcelModal<T = Record<string, unknown>>({
  open,
  onClose,
  title,
  templateConfig,
  importSchema,
  onConfirmImport,
}: ImportExcelModalProps<T>) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ExcelImportResult<T> | null>(null);
  const [previewTab, setPreviewTab] = useState<'valid' | 'error'>('valid');
  const [mode, setMode] = useState<'skip' | 'strict'>('skip');
  const [parseErr, setParseErr] = useState<string | null>(null);

  const resetAll = () => {
    setStep(0);
    setParsing(false);
    setImporting(false);
    setFileName('');
    setResult(null);
    setPreviewTab('valid');
    setMode('skip');
    setParseErr(null);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseErr(null);
    setParsing(true);
    setFileName(file.name);
    try {
      const parsed = await parseImport<T>(file, importSchema);
      setResult(parsed);
      setPreviewTab(parsed.errorRows.length > 0 && parsed.validRows.length === 0 ? 'error' : 'valid');
      setStep(1);
    } catch (err) {
      setParseErr(
        err instanceof Error ? err.message : 'Gagal membaca berkas Excel.'
      );
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const handleFinish = async () => {
    if (!result) return;
    if (mode === 'strict' && result.errorRows.length > 0) {
      handleClose();
      return;
    }
    if (result.validRows.length === 0) return;

    setImporting(true);
    try {
      await onConfirmImport(result.validRows);
      handleClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      subtitle="Impor data massal dari berkas .xlsx (kolom nama otomatis HURUF KAPITAL)"
      size="xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={handleClose} disabled={importing}>
            Batal
          </Button>
          {step > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={importing}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Kembali
            </Button>
          )}
          {step === 1 && result && (
            <Button
              size="sm"
              disabled={result.stats.totalRows === 0}
              onClick={() => setStep(2)}
            >
              Lanjut Konfirmasi
            </Button>
          )}
          {step === 2 && result && (
            <Button
              size="sm"
              variant={mode === 'strict' && result.errorRows.length > 0 ? 'danger' : 'primary'}
              loading={importing}
              disabled={mode === 'skip' && result.validRows.length === 0}
              onClick={() => void handleFinish()}
            >
              {mode === 'strict' && result.errorRows.length > 0
                ? 'Batalkan Semua Impor'
                : `Impor ${result.validRows.length} Baris Valid`}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <Stepper
          currentStepIndex={step}
          steps={[
            { id: 'upload', title: 'Unggah Berkas', description: 'Pilih file .xlsx' },
            { id: 'preview', title: 'Pratinjau & Validasi', description: 'Cek baris valid/error' },
            { id: 'confirm', title: 'Konfirmasi Impor', description: 'Simpan ke database' },
          ]}
        />

        {step === 0 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-card border border-line bg-canvas p-4">
              <div>
                <p className="text-sm font-bold text-ink">
                  Belum punya format berkas Excel?
                </p>
                <p className="text-xs text-muted">
                  Unduh template resmi lengkap dengan sheet Petunjuk pengisian kolom.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={() => generateTemplate(templateConfig)}
              >
                Unduh Template (.xlsx)
              </Button>
            </div>

            <div
              onClick={() => fileRef.current?.click()}
              className="cursor-pointer rounded-card border-2 border-dashed border-primary/35 bg-hover/30 p-8 text-center hover:border-primary hover:bg-hover/60 transition-colors"
            >
              <FileSpreadsheet className="mx-auto h-10 w-10 text-primary" />
              <p className="mt-3 text-sm font-bold text-ink">
                {parsing
                  ? 'Membaca & memvalidasi berkas...'
                  : 'Klik untuk memilih berkas Excel (.xlsx)'}
              </p>
              <p className="mt-1 text-xs text-muted">
                Sistem otomatis membersihkan spasi, mengubah nama jadi KAPITAL,
                memulihkan nol depan angka, dan mendeteksi duplikat.
              </p>
              <div className="mt-4">
                <Button
                  size="sm"
                  loading={parsing}
                  leftIcon={<Upload className="h-4 w-4" />}
                >
                  Pilih Berkas .xlsx
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleFilePick(e)}
                className="hidden"
              />
            </div>
            {parseErr && (
              <p className="text-xs font-semibold text-critical">{parseErr}</p>
            )}
          </div>
        )}

        {step === 1 && result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-line bg-canvas px-4 py-2.5 text-xs">
              <span>
                Berkas: <strong className="text-ink">{fileName}</strong> • Total:{' '}
                <strong>{result.stats.totalRows}</strong> baris
              </span>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status="VALID"
                  label={`${result.stats.validCount} Baris Valid`}
                />
                {result.stats.errorCount > 0 && (
                  <StatusBadge
                    status="RESIDU"
                    label={`${result.stats.errorCount} Temuan Error`}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Tabs
                items={[
                  {
                    id: 'valid',
                    label: 'Baris Valid',
                    badge: result.validRows.length,
                    icon: <CheckCircle2 className="h-4 w-4 text-success" />,
                  },
                  {
                    id: 'error',
                    label: 'Baris Bermasalah',
                    badge: result.errorRows.length,
                    icon: <XCircle className="h-4 w-4 text-critical" />,
                  },
                ]}
                activeId={previewTab}
                onChange={(id) => setPreviewTab(id as 'valid' | 'error')}
              />

              {result.errorRows.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() =>
                    exportErrorsToExcel(
                      result.errorRows,
                      `Laporan_Error_${fileName || 'Impor'}.xlsx`
                    )
                  }
                >
                  Unduh Laporan Error (.xlsx)
                </Button>
              )}
            </div>

            {previewTab === 'valid' ? (
              result.validRows.length === 0 ? (
                <EmptyState
                  title="Tidak ada baris valid"
                  description="Periksa tab Baris Bermasalah untuk melihat kolom yang perlu diperbaiki."
                />
              ) : (
                <div className="max-h-72 overflow-auto rounded-card border border-line">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-canvas border-b border-line">
                      <tr>
                        <th className="px-3 py-2 font-bold text-muted">#</th>
                        {importSchema.columns.map((c) => (
                          <th key={c.key} className="px-3 py-2 font-bold text-muted whitespace-nowrap">
                            {c.header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hover">
                      {result.validRows.slice(0, 50).map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-muted">{idx + 1}</td>
                          {importSchema.columns.map((c) => (
                            <td key={c.key} className="px-3 py-2 text-ink whitespace-nowrap">
                              {String((row as Record<string, unknown>)[c.key] ?? '-')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : result.errorRows.length === 0 ? (
              <EmptyState
                title="Tidak ada error!"
                description="Seluruh baris pada berkas Excel lolos validasi."
                icon={<CheckCircle2 className="h-6 w-6 text-success" />}
              />
            ) : (
              <div className="max-h-72 overflow-auto rounded-card border border-line">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-critical-bg/60 border-b border-line">
                    <tr>
                      <th className="px-3 py-2 font-bold text-ink">Baris Excel</th>
                      <th className="px-3 py-2 font-bold text-ink">Kolom</th>
                      <th className="px-3 py-2 font-bold text-ink">Nilai Asli</th>
                      <th className="px-3 py-2 font-bold text-ink">Alasan Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hover">
                    {result.errorRows.map((err, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-mono font-bold text-critical">
                          Baris {err.barisExcel}
                        </td>
                        <td className="px-3 py-2 font-semibold">{err.kolom}</td>
                        <td className="px-3 py-2 font-mono text-muted">
                          {err.nilaiAsli || '(kosong)'}
                        </td>
                        <td className="px-3 py-2 text-critical-text">{err.pesan}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {step === 2 && result && (
          <div className="space-y-4">
            <div className="rounded-card border border-line bg-canvas p-4 text-sm space-y-1">
              <p>
                Siap memproses <strong className="text-primary">{result.validRows.length}</strong>{' '}
                baris data valid dari berkas <strong>{fileName}</strong>.
              </p>
              {result.errorRows.length > 0 && (
                <p className="text-xs text-warning-text">
                  Terdapat {result.errorRows.length} temuan error pada baris bermasalah.
                </p>
              )}
            </div>

            <RadioCardGroup
              name="import_mode"
              value={mode}
              onChange={(v) => setMode(v as 'skip' | 'strict')}
              options={[
                {
                  value: 'skip',
                  title: 'Lewati Baris Error & Impor Valid',
                  description: `Hanya ${result.validRows.length} baris valid yang disimpan; baris error dilewati.`,
                  badge: 'Disarankan',
                },
                {
                  value: 'strict',
                  title: 'Batalkan Semua Bila Ada Error',
                  description:
                    result.errorRows.length > 0
                      ? 'Ada error: seluruh proses impor akan dibatalkan.'
                      : 'Tidak ada error: semua data siap diimpor.',
                },
              ]}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
