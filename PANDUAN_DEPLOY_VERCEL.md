# 🐸 PANDUAN LENGKAP DEPLOY SIKODOK ALAI KE VERCEL (100% GRATIS)
**BPS Kabupaten Empat Lawang**

Aplikasi **SIKODOK ALAI** kini telah ditingkatkan menjadi **Website Modern Berbasis Vercel** dengan backend tetap terhubung secara aman dan realtime ke **Google Sheets & Google Calendar**.

---

## 📁 Struktur File di Folder Ini

1. **`index.html`** : Antarmuka website modern dengan desain elegan, cepat, dan responsif (HP, tablet, laptop).
2. **`style.css`** : Desain visual BPS modern (Emerald Green, glassmorphism, badge status dinamis, transisi halus).
3. **`app.js`** : Otak frontend yang menangani kalender, daftar agenda, portal aplikasi, pencarian realtime, dan sinkronisasi API.
4. **`Backend_GAS_API.js`** : Script Google Apps Script yang sudah diubah menjadi REST API (mendukung `doGet` dan `doPost`).
5. **`vercel.json`** : Konfigurasi siap deploy ke Vercel.

---

## 🚀 LANGKAH 1: Update Script di Google Apps Script (Backend)

1. Buka file Google Spreadsheet Anda yang selama ini digunakan sebagai database SIKODOK ALAI.
2. Di menu atas, klik **Ekstensi** > **Apps Script**.
3. Hapus seluruh isi file kode lama Anda (atau buat file baru).
4. Buka file **`Backend_GAS_API.js`** yang ada di folder ini, lalu salin (**Copy**) seluruh kodenya dan tempel (**Paste**) ke editor Apps Script.
5. Klik ikon **Simpan** (💾).
6. Di pojok kanan atas, klik tombol **Terapkan (Deploy)** > **Deployment Baru (New Deployment)**:
   * **Pilih Jenis:** Klik ikon roda gigi ⚙️ di sebelah kiri, pilih **Aplikasi Web (Web App)**.
   * **Deskripsi:** `SIKODOK ALAI Vercel REST API`.
   * **Jalankan sebagai (Execute as):** `Saya (email akun Anda)`
   * **Siapa yang memiliki akses (Who has access):** **`Siapa saja (Anyone)`** *(Wajib pilih ini agar website Vercel Anda dapat mengambil & menyimpan data)*.
7. Klik **Terapkan (Deploy)**.
8. Berikan izin (*Authorize Access*) jika diminta oleh Google.
9. **Salin URL Aplikasi Web** yang diberikan (formatnya berakhiran `/exec`, contoh: `https://script.google.com/macros/s/AKfycb.../exec`). Simpan URL ini!

---

## 🌐 LANGKAH 2: Deploy Website ke Vercel (100% Gratis)

Ada 2 cara termudah untuk mendeploy website ini ke Vercel:

