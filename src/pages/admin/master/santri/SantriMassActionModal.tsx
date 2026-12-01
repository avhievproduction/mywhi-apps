import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Wrench } from 'lucide-react';
import {
  Button,
  DateInput,
  Input,
  Modal,
  RadioCardGroup,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/shared';
import { isGenderCompatibleWithKelas } from '@/services/master.service';
import {
  guardMassAction,
  santriService,
  type MassActionType,
} from '@/services/santri.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Kelas, Santri } from '@/types';

export interface SantriMassActionModalProps {
  open: boolean;
  onClose: () => void;
  selectedSantri: Santri[];
  kelasList: Kelas[];
  onFixResidu: (santri: Santri) => void;
  onCompleted: () => Promise<void> | void;
}

export const SantriMassActionModal: React.FC<SantriMassActionModalProps> = ({
  open,
  onClose,
  selectedSantri,
  kelasList,
  onFixResidu,
  onCompleted,
}) => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [aksi, setAksi] = useState<MassActionType>('PINDAH_KELAS');
  const [targetKelasId, setTargetKelasId] = useState('');
  const [tanggalMutasi, setTanggalMutasi] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [alasanMutasi, setAlasanMutasi] = useState('');
  const [tahunLulus, setTahunLulus] = useState('2026/2027');
  const [tanggalLulus, setTanggalLulus] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k.nama_kelas])),
    [kelasList]
  );

  const residuSelected = useMemo(
    () => selectedSantri.filter((s) => !s.is_valid),
    [selectedSantri]
  );
  const hasResidu = residuSelected.length > 0;

  // Classes compatible with ALL selected santri
  const compatibleTargetKelas = useMemo(
    () =>
      kelasList.filter((k) =>
        selectedSantri.every((s) =>
          isGenderCompatibleWithKelas(s.gender, k.kategori_gender)
        )
      ),
    [kelasList, selectedSantri]
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAksi('PINDAH_KELAS');
    setTargetKelasId('');
    setAlasanMutasi('');
  }, [open]);

  const handleActionChange = (nextVal: string) => {
    const next = nextVal as MassActionType;
    if ((next === 'MUTASI' || next === 'LULUS') && hasResidu) {
      return;
    }
    setAksi(next);
    setError(null);
  };

  const canSubmit = useMemo(() => {
    if (selectedSantri.length === 0) return false;
    if (aksi === 'PINDAH_KELAS') return Boolean(targetKelasId);
    if (hasResidu) return false;
    if (aksi === 'MUTASI') return Boolean(tanggalMutasi && alasanMutasi.trim().length >= 3);
    return Boolean(tahunLulus.trim() && tanggalLulus);
  }, [
    selectedSantri.length,
    aksi,
    targetKelasId,
    hasResidu,
    tanggalMutasi,
    alasanMutasi,
    tahunLulus,
    tanggalLulus,
  ]);

  const handleSubmit = async () => {
    setError(null);
    const guard = guardMassAction(selectedSantri, aksi);
    if (!guard.ok) {
      setError(guard.message ?? 'Aksi tidak diizinkan.');
      return;
    }

    setSubmitting(true);
    try {
      const ids = selectedSantri.map((s) => s.id);
      if (aksi === 'PINDAH_KELAS') {
        const res = await santriService.executeMassPindahKelas(
          ids,
          targetKelasId,
          adminSession
        );
        if (!res.ok) {
          setError(res.error ?? 'Gagal pindah kelas.');
          return;
        }
        showToast({
          type: 'success',
          title: 'Pindah Kelas Massal Berhasil',
          description: `${res.count} santri dipindahkan.`,
        });
      } else if (aksi === 'MUTASI') {
        const res = await santriService.executeMassMutasi(
          ids,
          tanggalMutasi,
          alasanMutasi,
          adminSession
        );
        if (!res.ok) {
          setError(res.error ?? 'Gagal mutasi santri.');
          return;
        }
        showToast({
          type: 'success',
          title: 'Mutasi Santri Berhasil',
          description: `${res.count} santri dipindahkan ke Santri Mutasi.`,
        });
      } else {
        const res = await santriService.executeMassLulus(
          ids,
          tahunLulus,
          tanggalLulus,
          adminSession
        );
        if (!res.ok) {
          setError(res.error ?? 'Gagal meluluskan santri.');
          return;
        }
        showToast({
          type: 'success',
          title: 'Kelulusan Santri Berhasil',
          description: `${res.count} santri dipindahkan ke Lulusan.`,
        });
      }

      await onCompleted();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Aksi Massal: Pindah Kelas / Mutasi / Kelulusan"
      subtitle={`${selectedSantri.length} santri dipilih`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            size="sm"
            variant={aksi === 'MUTASI' ? 'danger' : 'primary'}
            loading={submitting}
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            Eksekusi Aksi ({selectedSantri.length} Santri)
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Mini tabel santri terpilih */}
        <div className="max-h-44 overflow-auto rounded-card border border-line">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-canvas border-b border-line">
              <tr>
                <th className="px-3 py-2 font-bold text-muted">NIS</th>
                <th className="px-3 py-2 font-bold text-muted">Nama Santri</th>
                <th className="px-3 py-2 font-bold text-muted">Kelas Saat Ini</th>
                <th className="px-3 py-2 font-bold text-muted">Validasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hover">
              {selectedSantri.map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2 font-mono">{s.nis}</td>
                  <td className="px-3 py-2 font-bold">{s.nama}</td>
                  <td className="px-3 py-2 text-muted">
                    {kelasMap.get(s.kelas_id ?? '') ?? 'Belum berkelas'}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={s.is_valid ? 'VALID' : 'RESIDU'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Penguncian Mutasi & Luluskan bila ada Residu */}
        {hasResidu && (
          <div className="rounded-card border border-critical/30 bg-critical-bg/50 p-3.5 text-xs space-y-2">
            <div className="flex items-center gap-2 font-extrabold text-critical-text">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Opsi Mutasi & Luluskan Terkunci ({residuSelected.length} santri
                berstatus RESIDU)
              </span>
            </div>
            <p className="text-ink">
              Santri Residu tetap dapat diproses <strong>Pindah Kelas</strong>,
              namun harus diperbaiki terlebih dahulu sebelum Mutasi atau Lulus:
            </p>
            <div className="flex flex-wrap gap-2">
              {residuSelected.map((r) => (
                <Button
                  key={r.id}
                  size="sm"
                  variant="ghost"
                  leftIcon={<Wrench className="h-3.5 w-3.5" />}
                  onClick={() => {
                    onClose();
                    onFixResidu(r);
                  }}
                >
                  Perbaiki {r.nama}
                </Button>
              ))}
            </div>
          </div>
        )}

        <RadioCardGroup
          name="mass_action"
          value={aksi}
          onChange={handleActionChange}
          columns={3}
          options={[
            {
              value: 'PINDAH_KELAS',
              title: 'Pindah / Naik Kelas',
              description: 'Diizinkan untuk semua santri termasuk Residu.',
              badge: 'Terbuka',
            },
            {
              value: 'MUTASI',
              title: 'Mutasi Keluar',
              description: hasResidu
                ? 'Terkunci: perbaiki data Residu dulu.'
                : 'Ubah status menjadi Santri Mutasi.',
              badge: hasResidu ? 'Terkunci' : undefined,
            },
            {
              value: 'LULUS',
              title: 'Luluskan Santri',
              description: hasResidu
                ? 'Terkunci: perbaiki data Residu dulu.'
                : 'Pindahkan ke daftar Lulusan.',
              badge: hasResidu ? 'Terkunci' : undefined,
            },
          ]}
        />

        {aksi === 'PINDAH_KELAS' && (
          <Select
            label="Pilih Kelas Tujuan (kompatibel dengan gender terpilih)"
            requiredMark
            placeholder="-- Pilih Kelas Tujuan --"
            value={targetKelasId}
            onChange={(e) => setTargetKelasId(e.target.value)}
            options={compatibleTargetKelas.map((k) => ({
              value: k.id,
              label: `${k.nama_kelas} (${k.kategori_gender})`,
            }))}
            helperText={
              compatibleTargetKelas.length === 0
                ? 'Anda memilih santri Putra & Putri sekaligus, sehingga kelas tujuan harus bertipe PUTRA & PUTRI.'
                : undefined
            }
          />
        )}

        {aksi === 'MUTASI' && !hasResidu && (
          <div className="space-y-3">
            <DateInput
              label="Tanggal Mutasi"
              requiredMark
              value={tanggalMutasi}
              onChange={setTanggalMutasi}
            />
            <Textarea
              label="Alasan Mutasi"
              requiredMark
              placeholder="Contoh: Pindah domisili keluarga ke luar kota..."
              value={alasanMutasi}
              onChange={(e) => setAlasanMutasi(e.target.value)}
            />
          </div>
        )}

        {aksi === 'LULUS' && !hasResidu && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Tahun Kelulusan / Angkatan"
              requiredMark
              placeholder="Contoh: 2026/2027"
              value={tahunLulus}
              onChange={(e) => setTahunLulus(e.target.value)}
            />
            <DateInput
              label="Tanggal Kelulusan"
              requiredMark
              value={tanggalLulus}
              onChange={setTanggalLulus}
            />
          </div>
        )}

        {error && (
          <p className="text-xs font-semibold text-critical">{error}</p>
        )}
      </div>
    </Modal>
  );
};
