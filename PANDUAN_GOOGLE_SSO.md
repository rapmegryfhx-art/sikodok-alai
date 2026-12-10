# Panduan Konfigurasi Login SSO Google & Sinkronisasi Google Calendar per Akun

Fitur **Masuk dengan Akun Google** di SIKODOK ALAI menggunakan **Google Identity Services (OAuth 2.0)** + **Google Calendar API v3**, sehingga setiap agenda yang ditambahkan (baik Agenda Pribadi maupun Agenda Publik/Tim) otomatis tersinkron ke **Google Calendar masing-masing pengguna yang login**.

---

## 1. Buat Project & Aktifkan Google Calendar API
1. Buka [Google Cloud Console](https://console.cloud.google.com/).
2. Buat project baru (misal: `SIKODOK ALAI BPS Empat Lawang`) atau pilih project yang sudah ada.
3. Di menu kiri, buka **APIs & Services** > **Library**.
4. Cari **Google Calendar API**, lalu klik **Enable**.

## 2. Konfigurasi OAuth Consent Screen
1. Buka **APIs & Services** > **OAuth consent screen** (atau **Google Auth Platform** > **Branding / Audience**).
2. Pilih tipe user:
   - **External** (jika pegawai memakai Gmail pribadi / akun Google umum), atau
   - **Internal** (jika semua pegawai memakai Google Workspace organisasi yang sama).
3. Isi **App Name** (`SIKODOK ALAI`), **User support email**, dan **Developer contact email**.
4. Pada bagian **Scopes**, tambahkan:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/calendar.events`
5. Jika tipe **External** dan status masih **Testing**, tambahkan email akun Google pegawai di menu **Test users** (atau ubah ke **In Production** bila ingin digunakan semua akun terdaftar).

## 3. Buat OAuth 2.0 Client ID (Web Application)
1. Buka **APIs & Services** > **Credentials** > **+ Create Credentials** > **OAuth client ID**.
2. Pilih **Application type**: **Web application**.
3. Isi **Name**: `SIKODOK ALAI Web`.
4. Pada bagian **Authorized JavaScript origins**, tambahkan URL website Anda (tanpa tanda `/` di akhir), misalnya:
   - `https://nama-proyek-anda.vercel.app` (wajib HTTPS untuk domain publik)
   - `http://localhost` (jika uji coba di Laragon via `http://localhost/sikodok-alai-vercel`, **jangan** gunakan domain `.test` via HTTP karena Google OAuth menolak origin HTTP selain `localhost` dengan `Error 400: invalid_request`)
5. Klik **Create**, lalu salin **Client ID** yang muncul (format: `xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com`). *(Catatan: perubahan Authorized JavaScript origins di Google Cloud Console dapat membutuhkan waktu sekitar 5 menit untuk aktif).*

## 4. Pasang Client ID di `app.js`
1. Buka file `app.js` di folder proyek ini.
2. Cari baris:
   ```javascript
   const GOOGLE_OAUTH_CLIENT_ID = "ISI_GOOGLE_OAUTH_CLIENT_ID_ANDA.apps.googleusercontent.com";
   ```
3. Ganti teks placeholder dengan **Client ID** yang Anda salin dari Langkah 3, lalu simpan dan deploy ulang ke Vercel.

## 5. Update Backend Google Apps Script & Daftar Email di Sheet `Users`
1. Salin seluruh isi `Backend_GAS_API.js` terbaru ke editor Google Apps Script Anda, lalu simpan.
2. **Wajib 1 kali saja:** di toolbar editor Apps Script, pilih fungsi **`testAuthorizeGoogleSSO`** lalu klik **Run (Jalankan)** dan setujui dialog izin (*Authorize / Connect to an external service*) agar `UrlFetchApp` diizinkan memverifikasi akun Google.
3. Lakukan **Deploy** > **Kelola Deployment** > **Edit** > **Versi Baru** (agar action `loginWithGoogle` aktif).
4. Pastikan setiap pegawai yang boleh login menggunakan Google SSO sudah didaftarkan oleh Admin di sheet **`Users`** (kolom **`Email`** harus sama persis dengan alamat email Google yang digunakan untuk login, dan **`Status`** = `Aktif`).
   - Akun Google yang emailnya belum terdaftar di sheet `Users` akan otomatis ditolak demi keamanan satker.
