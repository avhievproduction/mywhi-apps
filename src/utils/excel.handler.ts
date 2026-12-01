import * as XLSX from 'xlsx';
import {
  normalizeWA,
  parseTanggalInput,
  toUpperName,
} from './formatters';

export type ExcelColumnKind =
  | 'string'
  | 'upper_name'
  | 'wa'
  | 'date_id'
  | 'digits'
  | 'number'
  | 'enum';

export interface ExcelColumnSchema {
  key: string;
  header: string;
  kind: ExcelColumnKind;
  required?: boolean;
  example?: string | number;
  description?: string;
  width?: number;
  exactDigits?: number;
  padLeadingZerosUpTo?: number; // e.g., recover up to 2 stripped leading zeros
  enumValues?: string[];
  validate?: (value: unknown, row: Record<string, unknown>) => string | null;
}

export interface ExcelTemplateConfig {
  fileName: string;
  sheetName?: string;
  columns: ExcelColumnSchema[];
  sampleRows?: Record<string, unknown>[];
}

export interface ExcelImportSchema {
  columns: ExcelColumnSchema[];
  uniqueKeys?: string[]; // detect duplicates inside uploaded Excel
}

export interface ExcelImportError {
  barisExcel: number; // 1-based Excel row (header = 1, first data = 2)
  kolom: string;
  nilaiAsli: string;
  pesan: string;
}

export interface ExcelImportResult<T = Record<string, unknown>> {
  validRows: T[];
  errorRows: ExcelImportError[];
  stats: {
    totalRows: number;
    validCount: number;
    errorCount: number;
    duplicateCount: number;
  };
}

export interface ExcelExportConfig<T = Record<string, unknown>> {
  fileName: string;
  sheetName?: string;
  columns: Array<{
    key: string;
    header: string;
    width?: number;
    formatter?: (row: T) => string | number;
  }>;
  rows: T[];
}

function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial <= 0) return null;
  const parsed = XLSX.SSF.parse_date_code(serial);
  if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null;
  const y = String(parsed.y).padStart(4, '0');
  const m = String(parsed.m).padStart(2, '0');
  const d = String(parsed.d).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseExcelDateToIso(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return excelSerialToIso(raw);
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const idParsed = parseTanggalInput(str);
  if (idParsed) return idParsed;
  // Try dd-mm-yyyy
  const dashMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(str);
  if (dashMatch) {
    return parseTanggalInput(`${dashMatch[1]}/${dashMatch[2]}/${dashMatch[3]}`);
  }
  return null;
}

