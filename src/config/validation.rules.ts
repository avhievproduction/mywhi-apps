import type { JenjangFormal, Santri } from '@/types';

export const VALIDATION_DIGITS = {
  NIS: 8,
  NIK: 16,
  KK: 16,
  NISN: 10,
  WA_MIN: 10,
  WA_MAX: 15,
} as const;

export const VALIDATION_LABELS = {
  NIS_VALID: 'NIS: 8 digit (Sesuai)',
  NIK_VALID: 'NIK: 16 digit (Sesuai)',
  KK_VALID: 'No. KK: 16 digit (Sesuai)',
  NISN_VALID: 'NISN: 10 digit (Sesuai)',
  WA_VALID: 'No. WA: Valid (≥ 10 digit)',
} as const;

export const REGEX_RULES = {
  NIS: /^\d{8}$/,
  NIK: /^\d{16}$/,
  KK: /^\d{16}$/,
  NISN: /^\d{10}$/,
  WA: /^\d{10,15}$/,
  ALL_ZERO_16: /^0{16}$/,
} as const;

export interface FieldValidationResult {
  valid: boolean;
  message: string;
}

export function validateNisField(
  nis: string,
  allSantri: Pick<Santri, 'id' | 'nis'>[] = [],
  currentId?: string
): FieldValidationResult {
  const clean = (nis ?? '').trim();
  if (!REGEX_RULES.NIS.test(clean)) {
    return { valid: false, message: 'NIS wajib tepat 8 digit angka' };
  }
  const duplicate = allSantri.some(
    (s) => s.nis === clean && s.id !== currentId
  );
  if (duplicate) {
    return { valid: false, message: 'NIS sudah terdaftar pada santri lain' };
  }
  return { valid: true, message: VALIDATION_LABELS.NIS_VALID };
}

export function validateNikField(nik: string): FieldValidationResult {
  const clean = (nik ?? '').trim();
  if (!REGEX_RULES.NIK.test(clean) || REGEX_RULES.ALL_ZERO_16.test(clean)) {
    return {
      valid: false,
      message: 'NIK wajib tepat 16 digit angka (tidak boleh nol semua)',
    };
  }
  return { valid: true, message: VALIDATION_LABELS.NIK_VALID };
}

export function validateKkField(noKk: string): FieldValidationResult {
  const clean = (noKk ?? '').trim();
  if (!REGEX_RULES.KK.test(clean) || REGEX_RULES.ALL_ZERO_16.test(clean)) {
    return {
      valid: false,
      message: 'No. KK wajib tepat 16 digit angka (tidak boleh nol semua)',
    };
  }
  return { valid: true, message: VALIDATION_LABELS.KK_VALID };
}

export function validateNisnField(
  nisn: string,
  jenjang: JenjangFormal
): FieldValidationResult {
  const clean = (nisn ?? '').trim();
  if (jenjang === 'SMP' || jenjang === 'SMK') {
    if (!REGEX_RULES.NISN.test(clean)) {
      return {
        valid: false,
        message: 'NISN wajib 10 digit untuk jenjang SMP/SMK',
      };
    }
    return { valid: true, message: VALIDATION_LABELS.NISN_VALID };
  }
  if (clean.length > 0 && !REGEX_RULES.NISN.test(clean)) {
    return {
      valid: false,
      message: 'NISN jika diisi harus tepat 10 digit angka',
    };
  }
  return {
    valid: true,
    message: clean.length > 0 ? VALIDATION_LABELS.NISN_VALID : 'Opsional untuk Non-Formal',
  };
}

export function validateWaField(noWa: string): FieldValidationResult {
  const digits = (noWa ?? '').replace(/\D/g, '');
  if (!REGEX_RULES.WA.test(digits)) {
    return {
      valid: false,
      message: 'Nomor WA minimal 10 digit angka (maksimal 15 digit)',
    };
  }
  return { valid: true, message: VALIDATION_LABELS.WA_VALID };
}

export function evaluateSantriResidu(
  santri: Pick<
    Santri,
    | 'id'
    | 'nis'
    | 'nama'
    | 'nik'
    | 'no_kk'
    | 'jenjang_formal'
    | 'nisn'
    | 'no_wa_wali'
    | 'nama_ayah'
    | 'nama_ibu'
    | 'nama_wali'
  >,
  allSantri: Pick<Santri, 'id' | 'nis'>[] = []
): { is_valid: boolean; residu_notes: string[] } {
  const notes: string[] = [];

  if (!santri.nama?.trim()) notes.push('Nama lengkap santri wajib diisi');

  const nisCheck = validateNisField(santri.nis, allSantri, santri.id);
  if (!nisCheck.valid) notes.push(nisCheck.message);

  const nikCheck = validateNikField(santri.nik);
  if (!nikCheck.valid) notes.push('NIK harus tepat 16 digit valid');

  const kkCheck = validateKkField(santri.no_kk);
  if (!kkCheck.valid) notes.push('No. KK harus tepat 16 digit valid');

  const nisnCheck = validateNisnField(santri.nisn, santri.jenjang_formal);
  if (!nisnCheck.valid) notes.push(nisnCheck.message);

  const waCheck = validateWaField(santri.no_wa_wali);
  if (!waCheck.valid) notes.push('Nomor WA Wali minimal 10 digit');

  if (!santri.nama_ayah?.trim() && !santri.nama_wali?.trim()) {
    notes.push('Nama Ayah atau Wali wajib diisi');
  }

  return {
    is_valid: notes.length === 0,
    residu_notes: notes,
  };
}
