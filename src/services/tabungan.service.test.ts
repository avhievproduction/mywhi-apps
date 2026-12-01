import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import { tabunganService } from './tabungan.service';
import type { AdminSession } from '@/types';

const TABUNGAN_PUTRA_SESSION: AdminSession = {
  user_id: 'usr-14',
  username: 'tabungan_pa',
  nama_tampil: 'UST. ANAS FAUZAN',
  role: 'TABUNGAN_PUTRA',
  pengurus_id: null,
  must_change_password: false,
  login_at: '',
  last_activity_at: '',
};

const SUPER_ADMIN_SESSION: AdminSession = {
  user_id: 'usr-01',
  username: 'superadmin',
  nama_tampil: 'SUPER ADMIN',
  role: 'SUPER_ADMIN',
  pengurus_id: 'pgr-01',
  must_change_password: false,
  login_at: '',
  last_activity_at: '',
};

describe('tabungan.service (Tahap 9)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('menegakkan mekanisme Opt-In buka buku dan menolak setor sebelum aktif', async () => {
    const s2 = (await repo.get('santri', 'snt-002'))!;
    const req = await tabunganService.ajukanBukaBuku(s2);
    expect(req.status).toBe('MENUNGGU_PERSETUJUAN');

    await expect(
      tabunganService.setor({
        rekeningId: req.id,
        nominal: 50000,
        metode: 'TUNAI',
        session: TABUNGAN_PUTRA_SESSION,
      })
    ).rejects.toThrow('belum berstatus AKTIF');

    await expect(
      tabunganService.tolakBukaBuku(req.id, ' ', TABUNGAN_PUTRA_SESSION)
    ).rejects.toThrow('wajib diisi');

    const activated = await tabunganService.setujuiBukaBuku(
      req.id,
      TABUNGAN_PUTRA_SESSION
    );
    expect(activated.status).toBe('AKTIF');
  });

  it('menerapkan rumus biaya admin tarik (potong = nominal_kotor + biaya_admin) & menolak saldo kurang', async () => {
    // Seed rek-001 saldo = 250.000, tarif_admin_tabungan = 2.000
    await expect(
      tabunganService.tarik({
        rekeningId: 'rek-001',
        nominal: 249000, // 249.000 + 2.000 admin = 251.000 > 250.000
        metode: 'TUNAI',
        session: TABUNGAN_PUTRA_SESSION,
      })
    ).rejects.toThrow('Saldo tidak mencukupi');

    const { rekening, mutasi } = await tabunganService.tarik({
      rekeningId: 'rek-001',
      nominal: 100000,
      metode: 'TUNAI',
      waktuISO: '2026-12-01T10:00:00+07:00',
      session: TABUNGAN_PUTRA_SESSION,
    });
    expect(mutasi.kode_transaksi).toBe('TX-0000003');
    expect(mutasi.nominal_kotor).toBe(100000);
    expect(mutasi.biaya_admin).toBe(2000);
    expect(mutasi.net_jumlah).toBe(100000);
    expect(mutasi.saldo_sesudah).toBe(148000);
    expect(rekening.saldo_terkini).toBe(148000);
  });

  it('memverifikasi pengajuan setor transfer wali dan menautkan mutasi_id', async () => {
    const req = await repo.create('tabungan_pengajuan_setor', {
      id: 'tps-1',
      rekening_id: 'rek-001',
      santri_id: 'snt-001',
      unit_gender: 'PUTRA',
      nominal: 150000,
      bukti_url: 'data:image/png;base64,iVBORw0KGgo=',
      catatan: 'Transfer jajan Desember',
      status: 'MENUNGGU',
      alasan_tolak: null,
      mutasi_id: null,
      verified_by: null,
      verified_at: null,
      created_at: '2026-12-01T12:00:00+07:00',
    });

    const { pengajuan, mutasi } = await tabunganService.approvePengajuanSetor(
      req.id,
      TABUNGAN_PUTRA_SESSION
    );
    expect(pengajuan.status).toBe('DISETUJUI');
    expect(pengajuan.mutasi_id).toBe(mutasi.id);
    expect(mutasi.metode).toBe('TRANSFER');
    const rek = await repo.get('tabungan_rekening', 'rek-001');
    expect(rek?.saldo_terkini).toBe(400000);
  });

  it('menghitung ulang saldo kronologis saat Void & menolak Void SETOR jika menyebabkan saldo negatif', async () => {
    // Seed mut-001: SETOR 250.000 (2026-11-20) -> saldo 250.000
    const { mutasi: mTarik } = await tabunganService.tarik({
      rekeningId: 'rek-001',
      nominal: 50000, // -52.000 => saldo 198.000
      metode: 'TUNAI',
      waktuISO: '2026-12-01T10:00:00+07:00',
      session: TABUNGAN_PUTRA_SESSION,
    });
    const { mutasi: mSetor2 } = await tabunganService.setor({
      rekeningId: 'rek-001',
      nominal: 100000, // +100.000 => saldo 298.000
      metode: 'TUNAI',
      waktuISO: '2026-12-01T11:00:00+07:00',
      session: TABUNGAN_PUTRA_SESSION,
    });

    // Void mut-001 (setor awal 250rb) -> pada 2026-12-01 10:00 saldo akan -52.000! Wajib ditolak!
    await expect(
      tabunganService.voidMutasi(
        'mut-001',
        'Test void negatif',
        TABUNGAN_PUTRA_SESSION
      )
    ).rejects.toThrow('saldo menjadi negatif');

    // Void mTarik (tarik 50rb + admin 2rb) -> mSetor2 saldo_sesudah berubah jadi 350.000!
    await tabunganService.voidMutasi(
      mTarik.id,
      'Batal tarik tunai',
      TABUNGAN_PUTRA_SESSION
    );
    const updatedSetor2 = await repo.get('tabungan_mutasi', mSetor2.id);
    const updatedRek = await repo.get('tabungan_rekening', 'rek-001');
    expect(updatedSetor2?.saldo_sesudah).toBe(350000);
    expect(updatedRek?.saldo_terkini).toBe(350000);

    // Non-Super Admin ditolak hapus permanen void
    await expect(
      tabunganService.hapusPermanenVoidMutasi(mTarik.id, TABUNGAN_PUTRA_SESSION)
    ).rejects.toThrow('Super Admin');

    await tabunganService.hapusPermanenVoidMutasi(mTarik.id, SUPER_ADMIN_SESSION);
    expect(await repo.get('tabungan_mutasi', mTarik.id)).toBeNull();
  });

  it('memvalidasi impor mutasi Excel kronologis & anti-duplikat', async () => {
    const s1 = (await repo.get('santri', 'snt-001'))!;
    const s2 = (await repo.get('santri', 'snt-002'))!; // belum punya rekening

    const preview = await tabunganService.previewImporMutasiExcel(
      [
        {
          barisExcel: 2,
          nis: s1.nis,
          waktuISO: '2026-11-20T10:00:00+07:00', // Sama persis dengan mut-001!
          jenis: 'SETOR',
          metode: 'TUNAI',
          nominal: 250000,
          keterangan: 'Duplikat seed',
        },
        {
          barisExcel: 3,
          nis: s1.nis,
          waktuISO: '2026-12-01T14:00:00+07:00',
          jenis: 'SETOR',
          metode: 'TRANSFER',
          nominal: 75000,
          keterangan: 'Transfer impor',
        },
        {
          barisExcel: 4,
          nis: s2.nis,
          waktuISO: '2026-12-01T14:30:00+07:00',
          jenis: 'SETOR',
          metode: 'TUNAI',
          nominal: 50000,
          keterangan: 'Tanpa rekening',
        },
      ],
      'PUTRA'
    );

    expect(preview[0]!.valid).toBe(false);
    expect(preview[0]!.error).toContain('duplikat');
    expect(preview[1]!.valid).toBe(true);
    expect(preview[2]!.valid).toBe(false);
    expect(preview[2]!.error).toContain('belum memiliki rekening');

    const count = await tabunganService.imporMutasiExcel(
      preview,
      TABUNGAN_PUTRA_SESSION
    );
    expect(count).toBe(1);
    const rek1 = await repo.get('tabungan_rekening', 'rek-001');
    expect(rek1?.saldo_terkini).toBe(325000);
  });
});
