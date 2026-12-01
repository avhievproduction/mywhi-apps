import React, { useMemo, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import {
  Button,
  DataTable,
  FilterBar,
  FilterChip,
  Modal,
  ReasonModal,
  StatusBadge,
} from '@/components/shared';
import { santriService } from '@/services/santri.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type { Santri, SantriVerifikasiData } from '@/types';
import { formatTanggalWaktuWIB } from '@/utils/formatters';

export interface VerifikasiDataTabProps {
  requests: SantriVerifikasiData[];
  santriMap: Map<string, Santri>;
  onUpdated: () => Promise<void> | void;
}

const FIELD_LABELS: Record<string, string> = {
  nama: 'Nama Lengkap',
  tempat_lahir: 'Tempat Lahir',
  tanggal_lahir: 'Tanggal Lahir',
  nik: 'NIK (16 Digit)',
  no_kk: 'No. KK (16 Digit)',
  jenjang_formal: 'Jenjang Pendidikan',
  nisn: 'NISN',
  asal_sekolah: 'Asal Sekolah',
  alamat_jalan: 'Alamat Jalan',
  rt_rw: 'RT / RW',
  desa_kelurahan: 'Desa / Kelurahan',
  kecamatan: 'Kecamatan',
  kabupaten_kota: 'Kabupaten / Kota',
  provinsi: 'Provinsi',
  nama_ayah: 'Nama Ayah',
  nama_ibu: 'Nama Ibu',
  nama_wali: 'Nama Wali',
  pekerjaan_wali: 'Pekerjaan Wali',
  penghasilan_wali: 'Penghasilan Wali',
  no_wa_wali: 'No. WA Wali',
};

export const VerifikasiDataTab: React.FC<VerifikasiDataTabProps> = ({
  requests,
  santriMap,
  onUpdated,
}) => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [statusFilter, setStatusFilter] = useState<string>('MENUNGGU');
  const [selectedReq, setSelectedReq] = useState<SantriVerifikasiData | null>(
    null
  );
  const [rejectTarget, setRejectTarget] = useState<SantriVerifikasiData | null>(
    null
  );
  const [processing, setProcessing] = useState(false);

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const handleApprove = async (req: SantriVerifikasiData) => {
    setProcessing(true);
    try {
      const updated = await santriService.approveVerifikasiData(
        req.id,
        adminSession
      );
      showToast({
        type: 'success',
        title: 'Perubahan Biodata Disetujui',
        description: `${updated.nama} kini berstatus ${
          updated.is_valid ? 'VALID' : 'RESIDU'
        }.`,
      });
      setSelectedReq(null);
      await onUpdated();
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (alasan: string) => {
    if (!rejectTarget) return;
    setProcessing(true);
    try {
      await santriService.rejectVerifikasiData(
        rejectTarget.id,
        alasan,
        adminSession
      );
      showToast({
        type: 'info',
        title: 'Pengajuan Ditolak',
        description: 'Notifikasi alasan penolakan telah dikirim ke wali santri.',
      });
      setRejectTarget(null);
      setSelectedReq(null);
      await onUpdated();
    } finally {
      setProcessing(false);
    }
  };

  const diffKeys = useMemo(() => {
    if (!selectedReq) return [];
    const keys = new Set([
      ...Object.keys(selectedReq.data_lama ?? {}),
      ...Object.keys(selectedReq.data_usulan ?? {}),
    ]);
    return Array.from(keys);
  }, [selectedReq]);

  return (
    <div className="space-y-4">
      <FilterBar>
        {[
          { id: 'MENUNGGU', label: 'Menunggu' },
          { id: 'DISETUJUI', label: 'Disetujui' },
          { id: 'DITOLAK', label: 'Ditolak' },
          { id: 'ALL', label: 'Semua' },
        ].map((f) => (
          <FilterChip
            key={f.id}
            label={f.label}
            active={statusFilter === f.id}
            count={
              f.id === 'ALL'
                ? requests.length
                : requests.filter((r) => r.status === f.id).length
            }
            onClick={() => setStatusFilter(f.id)}
          />
        ))}
      </FilterBar>

      <DataTable
        data={filtered}
        emptyTitle="Belum ada pengajuan perbaikan data"
        emptyDescription="Pengajuan perbaikan biodata yang dikirim wali santri dari Portal Wali akan muncul di sini."
        columns={[
          {
            key: 'created_at',
            header: 'Waktu Pengajuan',
            sortable: true,
            render: (r) => (
              <span className="text-xs text-muted">
                {formatTanggalWaktuWIB(r.created_at)}
              </span>
            ),
          },
          {
            key: 'santri_id',
            header: 'Santri',
            render: (r) => {
              const s = santriMap.get(r.santri_id);
              return (
                <div>
                  <p className="font-bold text-ink">{s?.nama ?? r.santri_id}</p>
                  <p className="font-mono text-xs text-muted">
                    NIS {s?.nis ?? '-'}
                  </p>
                </div>
              );
            },
          },
          {
            key: 'perubahan',
            header: 'Kolom Diusulkan',
            render: (r) => (
              <span className="text-xs font-medium text-ink">
                {Object.keys(r.data_usulan ?? {})
                  .map((k) => FIELD_LABELS[k] ?? k)
                  .join(', ') || '-'}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => <StatusBadge status={r.status} />,
          },
        ]}
        rowActions={(r) => (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setSelectedReq(r)}
          >
            Bandingkan Data
          </Button>
        )}
      />

      {/* Modal Perbandingan Berdampingan */}
      <Modal
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        title="Verifikasi Usulan Perbaikan Data"
        subtitle={
          selectedReq
            ? `Santri: ${santriMap.get(selectedReq.santri_id)?.nama ?? selectedReq.santri_id}`
            : undefined
        }
        size="lg"
        footer={
          selectedReq?.status === 'MENUNGGU' ? (
            <>
              <Button
                size="sm"
                variant="danger"
                disabled={processing}
                leftIcon={<X className="h-4 w-4" />}
                onClick={() => setRejectTarget(selectedReq)}
              >
                Tolak Pengajuan
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={processing}
                leftIcon={<Check className="h-4 w-4" />}
                onClick={() => void handleApprove(selectedReq)}
              >
                Setujui & Perbarui Data
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => setSelectedReq(null)}>
              Tutup
            </Button>
          )
        }
      >
        {selectedReq && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <StatusBadge status={selectedReq.status} />
              <span className="text-muted">
                Diajukan: {formatTanggalWaktuWIB(selectedReq.created_at)}
              </span>
            </div>

            {selectedReq.alasan_tolak && (
              <div className="rounded-base border border-critical/30 bg-critical-bg p-3 text-xs text-critical-text">
                <strong>Alasan Penolakan:</strong> {selectedReq.alasan_tolak}
              </div>
            )}

            <div className="overflow-x-auto rounded-card border border-line">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-canvas border-b border-line">
                  <tr>
                    <th className="px-3.5 py-2.5 font-bold text-muted">Kolom</th>
                    <th className="px-3.5 py-2.5 font-bold text-muted">Data Lama</th>
                    <th className="px-3.5 py-2.5 font-bold text-primary">
                      Data Usulan Baru
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hover">
                  {diffKeys.map((k) => {
                    const oldVal = String(
                      (selectedReq.data_lama as Record<string, unknown>)[k] ?? '-'
                    );
                    const newVal = String(
                      (selectedReq.data_usulan as Record<string, unknown>)[k] ?? '-'
                    );
                    const changed = oldVal !== newVal;
                    return (
                      <tr
                        key={k}
                        className={changed ? 'bg-secondary-soft/45' : ''}
                      >
                        <td className="px-3.5 py-2.5 font-bold text-ink">
                          {FIELD_LABELS[k] ?? k}
                        </td>
                        <td className="px-3.5 py-2.5 text-muted">{oldVal}</td>
                        <td
                          className={`px-3.5 py-2.5 font-bold ${
                            changed ? 'text-primary' : 'text-ink'
                          }`}
                        >
                          {newVal}
                          {changed && (
                            <span className="ml-2 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-extrabold text-primary">
                              Berubah
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={(alasan) => void handleReject(alasan)}
        loading={processing}
        title="Tolak Pengajuan Perbaikan Data"
        description="Tuliskan alasan penolakan agar wali santri dapat memperbaiki pengajuannya."
        label="Alasan Penolakan"
        confirmLabel="Tolak Pengajuan"
      />
    </div>
  );
};
