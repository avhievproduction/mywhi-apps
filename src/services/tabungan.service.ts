import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import { settingsService } from '@/services/settings.service';
import type {
  AdminSession,
  JenisAliranTabungan,
  MetodeTabungan,
  Notifikasi,
  Santri,
  TabunganMutasi,
  TabunganPengajuanSetor,
  TabunganRekening,
  UnitGender,
} from '@/types';
import {
  buildDocumentNumber,
  formatRupiah,
  generateUUID,
  toISOJakarta,
  toUpperName,
} from '@/utils/formatters';

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

/**
 * ⚖ KEPUTUSAN Rumus Biaya Admin Penarikan Tabungan:
 * - Pada transaksi TARIK: nominal_kotor adalah jumlah uang tunai yang diminta/diterima santri (net_jumlah = nominal_kotor).
 * - Saldo rekening berkurang sebesar (nominal_kotor + biaya_admin).
 * - biaya_admin dicatat pada mutasi sebagai pendapatan admin operasional (alokasi kas kasir/ustaz).
 * - Pada transaksi SETOR: biaya_admin = 0, net_jumlah = nominal_kotor, saldo bertambah sebesar nominal_kotor.
 */
export function computeTotalPotongTarik(
  nominalKotor: number,
  biayaAdmin: number
): number {
  return Math.max(0, Math.round(nominalKotor)) + Math.max(0, Math.round(biayaAdmin));
}

export function sortMutasiKronologis(list: TabunganMutasi[]): TabunganMutasi[] {
  return [...list].sort((a, b) => {
    const tCmp = a.waktu_transaksi.localeCompare(b.waktu_transaksi);
    if (tCmp !== 0) return tCmp;
    return a.kode_transaksi.localeCompare(b.kode_transaksi);
  });
}

export interface ImporMutasiRowInput {
  barisExcel: number;
  nis: string;
  waktuISO: string;
  jenis: JenisAliranTabungan;
  metode: MetodeTabungan;
  nominal: number;
  keterangan: string;
}

export interface ImporMutasiPreviewRow extends ImporMutasiRowInput {
  valid: boolean;
  error?: string;
  santri?: Santri;
  rekening?: TabunganRekening;
  biayaAdmin: number;
  dedupKey: string;
}

