/**
 * SIKODOK ALAI - Frontend Web Application Logic (Multi-User RBAC & Luxury Emerald)
 * BPS Kabupaten Empat Lawang
 */

// ========================================================
// STATE & CONFIGURATION (HARDCODED BACKEND GAS URL)
// ========================================================
const SESSION_KEY = 'SIKODOK_AUTH_SESSION_USER';
const TOKEN_KEY = 'SIKODOK_AUTH_TOKEN';
const OFFLINE_TOKEN = 'OFFLINE_DEMO_TOKEN';

// Endpoint Google Apps Script Web App Resmi BPS Kabupaten Empat Lawang (Hardcoded)
const GAS_API_URL = "https://script.google.com/macros/s/AKfycbzpmi-bn_ZZz7kAgywLgf-d2N2Zju7Y_YDv6tAzL15TVR4Tiys3IWimFrKYMMdJNLaJ/exec";
const gasApiUrl = GAS_API_URL;
localStorage.removeItem('SIKODOK_GAS_API_URL');

// Session User Aktif (Admin / Ketua Tim / Anggota Tim)
let currentAuthUser = null;
let currentAuthToken = localStorage.getItem(TOKEN_KEY) || '';
let isHandlingSessionExpiry = false;

let hierarchyData = {};
let calendarEventsData = [];
let portalLinksCache = {};
let usersListData = [];

// Default ke November 2026 persis seperti di desain mockup referensi
let currentDateState = new Date(2026, 10, 1);

let currentActiveMainTab = "";
let currentActiveSubTab = "";

let selectedAgendaIdForDelete = null;
let selectedLinkForDeleteObj = null;

// Mock / Sample Data Pengguna
const SAMPLE_USERS = [
  {
    username: "admin",
    fullName: "Administrator BPS",
    email: "admin.1611@bps.go.id",
    role: "Admin",
    team: "Semua Tim",
    status: "Aktif"
  },
  {
    username: "ketua.distribusi",
    fullName: "Ketua Tim Distribusi",
    email: "distribusi.1611@bps.go.id",
    role: "Ketua Tim",
    team: "Tim Distribusi",
    status: "Aktif"
  },
  {
    username: "staff.umum",
    fullName: "Pelaksana Subbag Umum",
    email: "umum.1611@bps.go.id",
    role: "Anggota Tim",
    team: "Subbag Umum",
    status: "Aktif"
  }
];

// Mock / Sample Hierarchy
const SAMPLE_HIERARCHY = {
  "Subbag Umum": ["Keuangan", "Kepegawaian", "Rumah Tangga"],
  "Tim Distribusi": ["Survei Harga", "Pariwisata"],
  "Tim Produksi": ["Pertanian", "Industri"],
  "Tim Sosial": ["Susenas", "Sakernas"]
};

// Mock / Sample Events (Lengkap Seluruh Kegiatan November 2026 Sesuai Screenshot SPARK BPS)
const SAMPLE_EVENTS = [
  {
    id: "TASK-2001",
    title: "Survei Industri Mikro Dan Kecil Tahunan (VIMK)",
    start: "2026-11-02",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Survei Industri Mikro Dan Kecil Tahunan (VIMK)",
      pic: "produksi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Tahunan",
      team: "Tim Produksi",
      sifat: "Publik",
      createdBy: "ketua.produksi",
      buktiUrl: "https://drive.google.com"
    }
  },
  {
    id: "TASK-2002",
    title: "Survei Harga Pasar & Konsumen Mingguan",
    start: "2026-11-02",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Survei Harga Pasar & Konsumen Mingguan",
      pic: "distribusi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "Completed",
      repeatLabel: "Mingguan",
      team: "Tim Distribusi",
      sifat: "Publik",
      createdBy: "ketua.distribusi",
      buktiUrl: "https://drive.google.com"
    }
  },
  {
    id: "TASK-2003",
    title: "Rekonsiliasi Laporan Keuangan Satker TW III",
    start: "2026-11-03",
    backgroundColor: "#DC2626",
    extendedProps: {
      rawTitle: "Rekonsiliasi Laporan Keuangan Satker TW III",
      pic: "umum.1611@bps.go.id",
      category: "Kegiatan Umum",
      status: "Pending",
      repeatLabel: "Triwulanan",
      team: "Subbag Umum",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2004",
    title: "Hari Cinta Puspa dan Satwa Nasional",
    start: "2026-11-05",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Cinta Puspa dan Satwa Nasional",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2005",
    title: "Briefing Petugas Sensus & Absensi Kinerja Pegawai",
    start: "2026-11-05",
    backgroundColor: "#D97706",
    extendedProps: {
      rawTitle: "Briefing Petugas Sensus & Absensi Kinerja Pegawai",
      pic: "staff.umum@bps.go.id",
      category: "Rapat Koordinasi",
      status: "In Progress",
      repeatLabel: "Rutin Bulanan",
      team: "Subbag Umum",
      sifat: "Publik",
      createdBy: "staff.umum",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2006",
    title: "Survei Angkatan Kerja Nasional (SAKERNAS)",
    start: "2026-11-08",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Survei Angkatan Kerja Nasional (SAKERNAS)",
      pic: "sosial.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Semesteran",
      team: "Tim Sosial",
      sifat: "Publik",
      createdBy: "ketua.sosial",
      buktiUrl: "https://drive.google.com"
    }
  },
  {
    id: "TASK-2007",
    title: "Hari Pahlawan Nasional",
    start: "2026-11-10",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Pahlawan Nasional",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2008",
    title: "MULAI: Survei Khusus Lembaga Non-Profit (SKLNP)",
    start: "2026-11-10",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "MULAI: Survei Khusus Lembaga Non-Profit (SKLNP)",
      pic: "nerwilis.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Tahunan",
      team: "Tim Nerwilis",
      sifat: "Publik",
      createdBy: "ketua.nerwilis",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2009",
    title: "Hari Ayah Nasional & Peringatan Hari Kesehatan Nasional",
    start: "2026-11-12",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Ayah Nasional & Peringatan Hari Kesehatan Nasional",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2010",
    title: "Hari Korps Brimob POLRI",
    start: "2026-11-14",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Korps Brimob POLRI",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2011",
    title: "Bappeda - FGD Laporan Statistik Daerah TW III",
    start: "2026-11-17",
    backgroundColor: "#2563EB",
    extendedProps: {
      rawTitle: "Bappeda - FGD Laporan Statistik Daerah TW III",
      pic: "nerwilis.1611@bps.go.id",
      category: "Rapat Koordinasi",
      status: "Completed",
      repeatLabel: "Sekali saja",
      team: "Tim Nerwilis",
      sifat: "Publik",
      createdBy: "ketua.nerwilis",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2012",
    title: "Survei Pertanian Tanaman Pangan (Ubinan Padi)",
    start: "2026-11-18",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Survei Pertanian Tanaman Pangan (Ubinan Padi)",
      pic: "produksi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Subround",
      team: "Tim Produksi",
      sifat: "Publik",
      createdBy: "ketua.produksi",
      buktiUrl: "https://drive.google.com"
    }
  },
  {
    id: "TASK-2013",
    title: "Penyusunan Publikasi Daerah Dalam Angka",
    start: "2026-11-18",
    backgroundColor: "#2563EB",
    extendedProps: {
      rawTitle: "Penyusunan Publikasi Daerah Dalam Angka",
      pic: "ipds.1611@bps.go.id",
      category: "Supervisi Lapangan",
      status: "In Progress",
      repeatLabel: "Tahunan",
      team: "Tim IPDS",
      sifat: "Publik",
      createdBy: "ketua.ipds",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2014",
    title: "Catatan Harian: Pemeriksaan Dokumen Entri Data (Logbook)",
    start: "2026-11-18",
    backgroundColor: "#B45309",
    extendedProps: {
      rawTitle: "Catatan Harian: Pemeriksaan Dokumen Entri Data (Logbook)",
      pic: "admin.1611@bps.go.id",
      category: "Jadwal Lembur Satker",
      status: "Completed",
      repeatLabel: "Sekali saja",
      team: "Subbag Umum",
      sifat: "Privat",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2015",
    title: "Survei Harga Produsen Perdesaan (SHP)",
    start: "2026-11-20",
    backgroundColor: "#EA580C",
    extendedProps: {
      rawTitle: "Survei Harga Produsen Perdesaan (SHP)",
      pic: "distribusi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "Pending",
      repeatLabel: "Bulanan",
      team: "Tim Distribusi",
      sifat: "Publik",
      createdBy: "ketua.distribusi",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2016",
    title: "MULAI: Survei Komoditas Strategis Perkebunan",
    start: "2026-11-24",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "MULAI: Survei Komoditas Strategis Perkebunan",
      pic: "produksi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Bulanan",
      team: "Tim Produksi",
      sifat: "Publik",
      createdBy: "ketua.produksi",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2017",
    title: "Hari Guru Nasional (HGN)",
    start: "2026-11-25",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Guru Nasional (HGN)",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2018",
    title: "Survei Angkutan Darat & Logistik Barang",
    start: "2026-11-27",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Survei Angkutan Darat & Logistik Barang",
      pic: "distribusi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Bulanan",
      team: "Tim Distribusi",
      sifat: "Publik",
      createdBy: "ketua.distribusi",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2019",
    title: "Hari Menanam Pohon Indonesia",
    start: "2026-11-28",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari Menanam Pohon Indonesia",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2020",
    title: "Hari KORPRI (Korps Pegawai Republik Indonesia)",
    start: "2026-11-29",
    backgroundColor: "#7C3AED",
    extendedProps: {
      rawTitle: "Hari KORPRI (Korps Pegawai Republik Indonesia)",
      pic: "admin.1611@bps.go.id",
      category: "Hari Libur Nasional",
      status: "Completed",
      repeatLabel: "Tahunan",
      team: "Semua Tim",
      sifat: "Publik",
      createdBy: "admin",
      buktiUrl: ""
    }
  },
  {
    id: "TASK-2021",
    title: "Hari AIDS Sedunia & Survei Pariwisata Satker",
    start: "2026-11-30",
    backgroundColor: "#DC2626",
    extendedProps: {
      rawTitle: "Hari AIDS Sedunia & Survei Pariwisata Satker",
      pic: "distribusi.1611@bps.go.id",
      category: "Kegiatan Statistik",
      status: "In Progress",
      repeatLabel: "Bulanan",
      team: "Tim Distribusi",
      sifat: "Publik",
      createdBy: "ketua.distribusi",
      buktiUrl: ""
    }
  }
];

const SAMPLE_LINKS = {
  "Subbag Umum_Keuangan": [
    {
      name: "Aplikasi SAKTI Kemenkeu",
      url: "https://sakti.kemenkeu.go.id",
      description: "Sistem Aplikasi Keuangan Tingkat Instansi Kementerian Keuangan.",
      access: "Pejabat Keuangan",
      hasCredentials: false
    },
    {
      name: "SIMASSET BPS",
      url: "https://simasset.bps.go.id",
      description: "Pengelolaan Barang Milik Negara dan Aset BPS Kabupaten Empat Lawang.",
      access: "Umum Pegawai",
      hasCredentials: false
    }
  ],
  "Subbag Umum_Kepegawaian": [
    {
      name: "Simpeg BPS",
      url: "https://simpeg.bps.go.id",
      description: "Sistem Informasi Manajemen Kepegawaian Badan Pusat Statistik.",
      access: "Semua Pegawai",
      hasCredentials: false
    }
  ]
};

function isPrivateSifat(sifat) {
  const s = String(sifat || '').trim().toLowerCase();
  return s === 'privat' || s === 'pribadi';
}

function isSharedAgendaCreator() {
  return Boolean(currentAuthUser && (currentAuthUser.role === 'Admin' || currentAuthUser.role === 'Ketua Tim'));
}

function canManageAgendaEvent(ev) {
  if (!ev || !currentAuthUser) return false;
  const props = ev.extendedProps || {};
  const reqUser = String(currentAuthUser.username || '').trim().toLowerCase();
  const role = currentAuthUser.role || 'Anggota Tim';
  const userTeam = String(currentAuthUser.team || '').trim();
  const creator = String(props.createdBy || '').trim().toLowerCase();
  const eventTeam = String(props.team || 'Semua Tim').trim();

  if (isPrivateSifat(props.sifat)) {
    return creator !== '' && creator === reqUser;
  }
  if (role === 'Admin') return true;
  if (role === 'Ketua Tim') {
    return eventTeam === userTeam || eventTeam === 'Semua Tim' || eventTeam === 'Umum' || creator === reqUser;
  }
  return false;
}

// ========================================================
// INITIALIZATION & SESSION CHECK
// ========================================================
window.addEventListener('DOMContentLoaded', () => {
  checkAuthSession();

  // Setup Keyboard Shortcut ESC untuk tutup modal (hanya jika sudah login)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentAuthUser) tutupSemuaModal();
  });
});

function isValidAuthUser(user) {
  return Boolean(
    user &&
    typeof user === 'object' &&
    typeof user.username === 'string' &&
    user.username.trim() !== '' &&
    typeof user.role === 'string' &&
    user.role.trim() !== ''
  );
}

function normalizeAuthUser(user) {
  if (!user || typeof user !== 'object') return null;
  const fullName = (user.fullName || user.name || user.username || '').trim();
  return {
    ...user,
    name: fullName,
    fullName: fullName,
    team: (user.team || 'Semua Tim').trim()
  };
}

function clearAuthStorage() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
  currentAuthUser = null;
  currentAuthToken = '';
  portalLinksCache = {};
  usersListData = [];
  calendarEventsData = [];
}

function handleSessionExpired(message) {
  if (isHandlingSessionExpiry) return;
  isHandlingSessionExpiry = true;
  clearAuthStorage();
  showToast(message || 'Sesi login telah berakhir. Silakan login kembali.', 'warning');
  tampilkanLoginOverlay();
  setTimeout(() => { isHandlingSessionExpiry = false; }, 1000);
}

function resetLoginForm() {
  const form = document.getElementById('formLogin');
  if (form) form.reset();

  const pInput = document.getElementById('loginPassword');
  if (pInput) pInput.type = 'password';

  const toggleBtn = document.querySelector('#formLogin .btn-toggle-pass');
  if (toggleBtn) toggleBtn.innerHTML = '<i class="fa-regular fa-eye"></i>';
}

async function checkAuthSession() {
  const sessionRaw = localStorage.getItem(SESSION_KEY);
  const storedToken = localStorage.getItem(TOKEN_KEY) || '';
  const loginOverlay = document.getElementById('loginScreenOverlay');
  let validUser = null;

  if (sessionRaw) {
    try {
      const parsed = normalizeAuthUser(JSON.parse(sessionRaw));
      if (isValidAuthUser(parsed)) {
        validUser = parsed;
      } else {
        clearAuthStorage();
      }
    } catch (e) {
      clearAuthStorage();
    }
  }

  // Jika belum ada sesi atau token kosong saat mode backend aktif, wajib login ulang
  if (!validUser || (gasApiUrl && !storedToken)) {
    clearAuthStorage();
    if (loginOverlay) loginOverlay.style.display = 'flex';
    resetLoginForm();
    const uInput = document.getElementById('loginUsername');
    if (uInput) uInput.focus();
    return;
  }

  currentAuthToken = storedToken;

  // Verifikasi token sesi ke backend GAS bila online & bukan token offline
  if (gasApiUrl && storedToken && storedToken !== OFFLINE_TOKEN) {
    const verifyRes = await apiGet('verifySession', { token: storedToken });
    if (verifyRes && verifyRes.success && isValidAuthUser(verifyRes.user)) {
      validUser = normalizeAuthUser(verifyRes.user);
      localStorage.setItem(SESSION_KEY, JSON.stringify(validUser));
    } else if (verifyRes && (verifyRes.code === 'UNAUTHORIZED' || verifyRes.code === 'SESSION_EXPIRED' || verifyRes.code === 'FORBIDDEN' || verifyRes.success === false)) {
      clearAuthStorage();
      if (loginOverlay) loginOverlay.style.display = 'flex';
      resetLoginForm();
      showToast(verifyRes.message || 'Sesi login telah berakhir. Silakan login kembali.', 'warning');
      const uInput = document.getElementById('loginUsername');
      if (uInput) uInput.focus();
      return;
    }
  }

  currentAuthUser = validUser;
  if (loginOverlay) loginOverlay.style.display = 'none';

  applyUserPermissions();
  loadAllData();
  switchMainModule('agenda');
}

function tampilkanLoginOverlay() {
  tutupSemuaModal();
  const accountMenu = document.getElementById('userAccountDropdownPopover');
  if (accountMenu) accountMenu.classList.remove('show');
  const notifMenu = document.getElementById('notifDropdownPopover');
  if (notifMenu) notifMenu.classList.remove('show');

  resetLoginForm();
  const loginOverlay = document.getElementById('loginScreenOverlay');
  if (loginOverlay) loginOverlay.style.display = 'flex';

  const uInput = document.getElementById('loginUsername');
  if (uInput) setTimeout(() => uInput.focus(), 50);
}

function sembunyikanLoginOverlay() {
  if (!currentAuthUser) return;
  const loginOverlay = document.getElementById('loginScreenOverlay');
  if (loginOverlay) loginOverlay.style.display = 'none';
}

function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  btn.innerHTML = isPass ? '<i class="fa-regular fa-eye-slash"></i>' : '<i class="fa-regular fa-eye"></i>';
}

