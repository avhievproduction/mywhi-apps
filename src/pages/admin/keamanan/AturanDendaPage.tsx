import React, { useEffect, useState } from 'react';
import { Edit3, Info, Plus, Save, Trash2 } from 'lucide-react';
import {
  Button,
  Card,
  CurrencyInput,
  DataTable,
  Input,
  Modal,
  MoneyText,
  SectionHeader,
  Select,
  StatusBadge,
} from '@/components/shared';
import { auditService } from '@/services/audit.service';
import {
  DEFAULT_AMBANG_PEMBINAAN,
  DEFAULT_ATURAN_DENDA,
  DEFAULT_MASTER_PELANGGARAN,
  keamananService,
} from '@/services/keamanan.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  AmbangPembinaanKeamanan,
  AturanDendaKeamanan,
  MasterJenisPelanggaran,
  TingkatPelanggaran,
} from '@/types';
import { generateUUID } from '@/utils/formatters';

export const AturanDendaPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [aturan, setAturan] = useState<AturanDendaKeamanan>(DEFAULT_ATURAN_DENDA);
  const [ambang, setAmbang] = useState<AmbangPembinaanKeamanan>(
    DEFAULT_AMBANG_PEMBINAAN
  );
  const [masterList, setMasterList] = useState<MasterJenisPelanggaran[]>(
    DEFAULT_MASTER_PELANGGARAN
  );
  const [saving, setSaving] = useState(false);

  // Modal Master Jenis Pelanggaran
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [tingkat, setTingkat] = useState<TingkatPelanggaran>('RINGAN');
  const [sanksi, setSanksi] = useState('');
  const [poin, setPoin] = useState(5);
  const [denda, setDenda] = useState(0);

  useEffect(() => {
    void (async () => {
      const [atr, amb, mjp] = await Promise.all([
        keamananService.getAturanDenda(),
        keamananService.getAmbangPembinaan(),
        keamananService.getMasterJenisPelanggaran(),
      ]);
      setAturan(atr);
      setAmbang(amb);
      setMasterList(mjp);
    })();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await settingsService.updateSystemSettings({
        aturan_denda_keamanan: aturan,
        ambang_pembinaan_keamanan: ambang,
      });
      await auditService.logActivity({
        kategori_actor: 'ADMIN_PENGURUS',
        role: adminSession?.role ?? 'SUPER_ADMIN',
        actor_id: adminSession?.user_id ?? 'system',
        actor_nama: adminSession?.nama_tampil ?? 'SYSTEM',
        modul: 'KEAMANAN',
        aksi: 'UBAH_ATURAN_DENDA',
        detail: `Memperbarui aturan denda keamanan (toleransi ${aturan.toleransi_keluar_menit} mnt, keluar Rp ${aturan.denda_keluar_per_jam}/jam, pulang Rp ${aturan.denda_pulang_per_hari}/hari).`,
      });
      showToast({
        type: 'success',
        title: 'Aturan Denda & Pembinaan Disimpan',
        description: 'Tersimpan terpusat di Pengaturan Sistem.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openAddMaster = () => {
    setEditingId(null);
    setNama('');
    setTingkat('RINGAN');
    setSanksi('');
    setPoin(5);
    setDenda(0);
    setModalOpen(true);
  };

  const openEditMaster = (m: MasterJenisPelanggaran) => {
    setEditingId(m.id);
    setNama(m.nama);
    setTingkat(m.tingkat);
    setSanksi(m.sanksi_default);
    setPoin(m.poin_default);
    setDenda(m.denda_default);
    setModalOpen(true);
  };

  const persistMasterList = async (nextList: MasterJenisPelanggaran[]) => {
    setMasterList(nextList);
    await settingsService.updateSystemSettings({
      master_jenis_pelanggaran: nextList,
    });
    await auditService.logActivity({
      kategori_actor: 'ADMIN_PENGURUS',
      role: adminSession?.role ?? 'SUPER_ADMIN',
      actor_id: adminSession?.user_id ?? 'system',
      actor_nama: adminSession?.nama_tampil ?? 'SYSTEM',
      modul: 'KEAMANAN',
      aksi: 'UBAH_MASTER_PELANGGARAN',
      detail: `Memperbarui master jenis pelanggaran (${nextList.length} item).`,
    });
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    const item: MasterJenisPelanggaran = {
      id: editingId ?? generateUUID(),
      nama: nama.trim(),
      tingkat,
      sanksi_default: sanksi.trim(),
      poin_default: Math.max(0, poin),
      denda_default: Math.max(0, denda),
    };
    const nextList = editingId
      ? masterList.map((m) => (m.id === editingId ? item : m))
      : [...masterList, item];
    await persistMasterList(nextList);
    setModalOpen(false);
    showToast({ type: 'success', title: 'Master Pelanggaran Diperbarui' });
  };

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        title="Pengaturan Aturan Denda & Master Pelanggaran"
        description="Sumber aturan tunggal yang tersimpan di system_settings (juga terhubung ke Pengaturan Sistem)."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-7">
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <SectionHeader title="Tarif Denda Keterlambatan Izin & Ambang Pembinaan" />

            <div className="flex items-start gap-2.5 rounded-base border border-primary/25 bg-canvas p-3.5 text-xs text-ink leading-relaxed">
              <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-tertiary">
                  Aturan Perhitungan & Pembulatan Resmi:
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted">
                  <li>
                    Keterlambatan dihitung <strong>setelah melewati masa toleransi</strong>.
                  </li>
                  <li>
                    <strong>Izin Keluar</strong>: sisa keterlambatan dibulatkan{' '}
                    <strong>ke atas per jam</strong> (contoh: 10 menit setelah
                    toleransi = dihitung 1 jam).
                  </li>
                  <li>
                    <strong>Izin Pulang</strong>: sisa keterlambatan dibulatkan{' '}
                    <strong>ke atas per hari</strong> (24 jam).
                  </li>
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Toleransi Keterlambatan (Menit)"
                type="number"
                min={0}
                value={String(aturan.toleransi_keluar_menit)}
                onChange={(e) =>
                  setAturan({
                    ...aturan,
                    toleransi_keluar_menit: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <CurrencyInput
                label="Denda Izin Keluar (Per Jam)"
                value={aturan.denda_keluar_per_jam}
                onChange={(v) =>
                  setAturan({ ...aturan, denda_keluar_per_jam: v })
                }
              />
              <CurrencyInput
                label="Denda Izin Pulang (Per Hari)"
                value={aturan.denda_pulang_per_hari}
                onChange={(v) =>
                  setAturan({ ...aturan, denda_pulang_per_hari: v })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  label="Ambang Poin Pembinaan"
                  type="number"
                  min={1}
                  value={String(ambang.max_poin)}
                  onChange={(e) =>
                    setAmbang({
                      ...ambang,
                      max_poin: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
                <Input
                  label="Ambang Pel. Berat"
                  type="number"
                  min={1}
                  value={String(ambang.max_pelanggaran_berat)}
                  onChange={(e) =>
                    setAmbang({
                      ...ambang,
                      max_pelanggaran_berat: Math.max(
                        1,
                        Number(e.target.value) || 1
                      ),
                    })
                  }
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                loading={saving}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Simpan Aturan Denda
              </Button>
            </div>
          </form>
        </Card>

        <Card className="lg:col-span-5 space-y-3 bg-canvas">
          <SectionHeader title="Simulasi Cepat Perhitungan" />
          <div className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-line pb-2">
              <span className="text-muted">Keluar telat ≤ {aturan.toleransi_keluar_menit} menit:</span>
              <strong className="text-success-text">Rp 0 (Aman)</strong>
            </div>
            <div className="flex justify-between border-b border-line pb-2">
              <span className="text-muted">Keluar telat {aturan.toleransi_keluar_menit + 20} menit:</span>
              <MoneyText amount={aturan.denda_keluar_per_jam} tone="danger" />
            </div>
            <div className="flex justify-between border-b border-line pb-2">
              <span className="text-muted">Pulang telat 3 jam setelah toleransi:</span>
              <MoneyText amount={aturan.denda_pulang_per_hari} tone="danger" />
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Badge &ldquo;Perlu Pembinaan&rdquo;:</span>
              <strong>≥ {ambang.max_poin} poin / ≥ {ambang.max_pelanggaran_berat} berat</strong>
            </div>
          </div>
        </Card>
      </div>

      {/* Master Jenis Pelanggaran */}
      <Card className="space-y-4">
        <SectionHeader
          title="Master Jenis Pelanggaran & Sanksi Default"
          description="Menjadi pilihan cepat pada form Catatan Pelanggaran."
          action={
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openAddMaster}
            >
              Tambah Jenis Pelanggaran
            </Button>
          }
        />

        <DataTable
          data={masterList}
          columns={[
            {
              key: 'nama',
              header: 'Jenis Pelanggaran',
              render: (m) => <span className="font-bold text-ink">{m.nama}</span>,
            },
            {
              key: 'tingkat',
              header: 'Tingkat',
              render: (m) => (
                <StatusBadge
                  status={
                    m.tingkat === 'BERAT'
                      ? 'RESIDU'
                      : m.tingkat === 'SEDANG'
                        ? 'TERLAMBAT'
                        : 'DIPROSES'
                  }
                  label={m.tingkat}
                />
              ),
            },
            {
              key: 'sanksi_default',
              header: 'Takzir Default',
              render: (m) => <span className="text-xs">{m.sanksi_default}</span>,
            },
            {
              key: 'poin_default',
              header: 'Poin',
              align: 'center',
              render: (m) => <span className="font-bold">{m.poin_default}</span>,
            },
            {
              key: 'denda_default',
              header: 'Denda Default',
              align: 'right',
              render: (m) => <MoneyText amount={m.denda_default} />,
            },
          ]}
          rowActions={(m) => (
            <>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                onClick={() => openEditMaster(m)}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="danger"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() =>
                  void persistMasterList(masterList.filter((x) => x.id !== m.id))
                }
              >
                Hapus
              </Button>
            </>
          )}
        />
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Jenis Pelanggaran' : 'Tambah Jenis Pelanggaran'}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={!nama.trim()} onClick={handleSaveMaster}>
              Simpan
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveMaster} className="space-y-4">
          <Input
            label="Nama Pelanggaran"
            requiredMark
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
          <Select
            label="Tingkat Default"
            value={tingkat}
            onChange={(e) => setTingkat(e.target.value as TingkatPelanggaran)}
            options={[
              { value: 'RINGAN', label: 'RINGAN' },
              { value: 'SEDANG', label: 'SEDANG' },
              { value: 'BERAT', label: 'BERAT' },
            ]}
          />
          <Input
            label="Sanksi / Takzir Default"
            value={sanksi}
            onChange={(e) => setSanksi(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Poin Default"
              type="number"
              min={0}
              value={String(poin)}
              onChange={(e) => setPoin(Number(e.target.value) || 0)}
            />
            <CurrencyInput
              label="Denda Uang Default"
              value={denda}
              onChange={setDenda}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
