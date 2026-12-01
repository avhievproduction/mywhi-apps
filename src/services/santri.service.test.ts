import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import type { Santri } from '@/types';
import {
  computeSantriCompleteness,
  deriveUnitGender,
  guardMassAction,
  santriService,
  validateSantriRecord,
} from './santri.service';

describe('santri.service (Tahap 4)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('menurunkan unit_gender otomatis, uppercase semua nama, & normalisasi WA', () => {
    expect(deriveUnitGender('L')).toBe('PUTRA');
    expect(deriveUnitGender('P')).toBe('PUTRI');

    const sample: Santri = {
      id: 'test-1',
      nis: '26279901',
      nama: '  ahmad fauzan  ',
      tempat_lahir: 'lumajang',
      tanggal_lahir: '2010-01-15',
      gender: 'L',
      unit_gender: 'PUTRI', // intentionally wrong, must be overridden
      anak_ke: 1,
      jumlah_saudara: 2,
      nik: '3508121501100001',
      no_kk: '3508121501100002',
      tanggal_masuk: '2026-07-13',
      kelas_id: 'kls-01',
      asrama_id: 'ruang-asr-pa-1',
      asal_sekolah: 'SDN 1',
      npsn_asal: '20521000',
      alamat_sekolah_asal: 'Lumajang',
      jenjang_formal: 'SMP',
      nisn: '0081234567',
      kelas_formal: '7',
      alamat_jalan: 'Dusun Krajan',
      rt_rw: '001/002',
      desa_kelurahan: 'KUNIR KIDUL',
      kecamatan: 'KUNIR',
      kabupaten_kota: 'LUMAJANG',
      provinsi: 'JAWA TIMUR',
      nama_ayah: 'budi santoso',
      nama_ibu: 'siti aminah',
      nama_wali: 'budi santoso',
      pekerjaan_wali: 'Petani',
      penghasilan_wali: '2jt',
      no_wa_wali: '0812-3456-7890',
      catatan_lainnya: '',
      status_santri: 'AKTIF',
      tanggal_mutasi_lulus: null,
      alasan_mutasi: null,
      tahun_lulus: null,
      is_valid: false,
      residu_notes: [],
      created_at: '2026-12-01T00:00:00+07:00',
      updated_at: '2026-12-01T00:00:00+07:00',
    };

    const validated = validateSantriRecord(sample, []);
    expect(validated.unit_gender).toBe('PUTRA');
    expect(validated.nama).toBe('AHMAD FAUZAN');
    expect(validated.nama_ayah).toBe('BUDI SANTOSO');
    expect(validated.no_wa_wali).toBe('6281234567890');
    expect(validated.is_valid).toBe(true);
    expect(validated.residu_notes).toHaveLength(0);

    const comp = computeSantriCompleteness(validated, []);
    expect(comp.percent).toBe(100);
    expect(comp.isValid100).toBe(true);
  });

  it('memblokir MUTASI dan LULUS bila ada santri Residu, tetapi mengizinkan PINDAH_KELAS', async () => {
    const all = await repo.list('santri');
    const residu = all.find((s) => !s.is_valid)!;
    const valid = all.find((s) => s.is_valid)!;

    const mutasiGuard = guardMassAction([valid, residu], 'MUTASI');
    expect(mutasiGuard.ok).toBe(false);
    expect(mutasiGuard.residuSantri).toHaveLength(1);

    const lulusGuard = guardMassAction([residu], 'LULUS');
    expect(lulusGuard.ok).toBe(false);

    const pindahGuard = guardMassAction([valid, residu], 'PINDAH_KELAS');
    expect(pindahGuard.ok).toBe(true);
  });

  it('impor Excel santri memasukkan baris kurang lengkap sebagai Residu & menolak NIS duplikat', async () => {
    const res = await santriService.importSantriBatch(
      [
        {
          nis: '26279910',
          nama: 'santri baru residu',
          gender: 'L',
          nik: '123', // kurang digit -> masuk sebagai RESIDU
          no_kk: '3508120000000001',
          jenjang_formal: 'NON_FORMAL',
          no_wa_wali: '081234567890',
          nama_ayah: 'ayah baru',
        },
        {
          nis: '26279910', // duplikat di berkas yang sama -> ditolak
          nama: 'duplikat nis',
          gender: 'L',
        },
      ],
      null
    );

    expect(res.inserted).toBe(1);
    expect(res.residuCount).toBe(1);
    expect(res.rejected).toHaveLength(1);
  });

  it('menyetujui Verifikasi Data memperbarui santri dan menghitung ulang Valid/Residu', async () => {
    const all = await repo.list('santri');
    const residu = all.find((s) => !s.is_valid)!;

    await repo.create('santri_verifikasi_data', {
      id: 'ver-test-1',
      santri_id: residu.id,
      unit_gender: residu.unit_gender,
      data_lama: {
        nik: residu.nik,
        no_kk: residu.no_kk,
        nisn: residu.nisn,
        no_wa_wali: residu.no_wa_wali,
      },
      data_usulan: {
        nik: '3508129999990001',
        no_kk: '3508129999990002',
        nisn: '0089990001',
        no_wa_wali: '6281999888777',
      },
      status: 'MENUNGGU',
      alasan_tolak: null,
      created_at: '2026-12-01T10:00:00+07:00',
      verified_by: null,
      verified_at: null,
    });

    const updated = await santriService.approveVerifikasiData('ver-test-1', null);
    expect(updated.nik).toBe('3508129999990001');
    expect(updated.is_valid).toBe(true);
  });
});
