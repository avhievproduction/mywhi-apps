import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type {
  AdminSession,
  Berita,
  DoaHarian,
  KalenderAgenda,
  Notifikasi,
  PengaduanSaran,
  Pengumuman,
  StatusPengaduan,
} from '@/types';
import { generateUUID, toISOJakarta } from '@/utils/formatters';

function actorMeta(session: AdminSession | null) {
  return {
    kategori_actor: 'ADMIN_PENGURUS' as const,
    role: session?.role ?? 'SUPER_ADMIN',
    actor_id: session?.user_id ?? 'system',
    actor_nama: session?.nama_tampil ?? 'SYSTEM',
  };
}

/**
 * Sanitasi teks artikel sederhana untuk mencegah XSS (menghapus tag HTML berbahaya,
 * script, event handler, serta skema javascript:).
 */
export function sanitizeSafeRichText(raw: string): string {
  return (raw ?? '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

export function isBeritaTampilPublik(
  b: Berita,
  todayISO = toISOJakarta().slice(0, 10)
): boolean {
  return b.status === 'TAYANG' && b.tanggal_terbit <= todayISO;
}

export function isPengumumanAktif(
  p: Pengumuman,
  todayISO = toISOJakarta().slice(0, 10)
): boolean {
  if (p.tanggal_tayang > todayISO) return false;
  if (p.tanggal_berakhir && p.tanggal_berakhir < todayISO) return false;
  return true;
}

export const informasiService = {
  // ==================== BERITA ====================
  async saveBerita(
    payload: Omit<Berita, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<Berita> {
    if (!payload.judul.trim()) throw new Error('Judul berita wajib diisi.');
    const safeContent = sanitizeSafeRichText(payload.konten);
    if (!safeContent) throw new Error('Isi artikel berita tidak boleh kosong.');

    const record: Berita = {
      id: payload.id ?? generateUUID(),
      judul: payload.judul.trim(),
      gambar_url: payload.gambar_url || '/logo-mywhi.png',
      konten: safeContent,
      penulis: payload.penulis.trim() || session?.nama_tampil || 'Redaksi WHI',
      tanggal_terbit: payload.tanggal_terbit || toISOJakarta().slice(0, 10),
      status: payload.status,
    };

    const saved = payload.id
      ? await repo.update('berita', payload.id, record)
      : await repo.create('berita', record);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: payload.id ? 'UBAH_BERITA' : 'TAMBAH_BERITA',
      detail: `${payload.id ? 'Memperbarui' : 'Membuat'} berita "${saved.judul}" [${saved.status}].`,
    });
    return saved;
  },

  async deleteBerita(id: string, session: AdminSession | null): Promise<void> {
    const existing = await repo.get('berita', id);
    await repo.delete('berita', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: 'HAPUS_BERITA',
      detail: `Menghapus berita "${existing?.judul ?? id}".`,
    });
  },

  // ==================== PENGUMUMAN ====================
  async savePengumuman(
    payload: Omit<Pengumuman, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<Pengumuman> {
    if (!payload.judul.trim() || !payload.isi_ringkas.trim()) {
      throw new Error('Judul dan isi ringkas pengumuman wajib diisi.');
    }
    const cleanRingkas = sanitizeSafeRichText(payload.isi_ringkas).slice(0, 240);
    const record: Pengumuman = {
      id: payload.id ?? generateUUID(),
      judul: payload.judul.trim(),
      isi_ringkas: cleanRingkas,
      tanggal_tayang: payload.tanggal_tayang || toISOJakarta().slice(0, 10),
      tanggal_berakhir: payload.tanggal_berakhir || null,
      is_pinned: Boolean(payload.is_pinned),
    };

    const saved = payload.id
      ? await repo.update('pengumuman', payload.id, record)
      : await repo.create('pengumuman', record);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: payload.id ? 'UBAH_PENGUMUMAN' : 'TAMBAH_PENGUMUMAN',
      detail: `${payload.id ? 'Memperbarui' : 'Menerbitkan'} pengumuman "${saved.judul}".`,
    });
    return saved;
  },

  async deletePengumuman(id: string, session: AdminSession | null): Promise<void> {
    const existing = await repo.get('pengumuman', id);
    await repo.delete('pengumuman', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: 'HAPUS_PENGUMUMAN',
      detail: `Menghapus pengumuman "${existing?.judul ?? id}".`,
    });
  },

  // ==================== KALENDER & AGENDA ====================
  async saveKalenderAgenda(
    payload: Omit<KalenderAgenda, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<KalenderAgenda> {
    if (!payload.judul.trim()) throw new Error('Judul kalender/agenda wajib diisi.');
    const record: KalenderAgenda = {
      id: payload.id ?? generateUUID(),
      tipe: payload.tipe,
      judul: payload.judul.trim(),
      file_url: payload.file_url || '',
      tanggal_mulai: payload.tanggal_mulai || toISOJakarta().slice(0, 10),
      tanggal_selesai:
        payload.tanggal_selesai ||
        payload.tanggal_mulai ||
        toISOJakarta().slice(0, 10),
      jenis_agenda: payload.jenis_agenda ?? 'KEGIATAN',
      sasaran: payload.sasaran ?? 'SEMUA',
      keterangan: sanitizeSafeRichText(payload.keterangan),
    };

    const saved = payload.id
      ? await repo.update('kalender_agenda', payload.id, record)
      : await repo.create('kalender_agenda', record);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: payload.id ? 'UBAH_KALENDER_AGENDA' : 'TAMBAH_KALENDER_AGENDA',
      detail: `Menyimpan ${saved.tipe} "${saved.judul}".`,
    });
    return saved;
  },

  async deleteKalenderAgenda(
    id: string,
    session: AdminSession | null
  ): Promise<void> {
    await repo.delete('kalender_agenda', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: 'HAPUS_KALENDER_AGENDA',
      detail: `Menghapus agenda/kalender ${id}.`,
    });
  },

  // ==================== PENGADUAN & SARAN ====================
  async prosesPengaduan(params: {
    id: string;
    status: StatusPengaduan;
    balasanAdmin: string;
    catatanInternal?: string;
    session: AdminSession | null;
  }): Promise<PengaduanSaran> {
    const existing = await repo.get('pengaduan_saran', params.id);
    if (!existing) throw new Error('Data pengaduan tidak ditemukan.');

    const now = toISOJakarta();
    const updated = await repo.update('pengaduan_saran', params.id, {
      status: params.status,
      balasan_admin: params.balasanAdmin.trim() || existing.balasan_admin,
      catatan_internal:
        params.catatanInternal !== undefined
          ? params.catatanInternal.trim() || null
          : existing.catatan_internal ?? null,
      replied_by: params.session?.nama_tampil ?? 'ADMIN INFORMASI',
      replied_at: now,
    });

    await repo.create('notifikasi', {
      id: generateUUID(),
      penerima_tipe: 'WALI',
      penerima_id: existing.santri_id,
      judul: `Tindak Lanjut Pengaduan (${params.status})`,
      isi: params.balasanAdmin.trim()
        ? `Balasan resmi untuk "${existing.judul}": ${params.balasanAdmin.trim()}`
        : `Status pengaduan "${existing.judul}" diperbarui menjadi ${params.status}.`,
      tautan: '/portal',
      dibaca: false,
      created_at: now,
    } as Notifikasi);

    await auditService.logActivity({
      ...actorMeta(params.session),
      modul: 'INFORMASI',
      aksi: 'BALAS_PENGADUAN',
      detail: `Memperbarui pengaduan "${existing.judul}" menjadi ${params.status}.`,
    });

    return updated;
  },

  // ==================== DOA HARIAN ====================
  async saveDoaHarian(
    payload: Omit<DoaHarian, 'id'> & { id?: string },
    session: AdminSession | null
  ): Promise<DoaHarian> {
    if (!payload.judul.trim() || !payload.arab.trim()) {
      throw new Error('Judul dan teks Arab doa wajib diisi.');
    }
    const record: DoaHarian = {
      id: payload.id ?? generateUUID(),
      judul: payload.judul.trim(),
      arab: payload.arab.trim(),
      latin: payload.latin.trim(),
      arti: payload.arti.trim(),
      kategori: payload.kategori.trim() || 'Harian',
      urutan: Math.max(1, Math.round(payload.urutan || 1)),
    };
    const saved = payload.id
      ? await repo.update('doa_harian', payload.id, record)
      : await repo.create('doa_harian', record);

    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: payload.id ? 'UBAH_DOA_HARIAN' : 'TAMBAH_DOA_HARIAN',
      detail: `Menyimpan doa harian "${saved.judul}".`,
    });
    return saved;
  },

  async deleteDoaHarian(id: string, session: AdminSession | null): Promise<void> {
    await repo.delete('doa_harian', id);
    await auditService.logActivity({
      ...actorMeta(session),
      modul: 'INFORMASI',
      aksi: 'HAPUS_DOA_HARIAN',
      detail: `Menghapus doa harian ${id}.`,
    });
  },
};
