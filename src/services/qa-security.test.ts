import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADMIN_MENU_ITEMS,
  canAccessPath,
  filterByRoleScope,
  getMenuForRole,
  getRoleConfig,
  ROLE_CONFIGS,
} from '@/config/rbac.config';
import {
  validateNikField,
  validateNisField,
  validateNisnField,
  validateWaField,
} from '@/config/validation.rules';
import { repo } from '@/repositories';
import { getDataMode } from '@/config/firebase.config';
import { integritasService } from '@/services/integritas.service';
import { migrasiService } from '@/services/migrasi.service';
import type { AdminRole } from '@/types';
import { normalizeWA, terbilang } from '@/utils/formatters';

describe('QA Tahap 13 — Uji Silang Keamanan Akses, Isolasi Gender, Integritas & PRD §3.2', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('Matriks 15 role x semua menu: hanya menu diizinkan terlihat & akses URL langsung ditolak', () => {
    const allRoles = Object.keys(ROLE_CONFIGS) as AdminRole[];
    expect(allRoles).toHaveLength(15);

    for (const role of allRoles) {
      const cfg = getRoleConfig(role);
      const allowedMenus = getMenuForRole(role);
      const allowedPaths = new Set(allowedMenus.map((m) => m.path));

      for (const item of ADMIN_MENU_ITEMS) {
        const expected = cfg.allowedGroups.includes(item.group);
        expect(allowedPaths.has(item.path)).toBe(expected);
        expect(canAccessPath(role, item.path)).toBe(expected);
      }

      // Hak khusus
      expect(cfg.canHardDeleteVoid).toBe(role === 'SUPER_ADMIN');
      expect(cfg.canApproveBeasiswa).toBe(
        role === 'SUPER_ADMIN' || role === 'PEMBAYARAN_UMUM'
      );
    }
  });

  it('Isolasi gender: role *_PUTRA tidak pernah melihat PUTRI dan *_UMUM mengikuti unit aktif tanpa gabungan', () => {
    const mixed = [
      { id: '1', unit_gender: 'PUTRA' as const },
      { id: '2', unit_gender: 'PUTRI' as const },
    ];

    expect(filterByRoleScope(mixed, 'PEMBAYARAN_PUTRA', 'PUTRI')).toEqual([
      { id: '1', unit_gender: 'PUTRA' },
    ]);
    expect(filterByRoleScope(mixed, 'TABUNGAN_PUTRI', 'PUTRA')).toEqual([
      { id: '2', unit_gender: 'PUTRI' },
    ]);
    expect(filterByRoleScope(mixed, 'KEAMANAN_PUTRA', 'PUTRI')).toEqual([
      { id: '1', unit_gender: 'PUTRA' },
    ]);

    // Role *_UMUM hanya melihat 1 unit aktif sesuai switcher (bukan gabungan)
    expect(filterByRoleScope(mixed, 'PEMBAYARAN_UMUM', 'PUTRA')).toEqual([
      { id: '1', unit_gender: 'PUTRA' },
    ]);
    expect(filterByRoleScope(mixed, 'PEMBAYARAN_UMUM', 'PUTRI')).toEqual([
      { id: '2', unit_gender: 'PUTRI' },
    ]);
  });

  it('Cek Integritas Data: seed data bersih (0 masalah) dan dapat mendeteksi serta memperbaiki inkonsistensi', async () => {
    const clean = await integritasService.scanAll();
    expect(clean.totalIssues).toBe(0);

    // Suntik inkonsistensi unit_gender pada snt-001 (L -> salah jadi PUTRI)
    await repo.update('santri', 'snt-001', { unit_gender: 'PUTRI' });
    const dirty = await integritasService.scanAll();
    expect(dirty.issues.some((i) => i.id === 'unit-gender-mismatch')).toBe(
      true
    );

    const fixed = await integritasService.fixIssue(
      'unit-gender-mismatch',
      null
    );
    expect(fixed).toBe(1);

    const afterFix = await integritasService.scanAll();
    expect(afterFix.totalIssues).toBe(0);
  });

  it('Validasi aturan bisnis santri (NIS, NIK nol semua, NISN kondisional, WA) & PRD §3.2', () => {
    const existing = [{ id: 's1', nis: '26270001' }];
    expect(validateNisField('1234567', existing).valid).toBe(false); // 7 digit
    expect(validateNisField('123456789', existing).valid).toBe(false); // 9 digit
    expect(validateNisField('26270001', existing).valid).toBe(false); // duplikat
    expect(validateNisField('26270099', existing).valid).toBe(true); // 8 digit unik

    expect(validateNikField('0000000000000000').valid).toBe(false);
    expect(validateNikField('3517010101100001').valid).toBe(true);

    expect(validateNisnField('', 'SMP').valid).toBe(false);
    expect(validateNisnField('', 'NON_FORMAL').valid).toBe(true);
    expect(validateNisnField('0102030405', 'SMP').valid).toBe(true);

    expect(validateWaField('081234').valid).toBe(false);
    expect(validateWaField('081234567890').valid).toBe(true);
    expect(normalizeWA('0812-3456-7890')).toBe('6281234567890');
    expect(terbilang(150000).toLowerCase()).toContain('seratus lima puluh ribu');

    // PRD §3.2: tidak ada menu Survei Pertanyaan
    expect(
      ADMIN_MENU_ITEMS.some((m) =>
        m.label.toLowerCase().includes('survei pertanyaan')
      )
    ).toBe(false);
  });

  it('Tahap 14: mode default local aman tanpa env Firebase & ekspor SQL MySQL menghapus password_hash', async () => {
    expect(getDataMode()).toBe('local');
    const { sql, rowCount } = await migrasiService.generateMySQLInsertScript([
      'santri',
      'users',
    ]);
    expect(rowCount).toBeGreaterThan(0);
    expect(sql).toContain('INSERT INTO `santri`');
    expect(sql).not.toContain('password_hash');
  });
});