export function generateTemplate(config: ExcelTemplateConfig): void {
  const wb = XLSX.utils.book_new();
  const headers = config.columns.map((c) => c.header);
  const exampleRow =
    config.sampleRows && config.sampleRows.length > 0
      ? config.sampleRows.map((row) =>
          config.columns.map((col) => row[col.key] ?? col.example ?? '')
        )
      : [config.columns.map((c) => c.example ?? '')];

  const mainSheet = XLSX.utils.aoa_to_sheet([headers, ...exampleRow]);
  mainSheet['!cols'] = config.columns.map((c) => ({
    wch: c.width ?? Math.max(18, c.header.length + 4),
  }));
  XLSX.utils.book_append_sheet(wb, mainSheet, config.sheetName ?? 'Data');

  // Petunjuk Sheet
  const guideHeaders = ['Nama Kolom', 'Wajib', 'Aturan Format', 'Contoh'];
  const guideRows = config.columns.map((col) => [
    col.header,
    col.required ? 'WAJIB' : 'Opsional',
    col.description ??
      (col.kind === 'upper_name'
        ? 'Otomatis dikonversi ke HURUF KAPITAL penuh'
        : col.kind === 'date_id'
          ? 'Format dd/mm/yyyy (contoh: 01/12/2026)'
          : col.kind === 'wa'
            ? 'Minimal 10 digit angka (08... atau 628...)'
            : col.exactDigits
              ? `Tepat ${col.exactDigits} digit angka`
              : col.enumValues
                ? `Pilihan: ${col.enumValues.join(' / ')}`
                : 'Teks bebas'),
    String(col.example ?? ''),
  ]);
  const guideSheet = XLSX.utils.aoa_to_sheet([guideHeaders, ...guideRows]);
  guideSheet['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 48 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, guideSheet, 'Petunjuk');

  const fileName = config.fileName.endsWith('.xlsx')
    ? config.fileName
    : `${config.fileName}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export async function parseImport<T = Record<string, unknown>>(
  input: File | ArrayBuffer,
  schema: ExcelImportSchema
): Promise<ExcelImportResult<T>> {
  const buffer =
    input instanceof ArrayBuffer ? input : await input.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      validRows: [],
      errorRows: [
        {
          barisExcel: 1,
          kolom: 'Berkas',
          nilaiAsli: '',
          pesan: 'Sheet Excel tidak ditemukan.',
        },
      ],
      stats: { totalRows: 0, validCount: 0, errorCount: 1, duplicateCount: 0 },
    };
  }

  const sheet = wb.Sheets[firstSheetName]!;
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });

  if (rawMatrix.length < 2) {
    return {
      validRows: [],
      errorRows: [],
      stats: { totalRows: 0, validCount: 0, errorCount: 0, duplicateCount: 0 },
    };
  }

  const headerRow = (rawMatrix[0] ?? []).map((h) => String(h ?? '').trim());
  const colIndexByKey = new Map<string, number>();
  for (const col of schema.columns) {
    const idx = headerRow.findIndex(
      (h) =>
        h.toLowerCase() === col.header.toLowerCase() ||
        h.toLowerCase() === col.key.toLowerCase()
    );
    if (idx >= 0) {
      colIndexByKey.set(col.key, idx);
    }
  }

  const validRows: T[] = [];
  const errorRows: ExcelImportError[] = [];
  const seenUnique = new Map<string, Set<string>>();
  schema.uniqueKeys?.forEach((k) => seenUnique.set(k, new Set()));

  let totalRows = 0;
  let duplicateCount = 0;

  for (let r = 1; r < rawMatrix.length; r++) {
    const rowArr = rawMatrix[r] ?? [];
    const isCompletelyEmpty = rowArr.every(
      (cell) => String(cell ?? '').trim() === ''
    );
    if (isCompletelyEmpty) continue;

    totalRows++;
    const barisExcel = r + 1;
    const parsedRow: Record<string, unknown> = {};
    let rowHasError = false;

    for (const col of schema.columns) {
      const idx = colIndexByKey.get(col.key);
      const rawCell = idx !== undefined ? rowArr[idx] : '';
      const rawStr = String(rawCell ?? '').trim();

      if (col.required && rawStr === '') {
        errorRows.push({
          barisExcel,
          kolom: col.header,
          nilaiAsli: rawStr,
          pesan: `${col.header} wajib diisi.`,
        });
        rowHasError = true;
        continue;
      }

      if (rawStr === '') {
        parsedRow[col.key] = col.kind === 'number' ? 0 : '';
        continue;
      }

      switch (col.kind) {
        case 'upper_name': {
          parsedRow[col.key] = toUpperName(rawStr);
          break;
        }
        case 'wa': {
          const wa = normalizeWA(rawStr);
          if (!/^\d{10,15}$/.test(wa)) {
            errorRows.push({
              barisExcel,
              kolom: col.header,
              nilaiAsli: rawStr,
              pesan: 'Nomor WA minimal 10 digit angka (maksimal 15).',
            });
            rowHasError = true;
          } else {
            parsedRow[col.key] = wa;
          }
          break;
        }
        case 'date_id': {
          const iso = parseExcelDateToIso(rawCell);
          if (!iso) {
            errorRows.push({
              barisExcel,
              kolom: col.header,
              nilaiAsli: rawStr,
              pesan: 'Format tanggal tidak valid (gunakan dd/mm/yyyy).',
            });
            rowHasError = true;
          } else {
            parsedRow[col.key] = iso;
          }
          break;
        }
        case 'digits': {
          let digits = rawStr.replace(/\D/g, '');
          const targetLen = col.exactDigits;
          const recoverMax = col.padLeadingZerosUpTo ?? 2;
          if (
            targetLen &&
            digits.length < targetLen &&
            digits.length >= targetLen - recoverMax &&
            typeof rawCell === 'number'
          ) {
            digits = digits.padStart(targetLen, '0');
          }
          if (targetLen && digits.length !== targetLen) {
            errorRows.push({
              barisExcel,
              kolom: col.header,
              nilaiAsli: rawStr,
              pesan: `Harus tepat ${targetLen} digit angka.`,
            });
            rowHasError = true;
          } else {
            parsedRow[col.key] = digits;
          }
          break;
        }
        case 'number': {
          const num = Number(rawStr.replace(/[^\d.-]/g, ''));
          if (!Number.isFinite(num)) {
            errorRows.push({
              barisExcel,
              kolom: col.header,
              nilaiAsli: rawStr,
              pesan: 'Harus berupa angka yang valid.',
            });
            rowHasError = true;
          } else {
            parsedRow[col.key] = num;
          }
          break;
        }
        case 'enum': {
          const upper = rawStr.toUpperCase();
          if (col.enumValues && !col.enumValues.includes(upper)) {
            errorRows.push({
              barisExcel,
              kolom: col.header,
              nilaiAsli: rawStr,
              pesan: `Nilai harus salah satu dari: ${col.enumValues.join(', ')}`,
            });
            rowHasError = true;
          } else {
            parsedRow[col.key] = upper;
          }
          break;
        }
        default: {
          parsedRow[col.key] = rawStr;
          break;
        }
      }

      if (!rowHasError && col.validate) {
        const customErr = col.validate(parsedRow[col.key], parsedRow);
        if (customErr) {
          errorRows.push({
            barisExcel,
            kolom: col.header,
            nilaiAsli: rawStr,
            pesan: customErr,
          });
          rowHasError = true;
        }
      }
    }

    // Check internal duplicate keys inside the same file
    if (!rowHasError && schema.uniqueKeys) {
      for (const uk of schema.uniqueKeys) {
        const val = String(parsedRow[uk] ?? '').trim();
        if (!val) continue;
        const set = seenUnique.get(uk)!;
        if (set.has(val)) {
          const colDef = schema.columns.find((c) => c.key === uk);
          errorRows.push({
            barisExcel,
            kolom: colDef?.header ?? uk,
            nilaiAsli: val,
            pesan: `Duplikat di dalam file Excel (${val}).`,
          });
          rowHasError = true;
          duplicateCount++;
        } else {
          set.add(val);
        }
      }
    }

    if (!rowHasError) {
      validRows.push(parsedRow as T);
    }
  }

  return {
    validRows,
    errorRows,
    stats: {
      totalRows,
      validCount: validRows.length,
      errorCount: errorRows.length,
      duplicateCount,
    },
  };
}

export function exportToExcel<T = Record<string, unknown>>(
  config: ExcelExportConfig<T>
): void {
  const wb = XLSX.utils.book_new();
  const headers = config.columns.map((c) => c.header);
  const body = config.rows.map((row) =>
    config.columns.map((col) =>
      col.formatter
        ? col.formatter(row)
        : ((row as Record<string, unknown>)[col.key] ?? '')
    )
  );
  const ws = XLSX.utils.aoa_to_sheet([headers, ...body]);
  ws['!cols'] = config.columns.map((c) => ({
    wch: c.width ?? Math.max(16, c.header.length + 4),
  }));
  XLSX.utils.book_append_sheet(wb, ws, config.sheetName ?? 'Data');
  const fileName = config.fileName.endsWith('.xlsx')
    ? config.fileName
    : `${config.fileName}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export function exportErrorsToExcel(
  errorRows: ExcelImportError[],
  fileName = 'Laporan_Error_Impor.xlsx'
): void {
  exportToExcel<ExcelImportError>({
    fileName,
    sheetName: 'Error Impor',
    columns: [
      { key: 'barisExcel', header: 'Baris Excel', width: 14 },
      { key: 'kolom', header: 'Kolom', width: 22 },
      { key: 'nilaiAsli', header: 'Nilai Asli', width: 24 },
      { key: 'pesan', header: 'Keterangan Error', width: 48 },
    ],
    rows: errorRows,
  });
}
