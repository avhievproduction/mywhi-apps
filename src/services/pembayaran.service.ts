import { getRoleConfig } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type {
  AdminSession,
  AlokasiSetoran,
  Beasiswa,
  MasterBiaya,
  MetodePembayaran,
  Notifikasi,
  PaketBiaya,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Santri,
  TagihanSantri,
  TahunAjaran,
  TarifKhususBiaya,
  UnitGender,
} from '@/types';
import {
  buildDocumentNumber,
  formatRupiah,
  generateUUID,
  getSequenceKey,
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

export interface AlokasiInput {
  tagihanId: string;
  nominal: number;
}

export function allocateTotalToTagihan(
  openTagihan: TagihanSantri[],
  biayaMap: Map<string, MasterBiaya>,
  totalNominal: number
): AlokasiInput[] {
  const sorted = [...openTagihan].sort((a, b) =>
    a.jatuh_tempo.localeCompare(b.jatuh_tempo)
  );
  let remaining = Math.max(0, Math.round(totalNominal));
  const result: AlokasiInput[] = [];

  for (const t of sorted) {
    if (remaining <= 0) break;
    if (t.sisa <= 0) continue;
    const biaya = biayaMap.get(t.biaya_id);
    const allowPartial = biaya ? biaya.boleh_cicil : false;

    if (!allowPartial) {
      if (remaining >= t.sisa) {
        result.push({ tagihanId: t.id, nominal: t.sisa });
        remaining -= t.sisa;
      }
    } else {
      const alloc = Math.min(remaining, t.sisa);
      if (alloc > 0) {
        result.push({ tagihanId: t.id, nominal: alloc });
        remaining -= alloc;
      }
    }
  }

  return result;
}

export const pembayaranService = {
  async prosesPembayaran(params: {
    santri: Santri;
    alokasi: AlokasiInput[];
    metode: MetodePembayaran;
    waktuBayarISO?: string;
    isBackdate?: boolean;
    catatan?: string | null;
    petugas: AdminSession | null;
  }): Promise<{
    transaksi: PembayaranTransaksi;
    items: PembayaranTransaksiItem[];
  }> {
    const { santri, alokasi, metode } = params;
    if (alokasi.length === 0) {
      throw new Error('Pilih minimal 1 tagihan untuk dibayar.');
    }

    const waktuBayar = params.waktuBayarISO ?? toISOJakarta();
    const isBackdate = Boolean(params.isBackdate);
    if (isBackdate && !params.catatan?.trim()) {
      throw new Error('Transaksi tanggal mundur (Backdate) wajib menyertakan alasan di catatan.');
    }

    const result = await repo.transaction(async (tx) => {
      const allBiaya = await tx.list('master_biaya');
      const biayaMap = new Map(allBiaya.map((b) => [b.id, b]));

      const trxId = crypto.randomUUID ? crypto.randomUUID() : `trx-${Date.now()}`;
      const bayarDate = new Date(waktuBayar);
      const seqKey = getSequenceKey('TRX', Number.isNaN(bayarDate.getTime()) ? new Date() : bayarDate);
      const seqNum = await tx.nextSequence(seqKey);
      const noTransaksi = buildDocumentNumber(
        'TRX',
        seqNum,
        Number.isNaN(bayarDate.getTime()) ? new Date() : bayarDate
      );

      let totalNominal = 0;
      const createdItems: PembayaranTransaksiItem[] = [];

      for (const al of alokasi) {
        const nominal = Math.round(al.nominal);
        if (nominal <= 0) {
          throw new Error('Nominal pembayaran tiap tagihan harus lebih dari Rp 0.');
        }
        const tagihan = await tx.get('tagihan_santri', al.tagihanId);
        if (!tagihan) {
          throw new Error(`Tagihan ${al.tagihanId} tidak ditemukan.`);
        }
        if (tagihan.santri_id !== santri.id) {
          throw new Error('Tagihan tidak sesuai dengan santri yang dipilih.');
        }
        if (tagihan.unit_gender !== santri.unit_gender) {
          throw new Error('Pelanggaran isolasi unit Putra/Putri terdeteksi.');
        }
        if (tagihan.status === 'LUNAS' || tagihan.status === 'DIBEBASKAN' || tagihan.status === 'DIBATALKAN') {
          throw new Error(`Tagihan ${tagihan.no_tagihan} sudah berstatus ${tagihan.status}.`);
        }
        if (nominal > tagihan.sisa) {
          throw new Error(
            `Nominal untuk ${tagihan.no_tagihan} (${formatRupiah(nominal)}) melebihi sisa tagihan (${formatRupiah(tagihan.sisa)}).`
          );
        }

        const biaya = biayaMap.get(tagihan.biaya_id);
        const bolehCicil = biaya ? biaya.boleh_cicil : false;
        if (!bolehCicil && nominal < tagihan.sisa) {
          throw new Error(
            `Biaya "${tagihan.nama_tagihan_lengkap}" tidak mengizinkan cicilan dan harus dibayar penuh (${formatRupiah(tagihan.sisa)}).`
          );
        }

        const nextTerbayar = tagihan.terbayar + nominal;
        const nextSisa = Math.max(0, tagihan.nominal_tagihan - nextTerbayar);
        const nextStatus = nextSisa === 0 ? 'LUNAS' : 'SEBAGIAN';

        await tx.update('tagihan_santri', tagihan.id, {
          terbayar: nextTerbayar,
          sisa: nextSisa,
          status: nextStatus,
        });

        const item: PembayaranTransaksiItem = {
          id: crypto.randomUUID ? crypto.randomUUID() : `trxi-${Date.now()}-${Math.random()}`,
          transaksi_id: trxId,
          tagihan_id: tagihan.id,
          biaya_id: tagihan.biaya_id,
          santri_id: santri.id,
          unit_gender: santri.unit_gender,
          nominal_alokasi: nominal,
          is_disetor: false,
          setoran_id: null,
          status: 'VALID',
        };
        await tx.create('pembayaran_transaksi_item', item);
        createdItems.push(item);
        totalNominal += nominal;
      }

      const transaksi: PembayaranTransaksi = {
        id: trxId,
        no_transaksi: noTransaksi,
        santri_id: santri.id,
        unit_gender: santri.unit_gender,
        waktu_bayar: waktuBayar,
        is_backdate: isBackdate,
        metode,
        total_nominal: totalNominal,
        catatan: params.catatan?.trim() || null,
        status: 'VALID',
        alasan_void: null,
        void_by: null,
        void_at: null,
        petugas_id: params.petugas?.user_id ?? 'system',
        petugas_nama: toUpperName(params.petugas?.nama_tampil ?? 'KASIR WHI'),
      };
      await tx.create('pembayaran_transaksi', transaksi);

      return { transaksi, items: createdItems };
    });

    await auditService.logActivity({
      ...actorMeta(params.petugas),
      modul: 'PEMBAYARAN',
      aksi: 'PROSES_PEMBAYARAN',
      detail: `Menerima pembayaran ${result.transaksi.no_transaksi} dari ${santri.nama} (${santri.nis}) sebesar ${formatRupiah(
        result.transaksi.total_nominal
      )} [${metode}].`,
    });

    return result;
  },

  async voidTransaksi(
    transaksiId: string,
    alasanVoid: string,
    session: AdminSession | null,
    allowSuperAdminDisetorOverride = false
  ): Promise<{
    ok: boolean;
    hasDisetor?: boolean;
    error?: string;
    transaksi?: PembayaranTransaksi;
  }> {
    const cleanReason = alasanVoid.trim();
    if (cleanReason.length < 3) {
      return { ok: false, error: 'Alasan pembatalan (Void) wajib diisi.' };
    }

    const trx = await repo.get('pembayaran_transaksi', transaksiId);
    if (!trx) return { ok: false, error: 'Transaksi tidak ditemukan.' };
    if (trx.status === 'VOID') {
      return { ok: false, error: 'Transaksi ini sudah berstatus VOID.' };
    }

    const items = await repo.list('pembayaran_transaksi_item', {
      where: [{ field: 'transaksi_id', op: '==', value: transaksiId }],
    });

    const disetorItems = items.filter((it) => it.is_disetor);
    if (disetorItems.length > 0) {
      if (session?.role !== 'SUPER_ADMIN') {
        return {
          ok: false,
          hasDisetor: true,
          error: `Transaksi ini memiliki ${disetorItems.length} item yang sudah disetorkan. Batalkan/sesuaikan setoran terlebih dahulu atau hubungi Super Admin.`,
        };
      }
      if (!allowSuperAdminDisetorOverride) {
        return {
          ok: false,
          hasDisetor: true,
          error: `Perhatian Super Admin: ${disetorItems.length} item sudah berstatus disetor. Konfirmasi override untuk membatalkan dan menyesuaikan alokasi setoran.`,
        };
      }
    }

    const now = toISOJakarta();
    const updatedTrx = await repo.transaction(async (tx) => {
      const updated = await tx.update('pembayaran_transaksi', transaksiId, {
        status: 'VOID',
        alasan_void: cleanReason,
        void_by: session?.nama_tampil ?? 'ADMIN',
        void_at: now,
      });

      const affectedTagihanIds = new Set<string>();
      for (const item of items) {
        await tx.update('pembayaran_transaksi_item', item.id, {
          status: 'VOID',
          is_disetor: false,
          setoran_id: null,
        });
        affectedTagihanIds.add(item.tagihan_id);
      }

      // Hitung ulang terbayar, sisa, dan status tiap tagihan terdampak
      for (const tagihanId of affectedTagihanIds) {
        const tagihan = await tx.get('tagihan_santri', tagihanId);
        if (!tagihan) continue;

        const allItemsForTagihan = await tx.list('pembayaran_transaksi_item', {
          where: [{ field: 'tagihan_id', op: '==', value: tagihanId }],
        });
        const totalValid = allItemsForTagihan
          .filter((it) => it.status === 'VALID')
          .reduce((sum, it) => sum + it.nominal_alokasi, 0);

        const nextSisa = Math.max(0, tagihan.nominal_tagihan - totalValid);
        const nextStatus =
          tagihan.status === 'DIBEBASKAN'
            ? 'DIBEBASKAN'
            : nextSisa === 0
              ? 'LUNAS'
              : totalValid > 0
                ? 'SEBAGIAN'
                : 'BELUM_BAYAR';

        await tx.update('tagihan_santri', tagihanId, {
          terbayar: totalValid,
          sisa: nextSisa,
          status: nextStatus,
        });
      }

      return updated;
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'VOID_TRANSAKSI',
      detail: `Void transaksi ${trx.no_transaksi} (${formatRupiah(
        trx.total_nominal
      )}). Alasan: ${cleanReason}`,
    });

    return { ok: true, transaksi: updatedTrx };
  },

  async hapusPermanenVoid(
    transaksiId: string,
    session: AdminSession | null
  ): Promise<{ ok: boolean; error?: string }> {
    if (session?.role !== 'SUPER_ADMIN') {
      return {
        ok: false,
        error: 'Hanya Super Admin yang diizinkan menghapus permanen transaksi Void.',
      };
    }

    const trx = await repo.get('pembayaran_transaksi', transaksiId);
    if (!trx) return { ok: false, error: 'Transaksi tidak ditemukan.' };
    if (trx.status !== 'VOID') {
      return {
        ok: false,
        error: 'Hanya transaksi berstatus VOID yang boleh dihapus permanen.',
      };
    }

    const items = await repo.list('pembayaran_transaksi_item', {
      where: [{ field: 'transaksi_id', op: '==', value: transaksiId }],
    });

    await repo.batchWrite([
      ...items.map((it) => ({
        type: 'delete' as const,
        collection: 'pembayaran_transaksi_item' as const,
        id: it.id,
      })),
      { type: 'delete', collection: 'pembayaran_transaksi', id: transaksiId },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'HAPUS_PERMANEN_VOID_TRANSAKSI',
      detail: `Menghapus permanen transaksi VOID ${trx.no_transaksi}.`,
    });

    return { ok: true };
  },

  async approveVerifikasiWali(params: {
    verifikasiId: string;
    alokasiOverride?: AlokasiInput[];
    session: AdminSession | null;
  }): Promise<PembayaranTransaksi> {
    const req = await repo.get('pembayaran_verifikasi_wali', params.verifikasiId);
    if (!req) throw new Error('Pengajuan verifikasi tidak ditemukan.');
    if (req.status !== 'MENUNGGU') {
      throw new Error('Pengajuan ini sudah diproses sebelumnya.');
    }

    const santri = await repo.get('santri', req.santri_id);
    if (!santri) throw new Error('Data santri tidak ditemukan.');

    let alokasi = params.alokasiOverride;
    if (!alokasi || alokasi.length === 0) {
      const [allTagihan, allBiaya] = await Promise.all([
        repo.list('tagihan_santri', {
          where: [{ field: 'santri_id', op: '==', value: santri.id }],
        }),
        repo.list('master_biaya'),
      ]);
      const targetTagihan = allTagihan.filter((t) =>
        req.tagihan_ids.includes(t.id)
      );
      const biayaMap = new Map(allBiaya.map((b) => [b.id, b]));
      alokasi = allocateTotalToTagihan(
        targetTagihan,
        biayaMap,
        req.total_nominal
      );
    }

    const { transaksi } = await this.prosesPembayaran({
      santri,
      alokasi,
      metode:
        req.metode_transfer === 'QRIS_STATIS' ? 'QRIS_DIGITAL' : 'TRANSFER_BANK',
      catatan: req.catatan_wali
        ? `Verifikasi Bayar Mandiri: ${req.catatan_wali}`
        : 'Verifikasi Pembayaran Mandiri Portal Wali',
      petugas: params.session,
    });

    const now = toISOJakarta();
    await repo.batchWrite([
      {
        type: 'update',
        collection: 'pembayaran_verifikasi_wali',
        id: req.id,
        patch: {
          status: 'DISETUJUI',
          transaksi_id: transaksi.id,
          verified_by: params.session?.user_id ?? 'admin',
          verified_at: now,
        },
      },
      {
        type: 'create',
        collection: 'notifikasi',
        data: {
          id: crypto.randomUUID ? crypto.randomUUID() : `not-${Date.now()}`,
          penerima_tipe: 'WALI',
          penerima_id: santri.id,
          judul: 'Pembayaran Mandiri Diverifikasi',
          isi: `Pembayaran sebesar ${formatRupiah(
            transaksi.total_nominal
          )} telah disetujui (${transaksi.no_transaksi}). Kwitansi digital tersedia.`,
          tautan: '/portal/pembayaran',
          dibaca: false,
          created_at: now,
        } as Notifikasi,
      },
    ]);

    return transaksi;
  },

  async rejectVerifikasiWali(
    verifikasiId: string,
    alasanTolak: string,
    session: AdminSession | null
  ): Promise<void> {
    const req = await repo.get('pembayaran_verifikasi_wali', verifikasiId);
    if (!req) throw new Error('Pengajuan tidak ditemukan.');
    const now = toISOJakarta();

    await repo.batchWrite([
      {
        type: 'update',
        collection: 'pembayaran_verifikasi_wali',
        id: verifikasiId,
        patch: {
          status: 'DITOLAK',
          alasan_tolak: alasanTolak.trim(),
          verified_by: session?.user_id ?? 'admin',
          verified_at: now,
        },
      },
      {
        type: 'create',
        collection: 'notifikasi',
        data: {
          id: crypto.randomUUID ? crypto.randomUUID() : `not-${Date.now()}`,
          penerima_tipe: 'WALI',
          penerima_id: req.santri_id,
          judul: 'Bukti Pembayaran Ditolak',
          isi: `Pengajuan verifikasi pembayaran ditolak: ${alasanTolak.trim()}`,
          tautan: '/portal/pembayaran',
          dibaca: false,
          created_at: now,
        } as Notifikasi,
      },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'TOLAK_VERIFIKASI_WALI',
      detail: `Menolak bukti transfer wali santri ${req.santri_id}. Alasan: ${alasanTolak.trim()}`,
    });
  },

  // ==================== TAHAP 8: MASTER BIAYA, TARIF KHUSUS & PAKET ====================

  async saveMasterBiaya(
    payload: Omit<MasterBiaya, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<MasterBiaya> {
    const cleanKode = toUpperName(payload.kode).replace(/\s+/g, '');
    if (!cleanKode || !payload.nama_biaya.trim()) {
      throw new Error('Kode dan nama biaya wajib diisi.');
    }
    const existingAll = await repo.list('master_biaya');
    const duplicate = existingAll.find(
      (b) => b.kode.toUpperCase() === cleanKode && b.id !== payload.id
    );
    if (duplicate) {
      throw new Error(`Kode biaya "${cleanKode}" sudah digunakan.`);
    }

    const record: MasterBiaya = {
      id: payload.id ?? generateUUID(),
      kode: cleanKode,
      nama_biaya: payload.nama_biaya.trim(),
      kategori: payload.kategori,
      pola: payload.pola,
      tarif_putra: Math.max(0, Math.round(payload.tarif_putra)),
      tarif_putri: Math.max(0, Math.round(payload.tarif_putri)),
      boleh_cicil: payload.boleh_cicil,
      auto_generate: payload.auto_generate,
      tgl_jatuh_tempo_default: Math.min(31, Math.max(1, Math.round(payload.tgl_jatuh_tempo_default))),
      aktif: payload.aktif,
    };

    const saved = payload.id
      ? await repo.update('master_biaya', payload.id, record)
      : await repo.create('master_biaya', record);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: payload.id ? 'UBAH_MASTER_BIAYA' : 'TAMBAH_MASTER_BIAYA',
      detail: `${payload.id ? 'Memperbarui' : 'Menambahkan'} jenis biaya ${saved.kode} (${saved.nama_biaya}).`,
    });

    return saved;
  },

  async deleteMasterBiaya(
    biayaId: string,
    session: AdminSession | null
  ): Promise<{ deleted: boolean; error?: string }> {
    const biaya = await repo.get('master_biaya', biayaId);
    if (!biaya) return { deleted: false, error: 'Jenis biaya tidak ditemukan.' };

    const [usedTagihan, paketAll] = await Promise.all([
      repo.list('tagihan_santri', {
        where: [{ field: 'biaya_id', op: '==', value: biayaId }],
        limit: 1,
      }),
      repo.list('paket_biaya'),
    ]);

    if (usedTagihan.length > 0) {
      return {
        deleted: false,
        error:
          'Jenis biaya ini sudah memiliki tagihan santri sehingga tidak boleh dihapus. Nonaktifkan saja bila tidak lagi dipakai.',
      };
    }

    if (paketAll.some((p) => p.biaya_ids.includes(biayaId))) {
      return {
        deleted: false,
        error:
          'Jenis biaya ini masih terdaftar di Paket Biaya. Keluarkan dari paket terlebih dahulu atau nonaktifkan biaya.',
      };
    }

    const tarifTerkait = await repo.list('tarif_khusus_biaya', {
      where: [{ field: 'biaya_id', op: '==', value: biayaId }],
    });
    await repo.batchWrite([
      ...tarifTerkait.map((t) => ({
        type: 'delete' as const,
        collection: 'tarif_khusus_biaya' as const,
        id: t.id,
      })),
      { type: 'delete', collection: 'master_biaya', id: biayaId },
    ]);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'HAPUS_MASTER_BIAYA',
      detail: `Menghapus jenis biaya ${biaya.kode} (${biaya.nama_biaya}).`,
    });

    return { deleted: true };
  },

  async saveTarifKhusus(
    payload: Omit<TarifKhususBiaya, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<TarifKhususBiaya> {
    if (!payload.biaya_id || !payload.target_id) {
      throw new Error('Jenis biaya dan target tarif khusus wajib dipilih.');
    }
    const existing = await repo.list('tarif_khusus_biaya', {
      where: [{ field: 'biaya_id', op: '==', value: payload.biaya_id }],
    });
    const dup = existing.find(
      (t) =>
        t.target_tipe === payload.target_tipe &&
        t.target_id === payload.target_id &&
        t.id !== payload.id
    );
    if (dup) {
      throw new Error('Tarif khusus untuk kombinasi biaya & target tersebut sudah ada.');
    }

    const rec: TarifKhususBiaya = {
      id: payload.id ?? generateUUID(),
      biaya_id: payload.biaya_id,
      target_tipe: payload.target_tipe,
      target_id: payload.target_id,
      nominal: Math.max(0, Math.round(payload.nominal)),
      aktif: payload.aktif,
    };

    const saved = payload.id
      ? await repo.update('tarif_khusus_biaya', payload.id, rec)
      : await repo.create('tarif_khusus_biaya', rec);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: payload.id ? 'UBAH_TARIF_KHUSUS' : 'TAMBAH_TARIF_KHUSUS',
      detail: `Tarif khusus ${saved.target_tipe} (${saved.target_id}) sebesar ${formatRupiah(saved.nominal)}.`,
    });

    return saved;
  },

  async deleteTarifKhusus(id: string, session: AdminSession | null): Promise<void> {
    await repo.delete('tarif_khusus_biaya', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'HAPUS_TARIF_KHUSUS',
      detail: `Menghapus pengecualian tarif khusus ${id}.`,
    });
  },

  async savePaketBiaya(
    payload: Omit<PaketBiaya, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<PaketBiaya> {
    if (!payload.nama_paket.trim() || payload.biaya_ids.length === 0) {
      throw new Error('Nama paket dan minimal 1 komponen biaya wajib diisi.');
    }
    const rec: PaketBiaya = {
      id: payload.id ?? generateUUID(),
      nama_paket: payload.nama_paket.trim(),
      biaya_ids: Array.from(new Set(payload.biaya_ids)),
      aktif: payload.aktif,
    };
    const saved = payload.id
      ? await repo.update('paket_biaya', payload.id, rec)
      : await repo.create('paket_biaya', rec);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: payload.id ? 'UBAH_PAKET_BIAYA' : 'TAMBAH_PAKET_BIAYA',
      detail: `${payload.id ? 'Memperbarui' : 'Membuat'} paket biaya ${saved.nama_paket} (${saved.biaya_ids.length} pos).`,
    });
    return saved;
  },

  async deletePaketBiaya(id: string, session: AdminSession | null): Promise<void> {
    const paket = await repo.get('paket_biaya', id);
    await repo.delete('paket_biaya', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'HAPUS_PAKET_BIAYA',
      detail: `Menghapus paket biaya ${paket?.nama_paket ?? id}.`,
    });
  },

  // ==================== TAHAP 8: BEASISWA & PENGECUALIAN BIAYA ====================

  async ajukanAtauBuatBeasiswa(
    payload: {
      id?: string;
      santri: Santri;
      tipe_potongan: Beasiswa['tipe_potongan'];
      nilai_potongan: number;
      cakupan_biaya_ids: string[];
      alasan: string;
      no_sk: string;
      masa_berlaku: Beasiswa['masa_berlaku'];
    },
    session: AdminSession | null
  ): Promise<Beasiswa> {
    if (!payload.alasan.trim() || !payload.no_sk.trim()) {
      throw new Error('Alasan dan Nomor SK beasiswa wajib diisi.');
    }
    if (payload.cakupan_biaya_ids.length === 0) {
      throw new Error('Pilih minimal 1 pos biaya dalam cakupan beasiswa.');
    }

    const canApprove = session
      ? getRoleConfig(session.role).canApproveBeasiswa
      : false;
    const now = toISOJakarta();
    const nilaiBersih =
      payload.tipe_potongan === 'BEBAS_PENUH'
        ? 100
        : payload.tipe_potongan === 'PERSENTASE'
          ? Math.min(100, Math.max(1, Math.round(payload.nilai_potongan)))
          : Math.max(1, Math.round(payload.nilai_potongan));

    const rec: Beasiswa = {
      id: payload.id ?? generateUUID(),
      santri_id: payload.santri.id,
      unit_gender: payload.santri.unit_gender,
      tipe_potongan: payload.tipe_potongan,
      nilai_potongan: nilaiBersih,
      cakupan_biaya_ids: Array.from(new Set(payload.cakupan_biaya_ids)),
      alasan: payload.alasan.trim(),
      no_sk: toUpperName(payload.no_sk),
      masa_berlaku: payload.masa_berlaku,
      status: canApprove ? 'AKTIF' : 'MENUNGGU_PERSETUJUAN',
      diajukan_oleh: session?.nama_tampil ?? 'ADMIN',
      approved_by: canApprove ? session?.nama_tampil ?? 'SUPER_ADMIN' : null,
      approved_at: canApprove ? now : null,
      created_at: now,
    };

    const saved = await repo.create('beasiswa', rec);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: canApprove ? 'BUAT_BEASISWA_AKTIF' : 'AJUKAN_BEASISWA',
      detail: `${canApprove ? 'Menerbitkan' : 'Mengajukan'} beasiswa ${saved.no_sk} untuk ${payload.santri.nama} (${saved.tipe_potongan}).`,
    });

    return saved;
  },

  async updateBeasiswa(
    id: string,
    patch: Partial<
      Pick<
        Beasiswa,
        'tipe_potongan' | 'nilai_potongan' | 'cakupan_biaya_ids' | 'alasan' | 'no_sk' | 'masa_berlaku'
      >
    >,
    session: AdminSession | null
  ): Promise<Beasiswa> {
    const existing = await repo.get('beasiswa', id);
    if (!existing) throw new Error('Data beasiswa tidak ditemukan.');
    const updated = await repo.update('beasiswa', id, {
      ...patch,
      no_sk: patch.no_sk ? toUpperName(patch.no_sk) : existing.no_sk,
    });
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'UBAH_BEASISWA',
      detail: `Memperbarui data beasiswa ${updated.no_sk}.`,
    });
    return updated;
  },

  async approveBeasiswa(id: string, session: AdminSession | null): Promise<Beasiswa> {
    if (!session || !getRoleConfig(session.role).canApproveBeasiswa) {
      throw new Error(
        'Hanya Pembayaran Umum atau Super Admin yang berwenang menyetujui beasiswa.'
      );
    }
    const existing = await repo.get('beasiswa', id);
    if (!existing) throw new Error('Beasiswa tidak ditemukan.');
    if (existing.status !== 'MENUNGGU_PERSETUJUAN') {
      throw new Error('Hanya pengajuan berstatus Menunggu Persetujuan yang dapat disetujui.');
    }
    const now = toISOJakarta();
    const updated = await repo.update('beasiswa', id, {
      status: 'AKTIF',
      approved_by: session.nama_tampil,
      approved_at: now,
    });
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'SETUJUI_BEASISWA',
      detail: `Menyetujui beasiswa ${existing.no_sk} untuk santri ${existing.santri_id}.`,
    });
    return updated;
  },

  async rejectBeasiswa(
    id: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<Beasiswa> {
    if (!session || !getRoleConfig(session.role).canApproveBeasiswa) {
      throw new Error(
        'Hanya Pembayaran Umum atau Super Admin yang berwenang menolak beasiswa.'
      );
    }
    if (alasan.trim().length < 3) {
      throw new Error('Alasan penolakan beasiswa wajib diisi.');
    }
    const existing = await repo.get('beasiswa', id);
    if (!existing) throw new Error('Beasiswa tidak ditemukan.');
    const now = toISOJakarta();
    const updated = await repo.update('beasiswa', id, {
      status: 'DITOLAK',
      alasan: `${existing.alasan} [DITOLAK: ${alasan.trim()}]`,
      approved_by: session.nama_tampil,
      approved_at: now,
    });
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'TOLAK_BEASISWA',
      detail: `Menolak beasiswa ${existing.no_sk}. Alasan: ${alasan.trim()}`,
    });
    return updated;
  },

  async cabutBeasiswa(
    id: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<Beasiswa> {
    if (alasan.trim().length < 3) {
      throw new Error('Alasan pencabutan beasiswa wajib diisi.');
    }
    const existing = await repo.get('beasiswa', id);
    if (!existing) throw new Error('Beasiswa tidak ditemukan.');
    const updated = await repo.update('beasiswa', id, {
      status: 'DICABUT',
      alasan: `${existing.alasan} [DICABUT: ${alasan.trim()}]`,
    });
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'CABUT_BEASISWA',
      detail: `Mencabut beasiswa ${existing.no_sk}. Alasan: ${alasan.trim()}`,
    });
    return updated;
  },

  async previewApplyBeasiswaKeTagihan(beasiswaId: string): Promise<
    Array<{
      tagihan: TagihanSantri;
      potonganBaru: number;
      nominalTagihanBaru: number;
      sisaBaru: number;
      statusBaru: TagihanSantri['status'];
    }>
  > {
    const [b, tagihanAll] = await Promise.all([
      repo.get('beasiswa', beasiswaId),
      repo.list('tagihan_santri'),
    ]);
    if (!b || b.status !== 'AKTIF') return [];
    const target = tagihanAll.filter(
      (t) =>
        t.santri_id === b.santri_id &&
        (t.status === 'BELUM_BAYAR' || t.status === 'SEBAGIAN') &&
        b.cakupan_biaya_ids.includes(t.biaya_id)
    );
    return target.map((t) => {
      const pot = computeSingleBeasiswaPotongan(t.nominal_awal, b);
      const nextPotongan = Math.max(t.potongan_beasiswa, pot);
      const nominalBaru = Math.max(0, t.nominal_awal - nextPotongan);
      const sisaBaru = Math.max(0, nominalBaru - t.terbayar);
      const statusBaru: TagihanSantri['status'] =
        nominalBaru === 0
          ? 'DIBEBASKAN'
          : sisaBaru === 0
            ? 'LUNAS'
            : t.terbayar > 0
              ? 'SEBAGIAN'
              : 'BELUM_BAYAR';
      return {
        tagihan: t,
        potonganBaru: nextPotongan,
        nominalTagihanBaru: nominalBaru,
        sisaBaru,
        statusBaru,
      };
    });
  },

  async applyBeasiswaKeTagihanTerbuka(
    beasiswaId: string,
    session: AdminSession | null
  ): Promise<number> {
    const preview = await this.previewApplyBeasiswaKeTagihan(beasiswaId);
    if (preview.length === 0) return 0;
    await repo.batchWrite(
      preview.map((p) => ({
        type: 'update',
        collection: 'tagihan_santri',
        id: p.tagihan.id,
        patch: {
          potongan_beasiswa: p.potonganBaru,
          nominal_tagihan: p.nominalTagihanBaru,
          sisa: p.sisaBaru,
          status: p.statusBaru,
        },
      }))
    );
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'TERAPKAN_BEASISWA_TAGIHAN',
      detail: `Menerapkan potongan beasiswa ${beasiswaId} ke ${preview.length} tagihan terbuka.`,
    });
    return preview.length;
  },

  async previewPulihkanTagihanDariBeasiswa(beasiswaId: string): Promise<TagihanSantri[]> {
    const [b, tagihanAll] = await Promise.all([
      repo.get('beasiswa', beasiswaId),
      repo.list('tagihan_santri'),
    ]);
    if (!b) return [];
    return tagihanAll.filter(
      (t) =>
        t.santri_id === b.santri_id &&
        b.cakupan_biaya_ids.includes(t.biaya_id) &&
        t.potongan_beasiswa > 0 &&
        t.terbayar === 0 &&
        (t.status === 'BELUM_BAYAR' || t.status === 'DIBEBASKAN')
    );
  },

  async pulihkanTagihanDariBeasiswa(
    beasiswaId: string,
    session: AdminSession | null
  ): Promise<number> {
    const list = await this.previewPulihkanTagihanDariBeasiswa(beasiswaId);
    if (list.length === 0) return 0;
    await repo.batchWrite(
      list.map((t) => ({
        type: 'update',
        collection: 'tagihan_santri',
        id: t.id,
        patch: {
          potongan_beasiswa: 0,
          nominal_tagihan: t.nominal_awal,
          sisa: t.nominal_awal,
          status: 'BELUM_BAYAR',
        },
      }))
    );
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'PULIHKAN_TAGIHAN_CABUT_BEASISWA',
      detail: `Memulihkan ${list.length} tagihan belum dibayar setelah pencabutan beasiswa ${beasiswaId}.`,
    });
    return list.length;
  },

  // ==================== TAHAP 8: TAGIHAN MASSAL IDEMPOTEN & REKALKULASI ====================

  async previewTagihanMassal(params: {
    unitGender: UnitGender;
    biayaIds: string[];
    santriIds?: string[];
    kelasIds?: string[];
    sasaranMode: 'SEMUA_AKTIF' | 'KELAS_TERTENTU' | 'MANUAL';
    tahunAjaranId: string;
    periodeKey: string;
    periodeLabel: string;
    jatuhTempo: string;
  }): Promise<TagihanMassalPreviewResult> {
    const [santriAll, biayaAll, tarifAll, tagihanAll, beasiswaAll, taList] =
      await Promise.all([
        repo.list('santri'),
        repo.list('master_biaya'),
        repo.list('tarif_khusus_biaya'),
        repo.list('tagihan_santri'),
        repo.list('beasiswa'),
        repo.list('tahun_ajaran'),
      ]);

    const activeTa = taList.find((t) => t.id === params.tahunAjaranId) ?? null;
    const biayaMap = new Map(biayaAll.map((b) => [b.id, b]));
    const selectedBiaya = params.biayaIds
      .map((id) => biayaMap.get(id))
      .filter((b): b is MasterBiaya => Boolean(b));

    const eligibleSantri = santriAll.filter((s) => {
      if (s.unit_gender !== params.unitGender) return false;
      if (s.status_santri === 'LULUS' || s.status_santri === 'MUTASI') return false;
      if (params.sasaranMode === 'KELAS_TERTENTU') {
        return Boolean(s.kelas_id && params.kelasIds?.includes(s.kelas_id));
      }
      if (params.sasaranMode === 'MANUAL') {
        return Boolean(params.santriIds?.includes(s.id));
      }
      return true;
    });

    const existingActiveByKey = new Map<string, TagihanSantri>();
    for (const t of tagihanAll) {
      if (t.status !== 'DIBATALKAN') {
        existingActiveByKey.set(t.idempotency_key, t);
      }
    }

    const akanTerbit: TagihanMassalPreviewItem[] = [];
    const dilewati: TagihanMassalSkippedItem[] = [];

    for (const santri of eligibleSantri) {
      for (const biaya of selectedBiaya) {
        const key = `${santri.id}_${biaya.id}_${params.periodeKey}`;
        const existing = existingActiveByKey.get(key);
        if (existing) {
          dilewati.push({
            santri,
            biaya,
            idempotencyKey: key,
            existingNoTagihan: existing.no_tagihan,
            alasan: `Sudah terbit (${existing.no_tagihan})`,
          });
          continue;
        }

        const tarifRes = resolveEffectiveTarif(santri, biaya, tarifAll);
        const potRes = computePotonganBeasiswa(
          tarifRes.nominal,
          santri.id,
          biaya.id,
          beasiswaAll,
          activeTa
        );
        const nominalTagihan = Math.max(0, tarifRes.nominal - potRes.potongan);
        const statusAwal: TagihanSantri['status'] =
          potRes.isBebasPenuh || nominalTagihan === 0
            ? 'DIBEBASKAN'
            : 'BELUM_BAYAR';

        akanTerbit.push({
          santri,
          biaya,
          idempotencyKey: key,
          namaTagihanLengkap: params.periodeLabel
            ? `${biaya.nama_biaya} — ${params.periodeLabel}`
            : biaya.nama_biaya,
          tarifSumber: tarifRes.sumber,
          nominalAwal: tarifRes.nominal,
          potonganBeasiswa: potRes.potongan,
          beasiswaNoSk: potRes.beasiswa?.no_sk ?? null,
          nominalTagihan,
          statusAwal,
        });
      }
    }

    const totalNominalAwal = akanTerbit.reduce((s, it) => s + it.nominalAwal, 0);
    const totalPotongan = akanTerbit.reduce((s, it) => s + it.potonganBeasiswa, 0);
    const totalNominalNetto = akanTerbit.reduce((s, it) => s + it.nominalTagihan, 0);
    const jumlahTerkenaBeasiswa = akanTerbit.filter(
      (it) => it.potonganBeasiswa > 0
    ).length;

    return {
      sasaranSantriCount: eligibleSantri.length,
      akanTerbit,
      dilewati,
      jumlahTerkenaBeasiswa,
      totalNominalAwal,
      totalPotongan,
      totalNominalNetto,
    };
  },

  async terbitkanTagihanMassal(
    params: {
      unitGender: UnitGender;
      biayaIds: string[];
      santriIds?: string[];
      kelasIds?: string[];
      sasaranMode: 'SEMUA_AKTIF' | 'KELAS_TERTENTU' | 'MANUAL';
      tahunAjaranId: string;
      periodeKey: string;
      periodeLabel: string;
      jatuhTempo: string;
    },
    session: AdminSession | null,
    onProgress?: (done: number, total: number) => void
  ): Promise<{
    preview: TagihanMassalPreviewResult;
    created: TagihanSantri[];
  }> {
    const preview = await this.previewTagihanMassal(params);
    if (preview.akanTerbit.length === 0) {
      return { preview, created: [] };
    }

    const now = toISOJakarta();
    const invDate = new Date();
    const seqKey = getSequenceKey('INV', invDate);
    const created: TagihanSantri[] = [];
    const total = preview.akanTerbit.length;
    const BATCH_SIZE = 50;

    for (let start = 0; start < total; start += BATCH_SIZE) {
      const slice = preview.akanTerbit.slice(start, start + BATCH_SIZE);
      const batchOps: Array<{
        type: 'create';
        collection: 'tagihan_santri';
        data: TagihanSantri;
      }> = [];

      for (const item of slice) {
        const seq = await repo.nextSequence(seqKey);
        const noTagihan = buildDocumentNumber('INV', seq, invDate);
        const doc: TagihanSantri = {
          id: generateUUID(),
          no_tagihan: noTagihan,
          idempotency_key: item.idempotencyKey,
          santri_id: item.santri.id,
          unit_gender: item.santri.unit_gender,
          biaya_id: item.biaya.id,
          nama_tagihan_lengkap: item.namaTagihanLengkap,
          tahun_ajaran_id: params.tahunAjaranId,
          periode_key: params.periodeKey,
          jatuh_tempo: params.jatuhTempo,
          nominal_awal: item.nominalAwal,
          potongan_beasiswa: item.potonganBeasiswa,
          nominal_tagihan: item.nominalTagihan,
          terbayar: 0,
          sisa: item.nominalTagihan,
          status: item.statusAwal,
          created_at: now,
        };
        batchOps.push({ type: 'create', collection: 'tagihan_santri', data: doc });
        created.push(doc);
      }

      await repo.batchWrite(batchOps);
      onProgress?.(Math.min(start + slice.length, total), total);
    }

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'TERBITKAN_TAGIHAN_MASSAL',
      detail: `Menerbitkan ${created.length} tagihan (${preview.dilewati.length} dilewati idempoten) periode ${params.periodeKey} unit ${params.unitGender}.`,
    });

    return { preview, created };
  },

  async editTagihanBelumBayar(
    tagihanId: string,
    patch: {
      nominal_awal?: number;
      jatuh_tempo?: string;
      nama_tagihan_lengkap?: string;
    },
    session: AdminSession | null
  ): Promise<TagihanSantri> {
    const existing = await repo.get('tagihan_santri', tagihanId);
    if (!existing) throw new Error('Tagihan tidak ditemukan.');
    if (existing.terbayar > 0) {
      throw new Error(
        'Tagihan yang sudah memiliki pembayaran tidak boleh diedit. Lakukan Void transaksi pembayaran terlebih dahulu.'
      );
    }
    if (existing.status === 'DIBATALKAN' || existing.status === 'LUNAS') {
      throw new Error(`Tagihan berstatus ${existing.status} tidak dapat diubah.`);
    }

    const nextAwal =
      patch.nominal_awal !== undefined
        ? Math.max(0, Math.round(patch.nominal_awal))
        : existing.nominal_awal;
    const nextPotongan = Math.min(nextAwal, existing.potongan_beasiswa);
    const nextNominal = Math.max(0, nextAwal - nextPotongan);
    const nextStatus: TagihanSantri['status'] =
      nextNominal === 0 ? 'DIBEBASKAN' : 'BELUM_BAYAR';

    const updated = await repo.update('tagihan_santri', tagihanId, {
      nominal_awal: nextAwal,
      potongan_beasiswa: nextPotongan,
      nominal_tagihan: nextNominal,
      sisa: nextNominal,
      status: nextStatus,
      jatuh_tempo: patch.jatuh_tempo ?? existing.jatuh_tempo,
      nama_tagihan_lengkap:
        patch.nama_tagihan_lengkap?.trim() || existing.nama_tagihan_lengkap,
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'EDIT_TAGIHAN',
      detail: `Mengubah tagihan ${updated.no_tagihan} menjadi ${formatRupiah(updated.nominal_tagihan)}.`,
    });

    return updated;
  },

  async voidTagihan(
    tagihanId: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<TagihanSantri> {
    if (alasan.trim().length < 3) {
      throw new Error('Alasan pembatalan tagihan wajib diisi.');
    }
    const existing = await repo.get('tagihan_santri', tagihanId);
    if (!existing) throw new Error('Tagihan tidak ditemukan.');
    if (existing.status === 'DIBATALKAN') {
      throw new Error('Tagihan ini sudah dibatalkan.');
    }

    const validItems = await repo.list('pembayaran_transaksi_item', {
      where: [
        { field: 'tagihan_id', op: '==', value: tagihanId },
        { field: 'status', op: '==', value: 'VALID' },
      ],
    });
    if (validItems.length > 0 || existing.terbayar > 0) {
      throw new Error(
        'Tagihan memiliki pembayaran VALID. Lakukan Void transaksi terkait terlebih dahulu sebelum membatalkan tagihan.'
      );
    }

    const updated = await repo.update('tagihan_santri', tagihanId, {
      status: 'DIBATALKAN',
      sisa: 0,
      nama_tagihan_lengkap: `${existing.nama_tagihan_lengkap} [BATAL: ${alasan.trim()}]`,
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'VOID_TAGIHAN',
      detail: `Membatalkan tagihan ${existing.no_tagihan}. Alasan: ${alasan.trim()}`,
    });

    return updated;
  },

  async hitungUlangTagihan(
    unitGender: UnitGender,
    session: AdminSession | null
  ): Promise<{ checkedCount: number; fixedCount: number }> {
    const [tagihanList, itemsAll, trxAll] = await Promise.all([
      repo.list('tagihan_santri', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
      repo.list('pembayaran_transaksi_item', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
      repo.list('pembayaran_transaksi', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
    ]);

    const validTrxIds = new Set(
      trxAll.filter((t) => t.status === 'VALID').map((t) => t.id)
    );
    const paidByTagihan = new Map<string, number>();
    for (const it of itemsAll) {
      if (it.status === 'VALID' && validTrxIds.has(it.transaksi_id)) {
        paidByTagihan.set(
          it.tagihan_id,
          (paidByTagihan.get(it.tagihan_id) ?? 0) + it.nominal_alokasi
        );
      }
    }

    const fixes: Array<{
      type: 'update';
      collection: 'tagihan_santri';
      id: string;
      patch: Partial<TagihanSantri>;
    }> = [];

    for (const t of tagihanList) {
      if (t.status === 'DIBATALKAN') continue;
      const expectedNominal = Math.max(0, t.nominal_awal - t.potongan_beasiswa);
      const expectedTerbayar = paidByTagihan.get(t.id) ?? 0;
      const expectedSisa = Math.max(0, expectedNominal - expectedTerbayar);
      const expectedStatus: TagihanSantri['status'] =
        expectedNominal === 0
          ? 'DIBEBASKAN'
          : expectedSisa === 0
            ? 'LUNAS'
            : expectedTerbayar > 0
              ? 'SEBAGIAN'
              : 'BELUM_BAYAR';

      if (
        t.nominal_tagihan !== expectedNominal ||
        t.terbayar !== expectedTerbayar ||
        t.sisa !== expectedSisa ||
        t.status !== expectedStatus
      ) {
        fixes.push({
          type: 'update',
          collection: 'tagihan_santri',
          id: t.id,
          patch: {
            nominal_tagihan: expectedNominal,
            terbayar: expectedTerbayar,
            sisa: expectedSisa,
            status: expectedStatus,
          },
        });
      }
    }

    if (fixes.length > 0) {
      await repo.batchWrite(fixes);
    }

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'HITUNG_ULANG_TAGIHAN',
      detail: `Rekalkulasi tagihan unit ${unitGender}: diperiksa ${tagihanList.length}, diperbaiki ${fixes.length}.`,
    });

    return { checkedCount: tagihanList.length, fixedCount: fixes.length };
  },

  async detectAutoGenerateCandidates(unitGender: UnitGender): Promise<{
    monthlyCandidates: Array<{
      biaya: MasterBiaya;
      periodeKey: string;
      belumTerbitCount: number;
    }>;
    santriBaruTanpaTagihanCount: number;
    currentPeriodeKey: string;
  }> {
    const [biayaAll, santriAll, tagihanAll] = await Promise.all([
      repo.list('master_biaya'),
      repo.list('santri', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
      repo.list('tagihan_santri', {
        where: [{ field: 'unit_gender', op: '==', value: unitGender }],
      }),
    ]);

    const isoToday = toISOJakarta().slice(0, 10);
    const currentPeriodeKey = isoToday.slice(0, 7); // YYYY-MM
    const activeSantri = santriAll.filter((s) => s.status_santri === 'AKTIF');
    const activeKeys = new Set(
      tagihanAll
        .filter((t) => t.status !== 'DIBATALKAN')
        .map((t) => t.idempotency_key)
    );

    const monthlyCandidates = biayaAll
      .filter((b) => b.aktif && b.auto_generate === 'TIAP_BULAN')
      .map((biaya) => {
        const missing = activeSantri.filter(
          (s) => !activeKeys.has(`${s.id}_${biaya.id}_${currentPeriodeKey}`)
        );
        return {
          biaya,
          periodeKey: currentPeriodeKey,
          belumTerbitCount: missing.length,
        };
      })
      .filter((c) => c.belumTerbitCount > 0);

    // Deteksi santri aktif (baru masuk / belum pernah punya tagihan aktif sama sekali)
    const santriBaruTanpaTagihanCount = activeSantri.filter((s) => {
      return !tagihanAll.some(
        (t) => t.santri_id === s.id && t.status !== 'DIBATALKAN'
      );
    }).length;

    return {
      monthlyCandidates,
      santriBaruTanpaTagihanCount,
      currentPeriodeKey,
    };
  },

  // ==================== TAHAP 8: ALOKASI & PENYETORAN DANA ====================

  async catatSetoranDana(
    params: {
      unitGender: UnitGender;
      biayaId: string;
      waktuSetorISO: string;
      disetorkanKepada: string;
      nominalDisetorkan: number;
      itemIds: string[];
      catatan?: string | null;
    },
    session: AdminSession | null
  ): Promise<AlokasiSetoran> {
    if (!params.disetorkanKepada.trim()) {
      throw new Error('Tujuan penyetoran dana (Disetorkan Kepada) wajib diisi.');
    }
    if (params.itemIds.length === 0) {
      throw new Error('Pilih minimal 1 rincian pembayaran santri yang akan disetorkan.');
    }

    const setoran = await repo.transaction(async (tx) => {
      const selectedItems: PembayaranTransaksiItem[] = [];
      for (const itemId of params.itemIds) {
        const it = await tx.get('pembayaran_transaksi_item', itemId);
        if (!it) throw new Error(`Item transaksi ${itemId} tidak ditemukan.`);
        if (it.unit_gender !== params.unitGender) {
          throw new Error('Pelanggaran isolasi unit Putra/Putri pada setoran.');
        }
        if (it.biaya_id !== params.biayaId) {
          throw new Error('Item transaksi tidak sesuai dengan Pos Biaya setoran.');
        }
        if (it.status !== 'VALID') {
          throw new Error('Hanya transaksi berstatus VALID yang boleh disetorkan.');
        }
        if (it.is_disetor) {
          throw new Error('Terdapat item transaksi yang sudah disetorkan sebelumnya.');
        }
        selectedItems.push(it);
      }

      const sumItems = selectedItems.reduce((s, it) => s + it.nominal_alokasi, 0);
      const nominalInput = Math.round(params.nominalDisetorkan);
      if (nominalInput !== sumItems) {
        throw new Error(
          `Nominal disetorkan (${formatRupiah(
            nominalInput
          )}) harus sama persis dengan total item terpilih (${formatRupiah(sumItems)}).`
        );
      }

      const uniqueSantri = new Set(selectedItems.map((it) => it.santri_id)).size;
      const newSetoran: AlokasiSetoran = {
        id: generateUUID(),
        unit_gender: params.unitGender,
        biaya_id: params.biayaId,
        waktu_setor: params.waktuSetorISO || toISOJakarta(),
        disetorkan_kepada: params.disetorkanKepada.trim(),
        nominal_disetorkan: sumItems,
        jumlah_santri: uniqueSantri,
        transaksi_item_ids: selectedItems.map((it) => it.id),
        catatan: params.catatan?.trim() || null,
        petugas_id: session?.user_id ?? 'system',
        petugas_nama: toUpperName(session?.nama_tampil ?? 'PETUGAS PEMBAYARAN'),
      };

      await tx.create('alokasi_setoran', newSetoran);
      for (const it of selectedItems) {
        await tx.update('pembayaran_transaksi_item', it.id, {
          is_disetor: true,
          setoran_id: newSetoran.id,
        });
      }

      return newSetoran;
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'CATAT_SETORAN_DANA',
      detail: `Menyetorkan ${formatRupiah(setoran.nominal_disetorkan)} (${setoran.jumlah_santri} santri) kepada ${setoran.disetorkan_kepada}.`,
    });

    return setoran;
  },

  async batalkanSetoranDana(
    setoranId: string,
    alasan: string,
    session: AdminSession | null
  ): Promise<void> {
    if (!session || !getRoleConfig(session.role).canApproveBeasiswa) {
      throw new Error(
        'Hanya Pembayaran Umum atau Super Admin yang dapat membatalkan setoran.'
      );
    }
    if (alasan.trim().length < 3) {
      throw new Error('Alasan pembatalan setoran wajib diisi.');
    }

    const setoran = await repo.get('alokasi_setoran', setoranId);
    if (!setoran) throw new Error('Data setoran tidak ditemukan.');

    await repo.transaction(async (tx) => {
      for (const itemId of setoran.transaksi_item_ids) {
        const it = await tx.get('pembayaran_transaksi_item', itemId);
        if (it && it.setoran_id === setoranId) {
          await tx.update('pembayaran_transaksi_item', itemId, {
            is_disetor: false,
            setoran_id: null,
          });
        }
      }
      await tx.delete('alokasi_setoran', setoranId);
    });

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'PEMBAYARAN',
      aksi: 'BATALKAN_SETORAN_DANA',
      detail: `Membatalkan setoran ${formatRupiah(setoran.nominal_disetorkan)} ke ${setoran.disetorkan_kepada}. Alasan: ${alasan.trim()}`,
    });
  },
};

