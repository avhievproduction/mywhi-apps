import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { ErrorBoundary, ToastContainer } from '@/components/shared';
import { WaliPortalLayout } from '@/pages/portal/WaliPortalShell';
import { PublicPortalLayout } from '@/pages/public/PublicPortalLayout';

const lazyNamed = (
  loader: () => Promise<Record<string, unknown>>,
  name: string
) =>
  lazy(async () => {
    try {
      const mod = await loader();
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('mywhi_chunk_reload');
      }
      return { default: mod[name] as React.ComponentType };
    } catch (err) {
      if (
        typeof window !== 'undefined' &&
        typeof sessionStorage !== 'undefined' &&
        !sessionStorage.getItem('mywhi_chunk_reload')
      ) {
        sessionStorage.setItem('mywhi_chunk_reload', '1');
        window.location.reload();
      }
      throw err;
    }
  });

const PortalPublikPage = lazyNamed(
  () => import('@/pages/public/PortalPublikPage'),
  'PortalPublikPage'
);
const PublicQuranPage = lazyNamed(
  () => import('@/pages/public/PublicQuranPage'),
  'PublicQuranPage'
);
const PublicPrayerPage = lazyNamed(
  () => import('@/pages/public/PublicPrayerPage'),
  'PublicPrayerPage'
);
const PublicHijriPage = lazyNamed(
  () => import('@/pages/public/PublicHijriPage'),
  'PublicHijriPage'
);
const BeritaDetailPage = lazyNamed(
  () => import('@/pages/public/BeritaDetailPage'),
  'BeritaDetailPage'
);
const NotFound404Page = lazyNamed(
  () => import('@/pages/public/NotFound404Page'),
  'NotFound404Page'
);

const WaliLoginPage = lazyNamed(
  () => import('@/pages/portal/WaliLoginPage'),
  'WaliLoginPage'
);
const WaliInformasiPage = lazyNamed(
  () => import('@/pages/portal/WaliInformasiPage'),
  'WaliInformasiPage'
);
const WaliAkademikPage = lazyNamed(
  () => import('@/pages/portal/WaliAkademikPage'),
  'WaliAkademikPage'
);
const WaliPembayaranPage = lazyNamed(
  () => import('@/pages/portal/WaliPembayaranPage'),
  'WaliPembayaranPage'
);
const WaliPerizinanPage = lazyNamed(
  () => import('@/pages/portal/WaliPerizinanPage'),
  'WaliPerizinanPage'
);
const WaliAkunPage = lazyNamed(
  () => import('@/pages/portal/WaliAkunPage'),
  'WaliAkunPage'
);

const AdminLoginPage = lazyNamed(
  () => import('@/pages/admin/AdminLoginPage'),
  'AdminLoginPage'
);
const BerandaAdminPage = lazyNamed(
  () => import('@/pages/admin/BerandaAdminPage'),
  'BerandaAdminPage'
);
const Forbidden403Page = lazyNamed(
  () => import('@/pages/admin/Forbidden403Page'),
  'Forbidden403Page'
);
const UbahSandiPage = lazyNamed(
  () => import('@/pages/admin/UbahSandiPage'),
  'UbahSandiPage'
);

const ComponentGalleryPage = lazyNamed(
  () => import('@/pages/admin/dev/ComponentGalleryPage'),
  'ComponentGalleryPage'
);
const HardwareLabPage = lazyNamed(
  () => import('@/pages/admin/dev/HardwareLabPage'),
  'HardwareLabPage'
);

const LembagaSarprasPage = lazyNamed(
  () => import('@/pages/admin/master/LembagaSarprasPage'),
  'LembagaSarprasPage'
);
const DataPengurusPage = lazyNamed(
  () => import('@/pages/admin/master/DataPengurusPage'),
  'DataPengurusPage'
);
const DataGuruPage = lazyNamed(
  () => import('@/pages/admin/master/DataGuruPage'),
  'DataGuruPage'
);
const DataKelasPage = lazyNamed(
  () => import('@/pages/admin/master/DataKelasPage'),
  'DataKelasPage'
);
const DataSantriPage = lazyNamed(
  () => import('@/pages/admin/master/DataSantriPage'),
  'DataSantriPage'
);

