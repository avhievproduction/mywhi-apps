# Panduan Deployment MyWHI (Firebase + Vercel + Migrasi MySQL)

Dokumen ini menjelaskan langkah deploy aplikasi **MyWHI** dari mode lokal (`VITE_DATA_MODE=local`) ke mode produksi **Firebase** (`VITE_DATA_MODE=firebase`) di **Vercel**, termasuk konfigurasi keamanan dan ekspor ke **MySQL**.

---

## 1. Persiapan Proyek Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat proyek baru (mis. `mywhi-prod`).
2. Aktifkan layanan berikut:
   - **Cloud Firestore** (pilih region `asia-southeast2` Jakarta / `asia-southeast1` Singapore).
   - **Firebase Authentication** → aktifkan provider **Email/Password**.
   - **Firebase Storage** → aktifkan bucket default.
3. Salin konfigurasi Web App (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

### Terapkan Security Rules & Composite Indexes
Jalankan dari folder proyek `mywhi-app/`:
```bash
npm install -g firebase-tools
firebase login
firebase use <PROJECT_ID>
firebase deploy --only firestore:rules,firestore:indexes,storage
```
Berkas aturan sudah tersedia di root `mywhi-app/`:
- `firestore.rules` (isolasi gender `*_PUTRA`/`*_PUTRI`/`*_UMUM`, isolasi `santri_id` wali, `activity_logs` append-only, hapus permanen `VOID` khusus `SUPER_ADMIN`, persetujuan beasiswa khusus `PEMBAYARAN_UMUM`/`SUPER_ADMIN`).
- `storage.rules` (batas ukuran file `<= 2 MB`, hanya gambar `image/*`, bukti transfer hanya dapat dibaca petugas unit terkait & wali pemilik).
- `firestore.indexes.json` (indeks komposit `unit_gender + status` & `unit_gender + waktu`).

---

## 2. Autentikasi, Custom Claims & Bootstrap Super Admin

### A. Admin & Pengurus (Firebase Auth + Custom Claims)
- Username pengurus dipetakan ke email internal: `<username>@mywhi.internal`.
- Hak akses (`role` dan `unit_gender`) disimpan di **Custom Claims** Firebase Auth, bukan hanya dokumen Firestore, agar `firestore.rules` memvalidasi di sisi server.
- **Bootstrap Akun Super Admin Pertama** (jalankan sekali via Firebase Admin SDK / skrip Node lokal dengan Service Account):
```js
const admin = require('firebase-admin');
admin.initializeApp();

async function bootstrapSuperAdmin(email, password) {
  const user = await admin.auth().createUser({ email, password, displayName: 'SUPER ADMIN' });
  await admin.auth().setCustomUserClaims(user.uid, {
    role: 'SUPER_ADMIN',
    unit_gender: 'SEMUA',
  });
  console.log('Super Admin siap:', user.uid);
}
bootstrapSuperAdmin('superadmin@mywhi.internal', 'GantiSandiKuat123!');
```
- **Penting:** Jangan menyimpan `password_hash` di koleksi `users` pada Firestore. Fitur migrasi otomatis (`Sistem > Migrasi & Ekspor MySQL`) juga otomatis menghapus field `password_hash` sebelum menyalin dokumen ke Firestore.

### B. Portal Wali Santri (Rekomendasi Cloud Function Callable)
1. **Disarankan (Aman):** Buat Cloud Function callable `verifyWaliNis({ santriId, nis })` yang memverifikasi NIS di sisi server (Admin SDK), menerapkan lockout 5x gagal / 15 menit, lalu mengembalikan Custom Token dengan claim `{ role: "WALI", santri_id: santriId }`. Dengan cara ini field `nis` tidak pernah diekspos ke klien publik.
2. **Alternatif Tanpa Cloud Functions (Kurang Disarankan):** Membaca kecocokan NIS lewat query terbatas berisiko membocorkan data atau mempermudah brute-force. Karena NIS hanya 8 digit, **sangat disarankan** menambah faktor kedua (mis. tanggal lahir santri atau PIN wali 6 digit) pada konfigurasi produksi.

---

## 3. Migrasi Data Lokal ke Firebase

1. Isi variabel lingkungan `.env.local` (atau di Vercel):
   - `VITE_DATA_MODE=firebase`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
2. Login sebagai `SUPER_ADMIN` dan buka menu **Sistem > Migrasi & Ekspor MySQL** (`/admin/sistem/migrasi`).
3. Klik **Salin Data Lokal ke Firebase** — sistem otomatis membuat **Restore Point** JSON dulu, mengunggah data URL gambar ke Firebase Storage, menghapus `password_hash`, lalu menyalin seluruh koleksi ke Firestore.

---

## 4. Deployment ke Vercel

1. Hubungkan repositori GitHub ke **Vercel** dengan Root Directory: `mywhi-app`.
2. Pengaturan Build:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Tambahkan seluruh Environment Variables (`VITE_DATA_MODE=firebase` dan 6 variabel `VITE_FIREBASE_*`) untuk environment **Production** dan **Preview**.
4. `vercel.json` sudah dikonfigurasi dengan SPA rewrite (`/(.*) -> /index.html`), cache aset ber-hash, serta header keamanan dasar (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
5. Setelah domain Vercel aktif (mis. `mywhi.vercel.app`), tambahkan domain tersebut ke **Firebase Console > Authentication > Settings > Authorized Domains**.
6. **Uji Produksi:** Uji refresh langsung pada rute dalam (`/portal/login`, `/berita/:id`, `/admin/pembayaran/kasir`), uji dua kasir membuat transaksi bersamaan (verifikasi counter `runTransaction` tidak menghasilkan nomor `TRX` ganda), serta uji akun `*_PUTRA` mencoba membaca data `PUTRI` (harus ditolak oleh Security Rules).

---

## 5. Kesiapan Migrasi ke MySQL (DDL Tambahan)

Gunakan tombol **Ekspor SQL MySQL** di menu **Sistem > Migrasi & Ekspor MySQL** untuk mengunduh berkas `.sql` berisi `INSERT INTO` seluruh koleksi aktif. Berikut DDL tambahan pelengkap blueprint Bab 3:

```sql
CREATE TABLE IF NOT EXISTS tahun_ajaran (
  id VARCHAR(64) PRIMARY KEY,
  nama VARCHAR(32) NOT NULL,
  semester_aktif ENUM('GANJIL','GENAP') NOT NULL,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  is_aktif TINYINT(1) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS counters (
  id VARCHAR(64) PRIMARY KEY,
  nilai_terakhir INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tarif_khusus_biaya (
  id VARCHAR(64) PRIMARY KEY,
  biaya_id VARCHAR(64) NOT NULL,
  santri_id VARCHAR(64) NOT NULL,
  nominal_khusus BIGINT NOT NULL,
  keterangan TEXT NULL
);

CREATE TABLE IF NOT EXISTS ujian_syarat_master (
  id VARCHAR(64) PRIMARY KEY,
  nama_syarat VARCHAR(128) NOT NULL,
  urutan INT NOT NULL DEFAULT 1,
  aktif TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS notifikasi (
  id VARCHAR(64) PRIMARY KEY,
  penerima_tipe ENUM('WALI','ADMIN') NOT NULL,
  penerima_id VARCHAR(64) NOT NULL,
  judul VARCHAR(160) NOT NULL,
  isi TEXT NOT NULL,
  tautan VARCHAR(255) NOT NULL,
  dibaca TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL
);

CREATE TABLE IF NOT EXISTS sesi_jam (
  id VARCHAR(64) PRIMARY KEY,
  urutan INT NOT NULL,
  label VARCHAR(64) NOT NULL,
  jam_mulai VARCHAR(10) NOT NULL,
  jam_selesai VARCHAR(10) NOT NULL
);

CREATE TABLE IF NOT EXISTS doa_harian (
  id VARCHAR(64) PRIMARY KEY,
  urutan INT NOT NULL,
  judul VARCHAR(160) NOT NULL,
  arab TEXT NOT NULL,
  latin TEXT NOT NULL,
  arti TEXT NOT NULL
);
```
