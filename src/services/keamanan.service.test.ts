import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import {
  DEFAULT_ATURAN_DENDA,
  hitungDenda,
  keamananService,
} from './keamanan.service';

describe('keamanan.service (Tahap 6)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('menghitung denda dengan toleransi dan pembulatan ke atas (keluar per jam, pulang per hari)', () => {
    // Tepat dalam toleransi 15 menit -> tidak kena denda
    const onTime = hitungDenda(
      'IZIN_KELUAR',
      '2026-12-01T17:00:00+07:00',
      '2026-12-01T17:15:00+07:00',
      DEFAULT_ATURAN_DENDA
    );
    expect(onTime.isLate).toBe(false);
    expect(onTime.nominalDenda).toBe(0);

    // Terlambat 45 menit total -> setelah toleransi 15 menit = 30 menit -> dibulatkan ke atas 1 jam = Rp 5.000
    const late1Hour = hitungDenda(
      'IZIN_KELUAR',
      '2026-12-01T17:00:00+07:00',
      '2026-12-01T17:45:00+07:00',
      DEFAULT_ATURAN_DENDA
    );
    expect(late1Hour.isLate).toBe(true);
    expect(late1Hour.durasiTerlambatMenit).toBe(45);
    expect(late1Hour.nominalDenda).toBe(5000);

    // IZIN_PULANG terlambat 2 jam setelah toleransi -> dibulatkan ke atas 1 hari = Rp 25.000
    const latePulang = hitungDenda(
      'IZIN_PULANG',
      '2026-12-01T17:00:00+07:00',
      '2026-12-01T19:00:00+07:00',
      DEFAULT_ATURAN_DENDA
    );
    expect(latePulang.isLate).toBe(true);
    expect(latePulang.nominalDenda).toBe(25000);
  });

  it('menyetujui/menolak izin, konfirmasi kembali terlambat menerbitkan DND-..., & scanner 60 detik menandai terlambat', async () => {
    const approved = await keamananService.approveIzin('izn-002', null);
    expect(approved.status).toBe('SEDANG_IZIN');

    // Simulasi melewati batas kembali izn-001 (batas 2026-12-01T17:00) pada jam 19:00
    const marked = await keamananService.scanOverdueIzin(
      new Date('2026-12-01T19:00:00+07:00')
    );
    expect(marked).toBeGreaterThanOrEqual(1);

    const conf = await keamananService.konfirmasiKembali(
      'izn-001',
      '2026-12-01T19:00:00+07:00',
      null
    );
    expect(conf.izin.status).toBe('TERLAMBAT');
    expect(conf.denda?.no_kwitansi_denda).toMatch(/^DND-202612-\d{4}$/);
    expect(conf.denda?.status).toBe('BELUM_LUNAS');
  });

  it('pelanggaran berdenda membuat tagihan denda; bayar, keringanan, void, dan hard delete Super Admin bekerja', async () => {
    const santri = (await repo.get('santri', 'snt-001'))!;
    const res = await keamananService.createPelanggaran(
      {
        santri,
        tanggal_kejadian: '2026-12-01',
        jenis_pelanggaran: 'Keluar Pondok Tanpa Izin',
        tingkat: 'SEDANG',
        uraian: 'Terpantau keluar tanpa surat izin',
        sanksi_takzir: 'Bersih halaman',
        poin: 25,
        denda_nominal: 20000,
      },
      null
    );
    expect(res.denda).not.toBeNull();
    const dendaId = res.denda!.id;

    // Keringanan sebagian
    const reduced = await keamananService.keringananDenda(
      dendaId,
      5000,
      'Keringanan dari pengasuh',
      null
    );
    expect(reduced.nominal_akhir).toBe(15000);

    // Bayar lunas penuh
    const paid = await keamananService.bayarDenda(dendaId, null);
    expect(paid.status).toBe('LUNAS');

    // Void
    const voided = await keamananService.voidDenda(
      dendaId,
      'Salah input santri',
      null
    );
    expect(voided.status).toBe('VOID');

    // Non-Super Admin ditolak hard delete
    const denyDel = await keamananService.hardDeleteVoidDenda(dendaId, {
      user_id: 'usr-08',
      username: 'keamanan_pa',
      nama_tampil: 'KEAMANAN PA',
      role: 'KEAMANAN_PUTRA',
      pengurus_id: null,
      must_change_password: false,
      login_at: '',
      last_activity_at: '',
    });
    expect(denyDel.ok).toBe(false);

    // Super Admin diizinkan hard delete
    const allowDel = await keamananService.hardDeleteVoidDenda(dendaId, {
      user_id: 'usr-01',
      username: 'superadmin',
      nama_tampil: 'SUPER ADMIN',
      role: 'SUPER_ADMIN',
      pengurus_id: null,
      must_change_password: false,
      login_at: '',
      last_activity_at: '',
    });
    expect(allowDel.ok).toBe(true);
  });
});