// ==================== PURE CALCULATION HELPERS (TAHAP 8) ====================

export interface ResolvedTarifResult {
  nominal: number;
  sumber: 'SANTRI' | 'KELAS' | 'KELOMPOK' | 'STANDAR_GENDER';
}

/** Prioritas tarif khusus: SANTRI > KELAS > KELOMPOK > STANDAR_GENDER */
export function resolveEffectiveTarif(
  santri: Santri,
  biaya: MasterBiaya,
  tarifKhususList: TarifKhususBiaya[]
): ResolvedTarifResult {
  const activeForBiaya = tarifKhususList.filter(
    (t) => t.aktif && t.biaya_id === biaya.id
  );

  const bySantri = activeForBiaya.find(
    (t) => t.target_tipe === 'SANTRI' && t.target_id === santri.id
  );
  if (bySantri) {
    return { nominal: bySantri.nominal, sumber: 'SANTRI' };
  }

  const byKelas = activeForBiaya.find(
    (t) => t.target_tipe === 'KELAS' && t.target_id === santri.kelas_id
  );
  if (byKelas) {
    return { nominal: byKelas.nominal, sumber: 'KELAS' };
  }

  const byKelompok = activeForBiaya.find(
    (t) =>
      t.target_tipe === 'KELOMPOK' &&
      (t.target_id === santri.jenjang_formal ||
        t.target_id === santri.asrama_id ||
        t.target_id === santri.status_santri ||
        t.target_id === santri.kelas_id)
  );
  if (byKelompok) {
    return { nominal: byKelompok.nominal, sumber: 'KELOMPOK' };
  }

  const nominal =
    santri.unit_gender === 'PUTRA' ? biaya.tarif_putra : biaya.tarif_putri;
  return { nominal, sumber: 'STANDAR_GENDER' };
}

