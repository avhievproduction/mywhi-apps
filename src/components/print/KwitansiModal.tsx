import React, { useMemo, useState } from 'react';
import { MessageCircle, Printer, Receipt, ShieldX } from 'lucide-react';
import {
  Button,
  ConfirmModal,
  ConfirmVoidModal,
  Modal,
  StatusBadge,
  SubTabs,
  WaComposeModal,
} from '@/components/shared';
import { pembayaranService } from '@/services/pembayaran.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  LembagaSettings,
  PembayaranTransaksi,
  PembayaranTransaksiItem,
  Santri,
  TagihanSantri,
} from '@/types';
import { buildPembayaranReceipt } from '@/utils/bluetooth.printer';
import { formatTanggalWaktuWIB } from '@/utils/formatters';
import { renderWaTemplate } from '@/utils/whatsapp.helper';
import { KwitansiA5Preview } from './KwitansiA5Preview';
import { StrukThermalPreview } from './StrukThermalPreview';

export interface KwitansiModalProps {
  open: boolean;
  onClose: () => void;
  lembaga: LembagaSettings | null;
  transaksi: PembayaranTransaksi | null;
  items: PembayaranTransaksiItem[];
  santri: Santri | null;
  kelasNama: string;
  tagihanMap: Map<string, TagihanSantri>;
  sisaTanggunganTerbuka: number;
  waTemplates?: Record<string, string>;
  onVoidSuccess?: () => Promise<void> | void;
}

