import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import type { NilaiRapor, Pembelajaran } from '@/types';
import {
  akademikService,
  computeClassRanking,
  countMapelByGuru,
  detectScheduleConflict,
  evaluateSyaratForSantri,
  filterSantriForAkademikRole,
  getPredikatFromNilai,
} from './akademik.service';

describe('akademik.service (Tahap 5)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('memfilter daftar santri sesuai scope Akademik Putra/Putri/Umum', async () => {
    const santri = await repo.list('santri');
    const pa = filterSantriForAkademikRole(santri, 'AKADEMIK_PUTRA');
    const pi = filterSantriForAkademikRole(santri, 'AKADEMIK_PUTRI');
    const umum = filterSantriForAkademikRole(santri, 'AKADEMIK_UMUM');

    expect(pa.every((s) => s.unit_gender === 'PUTRA')).toBe(true);
    expect(pi.every((s) => s.unit_gender === 'PUTRI')).toBe(true);
    expect(umum.length).toBe(santri.length);
  });

  it('mendeteksi bentrok jadwal kelas dan bentrok guru serta menghitung jumlah mapel guru', async () => {
    const pbm = await repo.list('pembelajaran');
    const counts = countMapelByGuru(pbm);
    expect(counts.get('gru-01')).toBeGreaterThan(0);

    const sample = pbm[0]!;
    const conflict = detectScheduleConflict(
      {
        tahun_ajaran_id: sample.tahun_ajaran_id,
        kelas_id: sample.kelas_id,
        kitab: 'Kitab Tes',
        mapel: 'Mapel Tes',
        bidang: 'Fiqih',
        guru_id: sample.guru_id,
        hari: sample.hari,
        sesi_jam: sample.sesi_jam,
      },
      pbm
    );
    expect(conflict.kelasConflict?.id).toBe(sample.id);
    expect(conflict.guruConflict?.id).toBe(sample.id);

    const saveBlocked = await akademikService.savePembelajaran(
      {
        tahun_ajaran_id: sample.tahun_ajaran_id,
        kelas_id: sample.kelas_id,
        kitab: 'Kitab Tes',
        mapel: 'Mapel Tes',
        bidang: 'Fiqih',
        guru_id: 'gru-99',
        hari: sample.hari,
        sesi_jam: sample.sesi_jam,
      },
      false,
      null
    );
    expect(saveBlocked.ok).toBe(false);
    expect(saveBlocked.conflictType).toBe('KELAS');
  });

  it('menghitung predikat dan peringkat sama untuk rata-rata sama (competition ranking 1,1,3)', () => {
    expect(getPredikatFromNilai(92)).toBe('A');
    expect(getPredikatFromNilai(85)).toBe('B');
    expect(getPredikatFromNilai(72)).toBe('C');
    expect(getPredikatFromNilai(60)).toBe('D');
    expect(getPredikatFromNilai(50)).toBe('E');

    const makeRapor = (id: string, scores: number[]): NilaiRapor => ({
      id,
      tahun_ajaran_id: 'ta-2026-2027',
      semester: 'GANJIL',
      santri_id: `s-${id}`,
      kelas_id: 'kls-01',
      unit_gender: 'PUTRA',
      daftar_nilai: scores.map((n, idx) => ({
        pembelajaran_id: `p-${idx}`,
        kitab: 'Kitab',
        mapel: 'Mapel',
        nilai_angka: n,
        predikat: getPredikatFromNilai(n),
      })),
      rata_rata: 0,
      peringkat: null,
      sakit: 0,
      izin: 0,
      alfa: 0,
      catatan_wali_kelas: null,
      is_published_portal: false,
      published_at: null,
      published_by: null,
    });

    const ranked = computeClassRanking([
      makeRapor('1', [90, 90]), // avg 90 -> rank 1
      makeRapor('2', [80, 100]), // avg 90 -> rank 1
      makeRapor('3', [85, 85]), // avg 85 -> rank 3
    ]);

    expect(ranked.find((r) => r.id === '1')?.peringkat).toBe(1);
    expect(ranked.find((r) => r.id === '2')?.peringkat).toBe(1);
    expect(ranked.find((r) => r.id === '3')?.peringkat).toBe(3);
  });

  it('mengevaluasi syarat ujian AUTO dari pembayaran & keamanan serta manual', async () => {
    const syarat = await repo.list('ujian_syarat_master');
    const tagihan = await repo.list('tagihan_santri', {
      where: [{ field: 'santri_id', op: '==', value: 'snt-002' }],
    });
    const denda = await repo.list('keamanan_denda', {
      where: [{ field: 'santri_id', op: '==', value: 'snt-002' }],
    });

    // snt-002 punya tagihan SPP belum lunas di seed data -> BELUM_MEMENUHI
    const evalFail = evaluateSyaratForSantri({
      santriId: 'snt-002',
      syaratList: syarat,
      manualChecklist: { 'usm-03': true },
      tagihanSantri: tagihan,
      dendaSantri: denda,
    });
    expect(evalFail.status_layak).toBe('BELUM_MEMENUHI');

    // snt-001 lunas SPP dan bebas denda + manual dicentang -> MEMENUHI
    const tagihan1 = await repo.list('tagihan_santri', {
      where: [{ field: 'santri_id', op: '==', value: 'snt-001' }],
    });
    const denda1 = await repo.list('keamanan_denda', {
      where: [{ field: 'santri_id', op: '==', value: 'snt-001' }],
    });
    const evalOk = evaluateSyaratForSantri({
      santriId: 'snt-001',
      syaratList: syarat,
      manualChecklist: { 'usm-03': true },
      tagihanSantri: tagihan1,
      dendaSantri: denda1,
    });
    expect(evalOk.status_layak).toBe('MEMENUHI');

    // Also verify Pembelajaran type import is used cleanly
    const _unusedTypeCheck: Pembelajaran[] = [];
    expect(_unusedTypeCheck).toHaveLength(0);
  });
});
