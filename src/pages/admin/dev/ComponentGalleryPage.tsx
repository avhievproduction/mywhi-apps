import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Printer,
  ShieldAlert,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  ConfirmModal,
  ConfirmVoidModal,
  CopyButton,
  CurrencyInput,
  DataTable,
  DateInput,
  DateRangeInput,
  DateTimeInput,
  EmptyState,
  FilterBar,
  FilterChip,
  GenderBadge,
  HeroCard,
  ImageUploader,
  Input,
  KeyboardShortcutHint,
  Logo,
  MetricTile,
  Modal,
  MoneyText,
  ProgressBar,
  RadioCardGroup,
  ReasonModal,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  StatusBadge,
  StepWizard,
  SubTabs,
  Switch,
  Tabs,
  Textarea,
  UnitSwitcher,
} from '@/components/shared';
import { useToastStore } from '@/stores/toast.store';
import type { UnitGender } from '@/types';

interface DemoRow {
  id: string;
  nis: string;
  nama: string;
  kelas: string;
  tagihan: number;
  status: string;
}

const DEMO_ROWS: DemoRow[] = [
  { id: '1', nis: '26270001', nama: 'AHMAD ZAKI MUBAROK', kelas: '1 TSANAWIYAH (PA)', tagihan: 350000, status: 'LUNAS' },
  { id: '2', nis: '26270002', nama: 'MUHAMMAD FAIZ AL-FARUQ', kelas: '1 TSANAWIYAH (PA)', tagihan: 350000, status: 'BELUM_BAYAR' },
  { id: '3', nis: '26270031', nama: 'SITI AISYAH PUTRI', kelas: '1 TSANAWIYAH (PI)', tagihan: 175000, status: 'SEBAGIAN' },
  { id: '4', nis: '26270005', nama: 'M. SYAIFUL ANWAR', kelas: '1 TSANAWIYAH (PA)', tagihan: 0, status: 'RESIDU' },
];

