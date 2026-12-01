import { repo } from '@/repositories';
import { auditService } from '@/services/audit.service';
import type { Santri, WaliSession } from '@/types';
import { toISOJakarta } from '@/utils/formatters';

const ATTEMPT_STORAGE_KEY = 'mywhi_wali_failed_attempts';
const MAX_WRONG_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 menit
let memoryAttemptFallback: Record<string, number> = {};

function readAttemptMap(): Record<string, number> {
  try {
    if (typeof localStorage === 'undefined') return { ...memoryAttemptFallback };
    const raw = localStorage.getItem(ATTEMPT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return { ...memoryAttemptFallback };
  }
}

function saveAttemptMap(map: Record<string, number>): void {
  memoryAttemptFallback = { ...map };
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const waliAuthService = {
  async verifyWaliLogin(params: {
    santriId: string;
    nisInput: string;
    nowMs?: number;
  }): Promise<{ ok: boolean; session?: WaliSession; error?: string }> {
    const nowMs = params.nowMs ?? Date.now();
    const santri: Santri | null = await repo.get('santri', params.santriId);
    if (!santri || santri.status_santri !== 'AKTIF') {
      return {
        ok: false,
        error: 'Data santri aktif tidak ditemukan.',
      };
    }

    if (santri.portal_blocked) {
      return {
        ok: false,
        error:
          'Akses Portal Wali untuk santri ini sementara dinonaktifkan oleh pengurus. Silakan hubungi sekretariat pesantren.',
      };
    }

    if (santri.portal_locked_until) {
      const lockMs = new Date(santri.portal_locked_until).getTime();
      if (!Number.isNaN(lockMs) && lockMs > nowMs) {
        const minsLeft = Math.max(1, Math.ceil((lockMs - nowMs) / 60_000));
        return {
          ok: false,
          error: `Terlalu banyak percobaan NIS yang salah. Coba lagi dalam ${minsLeft} menit atau hubungi admin.`,
        };
      }
      // Masa lockout berakhir -> bersihkan otomatis
      await repo.update('santri', santri.id, { portal_locked_until: null });
    }

    const cleanNis = params.nisInput.replace(/\D/g, '');
    if (!/^\d{8}$/.test(cleanNis)) {
      return {
        ok: false,
        error: 'Masukkan tepat 8 digit angka NIS untuk verifikasi.',
      };
    }

    const attempts = readAttemptMap();
    if (cleanNis !== santri.nis) {
      const nextCount = (attempts[santri.id] ?? 0) + 1;
      if (nextCount >= MAX_WRONG_ATTEMPTS) {
        const lockUntil = toISOJakarta(new Date(nowMs + LOCKOUT_MS));
        await repo.update('santri', santri.id, {
          portal_locked_until: lockUntil,
        });
        delete attempts[santri.id];
        saveAttemptMap(attempts);
        await auditService.logActivity({
          kategori_actor: 'WALI_SANTRI',
          role: 'WALI_SANTRI',
          actor_id: santri.id,
          actor_nama: santri.nama,
          modul: 'AUTH',
          aksi: 'LOCKOUT_WALI',
          detail: `Akun portal santri ${santri.nama} terkunci 15 menit karena 5x salah input NIS.`,
        });
        return {
          ok: false,
          error:
            'Terlalu banyak percobaan NIS yang salah (5 kali). Akses dikunci selama 15 menit.',
        };
      }

      attempts[santri.id] = nextCount;
      saveAttemptMap(attempts);
      const sisa = MAX_WRONG_ATTEMPTS - nextCount;
      return {
        ok: false,
        error: `NIS tidak sesuai untuk santri terpilih. Sisa percobaan: ${sisa} kali.`,
      };
    }

    // Berhasil login -> reset counter salah & catat last login
    delete attempts[santri.id];
    saveAttemptMap(attempts);

    const nowIso = toISOJakarta(new Date(nowMs));
    await repo.update('santri', santri.id, {
      portal_last_login_at: nowIso,
      portal_locked_until: null,
    });

    const session: WaliSession = {
      santri_id: santri.id,
      nis: santri.nis,
      nama: santri.nama,
      kelas_id: santri.kelas_id ?? '',
      unit_gender: santri.unit_gender,
      login_at: nowIso,
    };

    await auditService.logActivity({
      kategori_actor: 'WALI_SANTRI',
      role: 'WALI_SANTRI',
      actor_id: santri.id,
      actor_nama: santri.nama,
      modul: 'AUTH',
      aksi: 'LOGIN_WALI',
      detail: `Wali santri ${santri.nama} (${santri.nis}) masuk ke Portal Wali.`,
    });

    return { ok: true, session };
  },
};