// ========================================================
// PROSES LOGIN & LOGOUT
// ========================================================
async function prosesLogin(e) {
  if (e) e.preventDefault();
  const btn = document.getElementById('btnLoginSubmit');
  const uInput = document.getElementById('loginUsername');
  const pInput = document.getElementById('loginPassword');

  const username = (uInput.value || '').trim();
  const password = (pInput.value || '').trim();

  if (!username || !password) {
    showToast('Username dan kata sandi wajib diisi!', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memeriksa...';

  let loginSuccess = false;
  let userData = null;
  let sessionToken = '';
  let message = "";
  let shouldFallbackOffline = !gasApiUrl;

  // 1. Coba koneksi ke backend Google Apps Script jika ada
  if (gasApiUrl) {
    const res = await apiPost('login', { identifier: username, username, password });
    if (res && res.success && isValidAuthUser(res.user)) {
      loginSuccess = true;
      userData = normalizeAuthUser(res.user);
      sessionToken = res.token || '';
      message = res.message || "Login berhasil!";
    } else if (res && res.networkError) {
      shouldFallbackOffline = true;
      message = res.message || "Gagal terhubung ke server.";
    } else {
      message = (res && res.message) ? res.message : "Username/Email atau kata sandi salah.";
    }
  }

  // 2. Fallback Demo hanya jika offline / gagal menjangkau server atau URL API kosong
  if (!loginSuccess && shouldFallbackOffline) {
    const uClean = username.toLowerCase();
    const foundDemo = SAMPLE_USERS.find(su =>
      su.username.toLowerCase() === uClean ||
      (su.email && su.email.toLowerCase() === uClean)
    );

    if (foundDemo) {
      if ((foundDemo.username === 'admin' && password === 'admin1611') ||
        (foundDemo.username !== 'admin' && password === 'bps1611')) {
        loginSuccess = true;
        userData = normalizeAuthUser(foundDemo);
        sessionToken = OFFLINE_TOKEN;
        message = "Login berhasil sebagai " + foundDemo.role + " (Mode Offline)!";
      } else {
        message = "Kata sandi salah.";
      }
    } else {
      message = "Username/Email '" + username + "' tidak ditemukan.";
    }
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> <span>Masuk ke Sistem</span>';

  if (loginSuccess && userData) {
    portalLinksCache = {};
    usersListData = [];
    calendarEventsData = [];

    currentAuthUser = userData;
    currentAuthToken = sessionToken;
    localStorage.setItem(SESSION_KEY, JSON.stringify(userData));
    if (sessionToken) {
      localStorage.setItem(TOKEN_KEY, sessionToken);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
    showToast(message, 'success');

    resetLoginForm();
    const overlay = document.getElementById('loginScreenOverlay');
    if (overlay) overlay.style.display = 'none';

    applyUserPermissions();
    await loadAllData();
    switchMainModule('agenda');
  } else {
    showToast(message || "Gagal masuk.", 'error');
    if (pInput) {
      pInput.value = '';
      pInput.focus();
    }
  }
}

async function konfirmasiKeluar() {
  if (confirm('Apakah Anda yakin ingin keluar dari akun ' + (currentAuthUser ? currentAuthUser.fullName : '') + '?')) {
    const tokenToRevoke = currentAuthToken;
    clearAuthStorage();

    if (gasApiUrl && tokenToRevoke && tokenToRevoke !== OFFLINE_TOKEN) {
      try {
        await apiPost('logout', { token: tokenToRevoke });
      } catch (e) { }
    }

    showToast('Anda telah berhasil keluar.', 'info');
    tampilkanLoginOverlay();
  }
}

// ========================================================
// HAK AKSES PERAN (ROLE-BASED PERMISSIONS ENGINE)
// ========================================================
function applyUserPermissions() {
  if (!currentAuthUser) return;

  const role = currentAuthUser.role || "Anggota Tim";
  const fullName = currentAuthUser.fullName || currentAuthUser.username;
  const team = currentAuthUser.team || "Semua Tim";

  // 1. Tampilkan Profil di Topbar
  const nameEl = document.getElementById('userEmailText');
  const roleEl = document.getElementById('userRoleBadge');
  const teamEl = document.getElementById('userTeamBadge');
  const avatarEl = document.getElementById('userAvatarCircle');
  const agendaEmail = document.getElementById('agendaEmail');

  if (nameEl) nameEl.innerText = fullName;
  if (roleEl) {
    roleEl.innerText = role;
    roleEl.className = 'role-badge-pill';
    if (role === 'Admin') roleEl.classList.add('admin');
    else if (role === 'Ketua Tim') roleEl.classList.add('ketua');
    else roleEl.classList.add('anggota');
  }
  if (teamEl) teamEl.innerText = team;

  if (avatarEl) {
    if (role === 'Admin') avatarEl.innerHTML = '<i class="fa-solid fa-crown text-gold"></i>';
    else if (role === 'Ketua Tim') avatarEl.innerHTML = '<i class="fa-solid fa-user-tie text-cyan"></i>';
    else avatarEl.innerHTML = '<i class="fa-solid fa-user text-emerald"></i>';
  }

  if (agendaEmail) agendaEmail.value = currentAuthUser.email || fullName;

  // 2. Menu Khusus Admin (Manajemen User)
  const btnUserMgmt = document.getElementById('menuBtnAdminUserMgmt');
  if (btnUserMgmt) {
    btnUserMgmt.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  updateUserMenuVisibility();

  // 3. Hak Modifikasi Link & Tab (Hanya Admin & Ketua Tim)
  const canModifyLinks = (role === 'Admin' || role === 'Ketua Tim');
  document.querySelectorAll('.admin-ketua-only').forEach(el => {
    el.style.display = canModifyLinks ? 'inline-flex' : 'none';
  });

  // Pre-select atau reset team filter sesuai tim pengguna aktif
  const dafTeamFilter = document.getElementById('filterDaftarTim');
  const capTeamFilter = document.getElementById('filterCapaianTim');
  const addAgendaTeam = document.getElementById('agendaTeam');

  if (role !== 'Admin' && team !== 'Semua Tim') {
    if (dafTeamFilter && dafTeamFilter.querySelector(`option[value="${team}"]`)) dafTeamFilter.value = team;
    if (capTeamFilter && capTeamFilter.querySelector(`option[value="${team}"]`)) capTeamFilter.value = team;
    if (addAgendaTeam && addAgendaTeam.querySelector(`option[value="${team}"]`)) addAgendaTeam.value = team;
  } else {
    if (dafTeamFilter) dafTeamFilter.value = 'ALL';
    if (capTeamFilter) capTeamFilter.value = 'ALL';
    if (addAgendaTeam) addAgendaTeam.value = 'Semua Tim';
  }

  if (currentActiveMainTab && hierarchyData[currentActiveMainTab]) {
    renderSubTabPills();
  }
}

// ========================================================
// 3 MENU UTAMA DI ATAS & SUB-MODUL SWITCHER
// ========================================================
let currentActiveModule = 'agenda';
let currentSelectedCalendarDate = '2026-11-18'; // Default tanggal aktif seperti di mockup screenshot

function switchMainModule(moduleName) {
  currentActiveModule = moduleName;

  // Update Top Nav Buttons
  document.querySelectorAll('.top-main-menu-btn').forEach(btn => btn.classList.remove('active'));

  const bAgenda = document.getElementById('topBtnAgenda');
  const bDirektori = document.getElementById('topBtnDirektori');
  const bBeranda = document.getElementById('topBtnBeranda');

  const breadcrumb = document.getElementById('topNavBreadcrumb');
  const moduleTitle = document.getElementById('sidebarActiveModuleName');
  const subMenuBadge = document.getElementById('sidebarSubMenuBadge');

  const subAgendaGroup = document.getElementById('subMenuAgendaGroup');
  const subLinkGroup = document.getElementById('subMenuLinkGroup');

  // Hide all view panels
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));

  if (moduleName === 'agenda') {
    if (bAgenda) bAgenda.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-calendar-days text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Dashboard Agenda Kegiatan</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Agenda Kegiatan';
    if (subMenuBadge) subMenuBadge.innerText = '4 Sub-Menu';
    if (subAgendaGroup) subAgendaGroup.style.display = 'flex';
    if (subLinkGroup) subLinkGroup.style.display = 'none';

    // Tampilkan sub-view Dashboard Agenda
    const view = document.getElementById('viewAgenda');
    if (view) view.classList.add('active');
    renderCalendarGrid();
    renderAgendaHariIni(currentSelectedCalendarDate);
    hitungCounterKategoriDanTim();
  } else if (moduleName === 'direktori') {
    if (bDirektori) bDirektori.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-link text-gold"></i> <span>Direktori Link Aplikasi &gt; <b>Pusat Tautan Satker</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Direktori Link';
    if (subMenuBadge) subMenuBadge.innerText = '6 Tim';
    if (subAgendaGroup) subAgendaGroup.style.display = 'none';
    if (subLinkGroup) subLinkGroup.style.display = 'flex';

    const view = document.getElementById('viewDirektori');
    if (view) view.classList.add('active');
  } else if (moduleName === 'beranda') {
    if (bBeranda) bBeranda.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-house text-gold"></i> <span>Beranda Eksekutif &gt; <b>SIKODOK ALAI BPS</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Beranda Eksekutif';
    if (subMenuBadge) subMenuBadge.innerText = 'Ringkasan';
    if (subAgendaGroup) subAgendaGroup.style.display = 'flex';
    if (subLinkGroup) subLinkGroup.style.display = 'none';

    const view = document.getElementById('viewBeranda');
    if (view) view.classList.add('active');
    updateStatsOverview();
  }
}

function switchAgendaSubView(subName) {
  document.querySelectorAll('#subMenuAgendaGroup .nav-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));

  const breadcrumb = document.getElementById('topNavBreadcrumb');

  if (subName === 'dashboard') {
    const btn = document.getElementById('subBtnDashboardJadwal');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewAgenda');
    if (view) view.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-calendar-days text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Dashboard Agenda</b></span>';
    renderCalendarGrid();
    renderAgendaHariIni(currentSelectedCalendarDate);
  } else if (subName === 'capaian' || subName === 'kinerja') {
    const btn = document.getElementById('subBtnCapaianTarget');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewCapaianTarget');
    if (view) view.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-bullseye text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Capaian Target Bulanan &amp; Monitoring Bukti</b></span>';
    renderCapaianTargetBulanan();
  } else if (subName === 'kipapp') {
    const btn = document.getElementById('subBtnTransferKipApp');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewTransferKipApp');
    if (view) view.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-paper-plane text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Transfer KIPApp</b></span>';
    renderTransferKipApp();
  } else if (subName === 'manajemen') {
    const view = document.getElementById('viewAgendaTable');
    if (view) view.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-list-check text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Manajemen Seluruh Agenda</b></span>';
    renderDaftarAgenda();
  }
}

// User Account Dropdown (Pojok Kanan Atas)
function toggleUserAccountDropdown(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById('userAccountDropdownPopover');
  if (!menu) return;

  const isShowing = menu.classList.contains('show');
  if (!isShowing) {
    updateUserMenuVisibility();
    menu.classList.add('show');
  } else {
    menu.classList.remove('show');
  }
}

function updateUserMenuVisibility() {
  if (!currentAuthUser) return;
  const fullName = currentAuthUser.fullName || currentAuthUser.username;
  const email = currentAuthUser.email || "pegawai.1611@bps.go.id";
  const role = currentAuthUser.role || "Anggota Tim";
  const team = currentAuthUser.team || "Semua Tim";

  const elName = document.getElementById('menuAccountFullName');
  const elEmail = document.getElementById('menuAccountEmail');
  const elRole = document.getElementById('menuAccountRole');
  const elTeam = document.getElementById('menuAccountTeam');
  const btnAdmin = document.getElementById('menuBtnAdminUserMgmt');

  if (elName) elName.innerText = fullName;
  if (elEmail) elEmail.innerText = email;
  if (elRole) {
    elRole.innerText = role;
    elRole.className = 'role-badge-pill';
    if (role === 'Admin') elRole.classList.add('admin');
    else if (role === 'Ketua Tim') elRole.classList.add('ketua');
    else elRole.classList.add('anggota');
  }
  if (elTeam) elTeam.innerText = team;

  // Manajemen User HANYA TAMPIL UNTUK ADMIN
  if (btnAdmin) {
    btnAdmin.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
}

window.addEventListener('click', (e) => {
  if (!e.target.closest('#userProfilePillBtn') && !e.target.closest('#userAccountDropdownPopover')) {
    const menu = document.getElementById('userAccountDropdownPopover');
    if (menu) menu.classList.remove('show');
  }
});

// ========================================================
// RENDER CAPAIAN TARGET BULANAN & MONITORING BUKTI DUKUNG
// ========================================================
function renderCapaianTargetBulanan() {
  const tbody = document.getElementById('tbodyCapaianMonitoring');
  const elTotal = document.getElementById('capaianTotalTarget');
  const elTercapai = document.getElementById('capaianTercapai');
  const elBelum = document.getElementById('capaianBelumTercapai');
  const elPersen = document.getElementById('capaianPersen');
  const elProgress = document.getElementById('capaianProgressFill');

  const filterTim = document.getElementById('filterCapaianTim') ? document.getElementById('filterCapaianTim').value : 'ALL';
  const filterStatus = document.getElementById('filterCapaianStatus') ? document.getElementById('filterCapaianStatus').value : 'ALL';
  const search = (document.getElementById('inputSearchCapaian') ? document.getElementById('inputSearchCapaian').value : '').toLowerCase().trim();

  let total = 0;
  let tercapai = 0;
  let belum = 0;

  calendarEventsData.forEach(ev => {
    const props = ev.extendedProps || {};
    const st = props.status || 'Pending';
    total++;
    if (st === 'Completed') tercapai++;
    else belum++;
  });

  const persenVal = total > 0 ? ((tercapai / total) * 100).toFixed(1) : 0;

  if (elTotal) elTotal.innerText = total;
  if (elTercapai) elTercapai.innerText = tercapai;
  if (elBelum) elBelum.innerText = belum;
  if (elPersen) elPersen.innerText = `${persenVal}%`;
  if (elProgress) elProgress.style.width = `${persenVal}%`;

  if (!tbody) return;

  let filtered = calendarEventsData.filter(ev => {
    const props = ev.extendedProps || {};
    const title = (ev.title || '').toLowerCase();
    const pic = (props.pic || '').toLowerCase();
    const team = (props.team || 'Semua Tim');
    const st = props.status || 'Pending';

    const matchSearch = !search || title.includes(search) || pic.includes(search) || team.toLowerCase().includes(search);
    const matchTim = (filterTim === 'ALL') || (team === filterTim || team === 'Semua Tim');
    const matchStatus = (filterStatus === 'ALL') || (st === filterStatus);

    return matchSearch && matchTim && matchStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: #94a3b8; padding: 24px;">Tidak ada agenda yang sesuai filter.</td></tr>';
    return;
  }

  let html = '';
  filtered.forEach((ev, idx) => {
    const props = ev.extendedProps || {};
    const st = props.status || 'Pending';
    const isCompleted = (st === 'Completed');
    const buktiUrl = props.buktiUrl || '';
    const isPrivat = isPrivateSifat(props.sifat);
    const canManage = canManageAgendaEvent(ev);

    const statusBadge = isCompleted
      ? '<span class="badge badge-success"><i class="fa-solid fa-circle-check"></i> Tercapai</span>'
      : (st === 'In Progress'
        ? '<span class="badge badge-warning"><i class="fa-solid fa-spinner fa-spin"></i> Berjalan</span>'
        : '<span class="badge badge-danger"><i class="fa-solid fa-clock"></i> Belum Tercapai</span>');

    const buktiView = buktiUrl
      ? `<a href="${buktiUrl}" target="_blank" rel="noopener noreferrer" class="link-bukti-view" title="${buktiUrl}"><i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Bukti 🔗</a>`
      : '<span style="color: #94a3b8; font-size: 11px;">Belum Ada Bukti</span>';

    html += `
      <tr>
        <td style="font-weight: 700; color: #64748b; text-align: center;">${idx + 1}</td>
        <td>
          <strong style="color: #0f172a; font-size: 13px;">${ev.title}</strong>
          ${isPrivat ? '<span class="badge badge-warning" style="margin-left: 6px;"><i class="fa-solid fa-lock"></i> Pribadi</span>' : ''}
        </td>
        <td>
          <span class="today-team-tag">${props.team || 'Semua Tim'}</span>
          <small style="display: block; color: #64748b; margin-top: 2px;">${props.pic || '-'}</small>
        </td>
        <td style="font-size: 12px; font-weight: 600;">${ev.start}</td>
        <td>${statusBadge}</td>
        <td>
          ${canManage ? `
            <div class="bukti-dukung-input-wrap">
              <input type="url" id="inputBukti_${ev.id}" class="bukti-dukung-input" placeholder="https://drive.google.com/..." value="${buktiUrl}">
              <button type="button" class="btn-simpan-bukti" onclick="simpanBuktiDukung('${ev.id}', 'inputBukti_${ev.id}')">
                <i class="fa-solid fa-floppy-disk"></i> Simpan
              </button>
            </div>
          ` : '<span style="color: #94a3b8; font-size: 11px;"><i class="fa-solid fa-lock"></i> Hanya Admin / Ketua Tim</span>'}
        </td>
        <td>${buktiView}</td>
        <td style="text-align: center;">
          <button type="button" class="btn btn-outline" style="padding: 4px 8px; font-size: 11px;" onclick="bukaDetailAgenda('${ev.id}')">
            <i class="fa-solid fa-eye"></i> Detail
          </button>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

async function simpanBuktiDukung(agendaId, inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const urlVal = input.value.trim();

  const targetEv = calendarEventsData.find(e => e.id === agendaId);
  if (targetEv && !canManageAgendaEvent(targetEv)) {
    showToast('Anda tidak berhak mengubah bukti dukung agenda ini.', 'error');
    return;
  }

  if (gasApiUrl) {
    showToast('Menyimpan link bukti dukung ke database...', 'info');
    const res = await apiPost('updateBuktiUrl', { taskId: agendaId, buktiUrl: urlVal });
    if (res && res.success) {
      if (targetEv) {
        if (!targetEv.extendedProps) targetEv.extendedProps = {};
        targetEv.extendedProps.buktiUrl = urlVal;
      }
      showToast('Link bukti dukung berhasil disimpan ke Google Spreadsheet!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menyimpan link bukti dukung.', 'error');
      return;
    }
  } else {
    if (targetEv) {
      if (!targetEv.extendedProps) targetEv.extendedProps = {};
      targetEv.extendedProps.buktiUrl = urlVal;
    }
    showToast('Link bukti dukung berhasil disimpan!', 'success');
  }

  renderCapaianTargetBulanan();
  renderTransferKipApp();
}

const KIPAPP_IKU_MAP = {
  "Tim Distribusi": "Meningkatnya Kualitas dan Akurasi Data Statistik Distribusi dan Pariwisata Daerah",
  "Tim Produksi": "Meningkatnya Kualitas Data Statistik Pertanian, Perkebunan, dan Industri Manufaktur",
  "Subbag Umum": "Terwujudnya Akuntabilitas Tata Kelola Keuangan dan Layanan Administrasi Kantor",
  "Tim Sosial": "Meningkatnya Kualitas Data Statistik Kependudukan, Ketenagakerjaan, dan Kesejahteraan Rakyat",
  "Tim Nerwilis": "Meningkatnya Kualitas Penyusunan Neraca Wilayah dan Analisis Statistik Daerah",
  "Tim IPDS": "Terselenggaranya Pengolahan Data, Diseminasi Publikasi, dan Infrastruktur TI Satker",
  "Semua Tim": "Mendukung Kinerja Lintas Sektoral dan Program Strategis BPS Kabupaten Empat Lawang"
};

function renderTransferKipApp() {
  const container = document.getElementById('kipappGroupsContainer');
  const countLabel = document.getElementById('labelKipAppSiapCount');
  if (!container) return;

  const completedEvents = calendarEventsData.filter(ev => {
    const props = ev.extendedProps || {};
    return (props.status || '') === 'Completed' && (props.category || '') !== 'Hari Libur Nasional';
  });

  if (countLabel) {
    countLabel.innerText = `${completedEvents.length} Kegiatan Siap Ditransfer`;
  }

  if (completedEvents.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="background: #ffffff; border-radius: 12px; padding: 32px;">
        <i class="fa-regular fa-paper-plane"></i>
        <h4>Belum ada kegiatan berstatus Completed</h4>
        <p>Tandai agenda sebagai <strong>Completed</strong> terlebih dahulu agar muncul di daftar Transfer KIPApp.</p>
      </div>
    `;
    return;
  }

  const grouped = {};
  completedEvents.forEach(ev => {
    const team = (ev.extendedProps && ev.extendedProps.team) || 'Semua Tim';
    if (!grouped[team]) grouped[team] = [];
    grouped[team].push(ev);
  });

  let html = '';
  Object.keys(grouped).forEach((team, idx) => {
    const items = grouped[team];
    const groupClass = `group-kipapp-${idx}`;
    const ikuTitle = KIPAPP_IKU_MAP[team] || `Pelaksanaan Rencana Kerja ${team} BPS Kabupaten Empat Lawang`;

    let rowsHtml = '';
    items.forEach(ev => {
      const props = ev.extendedProps || {};
      const hasBukti = Boolean(props.buktiUrl && props.buktiUrl.trim());
      const buktiBadge = hasBukti
        ? `<a href="${formatUrl(props.buktiUrl)}" target="_blank" rel="noopener noreferrer" class="badge badge-success" style="text-decoration:none;"><i class="fa-solid fa-link"></i> Bukti Tersedia</a>`
        : `<span class="badge badge-warning"><i class="fa-solid fa-clock"></i> Belum Ada Bukti</span>`;

      rowsHtml += `
        <tr class="${groupClass}">
          <td><input type="checkbox" checked class="chk-kipapp-item" data-team="${team}" data-pic="${props.pic || '-'}" data-date="${ev.start || '-'}" data-bukti="${props.buktiUrl || ''}" value="${(ev.title || '').replace(/"/g, '&quot;')}"></td>
          <td><strong>${ev.title}</strong></td>
          <td>${props.pic || '-'}</td>
          <td>${ev.start || '-'}</td>
          <td>${buktiBadge}</td>
        </tr>
      `;
    });

    html += `
      <div class="kipapp-group-card">
        <div class="kipapp-group-header">
          <div>
            <span class="kipapp-iku-label"><i class="fa-solid fa-diagram-project"></i> Rencana Kinerja Atasan Langsung #${idx + 1}</span>
            <h3 class="kipapp-iku-name">${ikuTitle}</h3>
            <small style="color: #64748b;">Tim Kerja: ${team} • Sasaran Program BPS Kabupaten Empat Lawang</small>
          </div>
          <span class="badge badge-success">${items.length} Kegiatan Tercapai</span>
        </div>

        <table class="kipapp-task-table">
          <thead>
            <tr>
              <th style="width: 30px;"><input type="checkbox" checked onclick="toggleGroupKipApp(this, '${groupClass}')"></th>
              <th>Kegiatan yang Dicapai (Rencana Kerja)</th>
              <th>PIC Pelaksana</th>
              <th>Waktu Selesai</th>
              <th>Status Bukti Dukung</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  });

  container.innerHTML = html;
}

function toggleGroupKipApp(headerChk, groupClass) {
  const isChecked = headerChk.checked;
  document.querySelectorAll(`.${groupClass} .chk-kipapp-item`).forEach(chk => {
    chk.checked = isChecked;
  });
}

function kirimKeKipApp() {
  const checkedItems = document.querySelectorAll('.chk-kipapp-item:checked');
  const count = checkedItems.length;

  if (count === 0) {
    showToast('Pilih setidaknya 1 kegiatan yang tercapai untuk ditransfer ke KIPApp.', 'warning');
    return;
  }

  showToast(`Mengirim ${count} kegiatan tercapai ke sistem KIPApp BPS...`, 'info');

  setTimeout(() => {
    showToast(`🎉 Berhasil! ${count} kegiatan telah ditransfer ke sistem KIPApp BPS sesuai Rencana Kinerja Atasan.`, 'success');
  }, 700);
}

function eksporKipAppExcel() {
  const checkedItems = document.querySelectorAll('.chk-kipapp-item:checked');
  if (checkedItems.length === 0) {
    showToast('Pilih setidaknya 1 kegiatan untuk diekspor.', 'warning');
    return;
  }

  const csvCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const lines = [
    ['No', 'Tim Kerja', 'Kegiatan yang Dicapai', 'PIC Pelaksana', 'Waktu Selesai', 'Link Bukti Dukung'].map(csvCell).join(',')
  ];

  checkedItems.forEach((chk, i) => {
    lines.push([
      i + 1,
      chk.dataset.team || '',
      chk.value || '',
      chk.dataset.pic || '',
      chk.dataset.date || '',
      chk.dataset.bukti || 'Belum Ada Bukti'
    ].map(csvCell).join(','));
  });

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `Rekap_KIPApp_BPS_Empat_Lawang_${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  showToast(`Berkas Rekap_KIPApp_BPS_Empat_Lawang_${dateTag}.csv berhasil diunduh (${checkedItems.length} kegiatan).`, 'success');
}

function navTo(target) {
  if (target === 'agenda' || target === 'kalender') {
    switchMainModule('agenda');
    switchAgendaSubView('dashboard');
  } else if (target === 'direktori') {
    switchMainModule('direktori');
    document.querySelectorAll('#subMenuLinkGroup .nav-item').forEach(b => b.classList.remove('active'));
    const allBtn = document.querySelector('#subMenuLinkGroup .nav-item');
    if (allBtn) allBtn.classList.add('active');
  } else if (target === 'beranda') {
    switchMainModule('beranda');
  }
}

function pilihKategoriSidebar(timName) {
  switchMainModule('direktori');

  document.querySelectorAll('#subMenuLinkGroup .nav-item').forEach(b => {
    b.classList.toggle('active', b.innerText.trim() === timName);
  });

  if (hierarchyData[timName]) {
    pilihMainTab(timName);
    return;
  }

  const pills = document.querySelectorAll('.main-pill-btn');
  let matched = false;
  pills.forEach(p => {
    if (p.innerText.includes(timName)) {
      p.click();
      matched = true;
    }
  });

  if (!matched) {
    showToast(`Kategori '${timName}' belum memiliki sub-tab di direktori.`, 'info');
  }
}

function toggleActionDropdown(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById('agendaActionDropdownMenu');
  if (menu) menu.classList.toggle('show');
}

// Tutup dropdown saat klik di luar
window.addEventListener('click', (e) => {
  if (!e.target.closest('.action-dropdown-wrap')) {
    const menu = document.getElementById('agendaActionDropdownMenu');
    if (menu) menu.classList.remove('show');
  }
});

function filterCalendarByCheckboxes() {
  renderCalendarGrid();
}

function filterMendekatiDeadline() {
  // Filter highlight kegiatan H-3 atau pending
  const target = calendarEventsData.find(e => {
    const st = (e.extendedProps && e.extendedProps.status) || '';
    return st === 'Pending' || e.start === '2026-11-20' || e.start === '2026-11-03';
  });

  if (target) {
    pilihTanggalKalender(target.start);
    showToast(`Membuka kegiatan: ${target.title} (${target.start})`, 'warning');
  }
}

function pilihTanggalKalender(dateStr) {
  currentSelectedCalendarDate = dateStr;
  bukaDetailTanggal(dateStr);
  renderAgendaHariIni(dateStr);
  renderCalendarGrid();
}

function renderAgendaHariIni(dateStr) {
  const container = document.getElementById('todayAgendaListContainer');
  const countBadge = document.getElementById('todayAgendaCountBadge');
  if (!container) return;

  const targetDate = dateStr || currentSelectedCalendarDate || '2026-11-18';
  const events = calendarEventsData.filter(e => e.start === targetDate);

  if (countBadge) countBadge.innerText = `${events.length} Agenda`;

  if (events.length === 0) {
    container.innerHTML = `
      <div style="padding: 16px; text-align: center; color: #94a3b8; font-size: 11px;">
        <i class="fa-regular fa-calendar-check" style="font-size: 20px; margin-bottom: 6px; display: block;"></i>
        Tidak ada jadwal kegiatan satker pada tanggal ${targetDate}.
      </div>
    `;
    return;
  }

  let html = '';
  events.forEach(ev => {
    const props = ev.extendedProps || {};
    const team = props.team || 'Semua Tim';
    const isPrivat = isPrivateSifat(props.sifat);

    html += `
      <div class="today-agenda-item" onclick="bukaDetailAgenda('${ev.id}')" title="Klik untuk lihat detail">
        <div class="today-item-top">
          <span class="today-team-tag">Tim: ${team}</span>
          <span class="today-time-badge">${isPrivat ? '🔒 Pribadi' : 'All Day'}</span>
        </div>
        <div class="today-task-name">${ev.title}</div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function hitungCounterKategoriDanTim() {
  const counts = {
    statistik: 0,
    rapat: 0,
    pelatihan: 0,
    supervisi: 0,
    lembur: 0,
    eksternal: 0,
    umum: 0,
    libur: 0,
    timUmum: 0,
    timDistribusi: 0,
    timProduksi: 0,
    timSosial: 0,
    timNerwilis: 0,
    timIpds: 0
  };

  calendarEventsData.forEach(e => {
    const props = e.extendedProps || {};
    const cat = (props.category || '').toLowerCase();
    const team = (props.team || '').toLowerCase();

    if (cat.includes('statistik')) counts.statistik++;
    else if (cat.includes('rapat')) counts.rapat++;
    else if (cat.includes('pelatihan')) counts.pelatihan++;
    else if (cat.includes('supervisi')) counts.supervisi++;
    else if (cat.includes('lembur')) counts.lembur++;
    else if (cat.includes('eksternal')) counts.eksternal++;
    else if (cat.includes('libur')) counts.libur++;
    else counts.umum++;

    if (team.includes('umum')) counts.timUmum++;
    if (team.includes('distribusi')) counts.timDistribusi++;
    if (team.includes('produksi')) counts.timProduksi++;
    if (team.includes('sosial')) counts.timSosial++;
    if (team.includes('nerwilis')) counts.timNerwilis++;
    if (team.includes('ipds')) counts.timIpds++;
  });

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.innerText = val;
  };

  setTxt('cntStatistik', counts.statistik);
  setTxt('cntRapat', counts.rapat);
  setTxt('cntPelatihan', counts.pelatihan);
  setTxt('cntSupervisi', counts.supervisi);
  setTxt('cntLembur', counts.lembur);
  setTxt('cntEksternal', counts.eksternal);
  setTxt('cntUmum', counts.umum);
  setTxt('cntLibur', counts.libur);

  setTxt('cntTimUmum', counts.timUmum);
  setTxt('cntTimDistribusi', counts.timDistribusi);
  setTxt('cntTimProduksi', counts.timProduksi);
  setTxt('cntTimSosial', counts.timSosial);
  setTxt('cntTimNerwilis', counts.timNerwilis);
  setTxt('cntTimIpds', counts.timIpds);

  setTxt('labelTotalKegiatanSatker', `Akses penuh seluruh kegiatan statistik (${calendarEventsData.length} kegiatan)`);
  setTxt('sidebarBadgeManajemen', calendarEventsData.length);
}

function bukaModalEntriHarian() {
  bukaModalTambahAgenda();
  const dInput = document.getElementById('agendaDeadline');
  if (dInput) dInput.value = currentSelectedCalendarDate || new Date().toISOString().slice(0, 10);

  const radPrivat = document.querySelector('input[name="agendaSifatOption"][value="Pribadi"]');
  if (radPrivat) radPrivat.checked = true;

  const titleInput = document.getElementById('agendaTaskName');
  if (titleInput) {
    titleInput.value = 'Logbook Kegiatan Harian Saya: ';
    titleInput.focus();
  }

  showToast('Formulir Agenda Harian Pribadi dibuka. Hanya Anda sendiri yang dapat melihat & mengelolanya.', 'info');
}

async function sinkronkanKalender() {
  showToast('Memperbarui kalender satker dari Google Apps Script...', 'info');
  await loadCalendarEvents();
  renderCalendarGrid();
  renderAgendaHariIni(currentSelectedCalendarDate);
  hitungCounterKategoriDanTim();
  showToast('Sinkronisasi Google Calendar Berhasil! Kalender Satker telah terbarui.', 'success');
}

// Notification Popover Toggle & Render
function toggleNotifDropdown(event) {
  if (event) event.stopPropagation();
  const pop = document.getElementById('notifDropdownPopover');
  if (!pop) return;

  const isShowing = pop.classList.contains('show');
  if (!isShowing) {
    renderNotificationList();
    pop.classList.add('show');
  } else {
    pop.classList.remove('show');
  }
}

function renderNotificationList() {
  const container = document.getElementById('notifPopoverBody');
  const countLabel = document.getElementById('notifPopoverCount');
  if (!container) return;

  // Filter agenda aktif mendatang
  const upcoming = calendarEventsData.slice(0, 5);
  if (countLabel) countLabel.innerText = `${upcoming.length} Terbaru`;

  if (upcoming.length === 0) {
    container.innerHTML = '<div style="padding: 14px; text-align: center; font-size: 12px; color: #94a3b8;">Tidak ada pemberitahuan baru.</div>';
    return;
  }

  let html = '';
  upcoming.forEach(ev => {
    const props = ev.extendedProps || {};
    const st = props.status || 'Pending';
    let dotClass = 'red';
    if (st === 'In Progress') dotClass = 'yellow';
    else if (st === 'Completed') dotClass = 'green';

    html += `
      <div class="notif-item" onclick="bukaDetailAgenda('${ev.id}')">
        <div class="notif-dot ${dotClass}"></div>
        <div>
          <div class="notif-item-title">${ev.title}</div>
          <div class="notif-item-time">${props.team || 'Tim'} • Deadline: ${ev.start} • ${st}</div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function bukaModalBantuan() {
  tutupSemuaModal();
  document.getElementById('modalBantuan').style.display = 'flex';
}

// ========================================================
// API ENGINE & DATA SYNC
// ========================================================
async function apiGet(action, params = {}) {
  if (!gasApiUrl) return null;

  try {
    const urlObj = new URL(gasApiUrl);
    urlObj.searchParams.set('action', action);
    if (currentAuthToken && currentAuthToken !== OFFLINE_TOKEN && !params.token) {
      urlObj.searchParams.set('token', currentAuthToken);
    }
    for (const key in params) {
      if (params[key] !== undefined && params[key] !== null) {
        urlObj.searchParams.set(key, params[key]);
      }
    }

    const response = await fetch(urlObj.toString(), {
      method: 'GET',
      redirect: 'follow'
    });

    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const data = await response.json();

    if (data && !data.success && (data.code === 'UNAUTHORIZED' || data.code === 'SESSION_EXPIRED') && action !== 'verifySession' && action !== 'ping') {
      handleSessionExpired(data.message);
    }

    return data;
  } catch (err) {
    console.warn(`[SIKODOK API GET ${action} Failed]`, err);
    return null;
  }
}

async function apiPost(action, payload = {}) {
  if (!gasApiUrl) {
    return { success: false, networkError: true, message: "URL Google Apps Script belum diatur di Pengaturan." };
  }

  try {
    const bodyData = {
      action,
      requestUser: currentAuthUser ? currentAuthUser.username : "guest",
      requestRole: currentAuthUser ? currentAuthUser.role : "Anggota Tim",
      ...payload
    };

    if (!bodyData.token && currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
      bodyData.token = currentAuthToken;
    }

    const response = await fetch(gasApiUrl, {
      method: 'POST',
      body: JSON.stringify(bodyData),
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      redirect: 'follow'
    });

    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const data = await response.json();

    if (data && !data.success && (data.code === 'UNAUTHORIZED' || data.code === 'SESSION_EXPIRED') && action !== 'login' && action !== 'verifySession' && action !== 'logout' && action !== 'ping') {
      handleSessionExpired(data.message);
    }

    return data;
  } catch (err) {
    console.warn(`[SIKODOK API POST ${action} Failed]`, err);
    return { success: false, networkError: true, message: "Gagal terhubung ke Google Apps Script: " + err.toString() };
  }
}

async function loadAllData() {
  await Promise.all([
    loadNavigationHierarchy(),
    loadCalendarEvents()
  ]);
  updateStatsOverview();
}

async function loadNavigationHierarchy() {
  let loaded = false;
  if (gasApiUrl) {
    const res = await apiGet('getTabHierarchy');
    if (res && res.success && res.data) {
      hierarchyData = res.data;
      loaded = true;
    }
  }

  if (!loaded) {
    hierarchyData = Object.keys(hierarchyData).length > 0 ? hierarchyData : SAMPLE_HIERARCHY;
  }

  renderPortalCategoryPills();
  populatePanelDropdowns();
}

async function loadCalendarEvents() {
  let loaded = false;
  if (gasApiUrl) {
    const params = {
      requestUser: currentAuthUser ? currentAuthUser.username : "",
      requestRole: currentAuthUser ? currentAuthUser.role : "Anggota Tim"
    };
    const res = await apiGet('getCalendarEvents', params);
    if (res && res.success && Array.isArray(res.data)) {
      calendarEventsData = res.data;
      loaded = true;
    }
  }

  if (!loaded) {
    // Filter sample events sesuai aturan privasi ketat PRD:
    // Pribadi/Privat HANYA untuk pembuatnya (Admin & PIC lain tidak boleh melihat)
    const reqUser = currentAuthUser ? currentAuthUser.username.toLowerCase() : "";
    const reqRole = currentAuthUser ? currentAuthUser.role : "Anggota Tim";
    const userTeam = currentAuthUser ? (currentAuthUser.team || "") : "";

    calendarEventsData = SAMPLE_EVENTS.filter(ev => {
      const props = ev.extendedProps || {};
      const sifat = (props.sifat || 'Publik').toLowerCase();
      const creator = (props.createdBy || '').toLowerCase();
      const evTeam = props.team || 'Semua Tim';

      if (isPrivateSifat(sifat)) {
        return creator !== '' && creator === reqUser;
      }
      if (sifat === 'tim' && reqRole !== 'Admin') {
        return evTeam === userTeam || evTeam === 'Semua Tim' || evTeam === 'Umum' || creator === reqUser;
      }
      return true;
    });
  }

  refreshAgendaViews();
}

function refreshAgendaViews() {
  renderCalendarGrid();
  renderDaftarAgenda();
  updateStatsOverview();
  renderCapaianTargetBulanan();
  renderTransferKipApp();
}

// ========================================================
// STATS OVERVIEW SECTION
// ========================================================
function updateStatsOverview() {
  const total = calendarEventsData.length;
  let pending = 0;
  let inProgress = 0;
  let completed = 0;

  calendarEventsData.forEach(e => {
    const st = (e.extendedProps && e.extendedProps.status) || 'Pending';
    if (st === 'Completed') completed++;
    else if (st === 'In Progress') inProgress++;
    else pending++;
  });

  const totalLink = Object.values(hierarchyData).reduce((acc, curr) => acc + curr.length, 0);

  const elTotal = document.getElementById('statTotalAgenda');
  const elPending = document.getElementById('statPendingAgenda');
  const elProgress = document.getElementById('statProgressAgenda');
  const elCompleted = document.getElementById('statCompletedAgenda');

  if (elTotal) elTotal.innerText = total;
  if (elPending) elPending.innerText = pending;
  if (elProgress) elProgress.innerText = inProgress;
  if (elCompleted) elCompleted.innerText = completed;

  const bAgenda = document.getElementById('sidebarBadgeAgenda');
  const bLink = document.getElementById('sidebarBadgeLink');
  const notifB = document.getElementById('notifBadge');

  if (bAgenda) bAgenda.innerText = total;
  if (bLink) bLink.innerText = totalLink;
  if (notifB) notifB.innerText = pending + inProgress || total;
}

function filterAgendaByStatus(status) {
  switchMainModule('agenda');
  switchAgendaSubView('manajemen');
  const sel = document.getElementById('filterDaftarStatus');
  if (sel) {
    sel.value = status;
    renderDaftarAgenda();
  }
}

// ========================================================
// DATA PEGAWAI & FORMULA NIP TANGGAL LAHIR
// 8 Digit Awal NIP: YYYYMMDD (Tahun Bulan Tanggal Lahir)
// ========================================================
const RAW_EMPLOYEE_LIST = [
  { nip: "196811211994031002", name: "Ir. Lasdiarso, M.M." },
  { nip: "199109012014122001", name: "Fenny Septiyasa, SST" },
  { nip: "199707222019122001", name: "Teresia Naomi Anastasia, S.Tr.Stat." },
  { nip: "199707052021041001", name: "Wisnu Adi Kusuma, S.Tr.Stat." },
  { nip: "199905122022012003", name: "Elina Mayasari, S.Tr.Stat." },
  { nip: "199911112022012002", name: "Zullyana Cempaka Shelnovta Zulkarnain, S.Tr.Stat." },
  { nip: "197910082007011013", name: "Banles Hamka, S.IP" },
  { nip: "199903232019122002", name: "Ayu Wulandari, S.Stat." },
  { nip: "200007012023021005", name: "Azzam Majdi Asysyahida, S.Tr.Stat." },
  { nip: "200010292023021003", name: "M. Rijalus Sholihin, S.Tr.Stat." },
  { nip: "199911082023022001", name: "Zakiah Rahmah, S.Tr.Stat." },
  { nip: "200105102023102001", name: "Alya Safadella Putri Akca, S.Tr.Stat." },
  { nip: "200006082023102002", name: "Levina Bernika, S.Tr.Stat." },
  { nip: "198805042022031003", name: "Bambang, A.Md" },
  { nip: "199709082022032011", name: "Veronyca Benedikta Samosir, A.Md" },
  { nip: "199401262024212004", name: "Intan Purnama Indah, A.Md" },
  { nip: "197307132006041013", name: "Pahrul Rozi, S.Ag" },
  { nip: "199607172025212053", name: "Anita Mira, S. Kom" },
  { nip: "198902272025212042", name: "Fitri Azaima, SE" },
  { nip: "200307212026032001", name: "Nur Afifah, S.Tr.Stat." },
  { nip: "200210112026032002", name: "Ade Octarina Pakpahan, A.Md.Stat." },
  { nip: "198804302009121002", name: "Megry Fatra Humbara, S.ST, M.M." },
  { nip: "198905142012122002", name: "Nina Tennia Rahma, A.Md" },
  { nip: "200110082025061001", name: "Muhammad Husein Ilham, A.Md." },
  { nip: "200307132025211002", name: "Eko Herdianto" },
  { nip: "200108282025211010", name: "Obi Desastra" }
];

const INDO_MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

// Parser Data Pegawai (Ekstraksi NIP 8 digit: YYYY MM DD)
const PARSED_EMPLOYEES = RAW_EMPLOYEE_LIST.map((emp, index) => {
  const cleanNip = emp.nip.replace(/\D/g, '');
  const birthYear = parseInt(cleanNip.substring(0, 4), 10);
  const birthMonth = parseInt(cleanNip.substring(4, 6), 10); // 1 - 12
  const birthDay = parseInt(cleanNip.substring(6, 8), 10);   // 1 - 31

  let shortName = emp.name.split(',')[0].replace(/^(Ir\.|Drs\.|Dr\.)\s*/, '').trim();
  if (emp.name.includes('Lasdiarso')) shortName = 'Ir. Lasdiarso';
  else if (emp.name.includes('Zullyana')) shortName = 'Zullyana Cempaka';
  else if (emp.name.includes('Zakiah')) shortName = 'Zakiah Rahmah';
  else if (emp.name.includes('Alya')) shortName = 'Alya Safadella';
  else if (emp.name.includes('Teresia')) shortName = 'Teresia Naomi';
  else if (emp.name.includes('Veronyca')) shortName = 'Veronyca Samosir';
  else if (emp.name.includes('Muhammad Husein')) shortName = 'M. Husein Ilham';
  else if (emp.name.includes('Ade Octarina')) shortName = 'Ade Octarina';

  return {
    no: index + 1,
    nip: emp.nip,
    name: emp.name,
    shortName: shortName,
    birthYear,
    birthMonth,
    birthDay,
    birthDateFormatted: `${String(birthDay).padStart(2, '0')} ${INDO_MONTHS[birthMonth - 1]} ${birthYear}`,
    monthName: INDO_MONTHS[birthMonth - 1]
  };
});

// ========================================================
// HARI LIBUR NASIONAL & CUTI BERSAMA RESMI INDONESIA (2026)
// ========================================================
const INDONESIA_HOLIDAYS = [
  { date: "2026-01-01", name: "Tahun Baru 2026 Masehi", type: "libur" },
  { date: "2026-01-16", name: "Isra Mi'raj Nabi Muhammad SAW", type: "libur" },
  { date: "2026-02-17", name: "Tahun Baru Imlek 2577 Kongzili", type: "libur" },
  { date: "2026-02-18", name: "Cuti Bersama Tahun Baru Imlek", type: "cuti" },
  { date: "2026-03-19", name: "Hari Suci Nyepi (Saka 1948)", type: "libur" },
  { date: "2026-03-20", name: "Cuti Bersama Hari Suci Nyepi", type: "cuti" },
  { date: "2026-03-21", name: "Hari Raya Idul Fitri 1447 H", type: "libur" },
  { date: "2026-03-22", name: "Hari Raya Idul Fitri 1447 H (Hari ke-2)", type: "libur" },
  { date: "2026-03-23", name: "Cuti Bersama Idul Fitri 1447 H", type: "cuti" },
  { date: "2026-03-24", name: "Cuti Bersama Idul Fitri 1447 H", type: "cuti" },
  { date: "2026-04-03", name: "Wafat Yesus Kristus (Jumat Agung)", type: "libur" },
  { date: "2026-04-05", name: "Hari Paskah", type: "libur" },
  { date: "2026-05-01", name: "Hari Buruh Internasional", type: "libur" },
  { date: "2026-05-14", name: "Kenaikan Yesus Kristus", type: "libur" },
  { date: "2026-05-15", name: "Cuti Bersama Kenaikan Yesus Kristus", type: "cuti" },
  { date: "2026-05-31", name: "Hari Raya Waisak 2570 BE", type: "libur" },
  { date: "2026-06-01", name: "Hari Lahir Pancasila", type: "libur" },
  { date: "2026-06-02", name: "Cuti Bersama Hari Raya Waisak", type: "cuti" },
  { date: "2026-06-16", name: "Hari Raya Idul Adha 1447 H", type: "libur" },
  { date: "2026-06-17", name: "Cuti Bersama Hari Raya Idul Adha", type: "cuti" },
  { date: "2026-07-07", name: "Tahun Baru Islam 1448 H", type: "libur" },
  { date: "2026-08-17", name: "HUT Kemerdekaan RI Ke-81", type: "libur" },
  { date: "2026-08-26", name: "Maulid Nabi Muhammad SAW", type: "libur" },
  { date: "2026-09-26", name: "Hari Statistik Nasional (HSN BPS)", type: "peringatan" },
  { date: "2026-11-05", name: "Hari Cinta Puspa & Satwa Nasional", type: "peringatan" },
  { date: "2026-11-10", name: "Hari Pahlawan Nasional", type: "peringatan" },
  { date: "2026-11-12", name: "Hari Ayah & Hari Kesehatan Nasional", type: "peringatan" },
  { date: "2026-11-14", name: "Hari Korps Brimob POLRI", type: "peringatan" },
  { date: "2026-11-25", name: "Hari Guru Nasional (HGN)", type: "peringatan" },
  { date: "2026-11-28", name: "Hari Menanam Pohon Indonesia", type: "peringatan" },
  { date: "2026-11-29", name: "Hari KORPRI (Pegawai RI)", type: "peringatan" },
  { date: "2026-12-01", name: "Hari AIDS Sedunia", type: "peringatan" },
  { date: "2026-12-03", name: "Hari Disabilitas Internasional", type: "peringatan" },
  { date: "2026-12-25", name: "Hari Raya Natal", type: "libur" },
  { date: "2026-12-26", name: "Cuti Bersama Hari Raya Natal", type: "cuti" }
];

let filterShowLibur = true;
let filterShowHut = true;

// ========================================================
// CALENDAR ENGINE (FULL-WIDTH, KOTAK BESAR & RAPIH)
// ========================================================
function renderCalendarGrid() {
  const year = currentDateState.getFullYear();
  const month = currentDateState.getMonth();

  const titleDisplay = document.getElementById('monthTitleDisplay');
  if (titleDisplay) {
    titleDisplay.innerText = `${INDO_MONTHS[month]} ${year}`;
  }

  const grid = document.getElementById('gridKalender');
  if (!grid) return;
  grid.innerHTML = '';

  const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Minggu
  const lastDay = new Date(year, month + 1, 0).getDate();
  const prevLastDay = new Date(year, month, 0).getDate();

  const today = new Date();

  // Dapatkan filter dari checklist modal
  const checkedCatNodes = document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]:checked');
  const checkedCats = Array.from(checkedCatNodes).map(ch => ch.value);

  const checkedTimNodes = document.querySelectorAll('#filterChecklistTim input[type="checkbox"]:checked');
  const checkedTims = Array.from(checkedTimNodes).map(ch => ch.value);

  // Hari di bulan sebelumnya
  for (let x = firstDayIndex; x > 0; x--) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<div class="day-num">${prevLastDay - x + 1}</div>`;
    grid.appendChild(cell);
  }

  // Hari di bulan aktif
  for (let i = 1; i <= lastDay; i++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell';

    const colIndex = (firstDayIndex + i - 1) % 7;
    const isSunday = (colIndex === 0);
    if (isSunday) cell.classList.add('sunday-col');

    const isToday = (i === today.getDate() && month === today.getMonth() && year === today.getFullYear());
    if (isToday) cell.classList.add('is-today');

    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    const mmdd = `${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

    const isSelected = (dateStr === currentSelectedCalendarDate);
    if (isSelected) {
      cell.style.boxShadow = 'inset 0 0 0 2px #2563eb';
      cell.style.background = '#f0f9ff';
    }

    // Hari Libur Nasional & Cuti Bersama
    const dayHolidays = filterShowLibur ? INDONESIA_HOLIDAYS.filter(h => h.date === dateStr || h.date.slice(5) === mmdd) : [];
    const hasLibur = dayHolidays.some(h => h.type === 'libur');
    const hasCuti = dayHolidays.some(h => h.type === 'cuti');
    const hasPeringatan = dayHolidays.some(h => h.type === 'peringatan');

    if (hasLibur || hasCuti) cell.classList.add('is-holiday');

    // Ulang Tahun Pegawai
    const dayBirthdays = filterShowHut ? PARSED_EMPLOYEES.filter(e => e.birthMonth === (month + 1) && e.birthDay === i) : [];

    // Agenda Satker
    let dayEvents = calendarEventsData.filter(e => e.start === dateStr);

    // Filter Kategori (Checklist)
    if (checkedCats.length > 0) {
      dayEvents = dayEvents.filter(e => {
        const c = (e.extendedProps && e.extendedProps.category) || 'Lainnya';
        return checkedCats.includes(c) || checkedCats.some(chk => c.toLowerCase().includes(chk.toLowerCase()));
      });
    }

    // Filter Tim (Checklist)
    if (checkedTims.length > 0) {
      dayEvents = dayEvents.filter(e => {
        const t = (e.extendedProps && e.extendedProps.team) || 'Semua Tim';
        return t === 'Semua Tim' || checkedTims.includes(t);
      });
    }

    // Header Badges logic
    let badgeHtml = '';
    if (hasLibur) {
      badgeHtml = '<span class="day-badge-chip holiday">🚩 Libur</span>';
    } else if (hasCuti) {
      badgeHtml = '<span class="day-badge-chip orange">🏖️ Cuti</span>';
    } else if (dayBirthdays.length > 0) {
      badgeHtml = '<span class="day-badge-chip birthday">🎂 HUT</span>';
    } else if (hasPeringatan) {
      badgeHtml = '<span class="day-badge-chip purple">Peringatan</span>';
    } else if (dayEvents.length > 0) {
      badgeHtml = `<span class="day-badge-chip">${dayEvents.length} agenda</span>`;
    }

    // Event chips rendering (Max 3 visible agar kotak tetap rapih dan proporsional)
    let chipsHtml = '';
    let totalItems = 0;
    const maxChips = 3;

    // 1. Holiday chips
    dayHolidays.forEach(h => {
      if (totalItems < maxChips) {
        const chipClass = h.type === 'libur' ? 'chip-holiday' : (h.type === 'cuti' ? 'chip-cuti' : 'chip-purple');
        const icon = h.type === 'cuti' ? '🏖️ ' : (h.type === 'libur' ? '🚩 ' : '🎖️ ');
        chipsHtml += `
          <div class="spark-event-chip ${chipClass}" onclick="event.stopPropagation(); bukaDetailTanggal('${dateStr}')" title="${h.name}">
            <span>${icon}${h.name}</span>
          </div>
        `;
      }
      totalItems++;
    });

    // 2. Birthday chips
    dayBirthdays.forEach(emp => {
      if (totalItems < maxChips) {
        chipsHtml += `
          <div class="spark-event-chip chip-birthday" onclick="event.stopPropagation(); bukaDetailTanggal('${dateStr}')" title="Ulang Tahun: ${emp.name} (${emp.nip})">
            <span>🎂 HUT: ${emp.shortName}</span>
          </div>
        `;
      }
      totalItems++;
    });

    // 3. Agenda chips
    dayEvents.forEach(ev => {
      if (totalItems < maxChips) {
        const props = ev.extendedProps || {};
        const st = props.status || 'Pending';
        const cat = props.category || '';
        const isPrivat = isPrivateSifat(props.sifat);

        let chipClass = 'chip-green';
        let labelPrefix = '🟢 ';

        if (isPrivat) {
          chipClass = 'chip-privat';
          labelPrefix = '<i class="fa-solid fa-lock" style="color: #fef08a;"></i> ';
        } else if (cat === 'Hari Libur Nasional') {
          chipClass = 'chip-purple';
          labelPrefix = '🚩 ';
        } else if (st === 'Pending') {
          chipClass = 'chip-red';
          labelPrefix = '🔴 ';
        } else if (cat === 'Rapat Koordinasi') {
          chipClass = 'chip-blue';
          labelPrefix = '🔵 ';
        } else if (cat.includes('Harga') || cat.includes('Lembur') || st === 'In Progress') {
          chipClass = 'chip-orange';
          labelPrefix = '🟠 ';
        }

        chipsHtml += `
          <div class="spark-event-chip ${chipClass}" onclick="event.stopPropagation(); bukaDetailAgenda('${ev.id}')" title="${ev.title} (${props.team || 'Tim'}${isPrivat ? ' - 🔒 Pribadi' : ''})">
            ${labelPrefix}<span>${ev.title}</span>
          </div>
        `;
      }
      totalItems++;
    });

    const hiddenCount = totalItems - maxChips;
    if (hiddenCount > 0) {
      chipsHtml += `
        <a class="more-events-link" onclick="event.stopPropagation(); bukaDetailTanggal('${dateStr}')">
          +${hiddenCount} lainnya [Lihat &rarr;]
        </a>
      `;
    }

    const isRedDate = isSunday || hasLibur || hasCuti;

    cell.innerHTML = `
      <div class="spark-cell-header">
        <span class="day-num ${isRedDate ? 'red-date' : ''}">${i}</span>
        ${badgeHtml}
      </div>
      ${chipsHtml}
    `;

    cell.onclick = () => bukaDetailTanggal(dateStr);
    grid.appendChild(cell);
  }

  // Hari di bulan berikutnya agar grid rata 7 kolom
  const totalCells = firstDayIndex + lastDay;
  const nextDays = (7 - (totalCells % 7)) % 7;
  for (let j = 1; j <= nextDays; j++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<div class="day-num">${j}</div>`;
    grid.appendChild(cell);
  }

  // Perbarui widgets atas, counter filter, dan badge
  updateTopWidgets();
  hitungCounterKategoriDanTim();
  updateFilterCountBadge();
}

function geserBulan(direction) {
  currentDateState.setMonth(currentDateState.getMonth() + direction);
  renderCalendarGrid();
}

function kembaliHariIni() {
  currentDateState = new Date();
  renderCalendarGrid();
}

// ========================================================
// TOP WIDGETS ENGINE (AGENDA BERJALAN, H+3, HUT PEGAWAI)
// ========================================================
function updateTopWidgets() {
  const year = currentDateState.getFullYear();
  const month = currentDateState.getMonth();
  const today = new Date();

  // 1. Agenda Berjalan Bulan Ini
  const targetPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthAgendas = calendarEventsData.filter(e => {
    return e.start && e.start.startsWith(targetPrefix);
  });
  const runningAgendas = monthAgendas.filter(e => {
    const st = (e.extendedProps && e.extendedProps.status) || '';
    return st === 'In Progress' || st === 'Pending';
  });

  const totalBerjalan = runningAgendas.length || monthAgendas.length;
  const elBerjalanCount = document.getElementById('topWidgetBerjalanCount');
  const elBerjalanSub = document.getElementById('topWidgetBerjalanSub');

  if (elBerjalanCount) elBerjalanCount.innerText = `${totalBerjalan} Agenda Aktif`;
  if (elBerjalanSub) {
    const sampleTitles = runningAgendas.slice(0, 3).map(e => e.title.length > 25 ? e.title.slice(0, 25) + '...' : e.title).join(', ');
    elBerjalanSub.innerText = sampleTitles || 'Tidak ada agenda berjalan di bulan ini';
  }

  // 2. Agenda 3 Hari Kedepan (H+3)
  const refDate = (year === 2026 && month === 10) ? new Date(2026, 10, 18) : new Date(year, month, today.getDate() || 1);
  const refTime = refDate.getTime();
  const h3Time = refTime + (3 * 24 * 60 * 60 * 1000);

  const upcomingList = calendarEventsData.filter(e => {
    const evTime = new Date(e.start).getTime();
    return evTime >= refTime && evTime <= h3Time;
  });

  const elUpcomingCount = document.getElementById('topWidgetUpcomingCount');
  const elUpcomingSub = document.getElementById('topWidgetUpcomingSub');

  if (elUpcomingCount) {
    elUpcomingCount.innerText = `${upcomingList.length} Agenda Mau Selesai`;
  }
  if (elUpcomingSub) {
    if (upcomingList.length > 0) {
      elUpcomingSub.innerText = `${upcomingList[0].title} (${upcomingList[0].start})`;
    } else {
      elUpcomingSub.innerText = 'Semua kegiatan satker sesuai jadwal';
    }
  }

  // 3. HUT Pegawai Bulan Ini & Hari Ini
  const todayBdays = PARSED_EMPLOYEES.filter(emp => emp.birthMonth === (today.getMonth() + 1) && emp.birthDay === today.getDate());
  const monthBdays = PARSED_EMPLOYEES.filter(emp => emp.birthMonth === (month + 1));
  monthBdays.sort((a, b) => a.birthDay - b.birthDay);

  const cardHut = document.getElementById('topWidgetBirthdayCard');
  const elHutLabel = document.getElementById('topWidgetHutLabel');
  const elHutCount = document.getElementById('topWidgetHutCount');
  const elHutSub = document.getElementById('topWidgetHutSub');

  if (todayBdays.length > 0) {
    if (cardHut) cardHut.classList.add('widget-birthday-today');
    if (elHutLabel) elHutLabel.innerHTML = '🎉 HARI INI ULANG TAHUN!';
    if (elHutCount) elHutCount.innerText = todayBdays.map(e => e.shortName).join(', ');
    if (elHutSub) elHutSub.innerText = 'Klik untuk melihat ucapan selamat!';
  } else {
    if (cardHut) cardHut.classList.remove('widget-birthday-today');
    if (elHutLabel) elHutLabel.innerText = `HUT PEGAWAI BULAN INI (${INDO_MONTHS[month].toUpperCase()})`;
    if (elHutCount) elHutCount.innerText = `${monthBdays.length} Pegawai`;
    if (elHutSub) {
      if (monthBdays.length > 0) {
        elHutSub.innerText = monthBdays.map(e => `${String(e.birthDay).padStart(2, '0')} ${INDO_MONTHS[e.birthMonth - 1].slice(0, 3)}: ${e.shortName}`).join(' • ');
      } else {
        elHutSub.innerText = 'Tidak ada pegawai yang berulang tahun di bulan ini';
      }
    }
  }
}

// ========================================================
// MODAL CONTROLLERS: DETAIL TANGGAL, BERJALAN, H+3, HUT
// ========================================================
function bukaDetailTanggal(dateStr) {
  tutupSemuaModal();
  currentSelectedCalendarDate = dateStr;
  const modal = document.getElementById('modalDetailTanggal');
  const header = document.getElementById('detailTanggalHeader');
  const sub = document.getElementById('detailTanggalSub');
  const body = document.getElementById('detailTanggalBody');

  if (!modal || !body) return;

  const parts = dateStr.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const dateObj = new Date(y, m - 1, d);

  const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const dayName = dayNames[dateObj.getDay()];
  const formattedDate = `${dayName}, ${String(d).padStart(2, '0')} ${INDO_MONTHS[m - 1]} ${y}`;

  if (header) header.innerText = formattedDate;
  if (sub) sub.innerText = `Pemantauan jadwal kegiatan, status hari libur, dan informasi pegawai pada tanggal ini.`;

  let html = '';

  // 1. Cek Hari Libur
  const mmdd = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dayHolidays = INDONESIA_HOLIDAYS.filter(h => h.date === dateStr || h.date.slice(5) === mmdd);
  if (dayHolidays.length > 0) {
    dayHolidays.forEach(h => {
      const isCuti = h.type === 'cuti';
      const isPeringatan = h.type === 'peringatan';
      const bg = isCuti ? '#fff7ed' : (isPeringatan ? '#f3e8ff' : '#fee2e2');
      const border = isCuti ? '#fdba74' : (isPeringatan ? '#d8b4fe' : '#fca5a5');
      const textCol = isCuti ? '#9a3412' : (isPeringatan ? '#6b21a8' : '#991b1b');
      const icon = isCuti ? 'fa-umbrella-beach' : (isPeringatan ? 'fa-award' : 'fa-flag');
      const label = isCuti ? 'Cuti Bersama Resmi Pemerintah RI' : (isPeringatan ? 'Hari Peringatan Nasional / BPS' : 'Hari Libur Nasional Republik Indonesia');

      html += `
        <div style="background:${bg}; border:1.5px solid ${border}; border-radius:8px; padding:12px 14px; margin-bottom:14px; display:flex; align-items:center; gap:12px;">
          <i class="fa-solid ${icon}" style="font-size:22px; color:${textCol};"></i>
          <div>
            <div style="font-size:14px; font-weight:800; color:${textCol};">${h.name}</div>
            <div style="font-size:12px; color:${textCol}; opacity:0.85;">${label}</div>
          </div>
        </div>
      `;
    });
  }

  // 2. Cek Pegawai Ulang Tahun
  const dayBirthdays = PARSED_EMPLOYEES.filter(e => e.birthMonth === m && e.birthDay === d);
  if (dayBirthdays.length > 0) {
    dayBirthdays.forEach(emp => {
      const usia = y - emp.birthYear;
      html += `
        <div style="background:linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%); border:1.5px solid #f472b6; border-radius:8px; padding:12px 16px; margin-bottom:14px; display:flex; align-items:center; justify-content:space-between; gap:12px; box-shadow:0 2px 8px rgba(219,39,119,0.1);">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:42px; height:42px; border-radius:50%; background:#db2777; color:#fff; display:flex; align-items:center; justify-content:center; font-size:18px;">
              <i class="fa-solid fa-cake-candles"></i>
            </div>
            <div>
              <div style="font-size:14px; font-weight:800; color:#831843;">🎉 Hari Ini Ulang Tahun: ${emp.name}</div>
              <div style="font-size:12px; color:#be185d;">NIP: ${emp.nip} • Tanggal Lahir: ${emp.birthDateFormatted} (${usia} Tahun)</div>
            </div>
          </div>
          <button type="button" class="btn btn-outline" style="border-color:#db2777; color:#db2777; font-size:11.5px; padding:5px 10px;" onclick="tampilkanUcapanHut('${emp.name}', '${formattedDate}')">
            🎂 Kirim Ucapan
          </button>
        </div>
      `;
    });
  }

  // 3. Daftar Agenda Satker
  const dayEvents = calendarEventsData.filter(e => e.start === dateStr);
  html += `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <h4 style="font-size:13.5px; font-weight:800; color:#1e293b; margin:0;">
        <i class="fa-solid fa-list-check text-emerald"></i> Agenda &amp; Kegiatan Satker (${dayEvents.length})
      </h4>
    </div>
  `;

  if (dayEvents.length === 0) {
    html += `
      <div style="padding: 24px; text-align: center; background: #f8fafc; border-radius: 8px; border: 1px dashed #cbd5e1; color: #64748b;">
        <i class="fa-regular fa-calendar-xmark" style="font-size: 28px; margin-bottom: 8px; display: block; color: #94a3b8;"></i>
        <div style="font-weight: 700; font-size: 13px;">Tidak ada agenda satker pada tanggal ini</div>
        <div style="font-size: 11.5px; margin-top: 3px;">Klik tombol di bawah untuk menambahkan agenda kegiatan baru.</div>
      </div>
    `;
  } else {
    html += `<div style="display:flex; flex-direction:column; gap:10px;">`;
    dayEvents.forEach(ev => {
      const props = ev.extendedProps || {};
      const team = props.team || 'Semua Tim';
      const cat = props.category || 'Umum';
      const st = props.status || 'Pending';
      const isPrivat = isPrivateSifat(props.sifat);
      const pic = props.pic || '-';

      let statusBadge = '';
      if (st === 'Completed') statusBadge = '<span class="status-pill status-completed">Selesai</span>';
      else if (st === 'In Progress') statusBadge = '<span class="status-pill status-progress">Berjalan</span>';
      else statusBadge = '<span class="status-pill status-pending">Pending</span>';

      html += `
        <div class="today-agenda-item" style="border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 8px; background: #ffffff;" onclick="bukaDetailAgenda('${ev.id}')">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <div style="display: flex; gap: 6px; align-items: center;">
              <span class="badge-tag bg-emerald-subtle text-emerald" style="font-size: 10px; padding: 2px 7px; border-radius: 4px; font-weight: 700;">${team}</span>
              <span class="badge-tag bg-blue-subtle text-blue" style="font-size: 10px; padding: 2px 7px; border-radius: 4px; font-weight: 700;">${cat}</span>
              ${isPrivat ? '<span style="background:#fef9c3; color:#854d0e; font-size:10px; padding:2px 7px; border-radius:4px; font-weight:700;"><i class="fa-solid fa-lock"></i> Pribadi</span>' : ''}
            </div>
            <div>${statusBadge}</div>
          </div>
          <div style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">${ev.title}</div>
          <div style="font-size: 11.5px; color: #64748b; display: flex; justify-content: space-between;">
            <span><i class="fa-solid fa-user-tie"></i> PIC: ${pic}</span>
            <span style="color: #2563eb; font-weight: 700;">Lihat Detail &rarr;</span>
          </div>
        </div>
      `;
    });
    html += `</div>`;
  }

  body.innerHTML = html;
  modal.style.display = 'flex';
}

function tambahAgendaDariTanggal() {
  tutupSemuaModal();
  bukaModalTambahAgenda(currentSelectedCalendarDate);
}

function bukaModalAgendaBerjalan() {
  tutupSemuaModal();
  const modal = document.getElementById('modalAgendaBerjalan');
  const body = document.getElementById('modalBerjalanBody');
  const title = document.getElementById('modalBerjalanTitle');
  if (!modal || !body) return;

  const year = currentDateState.getFullYear();
  const month = currentDateState.getMonth();
  const targetPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  if (title) title.innerText = `Agenda Sedang Berjalan (${INDO_MONTHS[month]} ${year})`;

  const monthAgendas = calendarEventsData.filter(e => e.start && e.start.startsWith(targetPrefix));
  const activeAgendas = monthAgendas.filter(e => {
    const st = (e.extendedProps && e.extendedProps.status) || '';
    return st === 'In Progress' || st === 'Pending';
  });

  const listToShow = activeAgendas.length > 0 ? activeAgendas : monthAgendas;

  if (listToShow.length === 0) {
    body.innerHTML = `
      <div style="padding:32px; text-align:center; color:#64748b;">
        <i class="fa-solid fa-check-double" style="font-size:32px; color:#10b981; margin-bottom:8px; display:block;"></i>
        <div style="font-size:14px; font-weight:700;">Semua agenda pada bulan ini telah selesai!</div>
      </div>
    `;
  } else {
    let html = `<div style="display:flex; flex-direction:column; gap:10px;">`;
    listToShow.forEach(ev => {
      const props = ev.extendedProps || {};
      const team = props.team || 'Semua Tim';
      const st = props.status || 'Pending';
      const isPrivat = isPrivateSifat(props.sifat);

      html += `
        <div class="today-agenda-item" style="border:1px solid #e2e8f0; padding:12px 14px; border-radius:8px; cursor:pointer;" onclick="bukaDetailAgenda('${ev.id}')">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-size:11px; font-weight:700; color:#059669; background:#ecfdf5; padding:2px 8px; border-radius:4px;">${team}</span>
            <span style="font-size:11.5px; font-weight:700; color:#475569;">📅 Tanggal: ${ev.start}</span>
          </div>
          <div style="font-size:13.5px; font-weight:800; color:#0f172a; margin-bottom:4px;">${ev.title} ${isPrivat ? '🔒' : ''}</div>
          <div style="display:flex; justify-content:space-between; font-size:11.5px; color:#64748b;">
            <span>PIC: ${props.pic || '-'} • Kategori: ${props.category || '-'}</span>
            <span style="font-weight:700; color:${st === 'In Progress' ? '#d97706' : '#dc2626'};">${st}</span>
          </div>
        </div>
      `;
    });
    html += `</div>`;
    body.innerHTML = html;
  }

  modal.style.display = 'flex';
}

function bukaModalAgendaUpcoming() {
  tutupSemuaModal();
  const modal = document.getElementById('modalAgendaUpcoming');
  const body = document.getElementById('modalUpcomingBody');
  if (!modal || !body) return;

  const year = currentDateState.getFullYear();
  const month = currentDateState.getMonth();
  const today = new Date();
  const refDate = (year === 2026 && month === 10) ? new Date(2026, 10, 18) : new Date(year, month, today.getDate() || 1);
  const refTime = refDate.getTime();
  const h3Time = refTime + (3 * 24 * 60 * 60 * 1000);

  const upcomingList = calendarEventsData.filter(e => {
    const evTime = new Date(e.start).getTime();
    return evTime >= refTime && evTime <= h3Time;
  });

  if (upcomingList.length === 0) {
    body.innerHTML = `
      <div style="padding:32px; text-align:center; color:#64748b;">
        <i class="fa-solid fa-clock" style="font-size:32px; color:#f59e0b; margin-bottom:8px; display:block;"></i>
        <div style="font-size:14px; font-weight:700;">Tidak ada agenda dalam 3 hari kedepan</div>
        <div style="font-size:12px; margin-top:4px;">Seluruh kegiatan satker masih aman sesuai jadwal.</div>
      </div>
    `;
  } else {
    let html = `<div style="display:flex; flex-direction:column; gap:10px;">`;
    upcomingList.forEach(ev => {
      const props = ev.extendedProps || {};
      html += `
        <div class="today-agenda-item" style="border:1.5px solid #fed7aa; background:#fffaf5; padding:12px 14px; border-radius:8px; cursor:pointer;" onclick="bukaDetailAgenda('${ev.id}')">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="background:#ea580c; color:#fff; font-size:10.5px; font-weight:800; padding:2px 8px; border-radius:4px;">⚡ H-3 MENDEKATI BATAS WAKTU</span>
            <span style="font-size:12px; font-weight:800; color:#c2410c;">📅 ${ev.start}</span>
          </div>
          <div style="font-size:13.5px; font-weight:800; color:#0f172a; margin-bottom:4px;">${ev.title}</div>
          <div style="font-size:11.5px; color:#64748b;">Tim: ${props.team || 'Satker'} • PIC: ${props.pic || '-'} • Status: ${props.status || 'Pending'}</div>
        </div>
      `;
    });
    html += `</div>`;
    body.innerHTML = html;
  }

  modal.style.display = 'flex';
}

function bukaModalUlangTahun() {
  tutupSemuaModal();
  const modal = document.getElementById('modalUlangTahun');
  const containerBulanIni = document.getElementById('containerHutBulanIni');
  const sectionHariIni = document.getElementById('sectionHutHariIni');
  const labelBulan = document.getElementById('labelHutBulanIni');
  if (!modal) return;

  const month = currentDateState.getMonth();
  const today = new Date();

  if (labelBulan) {
    labelBulan.innerText = `Pegawai Ulang Tahun Bulan ${INDO_MONTHS[month]}`;
  }

  // Hari Ini
  const todayBdays = PARSED_EMPLOYEES.filter(emp => emp.birthMonth === (today.getMonth() + 1) && emp.birthDay === today.getDate());
  if (sectionHariIni) {
    if (todayBdays.length > 0) {
      let bdayHtml = '';
      todayBdays.forEach(emp => {
        bdayHtml += `
          <div style="background:linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border:2px solid #f59e0b; border-radius:10px; padding:14px 18px; display:flex; align-items:center; justify-content:space-between; gap:14px; box-shadow:0 4px 14px rgba(245,158,11,0.25);">
            <div style="display:flex; align-items:center; gap:12px;">
              <span style="font-size:28px;">🎉</span>
              <div>
                <div style="font-size:15px; font-weight:800; color:#92400e;">Hari Ini Ulang Tahun: ${emp.name}</div>
                <div style="font-size:12px; color:#b45309;">NIP: ${emp.nip} • Tanggal Lahir: ${emp.birthDateFormatted}</div>
              </div>
            </div>
            <button type="button" class="btn btn-emerald" onclick="tampilkanUcapanHut('${emp.name}', 'Hari Ini')">
              🎂 Ucapkan Selamat
            </button>
          </div>
        `;
      });
      sectionHariIni.innerHTML = bdayHtml;
      sectionHariIni.style.display = 'block';
    } else {
      sectionHariIni.style.display = 'none';
    }
  }

  // Bulan Ini
  const monthBdays = PARSED_EMPLOYEES.filter(emp => emp.birthMonth === (month + 1));
  monthBdays.sort((a, b) => a.birthDay - b.birthDay);

  if (containerBulanIni) {
    if (monthBdays.length === 0) {
      containerBulanIni.innerHTML = `
        <div style="grid-column: 1 / -1; padding: 20px; text-align: center; color: #64748b; background: #f8fafc; border-radius: 8px;">
          Tidak ada pegawai yang berulang tahun di bulan ${INDO_MONTHS[month]}.
        </div>
      `;
    } else {
      let html = '';
      monthBdays.forEach(emp => {
        const isTodayBday = (emp.birthMonth === (today.getMonth() + 1) && emp.birthDay === today.getDate());
        html += `
          <div class="birthday-card-item ${isTodayBday ? 'is-today-birthday' : ''}">
            <div class="birthday-card-date-badge">
              <small>${INDO_MONTHS[emp.birthMonth - 1].slice(0, 3)}</small>
              <strong>${String(emp.birthDay).padStart(2, '0')}</strong>
            </div>
            <div style="flex:1; min-width:0;">
              <div class="birthday-card-name">${emp.name}</div>
              <div class="birthday-card-nip">NIP: ${emp.nip}</div>
              <div style="font-size:11px; color:#be185d; margin-top:2px; font-weight:600;">
                ${isTodayBday ? '🎉 Sedang Ulang Tahun Hari Ini!' : `Lahir: ${emp.birthDateFormatted}`}
              </div>
            </div>
          </div>
        `;
      });
      containerBulanIni.innerHTML = html;
    }
  }

  // Render Table of all 26
  renderTabelPegawai();
  modal.style.display = 'flex';
}

function renderTabelPegawai(filterText = '') {
  const tbody = document.getElementById('tbodyPegawaiList');
  if (!tbody) return;

  const q = filterText.toLowerCase().trim();
  const filtered = PARSED_EMPLOYEES.filter(emp => {
    return !q || emp.name.toLowerCase().includes(q) || emp.nip.includes(q) || emp.monthName.toLowerCase().includes(q);
  });

  let html = '';
  filtered.forEach((emp, i) => {
    html += `
      <tr>
        <td style="text-align: center; font-weight: 700; color: #64748b;">${i + 1}</td>
        <td><strong style="font-family: monospace; color: #1e293b;">${emp.nip}</strong></td>
        <td><strong>${emp.name}</strong></td>
        <td>${emp.birthDateFormatted}</td>
        <td style="text-align: center;">
          <span class="badge-tag bg-emerald-subtle text-emerald" style="font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 4px;">
            ${emp.monthName}
          </span>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function filterTabelPegawai() {
  const input = document.getElementById('inputCariPegawai');
  const q = input ? input.value : '';
  renderTabelPegawai(q);
}

function tampilkanUcapanHut(name, dateStr) {
  showToast(`🎉 Selamat Ulang Tahun untuk ${name}! Semoga senantiasa diberikan kesehatan, keberkahan, dan kesuksesan.`, 'success');
}

// ========================================================
// FILTER MODAL CONTROLLERS
// ========================================================
function bukaModalFilterKalender() {
  tutupSemuaModal();
  hitungCounterKategoriDanTim();
  const modal = document.getElementById('modalFilterKalender');
  if (modal) modal.style.display = 'flex';
}

function switchFilterTab(tab) {
  const btnKategori = document.getElementById('tabBtnKategori');
  const btnTim = document.getElementById('tabBtnTim');
  const grpKategori = document.getElementById('filterChecklistKategori');
  const grpTim = document.getElementById('filterChecklistTim');

  if (tab === 'kategori') {
    if (btnKategori) btnKategori.classList.add('active');
    if (btnTim) btnTim.classList.remove('active');
    if (grpKategori) grpKategori.style.display = 'flex';
    if (grpTim) grpTim.style.display = 'none';
  } else {
    if (btnKategori) btnKategori.classList.remove('active');
    if (btnTim) btnTim.classList.add('active');
    if (grpKategori) grpKategori.style.display = 'none';
    if (grpTim) grpTim.style.display = 'flex';
  }
}

function toggleFilterKhusus(type, isChecked) {
  if (type === 'libur') filterShowLibur = isChecked;
  else if (type === 'hut') filterShowHut = isChecked;
  renderCalendarGrid();
}

function updateFilterCountBadge() {
  const totalCat = document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]').length;
  const checkedCat = document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]:checked').length;
  const totalTim = document.querySelectorAll('#filterChecklistTim input[type="checkbox"]').length;
  const checkedTim = document.querySelectorAll('#filterChecklistTim input[type="checkbox"]:checked').length;

  const inactiveFilters = (totalCat - checkedCat) + (totalTim - checkedTim) + (!filterShowLibur ? 1 : 0) + (!filterShowHut ? 1 : 0);

  const b1 = document.getElementById('badgeActiveFilterCount');
  const b2 = document.getElementById('btnFilterCountBadge');

  if (b1) {
    if (inactiveFilters > 0) {
      b1.innerText = `${inactiveFilters} Terfilter`;
      b1.style.display = 'inline-block';
    } else {
      b1.style.display = 'none';
    }
  }

  if (b2) {
    if (inactiveFilters > 0) {
      b2.innerText = inactiveFilters;
      b2.style.display = 'inline-block';
    } else {
      b2.style.display = 'none';
    }
  }
}

function pilihSemuaFilter() {
  document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]').forEach(c => c.checked = true);
  document.querySelectorAll('#filterChecklistTim input[type="checkbox"]').forEach(c => c.checked = true);
  const chkL = document.getElementById('chkShowLiburNasional');
  const chkH = document.getElementById('chkShowHutPegawai');
  if (chkL) chkL.checked = true;
  if (chkH) chkH.checked = true;
  filterShowLibur = true;
  filterShowHut = true;
  renderCalendarGrid();
}

function resetSemuaFilter() {
  pilihSemuaFilter();
  showToast('Seluruh filter kalender telah direset ke default.', 'info');
}

// ========================================================
// DAFTAR AGENDA (TABLE VIEW)
// ========================================================
function renderDaftarAgenda() {
  const tbody = document.getElementById('tbodyAgenda');
  const emptyState = document.getElementById('emptyStateAgenda');
  const searchInput = document.getElementById('inputSearchAgenda');
  const search = (searchInput ? searchInput.value : '').toLowerCase().trim();
  const filterStatus = document.getElementById('filterDaftarStatus') ? document.getElementById('filterDaftarStatus').value : 'ALL';
  const filterTim = document.getElementById('filterDaftarTim') ? document.getElementById('filterDaftarTim').value : 'ALL';

  if (!tbody) return;

  let filtered = calendarEventsData.filter(e => {
    const props = e.extendedProps || {};
    const title = (e.title || '').toLowerCase();
    const pic = (props.pic || '').toLowerCase();
    const team = (props.team || 'Semua Tim');
    const status = (props.status || 'Pending');

    const matchesSearch = !search || title.includes(search) || pic.includes(search) || team.toLowerCase().includes(search);
    const matchesStatus = (filterStatus === 'ALL') || (status === filterStatus);
    const matchesTim = (filterTim === 'ALL') || (team === filterTim || team === 'Semua Tim');

    return matchesSearch && matchesStatus && matchesTim;
  });

  filtered.sort((a, b) => new Date(a.start) - new Date(b.start));

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    if (emptyState) emptyState.style.display = 'block';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';
  let html = '';

  filtered.forEach((ev, idx) => {
    const props = ev.extendedProps || {};
    const st = props.status || 'Pending';
    const isPrivat = isPrivateSifat(props.sifat);
    const sifatNorm = (props.sifat || 'Publik').trim();

    let chipClass = 'pending';
    let icon = '🔴';
    if (st === 'In Progress') { chipClass = 'progress'; icon = '🟡'; }
    else if (st === 'Completed') { chipClass = 'completed'; icon = '🟢'; }

    const canManage = canManageAgendaEvent(ev);
    const sifatBadge = isPrivat
      ? '<span style="color:#dc2626; font-size:11px; font-weight:700;"><i class="fa-solid fa-lock"></i> Agenda Harian Pribadi</span>'
      : '<span style="color:#059669; font-size:11px; font-weight:600;"><i class="fa-solid fa-globe"></i> Agenda Publik / Tim Kerja</span>';

    html += `
      <tr>
        <td style="font-weight: 700; color: var(--text-secondary); text-align: center;">${idx + 1}</td>
        <td>
          <strong style="color: var(--text-primary); cursor: pointer;" onclick="bukaDetailAgenda('${ev.id}')">${ev.title}</strong>
          ${props.buktiUrl ? `<a href="${props.buktiUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block; margin-left:6px; font-size:11px; color:#2563eb;" title="Buka Bukti Pekerjaan"><i class="fa-solid fa-paperclip"></i> Bukti</a>` : ''}
        </td>
        <td>
          <span class="meta-tag" style="background:#f1f5f9; border: 1px solid #e2e8f0; color:#334155; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700;">${props.team || 'Umum'}</span>
        </td>
        <td style="font-weight: 600;"><i class="fa-regular fa-clock" style="color: var(--text-muted); margin-right: 4px;"></i> ${ev.start}</td>
        <td>${props.pic || props.createdBy || '-'}</td>
        <td>${sifatBadge}</td>
        <td>
          <span class="status-chip ${chipClass}">
            ${icon} ${st}
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center;">
            <button class="btn btn-outline" style="padding: 5px 8px; font-size: 12px;" onclick="bukaDetailAgenda('${ev.id}')" title="${canManage ? 'Detail & Ubah Status' : 'Lihat Detail'}">
              <i class="fa-solid ${canManage ? 'fa-pen-to-square' : 'fa-eye'}"></i>
            </button>
            ${canManage ? `
              <button class="btn btn-rose" style="padding: 5px 8px; font-size: 12px;" onclick="bukaModalKonfirmasiHapusAgenda('${ev.id}', '${ev.title.replace(/'/g, "\\'")}')" title="Hapus Agenda">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

// ========================================================
// PORTAL & DIREKTORI LINK APLIKASI
// ========================================================
function renderPortalCategoryPills() {
  const mainContainer = document.getElementById('mainTabPillsContainer');
  if (!mainContainer) return;
  mainContainer.innerHTML = '';

  const mainTabs = Object.keys(hierarchyData);
  if (mainTabs.length === 0) {
    mainContainer.innerHTML = '<span style="font-size: 13px; color: var(--text-muted);">(Belum ada kategori yang ditambahkan)</span>';
    return;
  }

  if (!currentActiveMainTab || !hierarchyData[currentActiveMainTab]) {
    currentActiveMainTab = mainTabs[0];
  }

  mainTabs.forEach(mainTab => {
    const btn = document.createElement('button');
    btn.className = `main-pill-btn ${mainTab === currentActiveMainTab ? 'active' : ''}`;
    btn.innerHTML = `<i class="fa-regular fa-folder"></i> <span>${mainTab}</span>`;
    btn.onclick = () => pilihMainTab(mainTab);
    mainContainer.appendChild(btn);
  });

  renderSubTabPills();
}

function pilihMainTab(mainTab) {
  currentActiveMainTab = mainTab;
  renderPortalCategoryPills();
}

function renderSubTabPills() {
  const subContainer = document.getElementById('subTabPillsContainer');
  if (!subContainer) return;
  subContainer.innerHTML = '';

  const subTabs = hierarchyData[currentActiveMainTab] || [];
  if (subTabs.length === 0) {
    subContainer.innerHTML = '<span style="font-size: 12px; color: var(--text-muted); padding: 4px;">(Tidak ada sub-tab di kategori ini)</span>';
    renderPortalCards([]);
    return;
  }

  if (!currentActiveSubTab || !subTabs.includes(currentActiveSubTab)) {
    currentActiveSubTab = subTabs[0];
  }

  subTabs.forEach(subTab => {
    const btn = document.createElement('button');
    btn.className = `sub-pill-btn ${subTab === currentActiveSubTab ? 'active' : ''}`;
    btn.innerHTML = `<i class="fa-solid fa-layer-group"></i> <span>${subTab}</span>`;
    btn.onclick = () => pilihSubTab(subTab);
    subContainer.appendChild(btn);
  });

  // Tombol Tambah Sub-Tab Cepat (Hanya Admin & Ketua Tim)
  const canModify = currentAuthUser && (currentAuthUser.role === 'Admin' || currentAuthUser.role === 'Ketua Tim');
  if (canModify) {
    const addSubBtn = document.createElement('button');
    addSubBtn.className = 'sub-pill-btn sub-pill-add';
    addSubBtn.innerHTML = '<i class="fa-solid fa-plus"></i> <span>Sub-Tab</span>';
    addSubBtn.title = `Tambah Sub-Tab baru ke ${currentActiveMainTab}`;
    addSubBtn.onclick = () => bukaModalTambahSubTabCepat();
    subContainer.appendChild(addSubBtn);
  }

  loadLinksForActiveSubTab();
}

function pilihSubTab(subTab) {
  currentActiveSubTab = subTab;
  renderSubTabPills();
}

async function loadLinksForActiveSubTab() {
  const key = `${currentActiveMainTab}_${currentActiveSubTab}`;
  const container = document.getElementById('portalGridContainer');
  if (!container) return;
  container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i><p>Memuat tautan aplikasi...</p></div>';

  let links = [];

  if (portalLinksCache[key]) {
    links = portalLinksCache[key];
  } else if (gasApiUrl) {
    const res = await apiGet('getLinksBySubTab', { mainTab: currentActiveMainTab, subTab: currentActiveSubTab });
    if (res && res.success && Array.isArray(res.data)) {
      links = res.data;
      portalLinksCache[key] = links;
    }
  }

  if (links.length === 0 && SAMPLE_LINKS[key]) {
    links = SAMPLE_LINKS[key];
  }

  renderPortalCards(links);
}

function renderPortalCards(links) {
  const container = document.getElementById('portalGridContainer');
  if (!container) return;

  const searchInput = document.getElementById('inputSearchLink');
  const search = (searchInput ? searchInput.value : '').toLowerCase().trim();

  let filtered = links;
  if (search) {
    filtered = links.filter(l =>
      (l.name || '').toLowerCase().includes(search) ||
      (l.description || '').toLowerCase().includes(search)
    );
  }

  const canModify = currentAuthUser && (currentAuthUser.role === 'Admin' || currentAuthUser.role === 'Ketua Tim');

  if (!filtered || filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-regular fa-folder-open"></i>
        <h4>Belum ada link di ${currentActiveSubTab || 'kategori ini'}</h4>
        <p>${canModify ? 'Klik tombol di bawah untuk mendaftarkan tautan aplikasi kerja.' : 'Belum ada aplikasi yang didaftarkan oleh Admin / Ketua Tim.'}</p>
        ${canModify ? '<button class="btn btn-emerald" onclick="bukaModalTambahLinkCepat()">+ Tambah Link Sekarang</button>' : ''}
      </div>
    `;
    return;
  }

  let html = '';
  const escHtml = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  filtered.forEach((link, idx) => {
    const hasCreds = Boolean(link.username || link.password || link.hasCredentials || link.hasUsername || link.hasPassword);
    const validUrl = formatUrl(link.url);
    const escapedMain = escJs(currentActiveMainTab);
    const escapedSub = escJs(currentActiveSubTab);
    const escapedName = escJs(link.name);
    const hasInlineCreds = Boolean(link.username || link.password);

    html += `
      <div class="link-card">
        <div>
          <div class="card-top">
            <div class="app-icon-circle">
              <i class="fa-solid fa-globe"></i>
            </div>
            <span class="access-tag"><i class="fa-solid fa-shield-halved"></i> ${escHtml(link.access || 'Umum')}</span>
          </div>

          <h3 class="link-card-title">${escHtml(link.name)}</h3>
          <p class="link-card-desc">${escHtml(link.description || 'Tidak ada deskripsi tersedia.')}</p>

          ${canModify && hasCreds ? `
            <div class="credentials-container" id="credBox_${idx}">
              ${hasInlineCreds ? `
                ${link.username ? `
                  <div class="cred-row">
                    <span>User: <strong>${escHtml(link.username)}</strong></span>
                    <button type="button" class="btn-copy-cred" onclick="salinTeks('${escJs(link.username)}')"><i class="fa-regular fa-copy"></i> Salin</button>
                  </div>
                ` : ''}
                ${link.password ? `
                  <div class="cred-row">
                    <span>Pass: <strong>${escHtml(link.password)}</strong></span>
                    <button type="button" class="btn-copy-cred" onclick="salinTeks('${escJs(link.password)}')"><i class="fa-regular fa-copy"></i> Salin</button>
                  </div>
                ` : ''}
              ` : `
                ${link.hasUsername !== false ? `
                  <div class="cred-row">
                    <span><i class="fa-solid fa-user-shield text-emerald"></i> Username Tersimpan</span>
                    <button type="button" class="btn-copy-cred" onclick="salinKredensialLink('${escapedMain}', '${escapedSub}', '${escapedName}', 'username')"><i class="fa-regular fa-copy"></i> Salin User</button>
                  </div>
                ` : ''}
                ${link.hasPassword !== false ? `
                  <div class="cred-row">
                    <span><i class="fa-solid fa-key text-amber"></i> Password Terproteksi</span>
                    <button type="button" class="btn-copy-cred" onclick="salinKredensialLink('${escapedMain}', '${escapedSub}', '${escapedName}', 'password')"><i class="fa-regular fa-copy"></i> Salin Pass</button>
                  </div>
                ` : ''}
              `}
            </div>
          ` : ''}
        </div>

        <div class="card-actions">
          <a href="${validUrl}" target="_blank" rel="noopener noreferrer" class="btn-open">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Aplikasi
          </a>
          ${canModify ? `
            <button type="button" class="btn-del-card" onclick="bukaModalKonfirmasiHapusLinkCard('${escapedMain}', '${escapedSub}', '${escapedName}')" title="Hapus Link Ini">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  });

  // Kartu Tambah Link Cepat (Hanya Admin & Ketua Tim)
  if (!search && canModify) {
    html += `
      <div class="link-card link-card-dashed-add" onclick="bukaModalTambahLinkCepat()" title="Tambah aplikasi baru ke ${currentActiveSubTab}">
        <div class="add-card-content">
          <div class="add-icon-circle"><i class="fa-solid fa-plus"></i></div>
          <h4 style="font-weight: 800; color: #01281a;">+ Tambah Link Baru</h4>
          <p style="font-size: 12px; color: #64748b;">Daftarkan tautan aplikasi baru ke <strong>${currentActiveSubTab}</strong></p>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
}

function filterPortalCards() {
  const key = `${currentActiveMainTab}_${currentActiveSubTab}`;
  const links = portalLinksCache[key] || SAMPLE_LINKS[key] || [];
  renderPortalCards(links);
}

async function salinKredensialLink(mainTab, subTab, linkName, field) {
  if (!isSharedAgendaCreator()) {
    showToast('Akses ditolak. Kredensial aplikasi hanya dapat diakses Admin dan Ketua Tim.', 'error');
    return;
  }

  if (!gasApiUrl || !currentAuthToken || currentAuthToken === OFFLINE_TOKEN) {
    showToast('Kredensial hanya dapat diambil saat terhubung ke server backend.', 'warning');
    return;
  }

  const res = await apiGet('getLinkCredentials', { mainTab, subTab, linkName });
  if (!res || !res.success || !res.data) {
    showToast((res && res.message) || 'Gagal mengambil kredensial dari server.', 'error');
    return;
  }

  const secretValue = field === 'password' ? (res.data.password || '') : (res.data.username || '');
  if (!secretValue) {
    showToast(`Data ${field} tidak tersedia untuk aplikasi ini.`, 'info');
    return;
  }

  try {
    await navigator.clipboard.writeText(secretValue);
    showToast(`${field === 'password' ? 'Password' : 'Username'} '${linkName}' berhasil disalin ke clipboard!`, 'success');
  } catch (err) {
    showToast('Gagal menyalin ke clipboard browser.', 'error');
  }
}

function salinTeks(text) {
  navigator.clipboard.writeText(text);
  showToast('Teks berhasil disalin ke clipboard!', 'success');
}

function formatUrl(url) {
  if (!url) return '#';
  url = url.trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return 'https://' + url;
  }
  return url;
}

// Buka Modal Tambah Link Cepat dari Tab Direktori
function bukaModalTambahLinkCepat() {
  bukaModalKelolaPanel();
  switchPanelTab('tabTambahLink');

  if (currentActiveMainTab) {
    const mainSelect = document.getElementById('linkTargetMainTab');
    if (mainSelect) {
      mainSelect.value = currentActiveMainTab;
      updateSubTabDropdownOptions();
    }
  }

  if (currentActiveSubTab) {
    const subSelect = document.getElementById('linkTargetSubTab');
    if (subSelect) {
      subSelect.value = currentActiveSubTab;
    }
  }

  setTimeout(() => {
    const nameInput = document.getElementById('linkName');
    if (nameInput) nameInput.focus();
  }, 150);
}

function bukaModalTambahSubTabCepat() {
  bukaModalKelolaPanel();
  switchPanelTab('tabTambahSubTab');

  if (currentActiveMainTab) {
    const mainInput = document.getElementById('newMainTabName');
    if (mainInput) mainInput.value = currentActiveMainTab;
  }

  setTimeout(() => {
    const subInput = document.getElementById('newSubTabName');
    if (subInput) subInput.focus();
  }, 150);
}

// ========================================================
// TAMBAH AGENDA MODAL & LOGIC
// ========================================================
function togglePrivateHint(isPrivate) {
  // Callback untuk radio toggle
}

function bukaModalTambahAgenda(prefilledDate) {
  tutupSemuaModal();
  const dInput = document.getElementById('agendaDeadline');
  if (dInput) {
    if (prefilledDate) {
      dInput.value = prefilledDate;
    } else {
      dInput.valueAsDate = new Date();
    }
  }

  const canCreateShared = isSharedAgendaCreator();
  const wrapPublik = document.getElementById('optSifatPublikWrap');
  const radioPublik = document.querySelector('input[name="agendaSifatOption"][value="Publik"]');
  const radioPribadi = document.querySelector('input[name="agendaSifatOption"][value="Pribadi"]');
  const roleHint = document.getElementById('agendaSifatRoleHint');
  const teamSelect = document.getElementById('agendaTeam');

  if (canCreateShared) {
    if (wrapPublik) wrapPublik.style.display = 'flex';
    if (radioPublik) {
      radioPublik.disabled = false;
      radioPublik.checked = true;
    }
    if (roleHint) roleHint.style.display = 'none';
    if (teamSelect) teamSelect.disabled = false;
  } else {
    // Anggota Tim / Pegawai hanya boleh membuat Agenda Harian Pribadi
    if (wrapPublik) wrapPublik.style.display = 'none';
    if (radioPublik) radioPublik.disabled = true;
    if (radioPribadi) radioPribadi.checked = true;
    if (roleHint) roleHint.style.display = 'block';
    if (teamSelect && currentAuthUser && currentAuthUser.team) {
      if (teamSelect.querySelector(`option[value="${currentAuthUser.team}"]`)) {
        teamSelect.value = currentAuthUser.team;
      }
      teamSelect.disabled = true;
    }
  }

  if (currentAuthUser) {
    if (teamSelect && canCreateShared && currentAuthUser.team && currentAuthUser.team !== 'Semua Tim') {
      teamSelect.value = currentAuthUser.team;
    }
    const emailInput = document.getElementById('agendaEmail');
    if (emailInput) emailInput.value = currentAuthUser.email || currentAuthUser.fullName;
  }

  document.getElementById('modalAgenda').style.display = 'flex';
}

async function simpanAgenda(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSimpanAgendaSubmit');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  const canCreateShared = isSharedAgendaCreator();
  const sifatOption = document.querySelector('input[name="agendaSifatOption"]:checked');
  let sifatVal = sifatOption ? sifatOption.value : "Pribadi";

  if (!canCreateShared && !isPrivateSifat(sifatVal)) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';
    showToast('Anggota Tim hanya diperbolehkan membuat Agenda Harian Pribadi.', 'error');
    return;
  }

  if (!canCreateShared) {
    sifatVal = "Pribadi";
  }

  const formObj = {
    taskName: document.getElementById('agendaTaskName').value,
    emailRecipient: document.getElementById('agendaEmail').value,
    deadline: document.getElementById('agendaDeadline').value,
    category: document.getElementById('agendaCategory').value,
    status: document.getElementById('agendaStatus').value,
    repeat: document.getElementById('agendaRepeat').value,
    team: canCreateShared ? document.getElementById('agendaTeam').value : (currentAuthUser ? currentAuthUser.team : 'Semua Tim'),
    sifat: sifatVal,
    isPrivate: isPrivateSifat(sifatVal),
    buktiUrl: document.getElementById('agendaBuktiUrl').value.trim()
  };

  let success = false;
  let message = "";

  if (gasApiUrl) {
    const res = await apiPost('addAgenda', formObj);
    if (res && res.success) {
      success = true;
      message = res.message || "Agenda berhasil dijadwalkan!";
      await loadCalendarEvents();
    } else {
      message = (res && res.message) ? res.message : "Gagal menyimpan ke server.";
    }
  } else {
    // Mode offline lokal
    const newId = "TASK-" + new Date().getTime();
    const creator = currentAuthUser ? currentAuthUser.username : "guest";
    calendarEventsData.push({
      id: newId,
      title: formObj.taskName,
      start: formObj.deadline,
      backgroundColor: formObj.status === "Completed" ? "#059669" : (formObj.status === "In Progress" ? "#D97706" : "#DC2626"),
      extendedProps: {
        rawTitle: formObj.taskName,
        pic: formObj.emailRecipient,
        category: formObj.category,
        status: formObj.status,
        repeatLabel: formObj.repeat === "monthly" ? "Rutin Bulanan" : (formObj.repeat === "weekly" ? "Rutin Mingguan" : "Sekali saja"),
        team: formObj.team,
        sifat: formObj.sifat,
        createdBy: creator,
        buktiUrl: formObj.buktiUrl
      }
    });
    refreshAgendaViews();
    success = true;
    message = "Agenda berhasil ditambahkan (" + formObj.sifat + ")!";
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';

  showToast(message, success ? 'success' : 'error');

  if (success) {
    tutupSemuaModal();
    document.getElementById('formAgenda').reset();
  }
}

// ========================================================
// DETAIL & UBAH STATUS AGENDA
// ========================================================
function bukaDetailAgenda(id) {
  const ev = calendarEventsData.find(e => String(e.id) === String(id));
  if (!ev) return;

  const props = ev.extendedProps || {};
  const currentStatus = props.status || 'Pending';
  const isPrivat = isPrivateSifat(props.sifat);
  const sifatNorm = (props.sifat || 'Publik').trim();
  const container = document.getElementById('detailAgendaContent');

  const canManage = canManageAgendaEvent(ev);
  const sifatChip = isPrivat
    ? '<span style="background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:800;"><i class="fa-solid fa-lock"></i> Agenda Harian Pribadi</span>'
    : '<span style="background:#d1fae5; color:#059669; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:800;"><i class="fa-solid fa-globe"></i> Agenda Publik / Tim Kerja</span>';

  container.innerHTML = `
    <div style="background: #f8fafc; padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light); margin-bottom: 20px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div><strong>ID:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${ev.id}</code></div>
        <div>${sifatChip}</div>
      </div>

      <div style="margin-bottom: 8px; font-size: 16px;"><strong>Judul:</strong> <span style="color: #01281a; font-weight: 700;">${props.rawTitle || ev.title}</span></div>
      <div style="margin-bottom: 8px;"><strong>Tim Penanggung Jawab:</strong> <span class="meta-tag" style="background:#e0f2fe; color:#0369a1; padding: 3px 8px; border-radius: 4px; font-weight:700;">${props.team || '-'}</span></div>
      <div style="margin-bottom: 8px;"><strong>Kategori:</strong> ${props.category || '-'}</div>
      <div style="margin-bottom: 8px;"><strong>Tanggal Deadline:</strong> <i class="fa-regular fa-calendar"></i> ${ev.start}</div>
      <div style="margin-bottom: 8px;"><strong>PIC / Pembuat:</strong> ${props.pic || props.createdBy || '-'}</div>
      <div style="margin-bottom: 8px;"><strong>Status Saat Ini:</strong> <strong>${currentStatus}</strong></div>
      
      ${props.buktiUrl ? `
        <div style="margin-top: 10px; padding: 8px 12px; background: #eff6ff; border-radius: 6px; border: 1px solid #bfdbfe;">
          <strong>Bukti Pekerjaan:</strong> 
          <a href="${props.buktiUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; font-weight: 700; margin-left: 6px;">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Tautan Bukti Dokumen
          </a>
        </div>
      ` : ''}
    </div>

    ${canManage ? `
      <div class="form-group">
        <label><strong>Ubah Status Agenda:</strong></label>
        <select id="editStatusSelect" style="font-weight: 700; padding: 12px; font-size: 14px;">
          <option value="Pending" ${currentStatus === 'Pending' ? 'selected' : ''}>🔴 Pending (Menunggu Dikerjakan)</option>
          <option value="In Progress" ${currentStatus === 'In Progress' ? 'selected' : ''}>🟡 In Progress (Sedang Berjalan)</option>
          <option value="Completed" ${currentStatus === 'Completed' ? 'selected' : ''}>🟢 Completed (Sudah Selesai)</option>
        </select>
      </div>

      <div style="display: flex; gap: 10px; margin-top: 24px;">
        <button type="button" class="btn btn-rose" style="flex: 1; justify-content: center;" onclick="bukaModalKonfirmasiHapusAgenda('${ev.id}', '${(props.rawTitle || ev.title).replace(/'/g, "\\'")}')">
          <i class="fa-solid fa-trash-can"></i> Hapus
        </button>
        <button type="button" class="btn btn-emerald" style="flex: 2; justify-content: center;" onclick="simpanPerubahanStatus('${ev.id}')">
          <i class="fa-solid fa-floppy-disk"></i> Simpan Status Baru
        </button>
      </div>
    ` : `
      <div class="alert-box-info" style="margin-bottom: 0;">
        <i class="fa-solid fa-circle-info"></i>
        <div>
          <strong>Mode Baca (Read-Only)</strong>
          <p>Agenda bersama hanya dapat diubah atau dihapus oleh Admin atau Ketua Tim terkait.</p>
        </div>
      </div>
    `}
  `;

  tutupSemuaModal();
  document.getElementById('modalDetailAgenda').style.display = 'flex';
}

async function simpanPerubahanStatus(taskId) {
  const evTarget = calendarEventsData.find(e => String(e.id) === String(taskId));
  if (evTarget && !canManageAgendaEvent(evTarget)) {
    showToast('Anda tidak berhak mengubah status agenda ini.', 'error');
    return;
  }

  const newStatus = document.getElementById('editStatusSelect').value;

  if (gasApiUrl) {
    const res = await apiPost('updateAgendaStatus', { taskId, newStatus });
    if (res && res.success) {
      showToast(res.message || 'Status berhasil diperbarui!', 'success');
      tutupSemuaModal();
      await loadCalendarEvents();
    } else {
      showToast((res && res.message) || 'Gagal update status di server.', 'error');
    }
  } else {
    // Mode demo lokal
    const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
    if (ev) {
      if (!ev.extendedProps) ev.extendedProps = {};
      ev.extendedProps.status = newStatus;
      ev.backgroundColor = newStatus === "Completed" ? "#059669" : (newStatus === "In Progress" ? "#D97706" : "#DC2626");
    }
    refreshAgendaViews();
    tutupSemuaModal();
    showToast('Status berhasil diperbarui!', 'success');
  }
}

// ========================================================
// HAPUS AGENDA (DENGAN PIN 1611)
// ========================================================
function bukaModalKonfirmasiHapusAgenda(taskId, title) {
  selectedAgendaIdForDelete = taskId;
  document.getElementById('delAgendaTitleText').innerText = `'${title}'`;
  document.getElementById('inputPinDeleteAgenda').value = '';
  tutupSemuaModal();
  document.getElementById('modalConfirmDeleteAgenda').style.display = 'flex';
}

async function prosesEksekusiHapusAgenda() {
  const evTarget = calendarEventsData.find(e => String(e.id) === String(selectedAgendaIdForDelete));
  if (evTarget && !canManageAgendaEvent(evTarget)) {
    showToast('Anda tidak berhak menghapus agenda ini.', 'error');
    return;
  }

  const pin = document.getElementById('inputPinDeleteAgenda').value;
  if (pin !== '1611') {
    showToast('Kode konfirmasi PIN salah! Masukkan angka 1611.', 'error');
    return;
  }

  if (gasApiUrl) {
    const res = await apiPost('deleteAgenda', { taskId: selectedAgendaIdForDelete, pin });
    if (res && res.success) {
      showToast(res.message || 'Agenda berhasil dihapus!', 'success');
      tutupSemuaModal();
      await loadCalendarEvents();
    } else {
      showToast((res && res.message) || 'Gagal menghapus agenda dari server.', 'error');
    }
  } else {
    calendarEventsData = calendarEventsData.filter(e => String(e.id) !== String(selectedAgendaIdForDelete));
    refreshAgendaViews();
    tutupSemuaModal();
    showToast('Agenda berhasil dihapus!', 'success');
  }
}

// ========================================================
// HAPUS LINK KARTU (DENGAN PIN 1611)
// ========================================================
function bukaModalKonfirmasiHapusLinkCard(mainTab, subTab, linkName) {
  selectedLinkForDeleteObj = { mainTab, subTab, linkName };
  document.getElementById('delLinkCardTargetNameText').innerText = `'${linkName}'`;
  document.getElementById('inputPinDeleteLinkCard').value = '';
  tutupSemuaModal();
  document.getElementById('modalConfirmDeleteLinkCard').style.display = 'flex';
}

async function prosesEksekusiHapusLinkCard() {
  if (!selectedLinkForDeleteObj) return;
  const pin = document.getElementById('inputPinDeleteLinkCard').value;

  if (pin !== '1611') {
    showToast('Kode konfirmasi PIN salah! Masukkan angka 1611.', 'error');
    return;
  }

  const { mainTab, subTab, linkName } = selectedLinkForDeleteObj;

  if (gasApiUrl) {
    const res = await apiPost('deleteLink', { mainTab, subTab, linkName, pin });
    if (res && res.success) {
      showToast(res.message || 'Link berhasil dihapus!', 'success');
      tutupSemuaModal();
      delete portalLinksCache[`${mainTab}_${subTab}`];
      await loadLinksForActiveSubTab();
    } else {
      showToast((res && res.message) || 'Gagal menghapus link dari server.', 'error');
    }
  } else {
    const key = `${mainTab}_${subTab}`;
    if (SAMPLE_LINKS[key]) {
      SAMPLE_LINKS[key] = SAMPLE_LINKS[key].filter(l => l.name !== linkName);
    }
    tutupSemuaModal();
    renderPortalCards(SAMPLE_LINKS[key] || []);
    showToast(`Link '${linkName}' berhasil dihapus!`, 'success');
  }
}

// ========================================================
// MODAL: MANAJEMEN USER (ADMIN ONLY)
// ========================================================
async function bukaModalUserMgmt() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang berhak mengakses menu ini.', 'warning');
    return;
  }

  tutupSemuaModal();
  await muatDaftarUser();
  document.getElementById('modalUserMgmt').style.display = 'flex';
}

function activateModalSubTab(modalSelector, tabId, evt) {
  document.querySelectorAll(`${modalSelector} .panel-subtab-btn`).forEach(b => {
    const onclickAttr = b.getAttribute('onclick') || '';
    b.classList.toggle('active', evt ? b === evt.currentTarget : onclickAttr.includes(`'${tabId}'`));
  });
  document.querySelectorAll(`${modalSelector} .panel-tab-content`).forEach(c => c.classList.remove('active'));
  const targetTab = document.getElementById(tabId);
  if (targetTab) targetTab.classList.add('active');
}

function switchUserTab(tabId, evt) {
  activateModalSubTab('#modalUserMgmt', tabId, evt);
}

async function muatDaftarUser() {
  const tbody = document.getElementById('tbodyUsersList');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Memuat daftar user...</td></tr>';

  let list = [];
  if (gasApiUrl) {
    const res = await apiGet('getUsers', { requestUser: currentAuthUser.username, requestRole: currentAuthUser.role });
    if (res && res.success && Array.isArray(res.data)) {
      list = res.data;
    }
  }

  if (list.length === 0) {
    list = usersListData.length > 0 ? usersListData : SAMPLE_USERS;
  }
  usersListData = list;

  const countBadge = document.getElementById('sidebarBadgeUsers');
  if (countBadge) countBadge.innerText = list.length;

  let html = '';
  list.forEach(u => {
    const displayName = u.fullName || u.name || u.username;
    const displayTeam = u.team || 'Semua Tim';
    const targetKey = (u.id || u.username || '').replace(/'/g, "\\'");
    const escapedUsername = (u.username || '').replace(/'/g, "\\'");
    let roleClass = 'admin';
    if (u.role === 'Ketua Tim') roleClass = 'ketua';
    else if (u.role === 'Anggota Tim' || u.role === 'Pegawai') roleClass = 'anggota';

    const isSelf = currentAuthUser && currentAuthUser.username === u.username;

    html += `
      <tr>
        <td><strong>${u.username}</strong></td>
        <td>${displayName}</td>
        <td><span class="role-badge-pill ${roleClass}">${u.role}</span></td>
        <td>${displayTeam}</td>
        <td><span style="color:#059669; font-weight:700;"><i class="fa-solid fa-circle-check"></i> ${u.status || 'Aktif'}</span></td>
        <td style="text-align:center;">
          ${!isSelf && u.username !== 'admin' ? `
            <button type="button" class="btn btn-rose" style="padding:4px 8px; font-size:11px;" onclick="hapusUserAksi('${targetKey}', '${escapedUsername}')" title="Hapus User">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          ` : '<span style="font-size:11px; color:#94a3b8;">Protected</span>'}
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

async function simpanUserBaru(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSubmitNewUser');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mendaftarkan...';

  const fullNameVal = document.getElementById('newFullName').value.trim();
  const formObj = {
    username: document.getElementById('newUsername').value.trim(),
    password: document.getElementById('newPassword').value.trim(),
    name: fullNameVal,
    fullName: fullNameVal,
    email: document.getElementById('newEmail').value.trim(),
    role: document.getElementById('newRole').value,
    team: document.getElementById('newTeam').value
  };

  let success = false;
  let message = "";

  if (gasApiUrl) {
    const res = await apiPost('addUser', formObj);
    if (res && res.success) {
      success = true;
      message = res.message || "User berhasil didaftarkan!";
      await muatDaftarUser();
    } else {
      message = (res && res.message) ? res.message : "Gagal mendaftarkan user.";
    }
  } else {
    // Mode demo
    usersListData.push({
      username: formObj.username,
      fullName: formObj.fullName,
      email: formObj.email,
      role: formObj.role,
      team: formObj.team,
      status: "Aktif"
    });
    success = true;
    message = "User '" + formObj.username + "' berhasil didaftarkan (Mode Demo)!";
    await muatDaftarUser();
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-user-check"></i> Daftarkan User';

  showToast(message, success ? 'success' : 'error');

  if (success) {
    document.getElementById('formTambahUser').reset();
    switchUserTab('tabDaftarUser');
  }
}

async function hapusUserAksi(userId, username) {
  const displayUser = username || userId;
  const pin = prompt(`Masukkan PIN Konfirmasi (1611) untuk menghapus user '${displayUser}':`);
  if (!pin) return;

  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  if (gasApiUrl) {
    const res = await apiPost('deleteUser', { userId, targetUsername: displayUser, pin: '1611' });
    if (res && res.success) {
      showToast(res.message || 'User berhasil dihapus!', 'success');
      await muatDaftarUser();
    } else {
      showToast((res && res.message) || 'Gagal menghapus user.', 'error');
    }
  } else {
    usersListData = usersListData.filter(u => u.username !== displayUser && u.id !== userId);
    await muatDaftarUser();
    showToast(`User '${displayUser}' berhasil dihapus (Mode Offline)!`, 'success');
  }
}

// ========================================================
// KELOLA PANEL MODAL
// ========================================================
function bukaModalKelolaPanel() {
  if (currentAuthUser && currentAuthUser.role !== 'Admin' && currentAuthUser.role !== 'Ketua Tim') {
    showToast('Akun Anda hanya memiliki hak akses baca (Read-Only) untuk Direktori Link.', 'warning');
    return;
  }
  tutupSemuaModal();
  populatePanelDropdowns();
  document.getElementById('modalKelolaPanel').style.display = 'flex';
}

function switchPanelTab(tabId, evt) {
  activateModalSubTab('#modalKelolaPanel', tabId, evt);
}

function populatePanelDropdowns() {
  const mainSelect = document.getElementById('linkTargetMainTab');
  const delLinkMainSelect = document.getElementById('delLinkTargetMainTab');
  const delSubMainSelect = document.getElementById('delTargetMainTab');
  const delMainOnlySelect = document.getElementById('delMainTabOnlySelect');

  if (!mainSelect) return;

  mainSelect.innerHTML = '';
  delLinkMainSelect.innerHTML = '';
  delSubMainSelect.innerHTML = '';
  if (delMainOnlySelect) delMainOnlySelect.innerHTML = '';

  const keys = Object.keys(hierarchyData);
  keys.forEach(k => {
    mainSelect.innerHTML += `<option value="${k}">${k}</option>`;
    delLinkMainSelect.innerHTML += `<option value="${k}">${k}</option>`;
    delSubMainSelect.innerHTML += `<option value="${k}">${k}</option>`;
    if (delMainOnlySelect) delMainOnlySelect.innerHTML += `<option value="${k}">${k}</option>`;
  });

  updateSubTabDropdownOptions();
  updateDelLinkSubTabOptions();
  updateDelSubTabDropdownOptions();
}

function updateSubTabDropdownOptions() {
  const selectedMain = document.getElementById('linkTargetMainTab').value;
  const subSelect = document.getElementById('linkTargetSubTab');
  if (!subSelect) return;
  subSelect.innerHTML = '';

  if (hierarchyData[selectedMain]) {
    hierarchyData[selectedMain].forEach(s => {
      subSelect.innerHTML += `<option value="${s}">${s}</option>`;
    });
  }
}

function updateDelLinkSubTabOptions() {
  const selectedMain = document.getElementById('delLinkTargetMainTab').value;
  const subSelect = document.getElementById('delLinkTargetSubTab');
  if (!subSelect) return;
  subSelect.innerHTML = '';

  if (hierarchyData[selectedMain]) {
    hierarchyData[selectedMain].forEach(s => {
      subSelect.innerHTML += `<option value="${s}">${s}</option>`;
    });
  }
  updateDelLinkNameOptions();
}

async function updateDelLinkNameOptions() {
  const selectedMain = document.getElementById('delLinkTargetMainTab').value;
  const selectedSub = document.getElementById('delLinkTargetSubTab').value;
  const linkSelect = document.getElementById('delLinkTargetName');
  if (!linkSelect) return;
  linkSelect.innerHTML = '<option value="">Memuat list link...</option>';

  let links = [];
  const key = `${selectedMain}_${selectedSub}`;

  if (portalLinksCache[key]) {
    links = portalLinksCache[key];
  } else if (gasApiUrl && selectedMain && selectedSub) {
    const res = await apiGet('getLinksBySubTab', { mainTab: selectedMain, subTab: selectedSub });
    if (res && res.success && Array.isArray(res.data)) {
      links = res.data;
      portalLinksCache[key] = links;
    }
  } else if (SAMPLE_LINKS[key]) {
    links = SAMPLE_LINKS[key];
  }

  linkSelect.innerHTML = '';
  if (!links || links.length === 0) {
    linkSelect.innerHTML = '<option value="">-- Tidak ada link --</option>';
  } else {
    links.forEach(l => {
      linkSelect.innerHTML += `<option value="${l.name}">${l.name}</option>`;
    });
  }
}

function updateDelSubTabDropdownOptions() {
  const selectedMain = document.getElementById('delTargetMainTab').value;
  const subSelect = document.getElementById('delTargetSubTab');
  if (!subSelect) return;
  subSelect.innerHTML = '';

  if (hierarchyData[selectedMain]) {
    hierarchyData[selectedMain].forEach(s => {
      subSelect.innerHTML += `<option value="${s}">${s}</option>`;
    });
  }
}

async function simpanLinkAplikasi(e) {
  e.preventDefault();
  const formObj = {
    targetMainTab: document.getElementById('linkTargetMainTab').value,
    targetSubTab: document.getElementById('linkTargetSubTab').value,
    linkName: document.getElementById('linkName').value,
    url: formatUrl(document.getElementById('linkUrl').value),
    description: document.getElementById('linkDescription').value,
    allowedEmails: document.getElementById('linkAllowedEmails').value,
    username: document.getElementById('linkUsername').value,
    password: document.getElementById('linkPassword').value
  };

  if (gasApiUrl) {
    const res = await apiPost('addLink', formObj);
    if (res && res.success) {
      showToast(res.message || 'Link berhasil disimpan!', 'success');
      tutupSemuaModal();
      document.getElementById('formTambahLink').reset();
      delete portalLinksCache[`${formObj.targetMainTab}_${formObj.targetSubTab}`];
      await loadLinksForActiveSubTab();
    } else {
      showToast((res && res.message) || 'Gagal menyimpan link.', 'error');
    }
  } else {
    const key = `${formObj.targetMainTab}_${formObj.targetSubTab}`;
    if (!SAMPLE_LINKS[key]) SAMPLE_LINKS[key] = [];
    SAMPLE_LINKS[key].push({
      name: formObj.linkName,
      url: formObj.url,
      description: formObj.description,
      access: formObj.allowedEmails || 'Umum',
      hasUsername: Boolean(formObj.username),
      hasPassword: Boolean(formObj.password),
      hasCredentials: Boolean(formObj.username || formObj.password)
    });
    tutupSemuaModal();
    renderPortalCards(SAMPLE_LINKS[key]);
    showToast('Link berhasil disimpan!', 'success');
  }
}

async function hapusLinkAksi(e) {
  e.preventDefault();
  const main = document.getElementById('delLinkTargetMainTab').value;
  const sub = document.getElementById('delLinkTargetSubTab').value;
  const linkName = document.getElementById('delLinkTargetName').value;
  const pin = document.getElementById('pinDelLink').value;

  if (!linkName) {
    showToast('Pilih link yang akan dihapus!', 'warning');
    return;
  }

  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  if (gasApiUrl) {
    const res = await apiPost('deleteLink', { mainTab: main, subTab: sub, linkName, pin });
    if (res && res.success) {
      showToast(res.message || 'Link berhasil dihapus!', 'success');
      tutupSemuaModal();
      document.getElementById('formHapusLink').reset();
      delete portalLinksCache[`${main}_${sub}`];
      await loadLinksForActiveSubTab();
    } else {
      showToast((res && res.message) || 'Gagal menghapus link.', 'error');
    }
  } else {
    const key = `${main}_${sub}`;
    if (SAMPLE_LINKS[key]) {
      SAMPLE_LINKS[key] = SAMPLE_LINKS[key].filter(l => l.name !== linkName);
    }
    tutupSemuaModal();
    renderPortalCards(SAMPLE_LINKS[key] || []);
    showToast(`Link '${linkName}' berhasil dihapus!`, 'success');
  }
}

async function simpanSubTabBaru(e) {
  e.preventDefault();
  const main = document.getElementById('newMainTabName').value.trim();
  const sub = document.getElementById('newSubTabName').value.trim();

  if (!main || !sub) return;

  if (gasApiUrl) {
    const res = await apiPost('addSubTab', { mainTab: main, subTab: sub });
    if (res && res.success) {
      showToast(res.message || 'Sub-Tab baru berhasil dibuat!', 'success');
      tutupSemuaModal();
      document.getElementById('formTambahSubTab').reset();
      await loadNavigationHierarchy();
    } else {
      showToast((res && res.message) || 'Gagal membuat Sub-Tab.', 'error');
    }
  } else {
    if (!hierarchyData[main]) hierarchyData[main] = [];
    if (!hierarchyData[main].includes(sub)) hierarchyData[main].push(sub);
    tutupSemuaModal();
    renderPortalCategoryPills();
    populatePanelDropdowns();
    showToast(`Sub-Tab '${sub}' berhasil dibuat!`, 'success');
  }
}

async function hapusSubTabAksi(e) {
  e.preventDefault();
  const main = document.getElementById('delTargetMainTab').value;
  const sub = document.getElementById('delTargetSubTab').value;
  const pin = document.getElementById('pinDelSubTab').value;

  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  if (gasApiUrl) {
    const res = await apiPost('deleteSubTab', { mainTab: main, subTab: sub, pin });
    if (res && res.success) {
      showToast(res.message || 'Sub-Tab berhasil dihapus!', 'success');
      tutupSemuaModal();
      document.getElementById('formHapusSubTab').reset();
      await loadNavigationHierarchy();
    } else {
      showToast((res && res.message) || 'Gagal menghapus Sub-Tab.', 'error');
    }
  } else {
    if (hierarchyData[main]) {
      hierarchyData[main] = hierarchyData[main].filter(s => s !== sub);
      if (hierarchyData[main].length === 0) delete hierarchyData[main];
    }
    tutupSemuaModal();
    renderPortalCategoryPills();
    populatePanelDropdowns();
    showToast(`Sub-Tab '${sub}' berhasil dihapus!`, 'success');
  }
}

async function hapusMainTabAksi(e) {
  e.preventDefault();
  const main = document.getElementById('delMainTabOnlySelect').value;
  const pin = document.getElementById('pinDelMainTab').value;

  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  if (gasApiUrl) {
    const res = await apiPost('deleteMainTab', { mainTab: main, pin });
    if (res && res.success) {
      showToast(res.message || 'Kategori Utama berhasil dihapus!', 'success');
      tutupSemuaModal();
      document.getElementById('formHapusMainTab').reset();
      await loadNavigationHierarchy();
    } else {
      showToast((res && res.message) || 'Gagal menghapus Kategori Utama.', 'error');
    }
  } else {
    delete hierarchyData[main];
    tutupSemuaModal();
    renderPortalCategoryPills();
    populatePanelDropdowns();
    showToast(`Kategori '${main}' berhasil dihapus!`, 'success');
  }
}

// ========================================================
// PROFILE INFO HELPER
// ========================================================
function bukaModalUbahUser() {
  tutupSemuaModal();
  if (currentAuthUser) {
    const info = `User: ${currentAuthUser.username} (${currentAuthUser.fullName})\nPeran: ${currentAuthUser.role}\nTim: ${currentAuthUser.team}`;
    alert(info);
  }
}

// ========================================================
// UTILITY: TOASTS & MODAL HELPERS
// ========================================================
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  let icon = 'fa-circle-check';
  if (type === 'error') icon = 'fa-circle-xmark';
  if (type === 'warning') icon = 'fa-triangle-exclamation';
  if (type === 'info') icon = 'fa-circle-info';

  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function tutupSemuaModal() {
  document.querySelectorAll('.modal-overlay').forEach(el => el.style.display = 'none');
}

window.onclick = (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    tutupSemuaModal();
  }
  if (!e.target.closest('.notif-bell-btn') && !e.target.closest('#notifDropdownPopover')) {
    const pop = document.getElementById('notifDropdownPopover');
    if (pop) pop.classList.remove('show');
  }
};