export function isBeasiswaKedaluwarsa(
  beasiswa: Beasiswa,
  activeTahunAjaran?: TahunAjaran | null
): boolean {
  if (beasiswa.masa_berlaku === 'PERMANEN') return false;
  if (!activeTahunAjaran) return false;
  const createdDate = beasiswa.created_at.slice(0, 10);
  return createdDate < activeTahunAjaran.tanggal_mulai;
}

export function computeSingleBeasiswaPotongan(
  nominalAwal: number,
  beasiswa: Beasiswa
): number {
  const safeAwal = Math.max(0, Math.round(nominalAwal));
  if (beasiswa.tipe_potongan === 'BEBAS_PENUH') return safeAwal;
  if (beasiswa.tipe_potongan === 'PERSENTASE') {
    return Math.min(safeAwal, Math.round(safeAwal * (beasiswa.nilai_potongan / 100)));
  }
  return Math.min(safeAwal, Math.max(0, Math.round(beasiswa.nilai_potongan)));
}

export function computePotonganBeasiswa(
  nominalAwal: number,
  santriId: string,
  biayaId: string,
  beasiswaList: Beasiswa[],
  activeTahunAjaran?: TahunAjaran | null
): {
  potongan: number;
  isBebasPenuh: boolean;
  beasiswa: Beasiswa | null;
} {
  const candidates = beasiswaList.filter(
    (b) =>
      b.santri_id === santriId &&
      b.status === 'AKTIF' &&
      !isBeasiswaKedaluwarsa(b, activeTahunAjaran) &&
      (b.cakupan_biaya_ids.length === 0 || b.cakupan_biaya_ids.includes(biayaId))
  );

  if (candidates.length === 0) {
    return { potongan: 0, isBebasPenuh: false, beasiswa: null };
  }

  let bestBeasiswa: Beasiswa | null = null;
  let bestPotongan = 0;

  for (const b of candidates) {
    const pot = computeSingleBeasiswaPotongan(nominalAwal, b);
    if (pot >= bestPotongan) {
      bestPotongan = pot;
      bestBeasiswa = b;
    }
  }

  return {
    potongan: bestPotongan,
    isBebasPenuh: bestBeasiswa?.tipe_potongan === 'BEBAS_PENUH' || bestPotongan >= nominalAwal,
    beasiswa: bestBeasiswa,
  };
}

export interface TagihanMassalPreviewItem {
  santri: Santri;
  biaya: MasterBiaya;
  idempotencyKey: string;
  namaTagihanLengkap: string;
  tarifSumber: ResolvedTarifResult['sumber'];
  nominalAwal: number;
  potonganBeasiswa: number;
  beasiswaNoSk: string | null;
  nominalTagihan: number;
  statusAwal: TagihanSantri['status'];
}

export interface TagihanMassalSkippedItem {
  santri: Santri;
  biaya: MasterBiaya;
  idempotencyKey: string;
  existingNoTagihan: string;
  alasan: string;
}

export interface TagihanMassalPreviewResult {
  sasaranSantriCount: number;
  akanTerbit: TagihanMassalPreviewItem[];
  dilewati: TagihanMassalSkippedItem[];
  jumlahTerkenaBeasiswa: number;
  totalNominalAwal: number;
  totalPotongan: number;
  totalNominalNetto: number;
}
