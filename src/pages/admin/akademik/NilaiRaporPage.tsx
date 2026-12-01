import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  Globe,
  Lock,
  Save,
  Sparkles,
  Unlock,
  Upload,
} from 'lucide-react';
import { RaporPreview } from '@/components/print';
import {
  Button,
  Card,
  EmptyState,
  FilterBar,
  ImportExcelModal,
  Modal,
  SectionHeader,
  Select,
  StatusBadge,
  Switch,
} from '@/components/shared';
import { filterKelasByAkademikRole } from '@/config/rbac.config';
import { repo } from '@/repositories';
import {
  akademikService,
  DEFAULT_PREDIKAT_SCALE,
  filterSantriForAkademikRole,
  getPredikatFromNilai,
} from '@/services/akademik.service';
import { settingsService } from '@/services/settings.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  KeamananPerizinan,
  Kelas,
  LembagaSettings,
  NilaiRapor,
  NilaiRaporItem,
  Pembelajaran,
  PredikatScale,
  Santri,
  SemesterType,
  TahunAjaran,
} from '@/types';
import {
  exportToExcel,
  generateTemplate,
  type ExcelImportSchema,
  type ExcelTemplateConfig,
} from '@/utils/excel.handler';
import {
  generateRaporMassalPDF,
  type RaporPDFPayload,
} from '@/utils/pdf.generator';

interface GridRowDraft {
  santri: Santri;
  scores: Record<string, number>; // key = pembelajaran_id
  sakit: number;
  izin: number;
  alfa: number;
  catatan: string;
  isPublished: boolean;
  existingRapor?: NilaiRapor;
}

