import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import { isGenderCompatibleWithKelas, masterService } from './master.service';

describe('master.service (Tahap 3)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('menolak hapus ruangan yang masih dipakai kelas atau asrama santri aktif', async () => {
    const resKelas = await masterService.deleteRuangan('ruang-kls-01', null);
    expect(resKelas.ok).toBe(false);
    expect(resKelas.error).toContain('kelas');

    const resAsrama = await masterService.deleteRuangan('ruang-asr-pa-1', null);
    expect(resAsrama.ok).toBe(false);
    expect(resAsrama.error).toContain('santri aktif');
  });

  it('menarik pengurus menjadi guru tanpa input ulang & menyimpan pengurus_id', async () => {
    const created = await masterService.pullGuruFromPengurus(['pgr-07', 'pgr-08'], null);
    expect(created).toHaveLength(2);
    expect(created[0]?.pengurus_id).toBe('pgr-07');
    expect(created[0]?.nama).toBe('UST. SYAMSUL ARIFIN');
  });

  it('menolak hapus guru yang masih mengampu pembelajaran & menyarankan nonaktif', async () => {
    const res = await masterService.deleteGuru('gru-01', null);
    expect(res.ok).toBe(false);
    expect(res.suggestDeactivate).toBe(true);
  });

  it('mengubah urutan kelas & menjaganya tetap berurutan unik', async () => {
    const before = await masterService.normalizeKelasOrder();
    expect(before[0]?.id).toBe('kls-01');
    expect(before[1]?.id).toBe('kls-02');

    const after = await masterService.moveKelasOrder('kls-02', 'up', null);
    expect(after[0]?.id).toBe('kls-02');
    expect(after[0]?.urutan).toBe(1);
    expect(after[1]?.id).toBe('kls-01');
    expect(after[1]?.urutan).toBe(2);
  });

  it('menolak hapus kelas berisi santri dan menolak ubah kategori gender lawan jenis', async () => {
    const delRes = await masterService.deleteKelas('kls-01', null);
    expect(delRes.ok).toBe(false);

    const editRes = await masterService.saveKelas(
      {
        id: 'kls-01',
        nama_kelas: '1 TSANAWIYAH (PA)',
        kategori_gender: 'PUTRI_SAJA',
        wali_kelas_id: null,
        wali_kelas_tipe: null,
        wali_kelas_nama: null,
        ruang_id: null,
      },
      null
    );
    expect(editRes.ok).toBe(false);
    expect(editRes.error).toContain('lawan jenis');
  });

  it('memvalidasi gender santri saat dimasukkan ke kelas', async () => {
    expect(isGenderCompatibleWithKelas('L', 'PUTRA_SAJA')).toBe(true);
    expect(isGenderCompatibleWithKelas('P', 'PUTRA_SAJA')).toBe(false);
    expect(isGenderCompatibleWithKelas('P', 'PUTRA_PUTRI')).toBe(true);

    // snt-031 adalah santri PUTRI; ditolak masuk kelas kls-01 (PUTRA_SAJA)
    const res = await masterService.assignSantriToKelas('kls-01', ['snt-031'], null);
    expect(res.ok).toBe(false);
  });
});
