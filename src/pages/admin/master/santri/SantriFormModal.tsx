import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import {
  Button,
  DateInput,
  Input,
  Modal,
  ProgressBar,
  Select,
  Textarea,
} from '@/components/shared';
import {
  validateKkField,
  validateNikField,
  validateNisField,
  validateNisnField,
  validateWaField,
} from '@/config/validation.rules';
import { isGenderCompatibleWithKelas } from '@/services/master.service';
import {
  computeSantriCompleteness,
  deriveUnitGender,
  santriService,
} from '@/services/santri.service';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';
import type {
  Gender,
  JenjangFormal,
  Kelas,
  Santri,
  SarprasRuangan,
} from '@/types';
import { toUpperName } from '@/utils/formatters';

// In-memory auto-draft store so accidental close doesn't lose input
const draftMemoryStore = new Map<string, Partial<Santri>>();

export interface SantriFormModalProps {
  open: boolean;
  onClose: () => void;
  initialSantri: Santri | null;
  allSantri: Santri[];
  kelasList: Kelas[];
  asramaList: SarprasRuangan[];
  focusField?: 'nis' | 'nik' | 'no_kk' | 'nisn' | 'no_wa_wali' | null;
  onSaved: (saved: Santri) => Promise<void> | void;
}

function emptyDraft(): Partial<Santri> {
  return {
    nis: '',
    nama: '',
    tempat_lahir: 'LUMAJANG',
    tanggal_lahir: '',
    gender: 'L',
    anak_ke: 1,
    jumlah_saudara: 1,
    nik: '',
    no_kk: '',
    tanggal_masuk: new Date().toISOString().slice(0, 10),
    kelas_id: '',
    asrama_id: '',
    asal_sekolah: '',
    npsn_asal: '',
    alamat_sekolah_asal: '',
    jenjang_formal: 'SMP',
    nisn: '',
    kelas_formal: '',
    alamat_jalan: '',
    rt_rw: '',
    desa_kelurahan: '',
    kecamatan: '',
    kabupaten_kota: 'LUMAJANG',
    provinsi: 'JAWA TIMUR',
    nama_ayah: '',
    nama_ibu: '',
    nama_wali: '',
    pekerjaan_wali: '',
    penghasilan_wali: '',
    no_wa_wali: '',
    catatan_lainnya: '',
  };
}

