import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QrCode, Search, X } from 'lucide-react';
import { filterByRoleScope } from '@/config/rbac.config';
import { repo } from '@/repositories';
import { useAuthStore } from '@/stores/auth.store';
import type { Kelas, Santri } from '@/types';
import { Avatar, GenderBadge, StatusBadge } from '.';
import { QrScannerModal } from './QrScannerModal';

export interface SantriQuickFindProps {
  onSelect: (santri: Santri) => void;
  selectedSantri?: Santri | null;
  onClear?: () => void;
  placeholder?: string;
  onlyAktif?: boolean;
  label?: string;
}

export const SantriQuickFind: React.FC<SantriQuickFindProps> = ({
  onSelect,
  selectedSantri,
  onClear,
  placeholder = 'Cari Nama / NIS 8 digit / NIK santri...',
  onlyAktif = true,
  label = 'Cari Santri atau Scan QR E-ID',
}) => {
  const { adminSession, activeUnitGender } = useAuthStore();
  const [allSantri, setAllSantri] = useState<Santri[]>([]);
  const [kelasMap, setKelasMap] = useState<Map<string, Kelas>>(new Map());
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      const [sList, kList] = await Promise.all([
        repo.list('santri', { orderBy: { field: 'nama', direction: 'asc' } }),
        repo.list('kelas'),
      ]);
      setAllSantri(onlyAktif ? sList.filter((s) => s.status_santri === 'AKTIF') : sList);
      setKelasMap(new Map(kList.map((k) => [k.id, k])));
    })();
  }, [onlyAktif]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const scopedSantri = useMemo(() => {
    if (!adminSession) return allSantri;
    return filterByRoleScope(allSantri, adminSession.role, activeUnitGender);
  }, [allSantri, adminSession, activeUnitGender]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedSantri.slice(0, 8);
    return scopedSantri
      .filter(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.nis.includes(q) ||
          s.nik.includes(q)
      )
      .slice(0, 12);
  }, [scopedSantri, query]);

  const validateScannedNis = (nis: string) => {
    const foundAnywhere = allSantri.find((s) => s.nis === nis);
    if (!foundAnywhere) {
      return { ok: false, message: `Santri dengan NIS ${nis} tidak ditemukan.` };
    }
    const foundInScope = scopedSantri.find((s) => s.nis === nis);
    if (!foundInScope) {
      return {
        ok: false,
        message: 'Santri ini bukan bagian unit Anda (Putra/Putri terpisah).',
      };
    }
    return { ok: true };
  };

  return (
    <div ref={wrapperRef} className="relative w-full space-y-1.5">
      {label && <label className="block text-sm font-semibold text-ink">{label}</label>}

      {selectedSantri ? (
        <div className="flex items-center justify-between gap-3 rounded-card border border-primary/35 bg-hover/50 px-3.5 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={selectedSantri.nama} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-tertiary">
                {selectedSantri.nama}
              </p>
              <p className="text-xs text-muted">
                NIS <span className="font-mono font-bold text-ink">{selectedSantri.nis}</span> •{' '}
                {kelasMap.get(selectedSantri.kelas_id ?? '')?.nama_kelas ?? '-'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GenderBadge kategori={selectedSantri.unit_gender} />
            {onClear && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  onClear();
                }}
                aria-label="Ganti santri"
                className="rounded-base p-1.5 text-muted hover:bg-card hover:text-critical"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder={placeholder}
              className="min-h-[44px] w-full rounded-base border-[1.5px] border-line bg-card pl-9 pr-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:shadow-focus"
            />
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="Scan QR E-ID Santri"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-base border-[1.5px] border-primary bg-primary px-3.5 py-2 text-xs font-bold text-white hover:bg-primary-hover transition-colors shrink-0"
          >
            <QrCode className="h-4 w-4" />
            <span>QR</span>
          </button>
        </div>
      )}

      {/* Dropdown hasil */}
      {!selectedSantri && dropdownOpen && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-card border border-line bg-card shadow-floating divide-y divide-hover">
          {results.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-muted">
              Tidak ada santri yang cocok dalam unit aktif Anda.
            </div>
          ) : (
            results.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelect(s);
                  setDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-hover transition-colors"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{s.nama}</p>
                  <p className="text-xs text-muted">
                    NIS <span className="font-mono">{s.nis}</span> •{' '}
                    {kelasMap.get(s.kelas_id ?? '')?.nama_kelas ?? '-'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <GenderBadge kategori={s.unit_gender} />
                  {!s.is_valid && <StatusBadge status="RESIDU" />}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        validator={validateScannedNis}
        onScan={(nis) => {
          const found = scopedSantri.find((s) => s.nis === nis);
          if (found) onSelect(found);
        }}
      />
    </div>
  );
};
