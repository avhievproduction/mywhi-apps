import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import {
  informasiService,
  isBeritaTampilPublik,
  isPengumumanAktif,
  sanitizeSafeRichText,
} from './informasi.service';
import { sistemService } from './sistem.service';
import type { AdminSession } from '@/types';

const SUPER_ADMIN_SESSION: AdminSession = {
  user_id: 'usr-01',
  username: 'superadmin',
  nama_tampil: 'KH. AHMAD FAUZI (SUPER ADMIN)',
  role: 'SUPER_ADMIN',
  pengurus_id: 'pgr-01',
  must_change_password: false,
  login_at: '',
  last_activity_at: '',
};

describe('informasi.service & sistem.service (Tahap 10)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('membersihkan tag XSS pada berita, mengecek jadwal tayang & kedaluwarsa pengumuman', async () => {
    const clean = sanitizeSafeRichText(
      'Halo <script>alert(1)</script><b>Santri</b> onclick=bad()'
    );
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('onclick=');

    const bDraf = await informasiService.saveBerita(
      {
        judul: 'Berita Draf',
        gambar_url: '',
        konten: 'Konten aman',
        penulis: 'Admin',
        tanggal_terbit: '2026-12-01',
        status: 'DRAF',
      },
      SUPER_ADMIN_SESSION
    );
    expect(isBeritaTampilPublik(bDraf, '2026-12-02')).toBe(false);

    const bFuture = await informasiService.saveBerita(
      {
        judul: 'Berita Terjadwal',
        gambar_url: '',
        konten: 'Konten masa depan',
        penulis: 'Admin',
        tanggal_terbit: '2026-12-20',
        status: 'TAYANG',
      },
      SUPER_ADMIN_SESSION
    );
    expect(isBeritaTampilPublik(bFuture, '2026-12-02')).toBe(false);
    expect(isBeritaTampilPublik(bFuture, '2026-12-20')).toBe(true);

    const pExpired = await informasiService.savePengumuman(
      {
        judul: 'Pengumuman Lama',
        isi_ringkas: 'Isi ringkas',
        tanggal_tayang: '2026-11-01',
        tanggal_berakhir: '2026-11-30',
        is_pinned: true,
      },
      SUPER_ADMIN_SESSION
    );
    expect(isPengumumanAktif(pExpired, '2026-12-02')).toBe(false);
  });

  it('melindungi Super Admin terakhir, mewajibkan alasan blokir wali, dan reset sandi sementara', async () => {
    await expect(
      sistemService.updateAdminUserRoleOrStatus(
        'usr-01',
        { is_active: false },
        SUPER_ADMIN_SESSION
      )
    ).rejects.toThrow('Super Admin aktif terakhir');

    const { user, tempPassword } = await sistemService.resetAdminPassword(
      'usr-02',
      SUPER_ADMIN_SESSION
    );
    expect(user.must_change_password).toBe(true);
    expect(tempPassword).toMatch(/^WHI-/);

    await expect(
      sistemService.setWaliPortalBlock('snt-001', true, ' ', SUPER_ADMIN_SESSION)
    ).rejects.toThrow('wajib diisi');

    const blocked = await sistemService.setWaliPortalBlock(
      'snt-001',
      true,
      'Menunggak administrasi 6 bulan',
      SUPER_ADMIN_SESSION
    );
    expect(blocked.portal_blocked).toBe(true);
  });

  it('membuat backup modular ber-checksum, menolak JSON rusak, membuat AUTO_PRE_RESTORE, & memulihkan Restore Point', async () => {
    const backup = await sistemService.createBackupPayload(
      ['INFORMASI'],
      SUPER_ADMIN_SESSION
    );
    expect(backup.checksum_sha256.length).toBeGreaterThan(10);

    // Ubah isi tanpa perbarui checksum -> wajib ditolak!
    const corrupted = JSON.stringify({
      ...backup,
      collections: { ...backup.collections, berita: [] },
    });
    await expect(sistemService.validateBackupJson(corrupted)).rejects.toThrow(
      'Checksum tidak cocok'
    );

    const validParsed = await sistemService.validateBackupJson(
      JSON.stringify(backup)
    );
    // Tambah berita baru lalu restore dari backup -> otomatis buat AUTO_PRE_RESTORE & kembalikan jumlah berita
    await informasiService.saveBerita(
      {
        judul: 'Berita Sementara Setelah Backup',
        gambar_url: '',
        konten: 'Akan hilang saat restore',
        penulis: 'Admin',
        tanggal_terbit: '2026-12-02',
        status: 'TAYANG',
      },
      SUPER_ADMIN_SESSION
    );
    expect((await repo.list('berita')).length).toBe(3);

    const res = await sistemService.executeRestoreBackup({
      payload: validParsed,
      mode: 'replace',
      session: SUPER_ADMIN_SESSION,
    });
    expect((await repo.list('berita')).length).toBe(2);

    // Rollback ke AUTO_PRE_RESTORE -> berita ke-3 kembali!
    await sistemService.restoreFromRestorePoint(
      res.restorePointId,
      SUPER_ADMIN_SESSION
    );
    expect((await repo.list('berita')).length).toBe(3);
  });
});