export const SantriFormModal: React.FC<SantriFormModalProps> = ({
  open,
  onClose,
  initialSantri,
  allSantri,
  kelasList,
  asramaList,
  focusField,
  onSaved,
}) => {
  const adminSession = useAuthStore((s) => s.adminSession);
  const showToast = useToastStore((s) => s.showToast);

  const draftKey = initialSantri?.id ?? 'new-santri';
  const [form, setForm] = useState<Partial<Santri>>(emptyDraft);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nisRef = useRef<HTMLDivElement>(null);
  const nikRef = useRef<HTMLDivElement>(null);
  const kkRef = useRef<HTMLDivElement>(null);
  const nisnRef = useRef<HTMLDivElement>(null);
  const waRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    const savedDraft = draftMemoryStore.get(draftKey);
    if (savedDraft) {
      setForm(savedDraft);
      setHasRestoredDraft(true);
    } else if (initialSantri) {
      setForm({ ...initialSantri });
      setHasRestoredDraft(false);
    } else {
      setForm(emptyDraft());
      setHasRestoredDraft(false);
    }
  }, [open, initialSantri, draftKey]);

  // Auto-save draft while modal is open
  useEffect(() => {
    if (!open) return;
    draftMemoryStore.set(draftKey, form);
  }, [open, draftKey, form]);

  // Auto-scroll to problematic field when opened from Residu "Perbaiki"
  useEffect(() => {
    if (!open || !focusField) return;
    const map = {
      nis: nisRef,
      nik: nikRef,
      no_kk: kkRef,
      nisn: nisnRef,
      no_wa_wali: waRef,
    };
    const targetRef = map[focusField];
    const timer = setTimeout(() => {
      targetRef?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const inp = targetRef?.current?.querySelector('input');
      inp?.focus();
    }, 150);
    return () => clearTimeout(timer);
  }, [open, focusField]);

  const gender: Gender = form.gender === 'P' ? 'P' : 'L';
  const unitGender = deriveUnitGender(gender);
  const jenjang: JenjangFormal = form.jenjang_formal ?? 'NON_FORMAL';

  const compatibleKelas = useMemo(
    () =>
      kelasList.filter((k) =>
        isGenderCompatibleWithKelas(gender, k.kategori_gender)
      ),
    [kelasList, gender]
  );

  const compatibleAsrama = useMemo(
    () =>
      asramaList.filter(
        (r) =>
          r.jenis === 'ASRAMA' &&
          (r.unit_gender === unitGender || r.unit_gender === 'UMUM')
      ),
    [asramaList, unitGender]
  );

  // Real-time validations
  const nisCheck = validateNisField(form.nis ?? '', allSantri, initialSantri?.id);
  const nikCheck = validateNikField(form.nik ?? '');
  const kkCheck = validateKkField(form.no_kk ?? '');
  const nisnCheck = validateNisnField(form.nisn ?? '', jenjang);
  const waCheck = validateWaField(form.no_wa_wali ?? '');
  const completeness = computeSantriCompleteness(form, allSantri);

  // Soft duplicate NIK warning
  const duplicateNikSantri = useMemo(() => {
    const cleanNik = (form.nik ?? '').trim();
    if (!/^\d{16}$/.test(cleanNik)) return null;
    return (
      allSantri.find((s) => s.nik === cleanNik && s.id !== initialSantri?.id) ??
      null
    );
  }, [form.nik, allSantri, initialSantri?.id]);

  const updateField = <K extends keyof Santri>(key: K, val: Santri[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'gender') {
        const nextGender = val as Gender;
        const selectedKelas = kelasList.find((k) => k.id === prev.kelas_id);
        if (
          selectedKelas &&
          !isGenderCompatibleWithKelas(nextGender, selectedKelas.kategori_gender)
        ) {
          next.kelas_id = '';
        }
        const nextUnit = deriveUnitGender(nextGender);
        const selectedAsrama = asramaList.find((a) => a.id === prev.asrama_id);
        if (
          selectedAsrama &&
          selectedAsrama.unit_gender !== 'UMUM' &&
          selectedAsrama.unit_gender !== nextUnit
        ) {
          next.asrama_id = '';
        }
      }
      return next;
    });
  };

  const handleResetDraft = () => {
    draftMemoryStore.delete(draftKey);
    setForm(initialSantri ? { ...initialSantri } : emptyDraft());
    setHasRestoredDraft(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!nisCheck.valid || !form.nama?.trim()) {
      setSubmitError('NIS 8 digit unik dan Nama Lengkap wajib valid.');
      return;
    }
    setSaving(true);
    try {
      const res = await santriService.saveSantri(
        {
          ...form,
          id: initialSantri?.id,
          nis: form.nis ?? '',
          nama: form.nama ?? '',
          gender,
        },
        adminSession
      );
      if (!res.ok || !res.data) {
        setSubmitError(res.error ?? 'Gagal menyimpan data santri.');
        return;
      }
      draftMemoryStore.delete(draftKey);
      showToast({
        type: res.data.is_valid ? 'success' : 'warning',
        title: initialSantri ? 'Data Santri Diperbarui' : 'Santri Ditambahkan',
        description: res.data.is_valid
          ? `${res.data.nama} berstatus VALID (100%).`
          : `${res.data.nama} tersimpan ke daftar RESIDU (${res.data.residu_notes.length} kolom perlu dilengkapi).`,
      });
      await onSaved(res.data);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialSantri ? `Edit Santri — ${initialSantri.nama}` : 'Tambah Santri Baru'}
      subtitle="Semua kolom nama otomatis HURUF KAPITAL. Data kurang lengkap tetap tersimpan sebagai Residu."
      size="xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button
            size="sm"
            loading={saving}
            disabled={!nisCheck.valid || !form.nama?.trim()}
            onClick={handleSubmit}
          >
            Simpan Data
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Banner Status Validasi Real-Time */}
        <div
          className={`rounded-card border p-4 space-y-2 ${
            completeness.isValid100
              ? 'border-primary/30 bg-success-bg/50'
              : 'border-warning/40 bg-warning-bg/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold">
              {completeness.isValid100 ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-warning" />
              )}
              <span>
                {completeness.isValid100
                  ? 'STATUS DATA: VALID (100%)'
                  : `Kelengkapan Data: ${completeness.percent}% — Akan masuk sub-menu RESIDU`}
              </span>
            </div>
            {hasRestoredDraft && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Draf Tersimpan
              </button>
            )}
          </div>
          <ProgressBar value={completeness.percent} showPercent={false} />
          {!completeness.isValid100 && (
            <p className="text-[11px] text-warning-text">
              Belum valid/lengkap: {completeness.missingOrInvalid.join(', ')}
            </p>
          )}
        </div>

        {duplicateNikSantri && (
          <div className="flex items-start gap-2 rounded-base border border-warning/40 bg-warning-bg px-3.5 py-2.5 text-xs font-semibold text-warning-text">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Peringatan Lunak: NIK ini juga tercatat pada santri{' '}
              <strong>{duplicateNikSantri.nama}</strong> (NIS{' '}
              {duplicateNikSantri.nis}). Pastikan bukan duplikasi data.
            </span>
          </div>
        )}

        {submitError && (
          <div className="rounded-base border border-critical/30 bg-critical-bg px-3.5 py-2.5 text-xs font-semibold text-critical-text">
            {submitError}
          </div>
        )}

        {/* BLOK 1: IDENTITAS SANTRI */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            1. Identitas Santri
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div ref={nisRef}>
              <Input
                label="NIS (8 Digit)"
                requiredMark
                inputMode="numeric"
                maxLength={8}
                value={form.nis ?? ''}
                onChange={(e) =>
                  updateField('nis', e.target.value.replace(/\D/g, '').slice(0, 8))
                }
                validationState={nisCheck.valid ? 'valid' : 'invalid'}
                validationMessage={nisCheck.message}
              />
            </div>

            <div className="sm:col-span-2">
              <Input
                label="Nama Lengkap Santri (KAPITAL)"
                requiredMark
                autoUppercase
                value={form.nama ?? ''}
                onChange={(e) => updateField('nama', toUpperName(e.target.value))}
              />
            </div>

            <Select
              label="Jenis Kelamin"
              requiredMark
              value={gender}
              onChange={(e) => updateField('gender', e.target.value as Gender)}
              options={[
                { value: 'L', label: 'Laki-laki (Unit PUTRA)' },
                { value: 'P', label: 'Perempuan (Unit PUTRI)' },
              ]}
            />

            <Input
              label="Tempat Lahir"
              autoUppercase
              value={form.tempat_lahir ?? ''}
              onChange={(e) => updateField('tempat_lahir', e.target.value)}
            />

            <DateInput
              label="Tanggal Lahir"
              value={form.tanggal_lahir ?? ''}
              onChange={(v) => updateField('tanggal_lahir', v)}
            />

            <div ref={nikRef}>
              <Input
                label="NIK (16 Digit)"
                inputMode="numeric"
                maxLength={16}
                value={form.nik ?? ''}
                onChange={(e) =>
                  updateField('nik', e.target.value.replace(/\D/g, '').slice(0, 16))
                }
                validationState={
                  !(form.nik ?? '')
                    ? 'neutral'
                    : nikCheck.valid
                      ? 'valid'
                      : 'invalid'
                }
                validationMessage={
                  !(form.nik ?? '') ? '16 digit angka (non-nol)' : nikCheck.message
                }
              />
            </div>

            <div ref={kkRef}>
              <Input
                label="No. KK (16 Digit)"
                inputMode="numeric"
                maxLength={16}
                value={form.no_kk ?? ''}
                onChange={(e) =>
                  updateField('no_kk', e.target.value.replace(/\D/g, '').slice(0, 16))
                }
                validationState={
                  !(form.no_kk ?? '')
                    ? 'neutral'
                    : kkCheck.valid
                      ? 'valid'
                      : 'invalid'
                }
                validationMessage={
                  !(form.no_kk ?? '') ? '16 digit angka (non-nol)' : kkCheck.message
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Anak Ke"
                type="number"
                min={1}
                value={form.anak_ke ? String(form.anak_ke) : ''}
                onChange={(e) =>
                  updateField('anak_ke', e.target.value ? Number(e.target.value) : null)
                }
              />
              <Input
                label="Jml Saudara"
                type="number"
                min={1}
                value={form.jumlah_saudara ? String(form.jumlah_saudara) : ''}
                onChange={(e) =>
                  updateField(
                    'jumlah_saudara',
                    e.target.value ? Number(e.target.value) : null
                  )
                }
              />
            </div>
          </div>
        </section>

        {/* BLOK 2: KEPESANTRENAN */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            2. Kepesantrenan
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <DateInput
              label="Tanggal Masuk"
              value={form.tanggal_masuk ?? ''}
              onChange={(v) => updateField('tanggal_masuk', v)}
            />
            <Select
              label="Kelas Diniyah (sesuai gender)"
              placeholder="-- Pilih Kelas --"
              value={form.kelas_id ?? ''}
              onChange={(e) => updateField('kelas_id', e.target.value || null)}
              options={compatibleKelas.map((k) => ({
                value: k.id,
                label: k.nama_kelas,
              }))}
            />
            <Select
              label="Asrama (sesuai unit)"
              placeholder="-- Pilih Asrama --"
              value={form.asrama_id ?? ''}
              onChange={(e) => updateField('asrama_id', e.target.value || null)}
              options={compatibleAsrama.map((a) => ({
                value: a.id,
                label: `${a.kode_ruang} — ${a.nama_ruang}`,
              }))}
            />
          </div>
        </section>

        {/* BLOK 3: KELEMBAGAAN FORMAL */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            3. Kelembagaan Formal
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Jenjang Pendidikan Formal"
              value={jenjang}
              onChange={(e) =>
                updateField('jenjang_formal', e.target.value as JenjangFormal)
              }
              options={[
                { value: 'SMP', label: 'SMP (NISN Wajib 10 digit)' },
                { value: 'SMK', label: 'SMK (NISN Wajib 10 digit)' },
                { value: 'NON_FORMAL', label: 'NON-FORMAL (NISN Opsional)' },
              ]}
            />
            <div ref={nisnRef}>
              <Input
                label={
                  jenjang === 'NON_FORMAL'
                    ? 'NISN (Opsional untuk Non-Formal)'
                    : 'NISN (Wajib 10 Digit)'
                }
                requiredMark={jenjang !== 'NON_FORMAL'}
                inputMode="numeric"
                maxLength={10}
                value={form.nisn ?? ''}
                onChange={(e) =>
                  updateField('nisn', e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                validationState={
                  !(form.nisn ?? '') && jenjang === 'NON_FORMAL'
                    ? 'neutral'
                    : nisnCheck.valid
                      ? 'valid'
                      : 'invalid'
                }
                validationMessage={nisnCheck.message}
              />
            </div>
            <Input
              label="Kelas Formal"
              value={form.kelas_formal ?? ''}
              onChange={(e) => updateField('kelas_formal', e.target.value)}
            />
            <Input
              label="Asal Sekolah"
              value={form.asal_sekolah ?? ''}
              onChange={(e) => updateField('asal_sekolah', e.target.value)}
            />
            <Input
              label="NPSN Sekolah Asal"
              value={form.npsn_asal ?? ''}
              onChange={(e) => updateField('npsn_asal', e.target.value)}
            />
            <Input
              label="Alamat Sekolah Asal"
              value={form.alamat_sekolah_asal ?? ''}
              onChange={(e) => updateField('alamat_sekolah_asal', e.target.value)}
            />
          </div>
        </section>

        {/* BLOK 4: ALAMAT LENGKAP */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            4. Alamat Lengkap
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Jalan / Dusun"
                value={form.alamat_jalan ?? ''}
                onChange={(e) => updateField('alamat_jalan', e.target.value)}
              />
            </div>
            <Input
              label="RT / RW"
              value={form.rt_rw ?? ''}
              onChange={(e) => updateField('rt_rw', e.target.value)}
            />
            <Input
              label="Desa / Kelurahan"
              autoUppercase
              value={form.desa_kelurahan ?? ''}
              onChange={(e) => updateField('desa_kelurahan', e.target.value)}
            />
            <Input
              label="Kecamatan"
              autoUppercase
              value={form.kecamatan ?? ''}
              onChange={(e) => updateField('kecamatan', e.target.value)}
            />
            <Input
              label="Kabupaten / Kota"
              autoUppercase
              value={form.kabupaten_kota ?? ''}
              onChange={(e) => updateField('kabupaten_kota', e.target.value)}
            />
            <Input
              label="Provinsi"
              autoUppercase
              value={form.provinsi ?? ''}
              onChange={(e) => updateField('provinsi', e.target.value)}
            />
          </div>
        </section>

        {/* BLOK 5: ORANG TUA / WALI */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            5. Data Orang Tua / Wali
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Nama Ayah (KAPITAL)"
              autoUppercase
              value={form.nama_ayah ?? ''}
              onChange={(e) => updateField('nama_ayah', e.target.value)}
            />
            <Input
              label="Nama Ibu (KAPITAL)"
              autoUppercase
              value={form.nama_ibu ?? ''}
              onChange={(e) => updateField('nama_ibu', e.target.value)}
            />
            <Input
              label="Nama Wali (KAPITAL)"
              autoUppercase
              value={form.nama_wali ?? ''}
              onChange={(e) => updateField('nama_wali', e.target.value)}
            />
            <Input
              label="Pekerjaan Wali"
              value={form.pekerjaan_wali ?? ''}
              onChange={(e) => updateField('pekerjaan_wali', e.target.value)}
            />
            <Input
              label="Penghasilan Wali"
              value={form.penghasilan_wali ?? ''}
              onChange={(e) => updateField('penghasilan_wali', e.target.value)}
            />
            <div ref={waRef}>
              <Input
                label="No. WA Aktif Wali"
                value={form.no_wa_wali ?? ''}
                onChange={(e) => updateField('no_wa_wali', e.target.value)}
                placeholder="0812... atau 62812..."
                validationState={
                  !(form.no_wa_wali ?? '')
                    ? 'neutral'
                    : waCheck.valid
                      ? 'valid'
                      : 'invalid'
                }
                validationMessage={
                  !(form.no_wa_wali ?? '') ? 'Minimal 10 digit' : waCheck.message
                }
              />
            </div>
          </div>
        </section>

        {/* BLOK 6: DATA PENDUKUNG */}
        <section className="space-y-3">
          <h4 className="border-b border-line pb-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            6. Data Pendukung Lainnya
          </h4>
          <Textarea
            label="Catatan Tambahan"
            value={form.catatan_lainnya ?? ''}
            onChange={(e) => updateField('catatan_lainnya', e.target.value)}
          />
        </section>
      </form>
    </Modal>
  );
};
