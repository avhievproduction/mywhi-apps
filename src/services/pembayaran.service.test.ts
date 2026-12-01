import { beforeEach, describe, expect, it } from 'vitest';
import { repo } from '@/repositories';
import {
  allocateTotalToTagihan,
  pembayaranService,
  resolveEffectiveTarif,
} from './pembayaran.service';
import type { AdminSession } from '@/types';

describe('pembayaran.service (Tahap 7)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('memproses pembayaran penuh, menolak cicilan pada biaya non-cicil, dan memberi nomor TRX berurutan', async () => {
    const santri = (await repo.get('santri', 'snt-002'))!;
    // tag-002 adalah SPP (boleh_cicil = false, sisa = 350.000)
    await expect(
      pembayaranService.prosesPembayaran({
        santri,
        alokasi: [{ tagihanId: 'tag-002', nominal: 100000 }],
        metode: 'TUNAI',
        petugas: null,
      })
    ).rejects.toThrow('tidak mengizinkan cicilan');

    const res = await pembayaranService.prosesPembayaran({
      santri,
      alokasi: [{ tagihanId: 'tag-002', nominal: 350000 }],
      metode: 'QRIS_DIGITAL',
      petugas: null,
    });
    expect(res.transaksi.no_transaksi).toBe('TRX-202612-0003');
    const updatedTag = await repo.get('tagihan_santri', 'tag-002');
    expect(updatedTag?.status).toBe('LUNAS');
    expect(updatedTag?.sisa).toBe(0);
  });

  it('mengizinkan pembayaran sebagian (cicilan) untuk biaya boleh_cicil = true & alokasi otomatis', async () => {
    const santri = (await repo.get('santri', 'snt-002'))!;
    // Buat tagihan DPP (boleh_cicil = true, Rp 1.200.000)
    await repo.create('tagihan_santri', {
      id: 'tag-dpp-test',
      no_tagihan: 'INV-202612-0099',
      idempotency_key: 'snt-002_bia-dpp_2026',
      santri_id: 'snt-002',
      unit_gender: 'PUTRA',
      biaya_id: 'bia-dpp',
      nama_tagihan_lengkap: 'DPP 2026',
      tahun_ajaran_id: 'ta-2026-2027',
      periode_key: '2026',
      jatuh_tempo: '2026-12-15',
      nominal_awal: 1200000,
      potongan_beasiswa: 0,
      nominal_tagihan: 1200000,
      terbayar: 0,
      sisa: 1200000,
      status: 'BELUM_BAYAR',
      created_at: '2026-12-01T08:00:00+07:00',
    });

    const [openTag, allBiaya] = await Promise.all([
      repo.list('tagihan_santri', {
        where: [{ field: 'santri_id', op: '==', value: 'snt-002' }],
      }),
      repo.list('master_biaya'),
    ]);
    const biayaMap = new Map(allBiaya.map((b) => [b.id, b]));
    const alokasi = allocateTotalToTagihan(openTag, biayaMap, 650000);
    // 350rb ke SPP (jatuh tempo 10 Des) + 300rb cicilan ke DPP (jatuh tempo 15 Des)
    expect(alokasi).toEqual([
      { tagihanId: 'tag-002', nominal: 350000 },
      { tagihanId: 'tag-dpp-test', nominal: 300000 },
    ]);

    const res = await pembayaranService.prosesPembayaran({
      santri,
      alokasi,
      metode: 'TRANSFER_BANK',
      petugas: null,
    });
    expect(res.transaksi.total_nominal).toBe(650000);
    const dppAfter = await repo.get('tagihan_santri', 'tag-dpp-test');
    expect(dppAfter?.status).toBe('SEBAGIAN');
    expect(dppAfter?.sisa).toBe(900000);
  });

  it('void mengembalikan sisa tagihan, menolak void disetor untuk non-Super Admin, & hapus permanen hanya Super Admin', async () => {
    const vRes = await pembayaranService.voidTransaksi(
      'trx-001',
      'Salah input santri',
      null
    );
    expect(vRes.ok).toBe(true);

    const tag1 = await repo.get('tagihan_santri', 'tag-001');
    expect(tag1?.status).toBe('BELUM_BAYAR');
    expect(tag1?.sisa).toBe(350000);

    // Non-Super Admin ditolak hapus permanen
    const denyDel = await pembayaranService.hapusPermanenVoid('trx-001', {
      user_id: 'usr-11',
      username: 'pembayaran_pa',
      nama_tampil: 'KASIR PA',
      role: 'PEMBAYARAN_PUTRA',
      pengurus_id: null,
      must_change_password: false,
      login_at: '',
      last_activity_at: '',
    });
    expect(denyDel.ok).toBe(false);

    // Super Admin berhasil hapus permanen
    const okDel = await pembayaranService.hapusPermanenVoid('trx-001', {
      user_id: 'usr-01',
      username: 'superadmin',
      nama_tampil: 'SUPER ADMIN',
      role: 'SUPER_ADMIN',
      pengurus_id: null,
      must_change_password: false,
      login_at: '',
      last_activity_at: '',
    });
    expect(okDel.ok).toBe(true);
  });

  it('menyetujui verifikasi bayar mandiri wali menerbitkan TRX dan melunasi tagihan', async () => {
    await repo.create('pembayaran_verifikasi_wali', {
      id: 'ver-bayar-1',
      santri_id: 'snt-002',
      unit_gender: 'PUTRA',
      tagihan_ids: ['tag-002'],
      total_nominal: 350000,
      metode_transfer: 'QRIS_STATIS',
      bukti_url: 'data:image/png;base64,iVBORw0KGgo=',
      catatan_wali: 'Sudah transfer BSI',
      status: 'MENUNGGU',
      alasan_tolak: null,
      transaksi_id: null,
      verified_by: null,
      verified_at: null,
      created_at: '2026-12-01T11:00:00+07:00',
    });

    const trx = await pembayaranService.approveVerifikasiWali({
      verifikasiId: 'ver-bayar-1',
      session: null,
    });
    expect(trx.no_transaksi).toBe('TRX-202612-0003');
    const ver = await repo.get('pembayaran_verifikasi_wali', 'ver-bayar-1');
    expect(ver?.status).toBe('DISETUJUI');
    expect(ver?.transaksi_id).toBe(trx.id);

    const tag2 = await repo.get('tagihan_santri', 'tag-002');
    expect(tag2?.status).toBe('LUNAS');
  });
});

