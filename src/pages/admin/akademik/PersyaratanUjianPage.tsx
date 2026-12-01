import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  FileDown,
  FileSpreadsheet,
  IdCard,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  DataTable,
  FilterBar,
  GenderBadge,
  Input,
  Modal,
  ReasonModal,
  SectionHeader,
  Select,
  StatusBadge,
} from '@/components/shared';
import { filterKelasByAkademikRole } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  akademikService,
  evaluateSyaratForSantri,
  filterSantriForAkademikRole,
} from '@/services/akademik.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  KeamananDenda,
  Kelas,
  LembagaSettings,
  Santri,
  SemesterType,
  TagihanSantri,
  TahunAjaran,
  TipeSyaratUjian,
  UjianPersyaratan,
  UjianSyaratMaster,
} from '@/types';
import { exportToExcel } from '@/utils/excel.handler';
import { formatTanggalWaktuWIB } from '@/utils/formatters';
import {
  generateKartuPesertaUjianPDF,
  generateLaporanTablePDF,
} from '@/utils/pdf.generator';

export const PersyaratanUjianPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [taList, setTaList] = useState<TahunAjaran[]>([]);
  const [tahunAjaranId, setTahunAjaranId] = useState('ta-2026-2027');
  const [semester, setSemester] = useState<SemesterType>('GANJIL');
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [selectedKelasId, setSelectedKelasId] = useState('');
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [syaratMaster, setSyaratMaster] = useState<UjianSyaratMaster[]>([]);
  const [persyaratanList, setPersyaratanList] = useState<UjianPersyaratan[]>([]);
  const [tagihanAll, setTagihanAll] = useState<TagihanSantri[]>([]);
  const [dendaAll, setDendaAll] = useState<KeamananDenda[]>([]);
  const [loading, setLoading] = useState(true);

  // Master Syarat Modal
  const [masterModalOpen, setMasterModalOpen] = useState(false);
  const [newSyaratNama, setNewSyaratNama] = useState('');
  const [newSyaratTipe, setNewSyaratTipe] = useState<TipeSyaratUjian>('MANUAL');
  const [newSyaratKodeBiaya, setNewSyaratKodeBiaya] = useState('SPP');
  const [newSyaratWajib, setNewSyaratWajib] = useState(true);

  // Override Modal
  const [overrideTarget, setOverrideTarget] = useState<{
    santri: Santri;
    nextStatus: 'MEMENUHI' | 'BELUM_MEMENUHI';
    checklist: Record<string, boolean>;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, tas, activeTa, kls, snt, sym, pr, tag, dnd] = await Promise.all([
      settingsService.getLembagaSettings(),
      settingsService.listTahunAjaran(),
      settingsService.getActiveTahunAjaran(),
      repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
      repo.list('santri', {
        where: [{ field: 'status_santri', op: '==', value: 'AKTIF' }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
      repo.list('ujian_syarat_master'),
      repo.list('ujian_persyaratan'),
      repo.list('tagihan_santri'),
      repo.list('keamanan_denda'),
    ]);

    setLembaga(lem);
    setTaList(tas);
    if (activeTa) {
      setTahunAjaranId(activeTa.id);
      setSemester(activeTa.semester_aktif);
    }
    setKelasList(kls);
    const scopedKls = adminSession
      ? filterKelasByAkademikRole(kls, adminSession.role)
      : kls;
    setSelectedKelasId((prev) => prev || scopedKls[0]?.id || '');
    setSantriAll(snt);
    setSyaratMaster(sym);
    setPersyaratanList(pr);
    setTagihanAll(tag);
    setDendaAll(dnd);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const scopedKelas = useMemo(() => {
    if (!adminSession) return kelasList;
    return filterKelasByAkademikRole(kelasList, adminSession.role);
  }, [kelasList, adminSession]);

  const activeSyarat = useMemo(
    () =>
      syaratMaster.filter(
        (s) =>
          s.tahun_ajaran_id === tahunAjaranId && s.semester === semester
      ),
    [syaratMaster, tahunAjaranId, semester]
  );

  const santriInKelas = useMemo(() => {
    const raw = santriAll.filter((s) => s.kelas_id === selectedKelasId);
    if (!adminSession) return raw;
    return filterSantriForAkademikRole(raw, adminSession.role);
  }, [santriAll, selectedKelasId, adminSession]);

  const savedBySantri = useMemo(() => {
    const map = new Map<string, UjianPersyaratan>();
    for (const p of persyaratanList) {
      if (
        p.tahun_ajaran_id === tahunAjaranId &&
        p.semester === semester &&
        p.kelas_id === selectedKelasId
      ) {
        map.set(p.santri_id, p);
      }
    }
    return map;
  }, [persyaratanList, tahunAjaranId, semester, selectedKelasId]);

  const evaluatedRows = useMemo(() => {
    return santriInKelas.map((s) => {
      const saved = savedBySantri.get(s.id);
      const manualChecklist = saved?.checklist_manual ?? {};
      const evalRes = evaluateSyaratForSantri({
        santriId: s.id,
        syaratList: activeSyarat,
        manualChecklist,
        tagihanSantri: tagihanAll.filter((t) => t.santri_id === s.id),
        dendaSantri: dendaAll.filter((d) => d.santri_id === s.id),
      });
      return {
        id: s.id,
        santri: s,
        saved,
        status_layak: saved?.status_layak ?? evalRes.status_layak,
        details: evalRes.details,
        catatan_kekurangan:
          saved?.catatan_kekurangan ?? evalRes.catatan_kekurangan,
        manualChecklist,
      };
    });
  }, [santriInKelas, savedBySantri, activeSyarat, tagihanAll, dendaAll]);

  const layakCount = evaluatedRows.filter(
    (r) => r.status_layak === 'MEMENUHI'
  ).length;

  const handleToggleManualSyarat = async (
    row: (typeof evaluatedRows)[number],
    syaratId: string,
    checked: boolean
  ) => {
    const nextChecklist = { ...row.manualChecklist, [syaratId]: checked };
    const evalRes = evaluateSyaratForSantri({
      santriId: row.santri.id,
      syaratList: activeSyarat,
      manualChecklist: nextChecklist,
      tagihanSantri: tagihanAll.filter((t) => t.santri_id === row.santri.id),
      dendaSantri: dendaAll.filter((d) => d.santri_id === row.santri.id),
    });

    await akademikService.savePersyaratanSantri(
      {
        id: row.saved?.id,
        tahun_ajaran_id: tahunAjaranId,
        semester,
        santri_id: row.santri.id,
        kelas_id: selectedKelasId,
        unit_gender: row.santri.unit_gender,
        status_layak: evalRes.status_layak,
        catatan_kekurangan: evalRes.catatan_kekurangan || null,
        checklist_manual: nextChecklist,
        updated_by: adminSession?.nama_tampil ?? 'ADMIN',
      },
      null,
      adminSession
    );
    await loadData();
  };

  const handleSyncAllToPortal = async () => {
    for (const row of evaluatedRows) {
      await akademikService.savePersyaratanSantri(
        {
          id: row.saved?.id,
          tahun_ajaran_id: tahunAjaranId,
          semester,
          santri_id: row.santri.id,
          kelas_id: selectedKelasId,
          unit_gender: row.santri.unit_gender,
          status_layak: row.status_layak,
          catatan_kekurangan: row.catatan_kekurangan || null,
          checklist_manual: row.manualChecklist,
          updated_by: adminSession?.nama_tampil ?? 'ADMIN',
        },
        null,
        adminSession
      );
    }
    showToast({
      type: 'success',
      title: 'Status Ujian Disinkronkan',
      description: `${evaluatedRows.length} santri diperbarui untuk Portal Wali.`,
    });
    await loadData();
  };

  const handleAddMasterSyarat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSyaratNama.trim()) return;
    await akademikService.saveSyaratMaster(
      {
        tahun_ajaran_id: tahunAjaranId,
        semester,
        nama_syarat: newSyaratNama,
        tipe: newSyaratTipe,
        parameter:
          newSyaratTipe === 'AUTO_PEMBAYARAN'
            ? { kode_biaya: newSyaratKodeBiaya.trim() }
            : {},
        wajib: newSyaratWajib,
      },
      adminSession
    );
    setNewSyaratNama('');
    showToast({ type: 'success', title: 'Master Syarat Ditambahkan' });
    await loadData();
  };

  const selectedKelasNama =
    kelasList.find((k) => k.id === selectedKelasId)?.nama_kelas ?? '-';
  const activeTaNama =
    taList.find((t) => t.id === tahunAjaranId)?.nama ?? tahunAjaranId;

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Persyaratan Ujian Semester"
        description={`${layakCount} dari ${evaluatedRows.length} santri memenuhi syarat pada kelas ${selectedKelasNama}.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Settings2 className="h-4 w-4" />}
              onClick={() => setMasterModalOpen(true)}
            >
              Atur Master Syarat ({activeSyarat.length})
            </Button>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void handleSyncAllToPortal()}
            >
              Sinkron Portal Wali
            </Button>
          </div>
        }
      />

      <FilterBar
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() =>
                exportToExcel({
                  fileName: `Syarat_Ujian_${selectedKelasNama.replace(/\s+/g, '_')}.xlsx`,
                  sheetName: 'Persyaratan Ujian',
                  columns: [
                    { key: 'nis', header: 'NIS', width: 12, formatter: (r) => r.santri.nis },
                    { key: 'nama', header: 'Nama Santri', width: 28, formatter: (r) => r.santri.nama },
                    { key: 'status', header: 'Status Kelayakan', width: 18, formatter: (r) => r.status_layak },
                    { key: 'catatan', header: 'Kekurangan', width: 42, formatter: (r) => r.catatan_kekurangan || '-' },
                  ],
                  rows: evaluatedRows,
                })
              }
            >
              Ekspor Excel
            </Button>
            {lembaga && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<FileDown className="h-4 w-4" />}
                  onClick={() =>
                    void generateLaporanTablePDF({
                      lembaga,
                      title: `DAFTAR PESERTA UJIAN — ${selectedKelasNama}`,
                      subtitle: `Tahun Ajaran ${activeTaNama} (${semester}) • Memenuhi: ${layakCount} santri`,
                      headers: ['No', 'NIS', 'Nama Santri', 'Status', 'Catatan Kekurangan'],
                      rows: evaluatedRows.map((r, i) => [
                        i + 1,
                        r.santri.nis,
                        r.santri.nama,
                        r.status_layak,
                        r.catatan_kekurangan || '-',
                      ]),
                      fileName: `Daftar_Peserta_Ujian_${selectedKelasNama.replace(/\s+/g, '_')}.pdf`,
                    })
                  }
                >
                  Daftar Peserta PDF
                </Button>
                <Button
                  size="sm"
                  leftIcon={<IdCard className="h-4 w-4" />}
                  onClick={() => {
                    const eligible = evaluatedRows
                      .filter((r) => r.status_layak === 'MEMENUHI')
                      .map((r) => ({
                        nis: r.santri.nis,
                        nama: r.santri.nama,
                        unit_gender: r.santri.unit_gender,
                      }));
                    if (eligible.length === 0) {
                      showToast({
                        type: 'warning',
                        title: 'Belum Ada Peserta Layak Ujian',
                      });
                      return;
                    }
                    void generateKartuPesertaUjianPDF({
                      lembaga,
                      tahunAjaran: activeTaNama,
                      semester,
                      kelasNama: selectedKelasNama,
                      peserta: eligible,
                    });
                  }}
                >
                  Kartu Ujian (QR)
                </Button>
              </>
            )}
          </>
        }
      >
        <div className="w-44">
          <Select
            value={tahunAjaranId}
            onChange={(e) => setTahunAjaranId(e.target.value)}
            options={taList.map((t) => ({ value: t.id, label: t.nama }))}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-36">
          <Select
            value={semester}
            onChange={(e) => setSemester(e.target.value as SemesterType)}
            options={[
              { value: 'GANJIL', label: 'GANJIL' },
              { value: 'GENAP', label: 'GENAP' },
            ]}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-56">
          <Select
            value={selectedKelasId}
            onChange={(e) => setSelectedKelasId(e.target.value)}
            options={scopedKelas.map((k) => ({
              value: k.id,
              label: k.nama_kelas,
            }))}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      <DataTable
        data={evaluatedRows}
        loading={loading}
        emptyTitle="Tidak ada santri di kelas ini"
        emptyDescription="Pilih kelas lain atau pastikan santri sesuai unit gender Anda."
        columns={[
          {
            key: 'nis',
            header: 'Santri',
            render: (r) => (
              <div>
                <p className="font-bold text-ink">{r.santri.nama}</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-xs text-primary">
                    {r.santri.nis}
                  </span>
                  <GenderBadge kategori={r.santri.unit_gender} />
                </div>
              </div>
            ),
          },
          {
            key: 'syarat',
            header: 'Rincian Pemenuhan Syarat (Auto & Manual)',
            render: (r) => (
              <div className="space-y-1.5 text-xs">
                {r.details.map((d) => (
                  <div key={d.syaratId} className="flex items-center gap-2">
                    {d.tipe === 'MANUAL' ? (
                      <input
                        type="checkbox"
                        checked={d.terpenuhi}
                        onChange={(e) =>
                          void handleToggleManualSyarat(
                            r,
                            d.syaratId,
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 accent-primary rounded"
                      />
                    ) : (
                      <CheckSquare
                        className={`h-4 w-4 shrink-0 ${
                          d.terpenuhi ? 'text-success' : 'text-critical'
                        }`}
                      />
                    )}
                    <span
                      className={
                        d.terpenuhi
                          ? 'font-medium text-ink'
                          : 'font-semibold text-critical'
                      }
                    >
                      {d.nama}
                    </span>
                    <span className="text-[11px] text-muted">
                      ({d.sumberInfo})
                    </span>
                  </div>
                ))}
              </div>
            ),
          },
          {
            key: 'status_layak',
            header: 'Kelayakan',
            render: (r) => (
              <div className="space-y-1">
                <StatusBadge status={r.status_layak} />
                {r.saved?.updated_at && (
                  <p className="text-[10px] text-muted">
                    {r.saved.updated_by} • {formatTanggalWaktuWIB(r.saved.updated_at)}
                  </p>
                )}
              </div>
            ),
          },
        ]}
        rowActions={(r) => (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
            onClick={() =>
              setOverrideTarget({
                santri: r.santri,
                nextStatus:
                  r.status_layak === 'MEMENUHI'
                    ? 'BELUM_MEMENUHI'
                    : 'MEMENUHI',
                checklist: r.manualChecklist,
              })
            }
          >
            Override
          </Button>
        )}
      />

      {/* Modal Master Syarat Ujian */}
      <Modal
        open={masterModalOpen}
        onClose={() => setMasterModalOpen(false)}
        title={`Master Syarat Ujian (${activeTaNama} • ${semester})`}
        subtitle="Syarat AUTO membaca langsung dari Divisi Pembayaran & Keamanan"
        size="lg"
        footer={
          <Button size="sm" onClick={() => setMasterModalOpen(false)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="divide-y divide-hover rounded-card border border-line">
            {activeSyarat.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-ink">{s.nama_syarat}</p>
                  <p className="text-muted">
                    Tipe: <strong>{s.tipe}</strong> •{' '}
                    {s.wajib ? 'Wajib' : 'Opsional'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    void repo.delete('ujian_syarat_master', s.id).then(loadData)
                  }
                >
                  Hapus
                </Button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddMasterSyarat}
            className="space-y-3 border-t border-line pt-4"
          >
            <Input
              label="Nama Syarat Ujian Baru"
              placeholder="Contoh: Lunas SPP s/d Bulan Ujian"
              value={newSyaratNama}
              onChange={(e) => setNewSyaratNama(e.target.value)}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Tipe Evaluasi"
                value={newSyaratTipe}
                onChange={(e) =>
                  setNewSyaratTipe(e.target.value as TipeSyaratUjian)
                }
                options={[
                  { value: 'MANUAL', label: 'MANUAL (Dicentang Petugas)' },
                  { value: 'AUTO_PEMBAYARAN', label: 'AUTO PEMBAYARAN' },
                  { value: 'AUTO_KEAMANAN', label: 'AUTO KEAMANAN (Bebas Denda)' },
                ]}
              />
              {newSyaratTipe === 'AUTO_PEMBAYARAN' && (
                <Input
                  label="Kata Kunci / Kode Biaya"
                  value={newSyaratKodeBiaya}
                  onChange={(e) => setNewSyaratKodeBiaya(e.target.value)}
                  placeholder="SPP"
                />
              )}
            </div>
            <div className="flex items-center justify-between">
              <Checkbox
                label="Syarat wajib untuk layak ujian"
                checked={newSyaratWajib}
                onChange={(e) => setNewSyaratWajib(e.target.checked)}
              />
              <Button
                size="sm"
                type="submit"
                leftIcon={<Plus className="h-4 w-4" />}
                disabled={!newSyaratNama.trim()}
              >
                Tambah Syarat
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <ReasonModal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        variant="primary"
        title={`Override Kelayakan — ${overrideTarget?.santri.nama ?? ''}`}
        description={`Ubah paksa status kelayakan ujian menjadi "${overrideTarget?.nextStatus}". Alasan akan dicatat pada log audit.`}
        label="Alasan Override Petugas"
        confirmLabel="Simpan Override"
        onConfirm={async (alasan) => {
          if (!overrideTarget) return;
          await akademikService.savePersyaratanSantri(
            {
              tahun_ajaran_id: tahunAjaranId,
              semester,
              santri_id: overrideTarget.santri.id,
              kelas_id: selectedKelasId,
              unit_gender: overrideTarget.santri.unit_gender,
              status_layak: overrideTarget.nextStatus,
              catatan_kekurangan:
                overrideTarget.nextStatus === 'MEMENUHI'
                  ? null
                  : `Override: ${alasan}`,
              checklist_manual: overrideTarget.checklist,
              updated_by: adminSession?.nama_tampil ?? 'ADMIN',
            },
            alasan,
            adminSession
          );
          showToast({ type: 'info', title: 'Override Syarat Disimpan' });
          setOverrideTarget(null);
          await loadData();
        }}
      />
    </div>
  );
};