export const tabunganService = {
  // ==================== OPT-IN BUKA BUKU TABUNGAN ====================

  async ajukanBukaBuku(santri: Santri): Promise<TabunganRekening> {
    const existing = await repo.list('tabungan_rekening', {
      where: [{ field: 'santri_id', op: '==', value: santri.id }],
      limit: 1,
    });
    const now = toISOJakarta();
    const first = existing[0];
    if (first) {
      if (first.status === 'AKTIF') {
        throw new Error('Buku tabungan santri ini sudah aktif.');
      }
      if (first.status === 'MENUNGGU_PERSETUJUAN') {
        throw new Error('Pengajuan buka buku tabungan masih menunggu persetujuan.');
      }
      return repo.update('tabungan_rekening', first.id, {
        status: 'MENUNGGU_PERSETUJUAN',
        alasan_tolak: null,
        requested_at: now,
      });
    }

    const rek: TabunganRekening = {
      id: generateUUID(),
      santri_id: santri.id,
      unit_gender: santri.unit_gender,
      status: 'MENUNGGU_PERSETUJUAN',
      alasan_tolak: null,
      saldo_terkini: 0,
      last_printed_line: 0,
      requested_at: now,
      approved_by: null,
      approved_at: null,
    };
    return repo.create('tabungan_rekening', rek);
  },

  async bukaBukuLangsung(
    santri: Santri,
    session: AdminSession | null
  ): Promise<TabunganRekening> {
    const existing = await repo.list('tabungan_rekening', {
      where: [{ field: 'santri_id', op: '==', value: santri.id }],
      limit: 1,
    });
    const now = toISOJakarta();
    const first = existing[0];
    let saved: TabunganRekening;

    if (first) {
      if (first.status === 'AKTIF') {
        throw new Error('Rekening tabungan santri ini sudah berstatus AKTIF.');
      }
      saved = await repo.update('tabungan_rekening', first.id, {
        status: 'AKTIF',
        alasan_tolak: null,
        approved_by: session?.nama_tampil ?? 'PETUGAS LOKET',
        approved_at: now,
      });
    } else {
      const rek: TabunganRekening = {
        id: generateUUID(),
        santri_id: santri.id,
        unit_gender: santri.unit_gender,
        status: 'AKTIF',
        alasan_tolak: null,
        saldo_terkini: 0,
        last_printed_line: 0,
        requested_at: now,
        approved_by: `${session?.nama_tampil ?? 'PETUGAS LOKET'} (Buka Langsung Loket)`,
        approved_at: now,
      };
      saved = await repo.create('tabungan_rekening', rek);
    }

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: santri.id,
      judul: 'Buku Tabungan Santri Diaktifkan',
      isi: `Rekening tabungan ananda ${toUpperName(santri.nama)} telah dibuka dan diaktifkan oleh loket tabungan.`,
      tautan: '/portal/pembayaran',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'BUKA_BUKU_LANGSUNG',
      detail: `Membuka & mengaktifkan buku tabungan langsung di loket untuk ${toUpperName(santri.nama)} (${santri.nis}).`,
    });

    return saved;
  },

  async setujuiBukaBuku(
    rekeningId: string,
    session: AdminSession | null
  ): Promise<TabunganRekening> {
    const rek = await repo.get('tabungan_rekening', rekeningId);
    if (!rek) throw new Error('Data pengajuan rekening tidak ditemukan.');
    if (rek.status !== 'MENUNGGU_PERSETUJUAN') {
      throw new Error('Pengajuan ini sudah diproses sebelumnya.');
    }

    const santri = await repo.get('santri', rek.santri_id);
    const now = toISOJakarta();
    const updated = await repo.update('tabungan_rekening', rekeningId, {
      status: 'AKTIF',
      alasan_tolak: null,
      approved_by: session?.nama_tampil ?? 'ADMIN TABUNGAN',
      approved_at: now,
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: rek.santri_id,
      judul: 'Pengajuan Buku Tabungan Disetujui',
      isi: `Buku tabungan ${santri ? toUpperName(santri.nama) : ''} telah aktif dan siap menerima setoran.`,
      tautan: '/portal/pembayaran',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'SETUJUI_BUKA_BUKU',
      detail: `Menyetujui pembukaan buku tabungan ${santri ? `${toUpperName(santri.nama)} (${santri.nis})` : rek.santri_id}.`,
    });

    return updated;
  },

  async tolakBukaBuku(
    rekeningId: string,
    alasanTolak: string,
    session: AdminSession | null
  ): Promise<TabunganRekening> {
    const clean = alasanTolak.trim();
    if (clean.length < 3) {
      throw new Error('Alasan penolakan pembukaan buku wajib diisi.');
    }
    const rek = await repo.get('tabungan_rekening', rekeningId);
    if (!rek) throw new Error('Data pengajuan rekening tidak ditemukan.');

    const santri = await repo.get('santri', rek.santri_id);
    const now = toISOJakarta();
    const updated = await repo.update('tabungan_rekening', rekeningId, {
      status: 'DITOLAK',
      alasan_tolak: clean,
      approved_by: session?.nama_tampil ?? 'ADMIN TABUNGAN',
      approved_at: now,
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: rek.santri_id,
      judul: 'Pengajuan Buka Buku Tabungan Ditolak',
      isi: `Pengajuan buku tabungan ditolak: ${clean}`,
      tautan: '/portal/pembayaran',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'TOLAK_BUKA_BUKU',
      detail: `Menolak buka buku tabungan ${santri?.nis ?? rek.santri_id}. Alasan: ${clean}`,
    });

    return updated;
  },

  // ==================== SETOR & TARIK TRANSAKSIONAL ====================

  async setor(params: {
    rekeningId: string;
    nominal: number;
    metode: MetodeTabungan;
    keterangan?: string | null;
    waktuISO?: string;
    session: AdminSession | null;
  }): Promise<{ rekening: TabunganRekening; mutasi: TabunganMutasi }> {
    const nominal = Math.round(params.nominal);
    if (nominal <= 0) {
      throw new Error('Nominal setoran harus lebih dari Rp 0.');
    }

    const waktu = params.waktuISO ?? toISOJakarta();
    const result = await repo.transaction(async (tx) => {
      const rek = await tx.get('tabungan_rekening', params.rekeningId);
      if (!rek) throw new Error('Rekening tabungan tidak ditemukan.');
      if (rek.status !== 'AKTIF') {
        throw new Error('Buku tabungan belum berstatus AKTIF (Opt-In).');
      }

      const existingMutasi = await tx.list('tabungan_mutasi', {
        where: [{ field: 'rekening_id', op: '==', value: rek.id }],
      });
      const validMutasi = sortMutasiKronologis(
        existingMutasi.filter((m) => m.status === 'VALID')
      );

      const seq = await tx.nextSequence('TX');
      const kodeTransaksi = buildDocumentNumber('TX', seq);
      const mutasiId = generateUUID();

      const newMutasi: TabunganMutasi = {
        id: mutasiId,
        kode_transaksi: kodeTransaksi,
        rekening_id: rek.id,
        santri_id: rek.santri_id,
        unit_gender: rek.unit_gender,
        waktu_transaksi: waktu,
        jenis_aliran: 'SETOR',
        metode: params.metode,
        nominal_kotor: nominal,
        biaya_admin: 0,
        net_jumlah: nominal,
        saldo_sesudah: rek.saldo_terkini + nominal,
        keterangan: params.keterangan?.trim() || `Setor ${params.metode}`,
        status: 'VALID',
        alasan_void: null,
        petugas_id: params.session?.user_id ?? 'system',
        petugas_nama: toUpperName(params.session?.nama_tampil ?? 'PETUGAS TABUNGAN'),
      };

      // Hitung ulang kronologis bila transaksi dimasukkan sebelum timestamp mutasi lain
      const combined = sortMutasiKronologis([...validMutasi, newMutasi]);
      let running = 0;
      for (const m of combined) {
        running +=
          m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin);
        if (m.id === newMutasi.id) {
          newMutasi.saldo_sesudah = running;
        } else if (m.saldo_sesudah !== running) {
          await tx.update('tabungan_mutasi', m.id, { saldo_sesudah: running });
        }
      }

      await tx.create('tabungan_mutasi', newMutasi);
      const updatedRek = await tx.update('tabungan_rekening', rek.id, {
        saldo_terkini: running,
      });

      return { rekening: updatedRek, mutasi: newMutasi };
    });

    await auditService.logActivity({
      ...actorMeta(params.session),
      modul: 'TABUNGAN',
      aksi: 'SETOR_TABUNGAN',
      detail: `Setor ${result.mutasi.kode_transaksi} sebesar ${formatRupiah(nominal)} (${params.metode}) ke rekening ${result.rekening.santri_id}.`,
    });

    return result;
  },

  async tarik(params: {
    rekeningId: string;
    nominal: number; // nominal_kotor yang diterima santri
    metode: MetodeTabungan;
    keterangan?: string | null;
    waktuISO?: string;
    biayaAdminOverride?: number;
    session: AdminSession | null;
  }): Promise<{ rekening: TabunganRekening; mutasi: TabunganMutasi }> {
    const nominalKotor = Math.round(params.nominal);
    if (nominalKotor <= 0) {
      throw new Error('Nominal penarikan harus lebih dari Rp 0.');
    }

    const sys = await settingsService.getSystemSettings();
    const biayaAdmin =
      params.biayaAdminOverride !== undefined
        ? Math.max(0, Math.round(params.biayaAdminOverride))
        : Math.max(0, Math.round(sys?.tarif_admin_tabungan ?? 0));
    const saldoEndapMin = Math.max(0, Math.round(sys?.saldo_endap_minimum_tabungan ?? 0));
    const batasTarikHarian = Math.max(0, Math.round(sys?.batas_tarik_harian_tabungan ?? 0));

    // Rumus Biaya Admin Penarikan:
    // Total potong saldo = nominal_kotor (diterima santri) + biaya_admin (pendapatan admin)
    const totalPotongSaldo = computeTotalPotongTarik(nominalKotor, biayaAdmin);
    const waktu = params.waktuISO ?? toISOJakarta();
    const tanggalHariIni = waktu.slice(0, 10);

    const result = await repo.transaction(async (tx) => {
      const rek = await tx.get('tabungan_rekening', params.rekeningId);
      if (!rek) throw new Error('Rekening tabungan tidak ditemukan.');
      if (rek.status !== 'AKTIF') {
        throw new Error('Buku tabungan belum berstatus AKTIF (Opt-In).');
      }

      if (rek.saldo_terkini < totalPotongSaldo) {
        throw new Error(
          `Saldo tidak mencukupi. Dibutuhkan ${formatRupiah(
            totalPotongSaldo
          )} (Tarik ${formatRupiah(nominalKotor)} + Admin ${formatRupiah(
            biayaAdmin
          )}), saldo saat ini ${formatRupiah(rek.saldo_terkini)}.`
        );
      }

      if (rek.saldo_terkini - totalPotongSaldo < saldoEndapMin) {
        throw new Error(
          `Penarikan melanggar batas Saldo Endap Minimum sebesar ${formatRupiah(
            saldoEndapMin
          )}.`
        );
      }

      const existingMutasi = await tx.list('tabungan_mutasi', {
        where: [{ field: 'rekening_id', op: '==', value: rek.id }],
      });
      const validMutasi = sortMutasiKronologis(
        existingMutasi.filter((m) => m.status === 'VALID')
      );

      if (batasTarikHarian > 0) {
        const totalTarikHariIni = validMutasi
          .filter(
            (m) =>
              m.jenis_aliran === 'TARIK' &&
              m.waktu_transaksi.slice(0, 10) === tanggalHariIni
          )
          .reduce((s, m) => s + m.nominal_kotor, 0);
        if (totalTarikHariIni + nominalKotor > batasTarikHarian) {
          throw new Error(
            `Melebihi batas tarik harian (${formatRupiah(
              batasTarikHarian
            )}). Sudah tarik hari ini: ${formatRupiah(totalTarikHariIni)}.`
          );
        }
      }

      const seq = await tx.nextSequence('TX');
      const kodeTransaksi = buildDocumentNumber('TX', seq);
      const newMutasi: TabunganMutasi = {
        id: generateUUID(),
        kode_transaksi: kodeTransaksi,
        rekening_id: rek.id,
        santri_id: rek.santri_id,
        unit_gender: rek.unit_gender,
        waktu_transaksi: waktu,
        jenis_aliran: 'TARIK',
        metode: params.metode,
        nominal_kotor: nominalKotor,
        biaya_admin: biayaAdmin,
        net_jumlah: nominalKotor, // net diterima santri
        saldo_sesudah: rek.saldo_terkini - totalPotongSaldo,
        keterangan:
          params.keterangan?.trim() ||
          `Tarik ${params.metode} (Admin ${formatRupiah(biayaAdmin)})`,
        status: 'VALID',
        alasan_void: null,
        petugas_id: params.session?.user_id ?? 'system',
        petugas_nama: toUpperName(params.session?.nama_tampil ?? 'PETUGAS TABUNGAN'),
      };

      const combined = sortMutasiKronologis([...validMutasi, newMutasi]);
      let running = 0;
      for (const m of combined) {
        running +=
          m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin);
        if (running < saldoEndapMin) {
          throw new Error(
            `Saldo kronologis menjadi negatif / di bawah saldo endap (${formatRupiah(
              running
            )}) pada ${m.kode_transaksi}.`
          );
        }
        if (m.id === newMutasi.id) {
          newMutasi.saldo_sesudah = running;
        } else if (m.saldo_sesudah !== running) {
          await tx.update('tabungan_mutasi', m.id, { saldo_sesudah: running });
        }
      }

      await tx.create('tabungan_mutasi', newMutasi);
      const updatedRek = await tx.update('tabungan_rekening', rek.id, {
        saldo_terkini: running,
      });

      return { rekening: updatedRek, mutasi: newMutasi };
    });

    await auditService.logActivity({
      ...actorMeta(params.session),
      modul: 'TABUNGAN',
      aksi: 'TARIK_TABUNGAN',
      detail: `Tarik ${result.mutasi.kode_transaksi}: diterima santri ${formatRupiah(
        nominalKotor
      )}, admin ${formatRupiah(biayaAdmin)}, saldo berkurang ${formatRupiah(
        totalPotongSaldo
      )}.`,
    });

    return result;
  },

  // ==================== VERIFIKASI PENGAJUAN SETOR TRANSFER WALI ====================

  async approvePengajuanSetor(
    pengajuanId: string,
    session: AdminSession | null
  ): Promise<{ pengajuan: TabunganPengajuanSetor; mutasi: TabunganMutasi }> {
    const req = await repo.get('tabungan_pengajuan_setor', pengajuanId);
    if (!req) throw new Error('Pengajuan setor tabungan tidak ditemukan.');
    if (req.status !== 'MENUNGGU') {
      throw new Error('Pengajuan setor ini sudah diproses.');
    }

    const { mutasi } = await this.setor({
      rekeningId: req.rekening_id,
      nominal: req.nominal,
      metode: 'TRANSFER',
      keterangan: req.catatan
        ? `Verifikasi Transfer Wali: ${req.catatan}`
        : 'Verifikasi Transfer Setor Tabungan Wali',
      session,
    });

    const now = toISOJakarta();
    const updated = await repo.update('tabungan_pengajuan_setor', req.id, {
      status: 'DISETUJUI',
      mutasi_id: mutasi.id,
      verified_by: session?.nama_tampil ?? 'ADMIN TABUNGAN',
      verified_at: now,
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: req.santri_id,
      judul: 'Setoran Transfer Tabungan Disetujui',
      isi: `Setoran tabungan sebesar ${formatRupiah(
        req.nominal
      )} telah masuk buku tabungan (${mutasi.kode_transaksi}).`,
      tautan: '/portal/pembayaran',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    return { pengajuan: updated, mutasi };
  },

  async rejectPengajuanSetor(
    pengajuanId: string,
    alasanTolak: string,
    session: AdminSession | null
  ): Promise<TabunganPengajuanSetor> {
    const clean = alasanTolak.trim();
    if (clean.length < 3) {
      throw new Error('Alasan penolakan setoran transfer wajib diisi.');
    }
    const req = await repo.get('tabungan_pengajuan_setor', pengajuanId);
    if (!req) throw new Error('Pengajuan setor tidak ditemukan.');
    if (req.status !== 'MENUNGGU') {
      throw new Error('Pengajuan setor ini sudah diproses.');
    }

    const now = toISOJakarta();
    const updated = await repo.update('tabungan_pengajuan_setor', req.id, {
      status: 'DITOLAK',
      alasan_tolak: clean,
      verified_by: session?.nama_tampil ?? 'ADMIN TABUNGAN',
      verified_at: now,
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: req.santri_id,
      judul: 'Pengajuan Setor Tabungan Ditolak',
      isi: `Pengajuan setor tabungan sebesar ${formatRupiah(
        req.nominal
      )} ditolak: ${clean}`,
      tautan: '/portal/pembayaran',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'TOLAK_PENGAJUAN_SETOR',
      detail: `Menolak setor transfer tabungan ${req.santri_id} sebesar ${formatRupiah(
        req.nominal
      )}. Alasan: ${clean}`,
    });

    return updated;
  },

  // ==================== VOID KRONOLOGIS & REKALKULASI SALDO ====================

  async voidMutasi(
    mutasiId: string,
    alasanVoid: string,
    session: AdminSession | null
  ): Promise<TabunganMutasi> {
    const clean = alasanVoid.trim();
    if (clean.length < 3) {
      throw new Error('Alasan pembatalan (Void) wajib diisi.');
    }

    const updated = await repo.transaction(async (tx) => {
      const target = await tx.get('tabungan_mutasi', mutasiId);
      if (!target) throw new Error('Mutasi tabungan tidak ditemukan.');
      if (target.status === 'VOID') {
        throw new Error('Mutasi ini sudah berstatus VOID.');
      }

      const allForRek = await tx.list('tabungan_mutasi', {
        where: [{ field: 'rekening_id', op: '==', value: target.rekening_id }],
      });

      const remainingValid = sortMutasiKronologis(
        allForRek.filter((m) => m.status === 'VALID' && m.id !== mutasiId)
      );

      // Simulasikan kronologis untuk memastikan TIDAK ADA titik saldo menjadi negatif
      let running = 0;
      const updates: Array<{ id: string; saldo_sesudah: number }> = [];
      for (const m of remainingValid) {
        running +=
          m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin);
        if (running < 0) {
          throw new Error(
            `Void ditolak: membatalkan ${target.kode_transaksi} menyebabkan saldo menjadi negatif (${formatRupiah(
              running
            )}) pada mutasi ${m.kode_transaksi} (${m.waktu_transaksi.slice(0, 10)}).`
          );
        }
        updates.push({ id: m.id, saldo_sesudah: running });
      }

      const voided = await tx.update('tabungan_mutasi', mutasiId, {
        status: 'VOID',
        alasan_void: clean,
      });

      for (const u of updates) {
        await tx.update('tabungan_mutasi', u.id, { saldo_sesudah: u.saldo_sesudah });
      }
      await tx.update('tabungan_rekening', target.rekening_id, {
        saldo_terkini: running,
      });

      return voided;
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'VOID_MUTASI_TABUNGAN',
      detail: `Void mutasi ${updated.kode_transaksi} (${formatRupiah(
        updated.nominal_kotor
      )}). Alasan: ${clean}`,
    });

    return updated;
  },

  async hapusPermanenVoidMutasi(
    mutasiId: string,
    session: AdminSession | null
  ): Promise<void> {
    if (session?.role !== 'SUPER_ADMIN') {
      throw new Error(
        'Hanya Super Admin yang dapat menghapus permanen mutasi berstatus Void.'
      );
    }
    const target = await repo.get('tabungan_mutasi', mutasiId);
    if (!target) throw new Error('Mutasi tidak ditemukan.');
    if (target.status !== 'VOID') {
      throw new Error('Hanya mutasi berstatus VOID yang dapat dihapus permanen.');
    }
    await repo.delete('tabungan_mutasi', mutasiId);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'HAPUS_PERMANEN_VOID_MUTASI',
      detail: `Menghapus permanen mutasi VOID ${target.kode_transaksi}.`,
    });
  },

  async rekalkulasiSaldo(
    rekeningId: string,
    session?: AdminSession | null
  ): Promise<{ before: number; after: number; fixed: boolean }> {
    const res = await repo.transaction(async (tx) => {
      const rek = await tx.get('tabungan_rekening', rekeningId);
      if (!rek) throw new Error('Rekening tabungan tidak ditemukan.');
      const all = await tx.list('tabungan_mutasi', {
        where: [{ field: 'rekening_id', op: '==', value: rekeningId }],
      });
      const valid = sortMutasiKronologis(all.filter((m) => m.status === 'VALID'));

      let running = 0;
      let anyChanged = false;
      for (const m of valid) {
        running +=
          m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin);
        if (m.saldo_sesudah !== running) {
          await tx.update('tabungan_mutasi', m.id, { saldo_sesudah: running });
          anyChanged = true;
        }
      }
      const before = rek.saldo_terkini;
      if (before !== running) {
        await tx.update('tabungan_rekening', rekeningId, { saldo_terkini: running });
        anyChanged = true;
      }
      return { before, after: running, fixed: anyChanged };
    });

    if (session) {
      await auditService.logActivity({
        ...actorMeta(session),
        modul: 'TABUNGAN',
        aksi: 'REKALKULASI_SALDO',
        detail: `Rekalkulasi rekening ${rekeningId}: ${formatRupiah(
          res.before
        )} -> ${formatRupiah(res.after)}.`,
      });
    }
    return res;
  },

  async cekKonsistensiSaldo(unitGender: UnitGender): Promise<{
    checkedCount: number;
    mismatchCount: number;
    mismatches: Array<{
      rekening: TabunganRekening;
      saldoTercatat: number;
      saldoMutasi: number;
      selisih: number;
    }>;
  }> {
    const [rekeningList, mutasiAll] = await Promise.all([
      repo.list('tabungan_rekening', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
      repo.list('tabungan_mutasi', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
    ]);

    const activeRek = rekeningList.filter((r) => r.status === 'AKTIF');
    const mismatches: Array<{
      rekening: TabunganRekening;
      saldoTercatat: number;
      saldoMutasi: number;
      selisih: number;
    }> = [];

    for (const r of activeRek) {
      const valid = sortMutasiKronologis(
        mutasiAll.filter((m) => m.rekening_id === r.id && m.status === 'VALID')
      );
      const calc = valid.reduce(
        (s, m) =>
          s +
          (m.jenis_aliran === 'SETOR'
            ? m.nominal_kotor
            : -computeTotalPotongTarik(m.nominal_kotor, m.biaya_admin)),
        0
      );
      if (calc !== r.saldo_terkini) {
        mismatches.push({
          rekening: r,
          saldoTercatat: r.saldo_terkini,
          saldoMutasi: calc,
          selisih: r.saldo_terkini - calc,
        });
      }
    }

    return {
      checkedCount: activeRek.length,
      mismatchCount: mismatches.length,
      mismatches,
    };
  },

  // ==================== IMPOR MUTASI EXCEL (PRATINJAU, KRONOLOGIS, ANTI-DUPLIKAT) ====================

  async previewImporMutasiExcel(
    rawRows: ImporMutasiRowInput[],
    unitGender: UnitGender
  ): Promise<ImporMutasiPreviewRow[]> {
    const [santriAll, rekAll, mutasiAll, sys] = await Promise.all([
      repo.list('santri'),
      repo.list('tabungan_rekening'),
      repo.list('tabungan_mutasi'),
      settingsService.getSystemSettings(),
    ]);

    const adminTarif = Math.max(0, Math.round(sys?.tarif_admin_tabungan ?? 0));
    const saldoEndap = Math.max(
      0,
      Math.round(sys?.saldo_endap_minimum_tabungan ?? 0)
    );

    const santriByNis = new Map(santriAll.map((s) => [s.nis, s]));
    const rekBySantri = new Map(rekAll.map((r) => [r.santri_id, r]));

    // Anti-duplicate key: NIS + waktu + nominal + jenis
    const existingDedupKeys = new Set(
      mutasiAll
        .filter((m) => m.status === 'VALID')
        .map((m) => {
          const s = santriAll.find((x) => x.id === m.santri_id);
          return `${s?.nis ?? m.santri_id}_${m.waktu_transaksi.slice(0, 16)}_${m.nominal_kotor}_${m.jenis_aliran}`;
        })
    );

    // Urutkan kronologis sesuai aturan sebelum simulasi saldo
    const sortedInput = [...rawRows].sort((a, b) =>
      a.waktuISO.localeCompare(b.waktuISO)
    );

    // Simulasi saldo berjalan per rekening
    const simSaldo = new Map<string, number>();
    for (const r of rekAll) {
      simSaldo.set(r.id, r.saldo_terkini);
    }

    const seenInFile = new Set<string>();
    const results: ImporMutasiPreviewRow[] = [];

    for (const row of sortedInput) {
      const cleanNis = row.nis.replace(/\D/g, '').padStart(8, '0').slice(-8);
      const santri = santriByNis.get(cleanNis);
      const dedupKey = `${cleanNis}_${row.waktuISO.slice(0, 16)}_${Math.round(
        row.nominal
      )}_${row.jenis}`;
      const biayaAdmin = row.jenis === 'TARIK' ? adminTarif : 0;

      if (!santri) {
        results.push({
          ...row,
          nis: cleanNis,
          valid: false,
          error: `Santri NIS ${cleanNis} tidak ditemukan.`,
          biayaAdmin,
          dedupKey,
        });
        continue;
      }

      if (santri.unit_gender !== unitGender) {
        results.push({
          ...row,
          nis: cleanNis,
          santri,
          valid: false,
          error: `Pelanggaran isolasi unit: santri berasal dari Unit ${santri.unit_gender}.`,
          biayaAdmin,
          dedupKey,
        });
        continue;
      }

      const rek = rekBySantri.get(santri.id);
      if (!rek || rek.status !== 'AKTIF') {
        results.push({
          ...row,
          nis: cleanNis,
          santri,
          valid: false,
          error: 'Santri belum memiliki rekening tabungan AKTIF.',
          biayaAdmin,
          dedupKey,
        });
        continue;
      }

      if (existingDedupKeys.has(dedupKey) || seenInFile.has(dedupKey)) {
        results.push({
          ...row,
          nis: cleanNis,
          santri,
          rekening: rek,
          valid: false,
          error: 'Terdeteksi duplikat (NIS + waktu + nominal + jenis sama).',
          biayaAdmin,
          dedupKey,
        });
        continue;
      }

      const curSaldo = simSaldo.get(rek.id) ?? 0;
      const nextSaldo =
        row.jenis === 'SETOR'
          ? curSaldo + Math.round(row.nominal)
          : curSaldo - computeTotalPotongTarik(row.nominal, biayaAdmin);

      if (nextSaldo < saldoEndap) {
        results.push({
          ...row,
          nis: cleanNis,
          santri,
          rekening: rek,
          valid: false,
          error: `Saldo setelah transaksi tidak mencukupi (${formatRupiah(nextSaldo)}).`,
          biayaAdmin,
          dedupKey,
        });
        continue;
      }

      seenInFile.add(dedupKey);
      simSaldo.set(rek.id, nextSaldo);
      results.push({
        ...row,
        nis: cleanNis,
        santri,
        rekening: rek,
        valid: true,
        biayaAdmin,
        dedupKey,
      });
    }

    return results.sort((a, b) => a.barisExcel - b.barisExcel);
  },

  async imporMutasiExcel(
    validRows: ImporMutasiPreviewRow[],
    session: AdminSession | null
  ): Promise<number> {
    const chronoValid = [...validRows]
      .filter((r) => r.valid && r.rekening)
      .sort((a, b) => a.waktuISO.localeCompare(b.waktuISO));

    let imported = 0;
    for (const row of chronoValid) {
      if (!row.rekening) continue;
      if (row.jenis === 'SETOR') {
        await this.setor({
          rekeningId: row.rekening.id,
          nominal: row.nominal,
          metode: row.metode,
          keterangan: row.keterangan || 'Impor Mutasi Excel',
          waktuISO: row.waktuISO,
          session,
        });
      } else {
        await this.tarik({
          rekeningId: row.rekening.id,
          nominal: row.nominal,
          metode: row.metode,
          keterangan: row.keterangan || 'Impor Mutasi Excel',
          waktuISO: row.waktuISO,
          biayaAdminOverride: row.biayaAdmin,
          session,
        });
      }
      imported += 1;
    }

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'TABUNGAN',
      aksi: 'IMPOR_MUTASI_EXCEL',
      detail: `Mengimpor ${imported} mutasi tabungan secara kronologis.`,
    });

    return imported;
  },
};