export const NilaiRaporPage: React.FC = () => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const [lembaga, setLembaga] = useState<LembagaSettings | null>(null);
  const [taList, setTaList] = useState<TahunAjaran[]>([]);
  const [tahunAjaranId, setTahunAjaranId] = useState('ta-2026-2027');
  const [semester, setSemester] = useState<SemesterType>('GANJIL');
  const [kelasList, setKelasList] = useState<Kelas[]>([]);
  const [selectedKelasId, setSelectedKelasId] = useState('');
  const [selectedMapelId, setSelectedMapelId] = useState('ALL');
  const [santriAll, setSantriAll] = useState<Santri[]>([]);
  const [pbmAll, setPbmAll] = useState<Pembelajaran[]>([]);
  const [raporAll, setRaporAll] = useState<NilaiRapor[]>([]);
  const [izinAll, setIzinAll] = useState<KeamananPerizinan[]>([]);
  const [predikatScale, setPredikatScale] = useState<PredikatScale>(
    DEFAULT_PREDIKAT_SCALE
  );
  const [lockedKeys, setLockedKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [drafts, setDrafts] = useState<Record<string, GridRowDraft>>({});
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [previewRapor, setPreviewRapor] = useState<RaporPDFPayload | null>(null);

  const loadData = async () => {
    setLoading(true);
    await repo.init();
    const [lem, sys, tas, activeTa, kls, snt, pbm, rpr, izn] = await Promise.all([
      settingsService.getLembagaSettings(),
      settingsService.getSystemSettings(),
      settingsService.listTahunAjaran(),
      settingsService.getActiveTahunAjaran(),
      repo.list('kelas', { orderBy: { field: 'urutan', direction: 'asc' } }),
      repo.list('santri', {
        where: [{ field: 'status_santri', op: '==', value: 'AKTIF' }],
        orderBy: { field: 'nama', direction: 'asc' },
      }),
      repo.list('pembelajaran'),
      repo.list('nilai_rapor'),
      repo.list('keamanan_perizinan'),
    ]);

    setLembaga(lem);
    setTaList(tas);
    if (activeTa) {
      setTahunAjaranId((prev) => prev || activeTa.id);
      setSemester((prev) => prev || activeTa.semester_aktif);
    }
    if (sys?.nilai_predikat_scale) setPredikatScale(sys.nilai_predikat_scale);
    setLockedKeys(sys?.locked_rapor_keys ?? []);

    setKelasList(kls);
    const scoped = adminSession
      ? filterKelasByAkademikRole(kls, adminSession.role)
      : kls;
    setSelectedKelasId((prev) => prev || scoped[0]?.id || '');

    setSantriAll(snt);
    setPbmAll(pbm);
    setRaporAll(rpr);
    setIzinAll(izn);
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const scopedKelas = useMemo(() => {
    if (!adminSession) return kelasList;
    return filterKelasByAkademikRole(kelasList, adminSession.role);
  }, [kelasList, adminSession]);

  const classMapelList = useMemo(
    () =>
      pbmAll.filter(
        (p) =>
          p.tahun_ajaran_id === tahunAjaranId && p.kelas_id === selectedKelasId
      ),
    [pbmAll, tahunAjaranId, selectedKelasId]
  );

  const visibleMapelList = useMemo(() => {
    if (selectedMapelId === 'ALL') return classMapelList;
    return classMapelList.filter((m) => m.id === selectedMapelId);
  }, [classMapelList, selectedMapelId]);

  const santriInKelas = useMemo(() => {
    const raw = santriAll.filter((s) => s.kelas_id === selectedKelasId);
    if (!adminSession) return raw;
    return filterSantriForAkademikRole(raw, adminSession.role);
  }, [santriAll, selectedKelasId, adminSession]);

  // Build local grid drafts whenever filter changes
  useEffect(() => {
    const nextDrafts: Record<string, GridRowDraft> = {};
    for (const s of santriInKelas) {
      const existing = raporAll.find(
        (r) =>
          r.tahun_ajaran_id === tahunAjaranId &&
          r.semester === semester &&
          r.kelas_id === selectedKelasId &&
          r.santri_id === s.id
      );
      const scores: Record<string, number> = {};
      for (const m of classMapelList) {
        const item = existing?.daftar_nilai.find(
          (n) => n.pembelajaran_id === m.id
        );
        if (item) scores[m.id] = item.nilai_angka;
      }
      nextDrafts[s.id] = {
        santri: s,
        scores,
        sakit: existing?.sakit ?? 0,
        izin: existing?.izin ?? 0,
        alfa: existing?.alfa ?? 0,
        catatan: existing?.catatan_wali_kelas ?? '',
        isPublished: existing?.is_published_portal ?? false,
        existingRapor: existing,
      };
    }
    setDrafts(nextDrafts);
  }, [
    santriInKelas,
    raporAll,
    classMapelList,
    tahunAjaranId,
    semester,
    selectedKelasId,
  ]);

  const lockKey = `${tahunAjaranId}_${semester}_${selectedKelasId}`;
  const isLocked = lockedKeys.includes(lockKey);
  const canUnlock = adminSession?.role === 'SUPER_ADMIN';

  const selectedKelas = kelasList.find((k) => k.id === selectedKelasId);
  const activeTaNama =
    taList.find((t) => t.id === tahunAjaranId)?.nama ?? tahunAjaranId;

  const updateScore = (santriId: string, pbmId: string, raw: string) => {
    if (isLocked) return;
    const cleaned = raw.replace(/\D/g, '');
    const num = cleaned === '' ? 0 : Math.min(100, Math.max(0, Number(cleaned)));
    setDrafts((prev) => {
      const row = prev[santriId];
      if (!row) return prev;
      return {
        ...prev,
        [santriId]: {
          ...row,
          scores: { ...row.scores, [pbmId]: num },
        },
      };
    });
  };

  const handleScoreKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    let nextR = rowIdx;
    let nextC = colIdx;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextR = Math.min(santriInKelas.length - 1, rowIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextR = Math.max(0, rowIdx - 1);
    } else if (e.key === 'ArrowRight') {
      nextC = Math.min(visibleMapelList.length - 1, colIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      nextC = Math.max(0, colIdx - 1);
    } else {
      return;
    }
    const el = document.querySelector<HTMLInputElement>(
      `[data-score-cell="${nextR}-${nextC}"]`
    );
    el?.focus();
    el?.select();
  };

  const handleSaveAll = async (autoPublishAll?: boolean) => {
    if (isLocked) {
      showToast({
        type: 'error',
        title: 'Nilai Terkunci',
        description: 'Hubungi Super Admin untuk membuka kunci nilai kelas ini.',
      });
      return;
    }
    setSaving(true);
    try {
      const updates = santriInKelas.map((s) => {
        const d = drafts[s.id]!;
        const daftar_nilai: NilaiRaporItem[] = classMapelList.map((m) => {
          const val = d?.scores[m.id] ?? 0;
          return {
            pembelajaran_id: m.id,
            kitab: m.kitab,
            mapel: m.mapel,
            nilai_angka: val,
            predikat: getPredikatFromNilai(val, predikatScale),
          };
        });
        return {
          santri: s,
          daftar_nilai,
          sakit: d?.sakit ?? 0,
          izin: d?.izin ?? 0,
          alfa: d?.alfa ?? 0,
          catatan_wali_kelas: d?.catatan?.trim() || null,
          autoPublish: autoPublishAll ?? d?.isPublished ?? false,
        };
      });

      await akademikService.saveNilaiRaporBatch({
        tahunAjaranId,
        semester,
        kelasId: selectedKelasId,
        updates,
        session: adminSession,
      });

      showToast({
        type: 'success',
        title: 'Nilai & Peringkat Disimpan',
        description: `Rata-rata dan peringkat kelas ${selectedKelas?.nama_kelas ?? ''} diperbarui.`,
      });
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleAutoFillIzin = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const s of santriInKelas) {
        const row = next[s.id];
        if (!row) continue;
        const countIzin = izinAll.filter(
          (i) => i.santri_id === s.id && i.status !== 'DITOLAK'
        ).length;
        next[s.id] = { ...row, izin: countIzin };
      }
      return next;
    });
    showToast({
      type: 'info',
      title: 'Izin Diisi Otomatis',
      description: 'Jumlah izin ditarik dari riwayat Divisi Keamanan.',
    });
  };

  const handleToggleLock = async () => {
    if (isLocked && !canUnlock) {
      showToast({
        type: 'error',
        title: 'Hanya Super Admin',
        description: 'Hanya Super Admin yang berhak membuka kunci nilai.',
      });
      return;
    }
    const nextKeys = isLocked
      ? lockedKeys.filter((k) => k !== lockKey)
      : [...lockedKeys, lockKey];
    await settingsService.updateSystemSettings({ locked_rapor_keys: nextKeys });
    setLockedKeys(nextKeys);
    showToast({
      type: isLocked ? 'info' : 'warning',
      title: isLocked ? 'Kunci Nilai Dibuka' : 'Nilai Kelas Dikunci',
    });
  };

  const buildPayloadForSantri = (s: Santri): RaporPDFPayload | null => {
    if (!lembaga) return null;
    const d = drafts[s.id];
    const items = classMapelList.map((m) => {
      const nilai = d?.scores[m.id] ?? 0;
      return {
        kitab: m.kitab,
        mapel: m.mapel,
        nilai,
        predikat: getPredikatFromNilai(nilai, predikatScale),
      };
    });
    const avg =
      items.length > 0
        ? items.reduce((sum, it) => sum + it.nilai, 0) / items.length
        : 0;

    return {
      lembaga,
      santriNama: s.nama,
      santriNis: s.nis,
      kelasNama: selectedKelas?.nama_kelas ?? '-',
      waliKelasNama: selectedKelas?.wali_kelas_nama ?? 'Wali Kelas',
      tahunAjaran: activeTaNama,
      semester,
      items,
      rataRata: d?.existingRapor?.rata_rata ?? avg,
      peringkat: d?.existingRapor?.peringkat ?? null,
      sakit: d?.sakit ?? 0,
      izin: d?.izin ?? 0,
      alfa: d?.alfa ?? 0,
      catatanWaliKelas: d?.catatan || undefined,
    };
  };

  const incompleteCount = useMemo(() => {
    return santriInKelas.filter((s) => {
      const d = drafts[s.id];
      return classMapelList.some((m) => (d?.scores[m.id] ?? 0) === 0);
    }).length;
  }, [santriInKelas, drafts, classMapelList]);

  // Excel Template & Schema for Nilai
  const nilaiTemplateConfig: ExcelTemplateConfig = useMemo(() => {
    const mapelCols = visibleMapelList.map((m) => ({
      key: m.id,
      header: `${m.kitab} (${m.mapel})`,
      kind: 'number' as const,
      required: false,
      example: 85,
      description: 'Angka 0 s/d 100',
    }));
    return {
      fileName: `Template_Nilai_${(selectedKelas?.nama_kelas ?? 'Kelas').replace(/\s+/g, '_')}.xlsx`,
      sheetName: 'Nilai',
      columns: [
        { key: 'nis', header: 'NIS', kind: 'digits', required: true, exactDigits: 8, example: '26270001' },
        { key: 'nama', header: 'Nama Santri', kind: 'upper_name', required: true, example: 'AHMAD ZAKI' },
        ...mapelCols,
      ],
      sampleRows: santriInKelas.map((s) => {
        const row: Record<string, unknown> = { nis: s.nis, nama: s.nama };
        visibleMapelList.forEach((m) => {
          row[m.id] = drafts[s.id]?.scores[m.id] ?? 0;
        });
        return row;
      }),
    };
  }, [visibleMapelList, selectedKelas, santriInKelas, drafts]);

  const nilaiImportSchema: ExcelImportSchema = useMemo(() => {
    const santriByNis = new Map(santriAll.map((s) => [s.nis, s]));
    const allowedIds = new Set(santriInKelas.map((s) => s.id));

    return {
      columns: [
        {
          key: 'nis',
          header: 'NIS',
          kind: 'digits',
          required: true,
          exactDigits: 8,
          validate: (val) => {
            const s = santriByNis.get(String(val));
            if (!s) return 'NIS tidak terdaftar di sistem.';
            if (!allowedIds.has(s.id)) {
              return 'Santri bukan anggota kelas ini atau di luar unit gender Anda.';
            }
            return null;
          },
        },
        { key: 'nama', header: 'Nama Santri', kind: 'upper_name', required: false },
        ...visibleMapelList.map((m) => ({
          key: m.id,
          header: `${m.kitab} (${m.mapel})`,
          kind: 'number' as const,
          required: false,
          validate: (v: unknown) => {
            const n = Number(v);
            if (n < 0 || n > 100) return 'Nilai harus berada di rentang 0–100.';
            return null;
          },
        })),
      ],
      uniqueKeys: ['nis'],
    };
  }, [santriAll, santriInKelas, visibleMapelList]);

  return (
    <div className="space-y-5 pb-10">
      <SectionHeader
        title="Nilai Kitab & Rapor Santri"
        description={`Kelola nilai per kelas & mapel, hitung peringkat otomatis, cetak rapor PDF, dan tayangkan ke Portal Wali.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={isLocked ? 'danger' : 'ghost'}
              leftIcon={
                isLocked ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )
              }
              onClick={() => void handleToggleLock()}
            >
              {isLocked ? 'Nilai Terkunci' : 'Kunci Nilai'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={handleAutoFillIzin}
              disabled={isLocked}
            >
              Isi Izin Otomatis
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={saving}
              disabled={isLocked || santriInKelas.length === 0}
              leftIcon={<Save className="h-4 w-4" />}
              onClick={() => void handleSaveAll()}
            >
              Simpan & Hitung Peringkat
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
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => generateTemplate(nilaiTemplateConfig)}
              disabled={santriInKelas.length === 0}
            >
              Template Nilai
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Upload className="h-4 w-4" />}
              onClick={() => setImportOpen(true)}
              disabled={isLocked || santriInKelas.length === 0}
            >
              Impor Nilai
            </Button>
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              onClick={() => {
                exportToExcel({
                  fileName: `Rekap_Nilai_${(selectedKelas?.nama_kelas ?? 'Kelas').replace(/\s+/g, '_')}.xlsx`,
                  sheetName: 'Rekap Nilai',
                  columns: [
                    { key: 'nis', header: 'NIS', width: 12, formatter: (s) => s.nis },
                    { key: 'nama', header: 'Nama Santri', width: 28, formatter: (s) => s.nama },
                    ...visibleMapelList.map((m) => ({
                      key: m.id,
                      header: m.kitab,
                      width: 16,
                      formatter: (s: Santri) => drafts[s.id]?.scores[m.id] ?? 0,
                    })),
                    {
                      key: 'rata',
                      header: 'Rata-Rata',
                      width: 12,
                      formatter: (s) =>
                        drafts[s.id]?.existingRapor?.rata_rata.toFixed(2) ?? '0.00',
                    },
                    {
                      key: 'rank',
                      header: 'Peringkat',
                      width: 12,
                      formatter: (s) =>
                        drafts[s.id]?.existingRapor?.peringkat ?? '-',
                    },
                  ],
                  rows: santriInKelas,
                });
              }}
            >
              Ekspor Rekap
            </Button>
            <Button
              size="sm"
              variant="accent"
              leftIcon={<FileDown className="h-4 w-4" />}
              onClick={() => {
                if (incompleteCount > 0) {
                  showToast({
                    type: 'warning',
                    title: 'Peringatan Nilai Belum Lengkap',
                    description: `${incompleteCount} santri masih memiliki nilai 0, PDF tetap dicetak.`,
                  });
                }
                const payloads = santriInKelas
                  .map(buildPayloadForSantri)
                  .filter(Boolean) as RaporPDFPayload[];
                void generateRaporMassalPDF(
                  payloads,
                  `Rapor_Massal_${(selectedKelas?.nama_kelas ?? 'Kelas').replace(/\s+/g, '_')}.pdf`
                );
              }}
            >
              Cetak Rapor Massal
            </Button>
          </>
        }
      >
        <div className="w-40">
          <Select
            value={tahunAjaranId}
            onChange={(e) => setTahunAjaranId(e.target.value)}
            options={taList.map((t) => ({ value: t.id, label: t.nama }))}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-32">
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
        <div className="w-48">
          <Select
            value={selectedKelasId}
            onChange={(e) => {
              setSelectedKelasId(e.target.value);
              setSelectedMapelId('ALL');
            }}
            options={scopedKelas.map((k) => ({
              value: k.id,
              label: k.nama_kelas,
            }))}
            className="!min-h-[40px]"
          />
        </div>
        <div className="w-52">
          <Select
            value={selectedMapelId}
            onChange={(e) => setSelectedMapelId(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Mapel / Kitab' },
              ...classMapelList.map((m) => ({
                value: m.id,
                label: `${m.kitab} (${m.mapel})`,
              })),
            ]}
            className="!min-h-[40px]"
          />
        </div>
      </FilterBar>

      {/* Bar Publikasi Massal */}
      {santriInKelas.length > 0 && (
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 px-4 bg-canvas">
          <div className="flex items-center gap-2 text-xs">
            <Globe className="h-4 w-4 text-primary" />
            <span>
              <strong>Publikasi Portal Wali:</strong>{' '}
              {
                santriInKelas.filter(
                  (s) => drafts[s.id]?.existingRapor?.is_published_portal
                ).length
              }{' '}
              dari {santriInKelas.length} rapor sudah tayang.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const ids = santriInKelas
                  .map((s) => drafts[s.id]?.existingRapor?.id)
                  .filter(Boolean) as string[];
                if (ids.length === 0) {
                  await handleSaveAll(true);
                  return;
                }
                await akademikService.setPublishPortal(ids, true, adminSession);
                showToast({ type: 'success', title: 'Semua Rapor Kelas Ditayangkan' });
                await loadData();
              }}
            >
              Tayangkan Semua di Kelas Ini
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const ids = santriInKelas
                  .map((s) => drafts[s.id]?.existingRapor?.id)
                  .filter(Boolean) as string[];
                await akademikService.setPublishPortal(ids, false, adminSession);
                showToast({ type: 'info', title: 'Tayangan Rapor Ditarik' });
                await loadData();
              }}
            >
              Tarik Tayangan
            </Button>
          </div>
        </Card>
      )}

      {loading ? (
        <Card className="p-6 text-center text-sm text-muted">
          Memuat grid nilai & rapor...
        </Card>
      ) : santriInKelas.length === 0 ? (
        <EmptyState
          title="Tidak ada santri pada kelas/unit ini"
          description="Pilih kelas yang memiliki santri aktif sesuai unit gender Anda."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[850px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th className="sticky left-0 z-10 bg-canvas px-3 py-3 font-extrabold text-tertiary">
                  Santri (NIS & Nama)
                </th>
                {visibleMapelList.map((m) => (
                  <th
                    key={m.id}
                    className="px-2.5 py-3 text-center font-bold text-ink border-l border-line min-w-[115px]"
                  >
                    <p className="truncate max-w-[120px]">{m.kitab}</p>
                    <p className="text-[10px] font-normal text-muted truncate">
                      {m.mapel}
                    </p>
                  </th>
                ))}
                <th className="px-2.5 py-3 text-center font-bold text-primary border-l border-line">
                  <Calculator className="mx-auto h-3.5 w-3.5" />
                  Rata / Rank
                </th>
                <th className="px-2.5 py-3 text-center font-bold text-muted border-l border-line">
                  S / I / A
                </th>
                <th className="px-2.5 py-3 font-bold text-muted border-l border-line min-w-[160px]">
                  Catatan Wali Kelas
                </th>
                <th className="px-2.5 py-3 text-center font-bold text-muted border-l border-line">
                  Tayang & Cetak
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hover">
              {santriInKelas.map((s, rowIdx) => {
                const d = drafts[s.id];
                const scores = d?.scores ?? {};
                const vals = classMapelList.map((m) => scores[m.id] ?? 0);
                const liveAvg =
                  vals.length > 0
                    ? vals.reduce((a, b) => a + b, 0) / vals.length
                    : 0;
                const rank = d?.existingRapor?.peringkat;

                return (
                  <tr key={s.id} className="hover:bg-canvas/50">
                    <td className="sticky left-0 z-10 bg-card px-3 py-2.5 border-r border-line">
                      <p className="font-bold text-ink">{s.nama}</p>
                      <p className="font-mono text-[11px] text-primary">{s.nis}</p>
                    </td>
                    {visibleMapelList.map((m, colIdx) => {
                      const val = scores[m.id] ?? 0;
                      const pred = getPredikatFromNilai(val, predikatScale);
                      return (
                        <td
                          key={m.id}
                          className="border-l border-line px-2 py-2 text-center"
                        >
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              data-score-cell={`${rowIdx}-${colIdx}`}
                              disabled={isLocked}
                              value={String(val)}
                              onChange={(e) =>
                                updateScore(s.id, m.id, e.target.value)
                              }
                              onKeyDown={(e) =>
                                handleScoreKeyDown(e, rowIdx, colIdx)
                              }
                              className="w-12 rounded border border-line bg-card px-1.5 py-1 text-center font-bold text-ink focus:border-primary focus:outline-none"
                            />
                            <span className="w-5 text-[11px] font-extrabold text-primary">
                              {pred}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                    <td className="border-l border-line px-2.5 py-2 text-center">
                      <p className="font-extrabold text-primary">
                        {liveAvg.toFixed(1)}
                      </p>
                      {rank && (
                        <StatusBadge status="AKTIF" label={`#${rank}`} />
                      )}
                    </td>
                    <td className="border-l border-line px-2 py-2">
                      <div className="flex items-center justify-center gap-1">
                        {(['sakit', 'izin', 'alfa'] as const).map((field) => (
                          <input
                            key={field}
                            type="number"
                            min={0}
                            disabled={isLocked}
                            aria-label={`${field} ${s.nama}`}
                            value={d?.[field] ?? 0}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [s.id]: {
                                  ...prev[s.id]!,
                                  [field]: Math.max(0, Number(e.target.value) || 0),
                                },
                              }))
                            }
                            className="w-10 rounded border border-line px-1 py-1 text-center text-[11px]"
                          />
                        ))}
                      </div>
                    </td>
                    <td className="border-l border-line px-2 py-2">
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="Catatan..."
                        value={d?.catatan ?? ''}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [s.id]: {
                              ...prev[s.id]!,
                              catatan: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded border border-line px-2 py-1 text-xs focus:border-primary focus:outline-none"
                      />
                    </td>
                    <td className="border-l border-line px-2.5 py-2">
                      <div className="flex items-center justify-center gap-2">
                        <Switch
                          checked={Boolean(
                            d?.existingRapor?.is_published_portal ??
                              d?.isPublished
                          )}
                          disabled={!d?.existingRapor}
                          onChange={async (checked) => {
                            if (!d?.existingRapor) return;
                            await akademikService.setPublishPortal(
                              [d.existingRapor.id],
                              checked,
                              adminSession
                            );
                            await loadData();
                          }}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => setPreviewRapor(buildPayloadForSantri(s))}
                        >
                          Rapor
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {/* Modal Pratinjau Rapor */}
      <Modal
        open={Boolean(previewRapor)}
        onClose={() => setPreviewRapor(null)}
        title={`Pratinjau Rapor — ${previewRapor?.santriNama ?? ''}`}
        size="lg"
        footer={
          <Button size="sm" onClick={() => setPreviewRapor(null)}>
            Tutup
          </Button>
        }
      >
        {previewRapor && <RaporPreview data={previewRapor} />}
      </Modal>

      {/* Modal Impor Nilai Excel */}
      <ImportExcelModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={`Impor Nilai Kelas ${selectedKelas?.nama_kelas ?? ''}`}
        templateConfig={nilaiTemplateConfig}
        importSchema={nilaiImportSchema}
        onConfirmImport={(rows) => {
          const byNis = new Map(santriInKelas.map((s) => [s.nis, s]));
          let applied = 0;
          setDrafts((prev) => {
            const next = { ...prev };
            for (const r of rows as Array<Record<string, unknown>>) {
              const s = byNis.get(String(r.nis));
              if (!s || !next[s.id]) continue;
              const updatedScores = { ...next[s.id]!.scores };
              for (const m of visibleMapelList) {
                if (r[m.id] !== undefined && r[m.id] !== '') {
                  updatedScores[m.id] = Number(r[m.id]);
                }
              }
              next[s.id] = { ...next[s.id]!, scores: updatedScores };
              applied++;
            }
            return next;
          });
          showToast({
            type: 'success',
            title: 'Nilai Diimpor ke Grid',
            description: `${applied} baris nilai dimuat. Klik "Simpan & Hitung Peringkat" untuk menyimpan permanen.`,
          });
        }}
      />
    </div>
  );
};
