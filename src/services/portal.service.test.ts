import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import {
  calculateOfflinePrayerSchedule,
  getHijriStripDays,
  getMonthlyHijriCalendar,
  getMonthlyPrayerSchedule,
  getNextPrayerCountdown,
} from './prayer.service';
import { JUZ_BOUNDARIES } from './quran.service';
import { waliAuthService } from './wali-auth.service';
import { waliPortalService } from './wali-portal.service';

describe('prayer.service & wali-auth.service (Tahap 11)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('menghitung jadwal sholat lokal offline (adhan Kemenag + 2 mnt ihtiyati) & strip Hijriah', () => {
    const sched = calculateOfflinePrayerSchedule(
      new Date('2026-12-02T08:00:00+07:00')
    );
    expect(sched.source).toBe('PERKIRAAN_OFFLINE');
    expect(sched.subuh).toMatch(/^\d{2}:\d{2}$/);
    expect(sched.isya).toMatch(/^\d{2}:\d{2}$/);

    const next = getNextPrayerCountdown(
      sched,
      new Date('2026-12-02T08:00:00+07:00')
    );
    expect(['dzuhur', 'ashar', 'maghrib', 'isya', 'subuh']).toContain(next.key);
    expect(next.countdownText).toContain('j ');

    const strip = getHijriStripDays(new Date('2026-12-02T08:00:00+07:00'), 0, 2);
    expect(strip).toHaveLength(5);
    expect(strip[2]!.isToday).toBe(true);

    const monthlyPrayer = getMonthlyPrayerSchedule(2026, 12);
    expect(monthlyPrayer).toHaveLength(31);
    expect(monthlyPrayer[0]!.imsak).toMatch(/^\d{2}:\d{2}$/);
    expect(monthlyPrayer[0]!.terbit).toMatch(/^\d{2}:\d{2}$/);

    const hijriCal = getMonthlyHijriCalendar(2026, 12, 0);
    expect(hijriCal.cells).toHaveLength(31);
    expect(hijriCal.hijriMonthRange.length).toBeGreaterThan(0);

    expect(JUZ_BOUNDARIES).toHaveLength(30);
    expect(JUZ_BOUNDARIES[29]!.endSurah).toBe(114);
  });

  it('mengunci login wali 15 menit setelah 5x salah NIS dan menolak akun diblokir tanpa membocorkan NIS', async () => {
    const s1 = (await repo.get('santri', 'snt-001'))!;
    for (let i = 1; i <= 4; i++) {
      const res = await waliAuthService.verifyWaliLogin({
        santriId: s1.id,
        nisInput: '99999999',
        nowMs: 1_764_640_000_000,
      });
      expect(res.ok).toBe(false);
      expect(res.error).not.toContain(s1.nis);
    }

    const fifth = await waliAuthService.verifyWaliLogin({
      santriId: s1.id,
      nisInput: '99999999',
      nowMs: 1_764_640_000_000,
    });
    expect(fifth.ok).toBe(false);
    expect(fifth.error).toContain('15 menit');

    // Bahkan dengan NIS benar selama masa lockout tetap ditolak
    const duringLock = await waliAuthService.verifyWaliLogin({
      santriId: s1.id,
      nisInput: s1.nis,
      nowMs: 1_764_640_000_000 + 60_000,
    });
    expect(duringLock.ok).toBe(false);
    expect(duringLock.error).toContain('menit');

    // Blokir Super Admin
    await repo.update('santri', 'snt-002', { portal_blocked: true });
    const blockedRes = await waliAuthService.verifyWaliLogin({
      santriId: 'snt-002',
      nisInput: '26270002',
    });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.error).toContain('dinonaktifkan');
  });
});