const PembelajaranPage = lazyNamed(
  () => import('@/pages/admin/akademik/PembelajaranPage'),
  'PembelajaranPage'
);
const PersyaratanUjianPage = lazyNamed(
  () => import('@/pages/admin/akademik/PersyaratanUjianPage'),
  'PersyaratanUjianPage'
);
const NilaiRaporPage = lazyNamed(
  () => import('@/pages/admin/akademik/NilaiRaporPage'),
  'NilaiRaporPage'
);

const PerizinanPage = lazyNamed(
  () => import('@/pages/admin/keamanan/PerizinanPage'),
  'PerizinanPage'
);
const PelanggaranPage = lazyNamed(
  () => import('@/pages/admin/keamanan/PelanggaranPage'),
  'PelanggaranPage'
);
const AturanDendaPage = lazyNamed(
  () => import('@/pages/admin/keamanan/AturanDendaPage'),
  'AturanDendaPage'
);
const KasLaporanKeamananPage = lazyNamed(
  () => import('@/pages/admin/keamanan/KasLaporanKeamananPage'),
  'KasLaporanKeamananPage'
);

const LoketKasirPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/LoketKasirPage'),
  'LoketKasirPage'
);
const TagihanMassalPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/TagihanMassalPage'),
  'TagihanMassalPage'
);
const MasterBiayaPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/MasterBiayaPage'),
  'MasterBiayaPage'
);
const BeasiswaPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/BeasiswaPage'),
  'BeasiswaPage'
);
const AlokasiSetoranPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/AlokasiSetoranPage'),
  'AlokasiSetoranPage'
);
const LaporanKeuanganPage = lazyNamed(
  () => import('@/pages/admin/pembayaran/LaporanKeuanganPage'),
  'LaporanKeuanganPage'
);

const NasabahTabunganPage = lazyNamed(
  () => import('@/pages/admin/tabungan/NasabahTabunganPage'),
  'NasabahTabunganPage'
);
const MutasiTabunganPage = lazyNamed(
  () => import('@/pages/admin/tabungan/MutasiTabunganPage'),
  'MutasiTabunganPage'
);
const LaporanTabunganPage = lazyNamed(
  () => import('@/pages/admin/tabungan/LaporanTabunganPage'),
  'LaporanTabunganPage'
);

const BeritaPage = lazyNamed(
  () => import('@/pages/admin/informasi/BeritaPage'),
  'BeritaPage'
);
const PengumumanPage = lazyNamed(
  () => import('@/pages/admin/informasi/PengumumanPage'),
  'PengumumanPage'
);
const KalenderAgendaPage = lazyNamed(
  () => import('@/pages/admin/informasi/KalenderAgendaPage'),
  'KalenderAgendaPage'
);
const PengaduanPage = lazyNamed(
  () => import('@/pages/admin/informasi/PengaduanPage'),
  'PengaduanPage'
);

const LogAktivitasPage = lazyNamed(
  () => import('@/pages/admin/sistem/LogAktivitasPage'),
  'LogAktivitasPage'
);
const ManajemenUserPage = lazyNamed(
  () => import('@/pages/admin/sistem/ManajemenUserPage'),
  'ManajemenUserPage'
);
const BackupRestorePage = lazyNamed(
  () => import('@/pages/admin/sistem/BackupRestorePage'),
  'BackupRestorePage'
);
const MigrasiFirebasePage = lazyNamed(
  () => import('@/pages/admin/sistem/MigrasiFirebasePage'),
  'MigrasiFirebasePage'
);
const CekIntegritasPage = lazyNamed(
  () => import('@/pages/admin/sistem/CekIntegritasPage'),
  'CekIntegritasPage'
);
const PengaturanSistemPage = lazyNamed(
  () => import('@/pages/admin/sistem/PengaturanSistemPage'),
  'PengaturanSistemPage'
);
const TentangAplikasiPage = lazyNamed(
  () => import('@/pages/admin/sistem/TentangAplikasiPage'),
  'TentangAplikasiPage'
);

const RouteFallback: React.FC = () => (
  <div className="flex min-h-[240px] items-center justify-center p-6 text-sm font-semibold text-muted">
    Memuat halaman...
  </div>
);