export const ComponentGalleryPage: React.FC = () => {
  const showToast = useToastStore((s) => s.showToast);

  const [nisInput, setNisInput] = useState('26270001');
  const [namaInput, setNamaInput] = useState('AHMAD ZAKI MUBAROK');
  const [selectVal, setSelectVal] = useState('SMP');
  const [radioVal, setRadioVal] = useState('TUNAI');
  const [switchVal, setSwitchVal] = useState(true);
  const [checkVal, setCheckVal] = useState(true);
  const [searchVal, setSearchVal] = useState('');
  const [chipActive, setChipActive] = useState('SEMUA');
  const [tabId, setTabId] = useState('umum');
  const [subTabId, setSubTabId] = useState('ringkasan');
  const [wizardStep, setWizardStep] = useState(0);

  const [dateVal, setDateVal] = useState('2026-12-01');
  const [timeVal, setTimeVal] = useState('20:34');
  const [rangeStart, setRangeStart] = useState('2026-12-01');
  const [rangeEnd, setRangeEnd] = useState('2026-12-31');
  const [nominalVal, setNominalVal] = useState(125000);
  const [unitVal, setUnitVal] = useState<UnitGender>('PUTRA');
  const [imgVal, setImgVal] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(['1']);

  const [openModal, setOpenModal] = useState(false);
  const [openSheet, setOpenSheet] = useState(false);
  const [openConfirm, setOpenConfirm] = useState(false);
  const [openVoid, setOpenVoid] = useState(false);
  const [openReason, setOpenReason] = useState(false);

  const nisValid = /^\d{8}$/.test(nisInput);

  const filteredRows = DEMO_ROWS.filter((r) =>
    r.nama.toLowerCase().includes(searchVal.toLowerCase()) || r.nis.includes(searchVal)
  );

  return (
    <div className="space-y-6 pb-10">
      <HeroCard
        badge="Design System MyWHI — Modern Islamic Eco-Santri"
        title="Galeri Komponen UI Internal"
        subtitle="Seluruh komponen dasar yang mengikuti DESIGN.md (Plus Jakarta Sans, Emerald #1B7E3C, Lime #84D325, Deep Forest #0F4624)."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="accent"
              size="sm"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() =>
                showToast({
                  type: 'success',
                  title: 'Toast Berhasil',
                  description: 'Komponen notifikasi bekerja dengan baik.',
                })
              }
            >
              Uji Toast Sukses
            </Button>
          </div>
        }
      />

      {/* 1. Logo & Identitas */}
      <Card className="space-y-4">
        <SectionHeader
          title="1. Identitas Visual & Tombol"
          description="Logo varian full/mark/on-dark serta Button varian primary, accent, ghost, dan danger."
        />
        <div className="flex flex-wrap items-center gap-6">
          <Logo variant="full" />
          <Logo variant="mark" size="lg" />
          <div className="rounded-card bg-tertiary px-4 py-2.5">
            <Logo variant="on-dark" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <Button variant="primary">Primary Action</Button>
          <Button variant="accent">Bayar SPP Sekarang</Button>
          <Button variant="ghost">Unduh Rapor</Button>
          <Button variant="danger">Hapus Void</Button>
          <Button variant="primary" size="sm" loading>
            Menyimpan...
          </Button>
          <Button variant="ghost" size="sm" disabled>
            Nonaktif
          </Button>
        </div>
      </Card>

      {/* 2. MetricTile & Badges */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Total Santri Aktif"
          value="60 Santri"
          sublabel="30 Putra • 30 Putri"
          icon={<Users className="h-5 w-5" />}
          trend={{ text: '+4 bulan ini', tone: 'positive' }}
        />
        <MetricTile
          label="Penerimaan Hari Ini"
          value={<MoneyText amount={700000} tone="primary" />}
          sublabel="2 transaksi valid"
          icon={<Wallet className="h-5 w-5" />}
        />
        <MetricTile
          label="Data Residu"
          value="8 Santri"
          sublabel="Perlu dilengkapi"
          icon={<ShieldAlert className="h-5 w-5" />}
          trend={{ text: 'Wajib validasi', tone: 'negative' }}
        />
        <MetricTile
          label="Status Printer 58mm"
          value="Siap Pakai"
          sublabel="BLE Thermal ESC/POS"
          icon={<Printer className="h-5 w-5" />}
        />
      </div>

      <Card className="space-y-4">
        <SectionHeader title="2. StatusBadge & GenderBadge" />
        <div className="flex flex-wrap gap-2">
          {[
            'AKTIF',
            'VALID',
            'LUNAS',
            'DISETUJUI',
            'MEMENUHI',
            'DIBEBASKAN',
            'TERLAMBAT',
            'SEDANG_IZIN',
            'MENUNGGU',
            'DIPROSES',
            'SEBAGIAN',
            'RESIDU',
            'BELUM_BAYAR',
            'DITOLAK',
            'VOID',
            'MUTASI',
            'LULUS',
          ].map((st) => (
            <StatusBadge key={st} status={st} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-hover pt-3">
          <GenderBadge kategori="PUTRA_SAJA" />
          <GenderBadge kategori="PUTRI_SAJA" />
          <GenderBadge kategori="PUTRA_PUTRI" />
          <UnitSwitcher value={unitVal} onChange={setUnitVal} />
          <CopyButton text="26270001" label="Salin NIS" />
          <KeyboardShortcutHint keys={['Ctrl', 'K']} label="Cari Cepat" />
        </div>
      </Card>

      {/* 3. Form Controls & Date/Money Inputs */}
      <Card className="space-y-5">
        <SectionHeader
          title="3. Form Validasi Real-Time, Tanggal Indonesia & Mata Uang"
          description="Menampilkan indikator 'NIS: 8 digit (Sesuai)' (PRD §3.2), auto-uppercase, dd/mm/yyyy, WIB, dan Terbilang."
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="NIS (8 Digit)"
            requiredMark
            value={nisInput}
            onChange={(e) => setNisInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            validationState={nisValid ? 'valid' : 'invalid'}
            validationMessage={
              nisValid ? 'NIS: 8 digit (Sesuai)' : 'NIS wajib tepat 8 digit angka'
            }
          />
          <Input
            label="Nama Santri (Auto ALL CAPS)"
            requiredMark
            autoUppercase
            value={namaInput}
            onChange={(e) => setNamaInput(e.target.value)}
            helperText="Otomatis dikonversi ke huruf kapital penuh."
          />
          <Select
            label="Jenjang Pendidikan Formal"
            value={selectVal}
            onChange={(e) => setSelectVal(e.target.value)}
            options={[
              { value: 'SMP', label: 'SMP (Wajib NISN 10 digit)' },
              { value: 'SMK', label: 'SMK (Wajib NISN 10 digit)' },
              { value: 'NON_FORMAL', label: 'Non-Formal (NISN Opsional)' },
            ]}
          />
          <CurrencyInput
            label="Nominal Pembayaran"
            requiredMark
            value={nominalVal}
            onChange={setNominalVal}
          />
          <DateInput
            label="Tanggal Lahir"
            value={dateVal}
            onChange={setDateVal}
          />
          <DateTimeInput
            label="Waktu Kembali Izin"
            dateValue={dateVal}
            timeValue={timeVal}
            onChange={(d, t) => {
              setDateVal(d);
              setTimeVal(t);
            }}
          />
        </div>

        <DateRangeInput
          startDate={rangeStart}
          endDate={rangeEnd}
          onChange={(s, e) => {
            setRangeStart(s);
            setRangeEnd(e);
          }}
        />

        <Textarea
          label="Catatan Pengajuan"
          placeholder="Tulis keterangan tambahan..."
        />

        <RadioCardGroup
          name="metode_demo"
          value={radioVal}
          onChange={setRadioVal}
          columns={3}
          options={[
            { value: 'TUNAI', title: 'Tunai Loket', description: 'Pembayaran langsung di kasir', badge: 'Instan' },
            { value: 'TRANSFER_BANK', title: 'Transfer Bank', description: 'BSI / Bank Syariah pesantren' },
            { value: 'QRIS_DIGITAL', title: 'QRIS Statis', description: 'Verifikasi bukti transfer' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-6">
          <Checkbox
            label="Cetak struk thermal otomatis"
            description="Langsung kirim ke printer BLE 58mm"
            checked={checkVal}
            onChange={(e) => setCheckVal(e.target.checked)}
          />
          <Switch
            label="Tayangkan Rapor ke Portal Wali"
            checked={switchVal}
            onChange={setSwitchVal}
          />
        </div>

        <ImageUploader label="Unggah Bukti Transfer (Uji Kompresi Kanvas)" value={imgVal} onChange={setImgVal} />
      </Card>

      {/* 4. Tabs, StepWizard, ProgressBar & Modals */}
      <Card className="space-y-5">
        <SectionHeader title="4. Navigasi Tab, StepWizard, Progress & Modal/BottomSheet" />
        <Tabs
          items={[
            { id: 'umum', label: 'Informasi Umum', icon: <Bell className="h-4 w-4" /> },
            { id: 'santri', label: 'Data Santri', badge: 60 },
            { id: 'residu', label: 'Residu', badge: 8 },
          ]}
          activeId={tabId}
          onChange={setTabId}
        />
        <SubTabs
          items={[
            { id: 'ringkasan', label: 'Ringkasan' },
            { id: 'mutasi', label: 'Mutasi Buku', badge: 2 },
            { id: 'pengajuan', label: 'Pengajuan Setor' },
          ]}
          activeId={subTabId}
          onChange={setSubTabId}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <ProgressBar label="Kapasitas Asrama Al-Ghazali" value={68} />
          <ProgressBar label="Progres Setoran Hafalan (Multi-segmen)" value={75} segments={5} />
        </div>

        <StepWizard
          currentStep={wizardStep}
          onStepChange={setWizardStep}
          onFinish={() =>
            showToast({
              type: 'info',
              title: 'Wizard Selesai',
              description: 'Seluruh langkah berhasil disimulasikan.',
            })
          }
          steps={[
            {
              id: 's1',
              title: 'Pilih Kelas',
              description: 'Langkah 1',
              content: <p className="text-sm text-ink">Langkah 1: Pilih kelas santri sesuai urutan Data Kelas.</p>,
            },
            {
              id: 's2',
              title: 'Pilih Santri',
              description: 'Langkah 2',
              content: <p className="text-sm text-ink">Langkah 2: Cari dan pilih nama santri aktif.</p>,
            },
            {
              id: 's3',
              title: 'Konfirmasi',
              description: 'Langkah 3',
              content: <p className="text-sm text-ink">Langkah 3: Verifikasi data sebelum menyimpan.</p>,
            },
          ]}
        />

        <div className="flex flex-wrap gap-2.5 pt-2">
          <Button size="sm" onClick={() => setOpenModal(true)}>
            Buka Modal Desktop
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpenSheet(true)}>
            Buka BottomSheet Mobile
          </Button>
          <Button size="sm" variant="danger" onClick={() => setOpenConfirm(true)}>
            Uji ConfirmModal
          </Button>
          <Button size="sm" variant="danger" onClick={() => setOpenVoid(true)}>
            Uji ConfirmVoidModal
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpenReason(true)}>
            Uji ReasonModal
          </Button>
        </div>
      </Card>

      {/* 5. DataTable, FilterBar, EmptyState, Skeleton, Avatar */}
      <Card className="space-y-4">
        <SectionHeader title="5. DataTable Responsif, FilterBar, Avatar & State" />
        <FilterBar
          actions={
            <div className="flex items-center gap-2">
              <Avatar name="AHMAD ZAKI" size="sm" />
              <Avatar name="SITI AISYAH" size="sm" />
            </div>
          }
        >
          <SearchInput
            value={searchVal}
            onChange={setSearchVal}
            placeholder="Cari NIS atau Nama Santri..."
            className="w-full sm:w-64"
          />
          {['SEMUA', 'LUNAS', 'RESIDU'].map((c) => (
            <FilterChip
              key={c}
              label={c}
              active={chipActive === c}
              onClick={() => setChipActive(c)}
            />
          ))}
        </FilterBar>

        <DataTable
          data={filteredRows}
          selectable
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          columns={[
            {
              key: 'nis',
              header: 'NIS',
              sortable: true,
              render: (r) => <span className="font-mono font-semibold">{r.nis}</span>,
            },
            {
              key: 'nama',
              header: 'Nama Santri',
              sortable: true,
              render: (r) => <span className="font-bold">{r.nama}</span>,
            },
            {
              key: 'kelas',
              header: 'Kelas',
              render: (r) => r.kelas,
            },
            {
              key: 'tagihan',
              header: 'Tagihan',
              align: 'right',
              sortable: true,
              sortValue: (r) => r.tagihan,
              render: (r) => <MoneyText amount={r.tagihan} />,
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <StatusBadge status={r.status} />,
            },
          ]}
          rowActions={() => (
            <Button size="sm" variant="ghost">
              Detail
            </Button>
          )}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-2">
          <div className="space-y-2 rounded-card border border-line p-4">
            <p className="text-xs font-bold text-muted">Contoh Skeleton Loading</p>
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <EmptyState
            title="Contoh Empty State"
            description="Jika pencarian atau filter tidak memiliki hasil, komponen ini tampil rapi."
            icon={<CheckCircle2 className="h-6 w-6" />}
            action={
              <Button size="sm" variant="ghost" onClick={() => setSearchVal('')}>
                Reset Pencarian
              </Button>
            }
          />
        </div>
      </Card>

      {/* Modals */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Contoh Modal Desktop"
        subtitle="Tekan Esc atau klik luar untuk menutup"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpenModal(false)}>
              Tutup
            </Button>
            <Button size="sm" onClick={() => setOpenModal(false)}>
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          Modal mendukung <em>focus trap</em>, penutupan via tombol <code>Esc</code>,
          dan footer sticky.
        </p>
      </Modal>

      <BottomSheet
        open={openSheet}
        onClose={() => setOpenSheet(false)}
        title="Contoh BottomSheet Mobile"
        subtitle="Panel geser dari bawah pada layar ponsel"
        footer={
          <Button fullWidth onClick={() => setOpenSheet(false)}>
            Selesai
          </Button>
        }
      >
        <p className="text-sm text-ink">
          Nyaman dijangkau ibu jari pada perangkat seluler untuk Portal Wali maupun
          aksi cepat kasir.
        </p>
      </BottomSheet>

      <ConfirmModal
        open={openConfirm}
        onClose={() => setOpenConfirm(false)}
        onConfirm={() => {
          setOpenConfirm(false);
          showToast({ type: 'success', title: 'Konfirmasi diterima' });
        }}
        title="Konfirmasi Aksi"
        description="Apakah Anda yakin ingin melanjutkan proses ini?"
      />

      <ConfirmVoidModal
        open={openVoid}
        onClose={() => setOpenVoid(false)}
        docNumber="TRX-202612-0001"
        summaryText="Santri: AHMAD ZAKI MUBAROK • Nominal: Rp 350.000"
        onConfirm={(alasan) => {
          setOpenVoid(false);
          showToast({ type: 'warning', title: 'Void dicatat', description: alasan });
        }}
      />

      <ReasonModal
        open={openReason}
        onClose={() => setOpenReason(false)}
        title="Tolak Pengajuan"
        description="Masukkan alasan penolakan yang jelas untuk wali santri."
        onConfirm={(alasan) => {
          setOpenReason(false);
          showToast({ type: 'info', title: 'Alasan disimpan', description: alasan });
        }}
      />
    </div>
  );
};