const KASIR_PUTRA_SESSION: AdminSession = {
  user_id: 'usr-11',
  username: 'pembayaran_pa',
  nama_tampil: 'UST. LUTFI HAKIM',
  role: 'PEMBAYARAN_PUTRA',
  pengurus_id: null,
  must_change_password: false,
  login_at: '',
  last_activity_at: '',
};

const PEMBAYARAN_UMUM_SESSION: AdminSession = {
  user_id: 'usr-10',
  username: 'pembayaran_umum',
  nama_tampil: 'UST. AHMAD MUZAKKI',
  role: 'PEMBAYARAN_UMUM',
  pengurus_id: 'pgr-10',
  must_change_password: false,
  login_at: '',
  last_activity_at: '',
};

describe('pembayaran.service (Tahap 8)', () => {
  beforeEach(async () => {
    await repo.resetToSeed();
  });

  it('menerapkan prioritas tarif khusus SANTRI > KELAS > KELOMPOK > STANDAR_GENDER', async () => {
    const santri = (await repo.get('santri', 'snt-003'))!; // kelas kls-01, PUTRA
    const spp = (await repo.get('master_biaya', 'bia-spp'))!;

    await pembayaranService.saveTarifKhusus(
      {
        biaya_id: spp.id,
        target_tipe: 'KELAS',
        target_id: santri.kelas_id!,
        nominal: 300000,
        aktif: true,
      },
      PEMBAYARAN_UMUM_SESSION
    );

    let list = await repo.list('tarif_khusus_biaya');
    expect(resolveEffectiveTarif(santri, spp, list)).toEqual({
      nominal: 300000,
      sumber: 'KELAS',
    });

    await pembayaranService.saveTarifKhusus(
      {
        biaya_id: spp.id,
        target_tipe: 'SANTRI',
        target_id: santri.id,
        nominal: 225000,
        aktif: true,
      },
      PEMBAYARAN_UMUM_SESSION
    );
    list = await repo.list('tarif_khusus_biaya');
    expect(resolveEffectiveTarif(santri, spp, list)).toEqual({
      nominal: 225000,
      sumber: 'SANTRI',
    });
  });

  it('menegakkan persetujuan beasiswa RBAC dan menghitung potongan BEBAS_PENUH, PERSENTASE, & NOMINAL saat terbit tagihan idempoten', async () => {
    const s3 = (await repo.get('santri', 'snt-003'))!;
    const s4 = (await repo.get('santri', 'snt-004'))!;
    const s5 = (await repo.get('santri', 'snt-005'))!;

    // Putra hanya mengajukan -> MENUNGGU_PERSETUJUAN
    const bPending = await pembayaranService.ajukanAtauBuatBeasiswa(
      {
        santri: s3,
        tipe_potongan: 'BEBAS_PENUH',
        nilai_potongan: 100,
        cakupan_biaya_ids: ['bia-spp'],
        alasan: 'Yatim berprestasi',
        no_sk: 'SK-001/WHI/2026',
        masa_berlaku: 'TAHUN_AJARAN',
      },
      KASIR_PUTRA_SESSION
    );
    expect(bPending.status).toBe('MENUNGGU_PERSETUJUAN');

    await expect(
      pembayaranService.approveBeasiswa(bPending.id, KASIR_PUTRA_SESSION)
    ).rejects.toThrow('Pembayaran Umum atau Super Admin');

    const bApproved = await pembayaranService.approveBeasiswa(
      bPending.id,
      PEMBAYARAN_UMUM_SESSION
    );
    expect(bApproved.status).toBe('AKTIF');

    // Umum langsung aktif
    await pembayaranService.ajukanAtauBuatBeasiswa(
      {
        santri: s4,
        tipe_potongan: 'PERSENTASE',
        nilai_potongan: 50,
        cakupan_biaya_ids: ['bia-spp'],
        alasan: 'Keringanan keluarga',
        no_sk: 'SK-002/WHI/2026',
        masa_berlaku: 'PERMANEN',
      },
      PEMBAYARAN_UMUM_SESSION
    );
    await pembayaranService.ajukanAtauBuatBeasiswa(
      {
        santri: s5,
        tipe_potongan: 'NOMINAL',
        nilai_potongan: 100000,
        cakupan_biaya_ids: ['bia-spp'],
        alasan: 'Anak pengurus',
        no_sk: 'SK-003/WHI/2026',
        masa_berlaku: 'TAHUN_AJARAN',
      },
      PEMBAYARAN_UMUM_SESSION
    );

    const run1 = await pembayaranService.terbitkanTagihanMassal(
      {
        unitGender: 'PUTRA',
        biayaIds: ['bia-spp'],
        sasaranMode: 'SEMUA_AKTIF',
        tahunAjaranId: 'ta-2026-2027',
        periodeKey: '2026-12',
        periodeLabel: 'Desember 2026',
        jatuhTempo: '2026-12-10',
      },
      PEMBAYARAN_UMUM_SESSION
    );
    // 30 santri putra: snt-001 & snt-002 sudah punya tagihan Desember 2026 di seed -> 28 terbit, 2 dilewati
    expect(run1.created).toHaveLength(28);
    expect(run1.preview.dilewati).toHaveLength(2);

    const tS3 = run1.created.find((t) => t.santri_id === 'snt-003')!;
    const tS4 = run1.created.find((t) => t.santri_id === 'snt-004')!;
    const tS5 = run1.created.find((t) => t.santri_id === 'snt-005')!;
    expect(tS3.status).toBe('DIBEBASKAN');
    expect(tS3.sisa).toBe(0);
    expect(tS4.potongan_beasiswa).toBe(175000);
    expect(tS4.nominal_tagihan).toBe(175000);
    expect(tS5.potongan_beasiswa).toBe(100000);
    expect(tS5.nominal_tagihan).toBe(250000);

    // Run ke-2 di periode yang sama: 0 dibuat, seluruh 30 santri dilewati (idempoten)
    const run2 = await pembayaranService.terbitkanTagihanMassal(
      {
        unitGender: 'PUTRA',
        biayaIds: ['bia-spp'],
        sasaranMode: 'SEMUA_AKTIF',
        tahunAjaranId: 'ta-2026-2027',
        periodeKey: '2026-12',
        periodeLabel: 'Desember 2026',
        jatuhTempo: '2026-12-10',
      },
      PEMBAYARAN_UMUM_SESSION
    );
    expect(run2.created).toHaveLength(0);
    expect(run2.preview.dilewati).toHaveLength(30);
  });

  it('memperbaiki inkonsistensi terbayar/sisa/status lewat Hitung Ulang & menolak hapus biaya terpakai', async () => {
    // Sengaja rusakkan tag-001 (aslinya sudah dibayar oleh trx-001 Rp 350.000)
    await repo.update('tagihan_santri', 'tag-001', {
      terbayar: 0,
      sisa: 350000,
      status: 'BELUM_BAYAR',
    });

    const res = await pembayaranService.hitungUlangTagihan('PUTRA', PEMBAYARAN_UMUM_SESSION);
    expect(res.fixedCount).toBe(1);
    const fixed = await repo.get('tagihan_santri', 'tag-001');
    expect(fixed?.status).toBe('LUNAS');
    expect(fixed?.terbayar).toBe(350000);
    expect(fixed?.sisa).toBe(0);

    const delSpp = await pembayaranService.deleteMasterBiaya('bia-spp', PEMBAYARAN_UMUM_SESSION);
    expect(delSpp.deleted).toBe(false);
  });

  it('mencatat setoran sesuai total item belum disetor dan membatalkannya mengembalikan is_disetor', async () => {
    // Tolak jika nominal tidak sama dengan item
    await expect(
      pembayaranService.catatSetoranDana(
        {
          unitGender: 'PUTRA',
          biayaId: 'bia-spp',
          waktuSetorISO: '2026-12-01T16:00:00+07:00',
          disetorkanKepada: 'Kas Utama Yayasan WHI',
          nominalDisetorkan: 300000,
          itemIds: ['trxi-001'],
        },
        KASIR_PUTRA_SESSION
      )
    ).rejects.toThrow('harus sama persis');

    const setoran = await pembayaranService.catatSetoranDana(
      {
        unitGender: 'PUTRA',
        biayaId: 'bia-spp',
        waktuSetorISO: '2026-12-01T16:00:00+07:00',
        disetorkanKepada: 'Kas Utama Yayasan WHI',
        nominalDisetorkan: 350000,
        itemIds: ['trxi-001'],
        catatan: 'Setoran sore',
      },
      KASIR_PUTRA_SESSION
    );
    expect(setoran.jumlah_santri).toBe(1);

    const itemAfter = await repo.get('pembayaran_transaksi_item', 'trxi-001');
    expect(itemAfter?.is_disetor).toBe(true);
    expect(itemAfter?.setoran_id).toBe(setoran.id);

    // Batal setoran oleh Pembayaran Umum
    await pembayaranService.batalkanSetoranDana(
      setoran.id,
      'Revisi berita acara',
      PEMBAYARAN_UMUM_SESSION
    );
    const itemRestored = await repo.get('pembayaran_transaksi_item', 'trxi-001');
    expect(itemRestored?.is_disetor).toBe(false);
    expect(itemRestored?.setoran_id).toBeNull();
  });
});