export const App: React.FC = () => {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Portal Publik (Navbar Bawah HP + Navbar Tengah Desktop) */}
            <Route element={<PublicPortalLayout />}>
              <Route path="/" element={<PortalPublikPage />} />
              <Route path="/alquran" element={<PublicQuranPage />} />
              <Route path="/jadwal-sholat" element={<PublicPrayerPage />} />
              <Route path="/kalender-hijriyah" element={<PublicHijriPage />} />
            </Route>
            <Route path="/berita/:id" element={<BeritaDetailPage />} />

            {/* Login & Portal Wali Santri */}
            <Route path="/portal/login" element={<WaliLoginPage />} />
            <Route path="/portal" element={<WaliPortalLayout />}>
              <Route index element={<WaliInformasiPage />} />
              <Route path="akademik" element={<WaliAkademikPage />} />
              <Route path="pembayaran" element={<WaliPembayaranPage />} />
              <Route path="perizinan" element={<WaliPerizinanPage />} />
              <Route path="akun" element={<WaliAkunPage />} />
            </Route>

            {/* Login Admin */}
            <Route path="/admin/login" element={<AdminLoginPage />} />

            {/* Dashboard Admin Terlindungi Auth & RBAC */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<BerandaAdminPage />} />
              <Route path="403" element={<Forbidden403Page />} />
              <Route path="ubah-sandi" element={<UbahSandiPage />} />
              <Route path="dev/komponen" element={<ComponentGalleryPage />} />
              <Route path="dev/perangkat" element={<HardwareLabPage />} />

              {/* DATA MASTER */}
              <Route path="master/lembaga" element={<LembagaSarprasPage />} />
              <Route path="master/pengurus" element={<DataPengurusPage />} />
              <Route path="master/guru" element={<DataGuruPage />} />
              <Route path="master/kelas" element={<DataKelasPage />} />
              <Route path="master/santri" element={<DataSantriPage />} />

              {/* AKADEMIK */}
              <Route
                path="akademik/pembelajaran"
                element={<PembelajaranPage />}
              />
              <Route
                path="akademik/persyaratan-ujian"
                element={<PersyaratanUjianPage />}
              />
              <Route
                path="akademik/nilai-rapor"
                element={<NilaiRaporPage />}
              />

              {/* KEAMANAN */}
              <Route path="keamanan/perizinan" element={<PerizinanPage />} />
              <Route
                path="keamanan/pelanggaran"
                element={<PelanggaranPage />}
              />
              <Route
                path="keamanan/aturan-denda"
                element={<AturanDendaPage />}
              />
              <Route
                path="keamanan/kas-laporan"
                element={<KasLaporanKeamananPage />}
              />

              {/* PEMBAYARAN */}
              <Route path="pembayaran/kasir" element={<LoketKasirPage />} />
              <Route
                path="pembayaran/tagihan-massal"
                element={<TagihanMassalPage />}
              />
              <Route
                path="pembayaran/master-biaya"
                element={<MasterBiayaPage />}
              />
              <Route path="pembayaran/beasiswa" element={<BeasiswaPage />} />
              <Route
                path="pembayaran/setoran"
                element={<AlokasiSetoranPage />}
              />
              <Route
                path="pembayaran/laporan"
                element={<LaporanKeuanganPage />}
              />

              {/* TABUNGAN */}
              <Route
                path="tabungan/nasabah"
                element={<NasabahTabunganPage />}
              />
              <Route path="tabungan/mutasi" element={<MutasiTabunganPage />} />
              <Route
                path="tabungan/laporan"
                element={<LaporanTabunganPage />}
              />

              {/* INFORMASI */}
              <Route path="informasi/berita" element={<BeritaPage />} />
              <Route path="informasi/pengumuman" element={<PengumumanPage />} />
              <Route
                path="informasi/kalender"
                element={<KalenderAgendaPage />}
              />
              <Route path="informasi/pengaduan" element={<PengaduanPage />} />

              {/* SISTEM */}
              <Route
                path="sistem/log-aktivitas"
                element={<LogAktivitasPage />}
              />
              <Route
                path="sistem/manajemen-user"
                element={<ManajemenUserPage />}
              />
              <Route
                path="sistem/backup-restore"
                element={<BackupRestorePage />}
              />
              <Route
                path="sistem/migrasi"
                element={<MigrasiFirebasePage />}
              />
              <Route
                path="sistem/cek-integritas"
                element={<CekIntegritasPage />}
              />
              <Route
                path="sistem/pengaturan"
                element={<PengaturanSistemPage />}
              />
              <Route
                path="sistem/tentang-aplikasi"
                element={<TentangAplikasiPage />}
              />
            </Route>

            <Route path="*" element={<NotFound404Page />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <ToastContainer />
    </BrowserRouter>
  );
};

export default App;