### 🌟 Cara A: Melalui GitHub (Paling Direkomendasikan & Otomatis)
1. Buka [github.com](https://github.com) dan buat repositori baru (beri nama: `sikodok-alai`).
2. Upload seluruh file di folder ini (`index.html`, `style.css`, `app.js`, `vercel.json`) ke repositori GitHub tersebut.
3. Buka [vercel.com](https://vercel.com) dan masuk (*Sign In*) menggunakan akun GitHub Anda.
4. Klik **"Add New..."** > **"Project"**.
5. Pilih repositori `sikodok-alai` yang baru Anda buat, lalu klik **"Import"**.
6. Pada kolom **Project Name**, pastikan tertulis: **`sikodok-alai`**.
   *(Vercel akan otomatis menetapkan alamat web Anda menjadi: `https://sikodok-alai.vercel.app`)*.
7. Pada bagian *Build & Development Settings*, biarkan default (tanpa perlu diubah).
8. Klik tombol biru **"Deploy"**.
9. Dalam waktu 10-20 detik, website Anda sudah **LIVE** di internet dengan domain gratis `https://sikodok-alai.vercel.app` dan sertifikat keamanan SSL/HTTPS aktif!

---

## 🎯 CARA MENGGANTI / MENGUBAH ALAMAT VERCEL (JIKA SUDAH TERLANJUR DEPLOY)

Jika saat deploy awal nama alamatnya acak (misal: `sikodok-alai-xyz.vercel.app`) dan Anda ingin mengubahnya menjadi **`sikodok-alai.vercel.app`**:
1. Masuk ke dashboard [vercel.com](https://vercel.com).
2. Klik proyek website Anda.
3. Klik tab **Settings** di menu atas.
4. Di panel kiri, klik menu **Domains**.
5. Pada kotak input domain, ketik: **`sikodok-alai.vercel.app`**, lalu klik tombol **Add**.
6. Jika nama tersebut tersedia, domain Anda langsung berubah seketika!
7. *(Tips)*: Jika nama `sikodok-alai` sudah dipakai orang lain di seluruh dunia, Anda bisa menggunakan variasi resmi seperti:
   * `sikodok-alai-bps.vercel.app`
   * `sikodok-alai-1611.vercel.app` *(1611 adalah kode wilayah BPS Empat Lawang)*
   * `sikodok-empatlawang.vercel.app`

### 📦 Cara B: Upload Langsung via Vercel Dashboard (Drag & Drop)
1. Jika belum memiliki akun GitHub, Anda bisa menginstall Vercel CLI atau menggunakan fitur drag and drop folder proyek ke dashboard Vercel.

---

## 🔗 LANGKAH 3: Hubungkan Website di Vercel dengan Google Cloud

1. Buka website Anda yang sudah aktif di Vercel (contoh: `https://sikodok-alai.vercel.app`).
2. Di pojok kanan atas header, klik tombol status:
   * **"Mode Demo Lokal"** atau ikon roda gigi ⚙️.
3. Tempelkan (**Paste**) URL Google Apps Script Web App yang Anda dapatkan di **Langkah 1** ke dalam kotak yang tersedia.
4. Klik **"Tes Koneksi"** untuk memastikan sistem terhubung dengan Google Cloud.
5. Klik **"Simpan & Muat Ulang"**.
6. **Selesai!** Website SIKODOK ALAI Anda kini 100% aktif, terhubung ke Google Sheets, dan siap digunakan oleh seluruh pegawai BPS Kabupaten Empat Lawang.

---

## ✨ Fitur Baru yang Membuat Website Lebih Menarik & "Easy User"

1. **Dashboard Statistik Cepat:**
   * Menampilkan jumlah total agenda, agenda Pending (Merah), In Progress (Kuning), dan Selesai (Hijau) secara instan.
   * Klik salah satu kartu statistik untuk langsung memfilter daftar pekerjaan!
2. **Dua Pilihan Tampilan Agenda:**
   * **Tampilan Kalender Interaktif:** Kalender bulanan dengan badge warna pekerjaan dan penanda hari ini.
   * **Tampilan Daftar / Tabel:** Sangat ramah pengguna jika ingin mencari pekerjaan tertentu lewat kolom **Pencarian Cepat** atau filter kategori.
3. **Pencarian Cepat Realtime:**
   * Mencari agenda berdasarkan judul pekerjaan, nama PIC, atau kategori dalam hitungan milidetik.
   * Mencari link aplikasi di direktori tanpa harus mencari satu per satu.
4. **Direktori Aplikasi Modern & Tambah Link Langsung:**
   * Di tab Direktori Link, kini tersedia tombol hijau **`+ Tambah Link`** langsung di samping kolom pencarian dan kartu khusus bertanda titik-titik (**`+ Tambah Link Baru`**) di akhir kartu.
   * Saat diklik, sistem **secara otomatis mengisi kategori dan sub-kategori yang sedang Anda buka**, sehingga Anda tidak perlu memilih ulang secara manual.
   * Desain kartu elegan dengan tombol **"Salin"** 1-klik untuk Username & Password.
   * Tombol langsung **"Buka Aplikasi"** yang otomatis membuka tab baru dengan aman.
5. **Keamanan Penghapusan Terintegrasi (PIN 1611):**
   * Tetap mempertahankan kode konfirmasi keamanan `1611` untuk menghapus agenda, sub-tab, kategori utama, maupun link terdaftar.
6. **Integrasi SANDI-AI:**
   * Tombol aksen ungu bercahaya (*glow effect*) di header untuk akses instan ke asisten AI naskah dinas.
7. **Responsif Sepenuhnya:**
   * Tampilan menyesuaikan secara sempurna saat dibuka lewat layar smartphone/HP Android/iPhone maupun laptop kantor.
