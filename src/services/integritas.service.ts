import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type { AdminSession } from '@/types';
import { deriveUnitGender } from '@/services/santri.service';

export type IntegritySeverity = 'KRITIS' | 'TINGGI' | 'SEDANG';

export interface IntegrityIssue {
  id: string;
  kode: string;
  judul: string;
  deskripsi: string;
  severity: IntegritySeverity;
  count: number;
  samples: string[];
  fixable: boolean;
  targetIds: string[];
}

export interface IntegrityScanReport {
  scannedAt: string;
  totalIssues: number;
  issues: IntegrityIssue[];
}

function extractTrailingNumber(docNo: string): number {
  const m = /(\d+)$/.exec(docNo);
  return m ? Number(m[1]) : 0;
}

export const integritasService = {
  async scanAll(): Promise<IntegrityScanReport> {
    await repo.init();
    const [
      santriList,
      kelasList,
      tagihanList,
      trxList,
      trxItemList,
      setoranList,
      rekList,
      mutasiList,
      dendaList,
      counterList,
    ] = await Promise.all([
      repo.list('santri'),
      repo.list('kelas'),
      repo.list('tagihan_santri'),
      repo.list('pembayaran_transaksi'),
      repo.list('pembayaran_transaksi_item'),
      repo.list('alokasi_setoran'),
      repo.list('tabungan_rekening'),
      repo.list('tabungan_mutasi'),
      repo.list('keamanan_denda'),
      repo.list('counters'),
    ]);

    const santriMap = new Map(santriList.map((s) => [s.id, s]));
    const kelasIds = new Set(kelasList.map((k) => k.id));
    const setoranIds = new Set(setoranList.map((s) => s.id));
    const validTrxIds = new Set(
      trxList.filter((t) => t.status === 'VALID').map((t) => t.id)
    );

    const issues: IntegrityIssue[] = [];

    // 1. tagihan.terbayar != jumlah item valid
    const itemSumByTagihan = new Map<string, number>();
    for (const it of trxItemList) {
      if (it.status === 'VALID' && validTrxIds.has(it.transaksi_id)) {
        itemSumByTagihan.set(
          it.tagihan_id,
          (itemSumByTagihan.get(it.tagihan_id) ?? 0) + it.nominal_alokasi
        );
      }
    }
    const mismatchedTagihan = tagihanList.filter((t) => {
      if (t.status === 'DIBATALKAN' || t.status === 'DIBEBASKAN') return false;
      const expectedPaid = itemSumByTagihan.get(t.id) ?? 0;
      const expectedSisa = Math.max(0, t.nominal_tagihan - expectedPaid);
      return t.terbayar !== expectedPaid || t.sisa !== expectedSisa;
    });
    if (mismatchedTagihan.length > 0) {
      issues.push({
        id: 'tagihan-terbayar-mismatch',
        kode: 'INT-01',
        judul: 'Tagihan: terbayar/sisa tidak sesuai jumlah item pembayaran valid',
        deskripsi:
          'Nilai terbayar atau sisa pada tagihan berbeda dengan total alokasi transaksi VALID.',
        severity: 'KRITIS',
        count: mismatchedTagihan.length,
        samples: mismatchedTagihan
          .slice(0, 5)
          .map((t) => `${t.no_tagihan} (terbayar ${t.terbayar})`),
        fixable: true,
        targetIds: mismatchedTagihan.map((t) => t.id),
      });
    }

    // 2. saldo rekening != total mutasi valid
    const mutasiSumByRek = new Map<string, number>();
    for (const m of mutasiList) {
      if (m.status !== 'VALID') continue;
      const delta = m.jenis_aliran === 'SETOR' ? m.net_jumlah : -m.net_jumlah;
      mutasiSumByRek.set(
        m.rekening_id,
        (mutasiSumByRek.get(m.rekening_id) ?? 0) + delta
      );
    }
    const mismatchedRek = rekList.filter((r) => {
      const expected = mutasiSumByRek.get(r.id) ?? 0;
      return r.saldo_terkini !== expected;
    });
    if (mismatchedRek.length > 0) {
      issues.push({
        id: 'tabungan-saldo-mismatch',
        kode: 'INT-02',
        judul: 'Tabungan: saldo rekening tidak sesuai total mutasi valid',
        deskripsi:
          'Saldo terkini pada rekening berbeda dengan akumulasi mutasi VALID.',
        severity: 'KRITIS',
        count: mismatchedRek.length,
        samples: mismatchedRek
          .slice(0, 5)
          .map((r) => `${r.id} (saldo ${r.saldo_terkini})`),
        fixable: true,
        targetIds: mismatchedRek.map((r) => r.id),
      });
    }

    // 3. transaksi / mutasi / tagihan yatim (tanpa santri)
    const orphanSamples: string[] = [];
    for (const t of tagihanList) {
      if (!santriMap.has(t.santri_id)) orphanSamples.push(`Tagihan ${t.no_tagihan}`);
    }
    for (const trx of trxList) {
      if (!santriMap.has(trx.santri_id)) orphanSamples.push(`Trx ${trx.no_transaksi}`);
    }
    for (const m of mutasiList) {
      if (!santriMap.has(m.santri_id)) orphanSamples.push(`Mutasi ${m.kode_transaksi}`);
    }
    if (orphanSamples.length > 0) {
      issues.push({
        id: 'orphan-records',
        kode: 'INT-03',
        judul: 'Data Yatim: tagihan/transaksi/mutasi tanpa santri induk',
        deskripsi:
          'Terdapat dokumen keuangan yang merujuk santri_id yang tidak ditemukan pada Data Santri.',
        severity: 'TINGGI',
        count: orphanSamples.length,
        samples: orphanSamples.slice(0, 5),
        fixable: false,
        targetIds: [],
      });
    }

    // 4. Santri aktif tanpa kelas atau kelas sudah dihapus
    const invalidKelasSantri = santriList.filter(
      (s) =>
        s.status_santri === 'AKTIF' && (!s.kelas_id || !kelasIds.has(s.kelas_id))
    );
    if (invalidKelasSantri.length > 0) {
      issues.push({
        id: 'santri-kelas-invalid',
        kode: 'INT-04',
        judul: 'Santri aktif tanpa kelas atau kelas sudah dihapus',
        deskripsi:
          'Santri berstatus AKTIF tidak memiliki kelas_id yang valid di master kelas.',
        severity: 'SEDANG',
        count: invalidKelasSantri.length,
        samples: invalidKelasSantri
          .slice(0, 5)
          .map((s) => `${s.nis} - ${s.nama}`),
        fixable: false,
        targetIds: invalidKelasSantri.map((s) => s.id),
      });
    }

    // 5. unit_gender tidak cocok dengan gender santri
    const mismatchedGender = santriList.filter(
      (s) => s.unit_gender !== deriveUnitGender(s.gender)
    );
    if (mismatchedGender.length > 0) {
      issues.push({
        id: 'unit-gender-mismatch',
        kode: 'INT-05',
        judul: 'unit_gender tidak cocok dengan gender santri',
        deskripsi:
          'Santri L wajib ber-unit PUTRA dan P wajib PUTRI agar isolasi keuangan akurat.',
        severity: 'TINGGI',
        count: mismatchedGender.length,
        samples: mismatchedGender
          .slice(0, 5)
          .map((s) => `${s.nis} (${s.gender} -> ${s.unit_gender})`),
        fixable: true,
        targetIds: mismatchedGender.map((s) => s.id),
      });
    }

    // 6. Item transaksi bertanda is_disetor=true tetapi setoran_id tidak ada
    const brokenSetoranItems = trxItemList.filter(
      (it) => it.is_disetor && (!it.setoran_id || !setoranIds.has(it.setoran_id))
    );
    if (brokenSetoranItems.length > 0) {
      issues.push({
        id: 'setoran-broken-link',
        kode: 'INT-06',
        judul: 'Item pembayaran bertanda disetor tanpa dokumen setoran',
        deskripsi:
          'Item transaksi memiliki is_disetor=true namun setoran_id tidak ditemukan.',
        severity: 'TINGGI',
        count: brokenSetoranItems.length,
        samples: brokenSetoranItems.slice(0, 5).map((it) => it.id),
        fixable: true,
        targetIds: brokenSetoranItems.map((it) => it.id),
      });
    }

    // 7. Nomor dokumen ganda
    const duplicateDocs: string[] = [];
    const checkDup = (vals: string[], prefix: string) => {
      const seen = new Set<string>();
      for (const v of vals) {
        if (!v) continue;
        if (seen.has(v)) duplicateDocs.push(`${prefix}: ${v}`);
        seen.add(v);
      }
    };
    checkDup(tagihanList.map((t) => t.no_tagihan), 'INV');
    checkDup(trxList.map((t) => t.no_transaksi), 'TRX');
    checkDup(mutasiList.map((m) => m.kode_transaksi), 'TX');
    checkDup(dendaList.map((d) => d.no_kwitansi_denda), 'DND');
    if (duplicateDocs.length > 0) {
      issues.push({
        id: 'duplicate-doc-numbers',
        kode: 'INT-07',
        judul: 'Nomor dokumen ganda terdeteksi',
        deskripsi:
          'Ditemukan nomor dokumen kembar pada tagihan, transaksi, mutasi, atau denda.',
        severity: 'KRITIS',
        count: duplicateDocs.length,
        samples: duplicateDocs.slice(0, 5),
        fixable: false,
        targetIds: [],
      });
    }

    // 8. Counter lebih kecil dari nomor urut yang sudah ada
    const counterMap = new Map(counterList.map((c) => [c.id, c.nilai_terakhir]));
    const maxByCounter = new Map<string, number>();
    const bumpMax = (key: string, docNo: string) => {
      const n = extractTrailingNumber(docNo);
      if (n > (maxByCounter.get(key) ?? 0)) maxByCounter.set(key, n);
    };
    for (const t of tagihanList) {
      const ym = t.no_tagihan.split('-')[1] ?? '';
      if (ym) bumpMax(`INV-${ym}`, t.no_tagihan);
    }
    for (const trx of trxList) {
      const ym = trx.no_transaksi.split('-')[1] ?? '';
      if (ym) bumpMax(`TRX-${ym}`, trx.no_transaksi);
    }
    for (const d of dendaList) {
      const ym = d.no_kwitansi_denda.split('-')[1] ?? '';
      if (ym) bumpMax(`DND-${ym}`, d.no_kwitansi_denda);
    }
    for (const m of mutasiList) {
      bumpMax('TX', m.kode_transaksi);
    }

    const laggingCounters: string[] = [];
    for (const [k, maxSeq] of maxByCounter.entries()) {
      const cur = counterMap.get(k) ?? 0;
      if (cur < maxSeq) {
        laggingCounters.push(`${k} (counter=${cur}, max=${maxSeq})`);
      }
    }
    if (laggingCounters.length > 0) {
      issues.push({
        id: 'lagging-counters',
        kode: 'INT-08',
        judul: 'Counter nomor dokumen tertinggal dari dokumen yang ada',
        deskripsi:
          'Nilai counter lebih kecil daripada nomor dokumen tertinggi sehingga berisiko duplikasi.',
        severity: 'TINGGI',
        count: laggingCounters.length,
        samples: laggingCounters.slice(0, 5),
        fixable: true,
        targetIds: Array.from(maxByCounter.keys()),
      });
    }

    return {
      scannedAt: new Date().toISOString(),
      totalIssues: issues.length,
      issues,
    };
  },

  async fixIssue(
    issueId: string,
    session: AdminSession | null
  ): Promise<number> {
    let fixedCount = 0;

    if (issueId === 'tagihan-terbayar-mismatch') {
      const [tagihanList, trxList, trxItemList] = await Promise.all([
        repo.list('tagihan_santri'),
        repo.list('pembayaran_transaksi'),
        repo.list('pembayaran_transaksi_item'),
      ]);
      const validTrxIds = new Set(
        trxList.filter((t) => t.status === 'VALID').map((t) => t.id)
      );
      const itemSumByTagihan = new Map<string, number>();
      for (const it of trxItemList) {
        if (it.status === 'VALID' && validTrxIds.has(it.transaksi_id)) {
          itemSumByTagihan.set(
            it.tagihan_id,
            (itemSumByTagihan.get(it.tagihan_id) ?? 0) + it.nominal_alokasi
          );
        }
      }
      for (const t of tagihanList) {
        if (t.status === 'DIBATALKAN' || t.status === 'DIBEBASKAN') continue;
        const paid = itemSumByTagihan.get(t.id) ?? 0;
        const sisa = Math.max(0, t.nominal_tagihan - paid);
        const status =
          sisa === 0 ? 'LUNAS' : paid > 0 ? 'SEBAGIAN' : 'BELUM_BAYAR';
        if (t.terbayar !== paid || t.sisa !== sisa || t.status !== status) {
          await repo.update('tagihan_santri', t.id, {
            terbayar: paid,
            sisa,
            status,
          });
          fixedCount++;
        }
      }
    } else if (issueId === 'tabungan-saldo-mismatch') {
      const [rekList, mutasiList] = await Promise.all([
        repo.list('tabungan_rekening'),
        repo.list('tabungan_mutasi'),
      ]);
      const mutasiSumByRek = new Map<string, number>();
      for (const m of mutasiList) {
        if (m.status !== 'VALID') continue;
        const delta = m.jenis_aliran === 'SETOR' ? m.net_jumlah : -m.net_jumlah;
        mutasiSumByRek.set(
          m.rekening_id,
          (mutasiSumByRek.get(m.rekening_id) ?? 0) + delta
        );
      }
      for (const r of rekList) {
        const expected = mutasiSumByRek.get(r.id) ?? 0;
        if (r.saldo_terkini !== expected) {
          await repo.update('tabungan_rekening', r.id, {
            saldo_terkini: expected,
          });
          fixedCount++;
        }
      }
    } else if (issueId === 'unit-gender-mismatch') {
      const santriList = await repo.list('santri');
      for (const s of santriList) {
        const expected = deriveUnitGender(s.gender);
        if (s.unit_gender !== expected) {
          await repo.update('santri', s.id, { unit_gender: expected });
          fixedCount++;
        }
      }
    } else if (issueId === 'setoran-broken-link') {
      const [trxItemList, setoranList] = await Promise.all([
        repo.list('pembayaran_transaksi_item'),
        repo.list('alokasi_setoran'),
      ]);
      const setoranIds = new Set(setoranList.map((s) => s.id));
      for (const it of trxItemList) {
        if (it.is_disetor && (!it.setoran_id || !setoranIds.has(it.setoran_id))) {
          await repo.update('pembayaran_transaksi_item', it.id, {
            is_disetor: false,
            setoran_id: null,
          });
          fixedCount++;
        }
      }
    } else if (issueId === 'lagging-counters') {
      const [tagihanList, trxList, mutasiList, dendaList, counterList] =
        await Promise.all([
          repo.list('tagihan_santri'),
          repo.list('pembayaran_transaksi'),
          repo.list('tabungan_mutasi'),
          repo.list('keamanan_denda'),
          repo.list('counters'),
        ]);
      const counterMap = new Map(counterList.map((c) => [c.id, c]));
      const maxByCounter = new Map<string, number>();
      const bump = (k: string, docNo: string) => {
        const n = extractTrailingNumber(docNo);
        if (n > (maxByCounter.get(k) ?? 0)) maxByCounter.set(k, n);
      };
      for (const t of tagihanList) {
        const ym = t.no_tagihan.split('-')[1] ?? '';
        if (ym) bump(`INV-${ym}`, t.no_tagihan);
      }
      for (const trx of trxList) {
        const ym = trx.no_transaksi.split('-')[1] ?? '';
        if (ym) bump(`TRX-${ym}`, trx.no_transaksi);
      }
      for (const d of dendaList) {
        const ym = d.no_kwitansi_denda.split('-')[1] ?? '';
        if (ym) bump(`DND-${ym}`, d.no_kwitansi_denda);
      }
      for (const m of mutasiList) bump('TX', m.kode_transaksi);

      for (const [k, maxSeq] of maxByCounter.entries()) {
        const existing = counterMap.get(k);
        if (!existing) {
          await repo.create('counters', { id: k, nilai_terakhir: maxSeq });
          fixedCount++;
        } else if (existing.nilai_terakhir < maxSeq) {
          await repo.update('counters', k, { nilai_terakhir: maxSeq });
          fixedCount++;
        }
      }
    }

    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: session?.role ?? 'SUPER_ADMIN',
      actor_id: session?.user_id ?? 'system',
      actor_nama: session?.nama_tampil ?? 'SUPER ADMIN',
      modul: 'SISTEM',
      aksi: 'PERBAIKI_INTEGRITAS_DATA',
      detail: `Perbaikan integritas (${issueId}): ${fixedCount} baris diperbarui`,
    });

    return fixedCount;
  },
};
