import { describe, expect, it } from 'vitest';
import {
  ADMIN_MENU_ITEMS,
  canAccessPath,
  filterByRoleScope,
  filterKelasByAkademikRole,
  getMenuForRole,
  getRoleConfig,
  ROLE_CONFIGS,
} from './rbac.config';
import { evaluateSantriResidu, VALIDATION_LABELS } from './validation.rules';
import { LocalStorageAdapter } from '@/repositories/local.adapter';
import type { AdminRole } from '@/types';

describe('RBAC, Validasi Santri & LocalAdapter', () => {
  it('menyediakan 15 role admin dan UnitSwitcher hanya untuk 3 role *_UMUM', () => {
    const roles = Object.keys(ROLE_CONFIGS) as AdminRole[];
    expect(roles).toHaveLength(15);

    const switcherRoles = roles.filter((r) => getRoleConfig(r).needsUnitSwitcher);
    expect(switcherRoles.sort()).toEqual([
      'KEAMANAN_UMUM',
      'PEMBAYARAN_UMUM',
      'TABUNGAN_UMUM',
    ]);
  });

  it('tidak menyertakan menu Survei Pertanyaan (PRD 3.2)', () => {
    const hasSurvei = ADMIN_MENU_ITEMS.some((m) =>
      m.label.toLowerCase().includes('survei')
    );
    expect(hasSurvei).toBe(false);
  });

  it('memisahkan akses menu & route antar role dengan ketat', () => {
    expect(canAccessPath('PEMBAYARAN_PUTRA', '/admin/pembayaran/kasir')).toBe(true);
    expect(canAccessPath('PEMBAYARAN_PUTRA', '/admin/tabungan/nasabah')).toBe(false);
    expect(canAccessPath('ADMIN_DATA_MASTER', '/admin/master/santri')).toBe(true);
    expect(canAccessPath('ADMIN_DATA_MASTER', '/admin/pembayaran/kasir')).toBe(false);
    expect(getMenuForRole('ADMIN_INFORMASI').some((m) => m.group === 'INFORMASI')).toBe(true);
  });

  it('mengisolasi data PUTRA vs PUTRI melalui filterByRoleScope', () => {
    const records = [
      { id: '1', unit_gender: 'PUTRA' as const },
      { id: '2', unit_gender: 'PUTRI' as const },
    ];
    expect(filterByRoleScope(records, 'PEMBAYARAN_PUTRA')).toEqual([records[0]]);
    expect(filterByRoleScope(records, 'PEMBAYARAN_PUTRI')).toEqual([records[1]]);
    expect(filterByRoleScope(records, 'PEMBAYARAN_UMUM', 'PUTRA')).toEqual([records[0]]);
    expect(filterByRoleScope(records, 'PEMBAYARAN_UMUM', 'PUTRI')).toEqual([records[1]]);
  });

  it('mengizinkan kelas campuran PUTRA_PUTRI untuk Akademik Putra & Putri', () => {
    const kelas = [
      { id: '1', kategori_gender: 'PUTRA_SAJA' as const },
      { id: '2', kategori_gender: 'PUTRI_SAJA' as const },
      { id: '3', kategori_gender: 'PUTRA_PUTRI' as const },
    ];
    expect(filterKelasByAkademikRole(kelas, 'AKADEMIK_PUTRA').map((k) => k.id)).toEqual([
      '1',
      '3',
    ]);
    expect(filterKelasByAkademikRole(kelas, 'AKADEMIK_PUTRI').map((k) => k.id)).toEqual([
      '2',
      '3',
    ]);
  });

  it('memvalidasi aturan Residu santri & label NIS sesuai PRD 3.2', () => {
    expect(VALIDATION_LABELS.NIS_VALID).toBe('NIS: 8 digit (Sesuai)');

    const validRes = evaluateSantriResidu({
      id: 's1',
      nis: '26270001',
      nama: 'AHMAD ZAKI',
      nik: '3508121001081001',
      no_kk: '3508122002012001',
      jenjang_formal: 'SMP',
      nisn: '0081000001',
      no_wa_wali: '6281234567890',
      nama_ayah: 'SUPRIYADI',
      nama_ibu: 'AMINAH',
      nama_wali: 'SUPRIYADI',
    });
    expect(validRes.is_valid).toBe(true);

    const residuRes = evaluateSantriResidu({
      id: 's2',
      nis: '2627000', // 7 digit
      nama: 'BUDI',
      nik: '0000000000000000',
      no_kk: '123',
      jenjang_formal: 'SMK',
      nisn: '',
      no_wa_wali: '08123',
      nama_ayah: 'AYAH',
      nama_ibu: 'IBU',
      nama_wali: 'WALI',
    });
    expect(residuRes.is_valid).toBe(false);
    expect(residuRes.residu_notes.length).toBeGreaterThanOrEqual(4);
  });

  it('menginisialisasi LocalStorageAdapter dengan seed realistis WHI', async () => {
    const adapter = new LocalStorageAdapter();
    await adapter.init();
    const santri = await adapter.list('santri');
    const users = await adapter.list('users');
    const kelas = await adapter.list('kelas');
    const pembelajaran = await adapter.list('pembelajaran');

    expect(santri).toHaveLength(60);
    expect(santri.some((s) => !s.is_valid)).toBe(true);
    expect(users).toHaveLength(15);
    expect(kelas).toHaveLength(8);
    expect(pembelajaran).toHaveLength(25);

    const nextTrx = await adapter.nextSequence('TRX-202612');
    expect(nextTrx).toBe(3);
  });
});