export const KwitansiModal: React.FC<KwitansiModalProps> = ({
  open,
  onClose,
  lembaga,
  transaksi,
  items,
  santri,
  kelasNama,
  tagihanMap,
  sisaTanggunganTerbuka,
  waTemplates,
  onVoidSuccess,
}) => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [formatMode, setFormatMode] = useState<'thermal' | 'a5'>('thermal');
  const [waOpen, setWaOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [disetorOverrideOpen, setDisetorOverrideOpen] = useState<{
    alasan: string;
    msg: string;
  } | null>(null);

  const detailItems = useMemo(() => {
    return items.map((it) => {
      const t = tagihanMap.get(it.tagihan_id);
      return {
        noTagihan: t?.no_tagihan ?? it.tagihan_id,
        namaBiaya: t?.nama_tagihan_lengkap ?? 'Pembayaran Pendidikan',
        nominal: it.nominal_alokasi,
      };
    });
  }, [items, tagihanMap]);

  const receiptBuilder = useMemo(() => {
    if (!lembaga || !transaksi || !santri) return null;
    return buildPembayaranReceipt({
      lembaga: {
        namaPesantren: lembaga.nama_pesantren,
        alamat: lembaga.alamat,
      },
      noTransaksi: transaksi.no_transaksi,
      waktuISO: transaksi.waktu_bayar,
      metode: transaksi.metode,
      kasir: transaksi.petugas_nama,
      santriNama: santri.nama,
      santriNis: santri.nis,
      kelasNama,
      items: detailItems,
      totalDiterima: transaksi.total_nominal,
      sisaTanggungan: sisaTanggunganTerbuka,
    });
  }, [lembaga, transaksi, santri, kelasNama, detailItems, sisaTanggunganTerbuka]);

  const waDraft = useMemo(() => {
    if (!transaksi || !santri) return '';
    return renderWaTemplate(
      'BUKTI_PEMBAYARAN',
      {
        nama: santri.nama,
        kelas: kelasNama,
        no_transaksi: transaksi.no_transaksi,
        tanggal: formatTanggalWaktuWIB(transaksi.waktu_bayar),
        rincian: detailItems.map((d) => `${d.namaBiaya} (${d.noTagihan})`).join(', '),
        total: transaksi.total_nominal,
        sisa_tanggungan: sisaTanggunganTerbuka,
      },
      waTemplates
    );
  }, [transaksi, santri, kelasNama, detailItems, sisaTanggunganTerbuka, waTemplates]);

  if (!transaksi || !lembaga || !santri) return null;

  const handleVoid = async (alasan: string, allowDisetor = false) => {
    const res = await pembayaranService.voidTransaksi(
      transaksi.id,
      alasan,
      adminSession,
      allowDisetor
    );
    if (!res.ok) {
      if (res.hasDisetor && adminSession?.role === 'SUPER_ADMIN' && !allowDisetor) {
        setDisetorOverrideOpen({
          alasan,
          msg: res.error ?? 'Item transaksi sudah disetor.',
        });
        return;
      }
      showToast({
        type: 'error',
        title: 'Void Ditolak',
        description: res.error,
      });
      return;
    }

    setVoidOpen(false);
    setDisetorOverrideOpen(null);
    showToast({
      type: 'warning',
      title: `Transaksi ${transaksi.no_transaksi} Di-Void`,
      description: 'Tagihan terkait telah dikembalikan dan dihitung ulang.',
    });
    await onVoidSuccess?.();
    onClose();
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Kwitansi Pembayaran — ${transaksi.no_transaksi}`}
        subtitle={`${santri.nama} (${santri.nis}) • ${formatTanggalWaktuWIB(
          transaksi.waktu_bayar
        )}`}
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<MessageCircle className="h-4 w-4" />}
                onClick={() => setWaOpen(true)}
              >
                Kirim WA
              </Button>
              {transaksi.status === 'VALID' && (
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<ShieldX className="h-4 w-4" />}
                  onClick={() => setVoidOpen(true)}
                >
                  Void Transaksi
                </Button>
              )}
            </div>
            <Button size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubTabs
              activeId={formatMode}
              onChange={(id) => setFormatMode(id as 'thermal' | 'a5')}
              items={[
                {
                  id: 'thermal',
                  label: 'Struk Thermal (58mm / 32 Char)',
                  icon: <Printer className="h-3.5 w-3.5" />,
                },
                {
                  id: 'a5',
                  label: 'Format Standar (A5 / PDF)',
                  icon: <Receipt className="h-3.5 w-3.5" />,
                },
              ]}
            />
            <div className="flex items-center gap-2">
              <StatusBadge status={transaksi.status} />
              {transaksi.is_backdate && (
                <StatusBadge status="TERLAMBAT" label="Backdate" />
              )}
            </div>
          </div>

          {formatMode === 'thermal' && receiptBuilder ? (
            <StrukThermalPreview
              builder={receiptBuilder}
              fileName={`Struk_${transaksi.no_transaksi}.pdf`}
            />
          ) : (
            <KwitansiA5Preview
              data={{
                lembaga,
                noTransaksi: transaksi.no_transaksi,
                waktuISO: transaksi.waktu_bayar,
                metode: transaksi.metode,
                kasir: transaksi.petugas_nama,
                santriNama: santri.nama,
                santriNis: santri.nis,
                kelasNama,
                items: detailItems,
                totalDiterima: transaksi.total_nominal,
                sisaTanggunganTerbuka,
                catatan: transaksi.catatan ?? undefined,
              }}
            />
          )}
        </div>
      </Modal>

      <WaComposeModal
        open={waOpen}
        onClose={() => setWaOpen(false)}
        title={`Kirim Bukti Pembayaran — ${transaksi.no_transaksi}`}
        initialWa={santri.no_wa_wali}
        initialMessage={waDraft}
      />

      <ConfirmVoidModal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        docNumber={transaksi.no_transaksi}
        summaryText={`${santri.nama} (${santri.nis}) • Metode: ${transaksi.metode} • Total: Rp ${transaksi.total_nominal.toLocaleString('id-ID')}`}
        onConfirm={(alasan) => void handleVoid(alasan, false)}
      />

      <ConfirmModal
        open={Boolean(disetorOverrideOpen)}
        onClose={() => setDisetorOverrideOpen(null)}
        title="Konfirmasi Override Super Admin (Sudah Disetor)"
        description={`${disetorOverrideOpen?.msg ?? ''} Lanjutkan Void dan lepaskan penandaan setoran item?`}
        confirmLabel="Ya, Override & Void"
        onConfirm={() => {
          if (disetorOverrideOpen) {
            void handleVoid(disetorOverrideOpen.alasan, true);
          }
        }}
      />
    </>
  );
};