describe('waliPortalService (Tahap 12)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('mengajukan pembayaran mandiri, mencegah duplikasi tagihan menunggu, dan mencatat log WALI_SANTRI + notifikasi admin', async () => {
    const s1 = (await repo.get('santri', 'snt-001'))!;
    let openBills = (
      await repo.list('tagihan_santri', {
        where: [{ field: 'santri_id', op: '==', value: s1.id }],
      })
    ).filter((t) => t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN');

    if (openBills.length === 0) {
      const created = await repo.create('tagihan_santri', {
        id: 'tag-test-wali-1',
        no_tagihan: 'INV-202612-9991',
        idempotency_key: 'snt-001_biaya-1_2026-12',
        santri_id: s1.id,
        unit_gender: s1.unit_gender,
        biaya_id: 'biaya-1',
        nama_tagihan_lengkap: 'Syahriah Desember 2026',
        tahun_ajaran_id: 'ta-2026-2027',
        periode_key: '2026-12',
        jatuh_tempo: '2026-12-10',
        nominal_awal: 450000,
        potongan_beasiswa: 0,
        nominal_tagihan: 450000,
        terbayar: 0,
        sisa: 450000,
        status: 'BELUM_BAYAR',
        created_at: '2026-12-01T08:00:00+07:00',
      });
      openBills = [created];
    }
    expect(openBills.length).toBeGreaterThan(0);

    const verif = await waliPortalService.ajukanPembayaranMandiri({
      santri: s1,
      tagihanIds: [openBills[0]!.id],
      metodeTransfer: 'QRIS_STATIS',
      buktiUrl: 'data:image/jpeg;base64,TESTBUKTI',
      catatanWali: 'Transfer via m-banking',
    });
    expect(verif.status).toBe('MENUNGGU');
    expect(verif.total_nominal).toBe(openBills[0]!.sisa);

    // Tagihan yang sedang menunggu tidak boleh diajukan ulang
    await expect(
      waliPortalService.ajukanPembayaranMandiri({
        santri: s1,
        tagihanIds: [openBills[0]!.id],
        metodeTransfer: 'TRANSFER_BANK',
        buktiUrl: 'data:image/jpeg;base64,TEST2',
      })
    ).rejects.toThrow('menunggu verifikasi');

    const logs = await repo.list('activity_logs', {
      where: [{ field: 'kategori_actor', op: '==', value: 'WALI_SANTRI' }],
    });
    expect(logs.some((l) => l.aksi === 'AJUKAN_PEMBAYARAN_MANDIRI')).toBe(true);
  });

  it('memvalidasi durasi Izin Keluar <= 24 jam vs Izin Pulang > 24 jam dan penguncian NIS pada perbaikan data', async () => {
    const s2 = (await repo.get('santri', 'snt-002'))!;

    // Izin keluar > 24 jam ditolak
    await expect(
      waliPortalService.ajukanIzinWali({
        santri: s2,
        kategoriIzin: 'IZIN_KELUAR',
        waktuKeluarISO: '2026-12-03T08:00:00+07:00',
        batasKembaliISO: '2026-12-04T12:00:00+07:00',
        keperluan: 'Acara keluarga',
        penjemput: 'AYAH',
      })
    ).rejects.toThrow('maksimal 24 jam');

    // Izin pulang > 24 jam berhasil
    const izin = await waliPortalService.ajukanIzinWali({
      santri: s2,
      kategoriIzin: 'IZIN_PULANG',
      waktuKeluarISO: '2026-12-03T08:00:00+07:00',
      batasKembaliISO: '2026-12-05T16:00:00+07:00',
      keperluan: 'Menengok keluarga',
      penjemput: 'h. ahmad',
    });
    expect(izin.status).toBe('MENUNGGU_PERSETUJUAN');
    expect(izin.penjemput).toBe('H. AHMAD');

    // Pengajuan perbaikan data mengabaikan perubahan NIS & hanya mengirim kolom berubah
    const req = await waliPortalService.ajukanPerbaikanDataWali({
      santri: s2,
      dataUsulan: {
        nis: '99999999',
        alamat_jalan: 'Jl. Pesantren Baru No. 99',
      },
    });
    expect(req.status).toBe('MENUNGGU');
    expect(req.data_usulan).toEqual({ alamat_jalan: 'Jl. Pesantren Baru No. 99' });
    expect((req.data_usulan as Record<string, unknown>).nis).toBeUndefined();
  });
});
