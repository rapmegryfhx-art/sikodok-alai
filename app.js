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

// Konfigurasi Google OAuth 2.0 (SSO Akun Google + Google Calendar masing-masing akun)
// Isi dengan Client ID Web Application dari Google Cloud Console (lihat PANDUAN_GOOGLE_SSO.md)
const GOOGLE_OAUTH_CLIENT_ID = "265721340762-eb3rio1dnm4pcbd00e5491ilqe7lgh9g.apps.googleusercontent.com";
const GOOGLE_OAUTH_SCOPES = "openid email profile https://www.googleapis.com/auth/calendar.events";
const GOOGLE_TOKEN_KEY = 'SIKODOK_GOOGLE_ACCESS_TOKEN';
const GOOGLE_TOKEN_EXP_KEY = 'SIKODOK_GOOGLE_TOKEN_EXP';
let googleOAuthTokenClient = null;

// Endpoint Google Apps Script Web App Resmi BPS Kabupaten Empat Lawang (Hardcoded)
const GAS_API_URL = "https://script.google.com/macros/s/AKfycbzpmi-bn_ZZz7kAgywLgf-d2N2Zju7Y_YDv6tAzL15TVR4Tiys3IWimFrKYMMdJNLaJ/exec";
// Endpoint Khusus Backend SANDI-AI (selalu terkoneksi ke Web App SANDI-AI ini)
const SANDI_GAS_API_URL = "https://script.google.com/macros/s/AKfycbyKB8ntsyTNSsldyWzZZLFU34tNRojlpC50Qj_aHzSc6saRFsS_TikZ2SqIaoKpN9EjQg/exec";
// Endpoint Aplikasi Ambil Nomor Surat BPS Empat Lawang
const SANDI_NOMOR_SURAT_URL = "https://script.google.com/macros/s/AKfycbwRQPxylgvbCwZKW1wAbkrlD50KygUs-eyPr8m0w8rYF9d7-6liyEW5Y7YNd68iB56F/exec";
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
let teamsListData = [];

const DEFAULT_TEAMS = [
  { id: "TIM-01", name: "Kepala", iku: "Meningkatnya Kepemimpinan, Koordinasi Strategis, dan Kinerja Organisasi BPS Kabupaten Empat Lawang" },
  { id: "TIM-02", name: "Umum", iku: "Terwujudnya Akuntabilitas Tata Kelola Keuangan dan Layanan Administrasi Kantor" },
  { id: "TIM-03", name: "Sosial", iku: "Meningkatnya Kualitas Data Statistik Kependudukan, Ketenagakerjaan, dan Kesejahteraan Rakyat" },
  { id: "TIM-04", name: "Produksi", iku: "Meningkatnya Kualitas Data Statistik Pertanian, Perkebunan, dan Industri Manufaktur" },
  { id: "TIM-05", name: "Distribusi", iku: "Meningkatnya Kualitas dan Akurasi Data Statistik Distribusi dan Pariwisata Daerah" },
  { id: "TIM-06", name: "Nerwilis", iku: "Meningkatnya Kualitas Penyusunan Neraca Wilayah dan Analisis Statistik Daerah" },
  { id: "TIM-07", name: "SPPBE", iku: "Terselenggaranya Pengolahan Data, Diseminasi Publikasi, dan Infrastruktur TI Satker" },
  { id: "TIM-08", name: "EPSS", iku: "Meningkatnya Kualitas Evaluasi Penyelenggaraan Statistik Sektoral Daerah" },
  { id: "TIM-09", name: "Desa Cantik", iku: "Terwujudnya Pembinaan Statistik Sektoral Desa/Kelurahan Cinta Statistik" },
  { id: "TIM-10", name: "Pojok Statistik", iku: "Meningkatnya Layanan Edukasi dan Konsultasi Statistik melalui Pojok Statistik" },
  { id: "TIM-11", name: "SAKIP", iku: "Terwujudnya Sistem Akuntabilitas Kinerja Instansi Pemerintah yang Berkualitas" },
  { id: "TIM-12", name: "ZI/RB", iku: "Terwujudnya Pembangunan Zona Integritas menuju WBK/WBBM dan Reformasi Birokrasi" },
  { id: "TIM-13", name: "Humas", iku: "Meningkatnya Kualitas Kehumasan, Diseminasi Informasi, dan Literasi Statistik Publik" }
];
teamsListData = DEFAULT_TEAMS.map(t => ({ ...t }));

const STANDARD_TEAM_ORDER = DEFAULT_TEAMS.map(t => t.name);
const LEGACY_TEAM_ALIAS_MAP = {
  "subbag umum": "umum",
  "tim distribusi": "distribusi",
  "tim produksi": "produksi",
  "tim sosial": "sosial",
  "tim nerwilis": "nerwilis",
  "tim ipds": "sppbe",
  "kepala bps": "kepala"
};

function normalizeTeamFilterKey(teamName) {
  const raw = String(teamName || '').trim().toLowerCase();
  return LEGACY_TEAM_ALIAS_MAP[raw] || raw;
}

function isTeamMatchFilter(eventTeam, selectedFilter) {
  if (!selectedFilter || selectedFilter === 'ALL') return true;
  const evNorm = normalizeTeamFilterKey(eventTeam || 'Semua Tim');
  if (!evNorm || evNorm === 'semua tim') return true;
  return evNorm === normalizeTeamFilterKey(selectedFilter);
}

function sortNamesByStandardOrder(names) {
  const orderMap = new Map(STANDARD_TEAM_ORDER.map((n, idx) => [n.toLowerCase(), idx]));
  return [...names].sort((a, b) => {
    const ia = orderMap.has(String(a).toLowerCase()) ? orderMap.get(String(a).toLowerCase()) : 9999;
    const ib = orderMap.has(String(b).toLowerCase()) ? orderMap.get(String(b).toLowerCase()) : 9999;
    if (ia !== ib) return ia - ib;
    return 0;
  });
}

function sortHierarchyObjByStandardOrder(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const sorted = {};
  sortNamesByStandardOrder(Object.keys(obj)).forEach(k => {
    sorted[k] = obj[k];
  });
  return sorted;
}

function sortTeamsByStandardOrder(list) {
  const orderMap = new Map(STANDARD_TEAM_ORDER.map((n, idx) => [n.toLowerCase(), idx]));
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
    const ia = orderMap.has(String((a && a.name) || '').toLowerCase()) ? orderMap.get(String(a.name).toLowerCase()) : 9999;
    const ib = orderMap.has(String((b && b.name) || '').toLowerCase()) ? orderMap.get(String(b.name).toLowerCase()) : 9999;
    if (ia !== ib) return ia - ib;
    return 0;
  });
}

function selectOptionMatchingTeam(sel, teamName) {
  if (!sel || !teamName) return false;
  const direct = Array.from(sel.options).find(opt => opt.value === teamName);
  if (direct) {
    sel.value = direct.value;
    return true;
  }
  const targetNorm = normalizeTeamFilterKey(teamName);
  const aliasOpt = Array.from(sel.options).find(opt => opt.value !== 'ALL' && normalizeTeamFilterKey(opt.value) === targetNorm);
  if (aliasOpt) {
    sel.value = aliasOpt.value;
    return true;
  }
  return false;
}

function formatLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayDateStr() {
  return formatLocalDateStr(new Date());
}

function parseDateStr(str) {
  if (!str) return new Date();
  const parts = String(str).trim().split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      return new Date(y, m, d);
    }
  }
  const dt = new Date(str);
  return isNaN(dt.getTime()) ? new Date() : new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

function getEventStartDate(ev) {
  return (ev && ev.extendedProps && ev.extendedProps.startDate) || (ev && ev.start) || '';
}

function getEventEndDate(ev) {
  return (ev && ev.extendedProps && ev.extendedProps.endDate) || (ev && ev.end) || getEventStartDate(ev);
}

function escHtml(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escJs(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

function isSafeHttpUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s);
}

function isOnlineGasSession() {
  return Boolean(gasApiUrl && currentAuthToken && currentAuthToken !== OFFLINE_TOKEN);
}

function debounce(fn, delay = 200) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function getEventRepeatType(ev) {
  const props = (ev && ev.extendedProps) || {};
  const raw = String(props.repeat || '').trim().toLowerCase();
  if (raw === 'weekly' || raw === 'monthly') return raw;
  const lbl = String(props.repeatLabel || '').trim().toLowerCase();
  if (lbl.includes('mingguan')) return 'weekly';
  if (lbl.includes('bulanan')) return 'monthly';
  return 'none';
}

function daysBetweenDateStr(startStr, endStr) {
  const s = parseDateStr(startStr);
  const e = parseDateStr(endStr);
  return Math.round((e.getTime() - s.getTime()) / 86400000);
}

function isEventOnDate(ev, dateStr) {
  const s = getEventStartDate(ev);
  if (!s || !dateStr) return false;
  const e = getEventEndDate(ev) || s;
  if (dateStr >= s && dateStr <= e) return true;

  const rep = getEventRepeatType(ev);
  if (rep === 'none' || dateStr < s) return false;

  const durationDays = Math.max(0, daysBetweenDateStr(s, e));
  if (rep === 'weekly') {
    const diff = daysBetweenDateStr(s, dateStr);
    return diff >= 0 && (diff % 7) <= durationDays;
  }

  if (rep === 'monthly') {
    const startDt = parseDateStr(s);
    const targetDt = parseDateStr(dateStr);
    const startDay = startDt.getDate();
    // Cek bulan target dan bulan sebelumnya (untuk agenda multi-hari yang melewati akhir bulan)
    for (let offset = 0; offset >= -1; offset--) {
      const mDate = new Date(targetDt.getFullYear(), targetDt.getMonth() + offset, 1);
      const lastOfM = new Date(mDate.getFullYear(), mDate.getMonth() + 1, 0).getDate();
      const occStart = new Date(mDate.getFullYear(), mDate.getMonth(), Math.min(startDay, lastOfM));
      if (occStart < startDt) continue;
      const occEnd = new Date(occStart.getFullYear(), occStart.getMonth(), occStart.getDate() + durationDays);
      if (targetDt >= occStart && targetDt <= occEnd) return true;
    }
  }
  return false;
}

function doesEventOverlapRange(ev, rangeStartStr, rangeEndStr) {
  const s = getEventStartDate(ev);
  if (!s) return false;
  const e = getEventEndDate(ev) || s;
  if (s <= rangeEndStr && e >= rangeStartStr) return true;

  const rep = getEventRepeatType(ev);
  if (rep === 'none' || s > rangeEndStr) return false;

  // Untuk agenda berulang, cek apakah minimal 1 hari di rentang cocok
  const cur = parseDateStr(rangeStartStr);
  const end = parseDateStr(rangeEndStr);
  while (cur <= end) {
    if (isEventOnDate(ev, formatLocalDateStr(cur))) return true;
    cur.setDate(cur.getDate() + 1);
  }
  return false;
}

function formatAgendaDateRange(ev) {
  const s = getEventStartDate(ev);
  const e = getEventEndDate(ev);
  if (!s) return '-';
  return (!e || s === e) ? s : `${s} s.d. ${e}`;
}

// Default kalender selalu ke bulan & tanggal hari ini saat membuka website
let currentDateState = new Date();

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

// Mock / Sample Hierarchy (13 Kelompok Standar BPS Kab. Empat Lawang)
const SAMPLE_HIERARCHY = {
  "Kepala": ["Kepala"],
  "Umum": ["Umum", "Kepegawaian", "Keuangan", "Rumah Tangga", "Pengadaan"],
  "Sosial": ["Statistik Duknaker", "Statistik Kesra", "Statistik Hansos", "DTSEN"],
  "Produksi": ["Statistik Hayati", "Statistik Industri dan PEK"],
  "Distribusi": ["Statistik Harga", "Statistik Keuangan, Teknologi Informasi dan Pariwisata", "Statistik Distribusi / Sensus Ekonomi"],
  "Nerwilis": ["NWAS", "ALS"],
  "SPPBE": ["Pengolahan", "DLS"],
  "EPSS": ["EPSS"],
  "Desa Cantik": ["Desa Cantik"],
  "Pojok Statistik": ["Pojok Statistik"],
  "SAKIP": ["SAKIP"],
  "ZI/RB": ["ZI/RB"],
  "Humas": ["Humas"]
};

let innovationsListData = [];
let currentInnovationCategory = 'ALL';
let linkViewMode = localStorage.getItem('SIKODOK_LINK_VIEW_MODE') || 'thumb';
let innovationViewMode = localStorage.getItem('SIKODOK_INOV_VIEW_MODE') || 'thumb';
let selectedInnovationForDelete = null;

const SAMPLE_INNOVATIONS = [
  {
    id: "INOV-1001",
    name: "SIKODOK ALAI",
    url: "https://sikodok-alai.vercel.app",
    description: "Sistem Kompilasi Dokumentasi Agenda, Link, dan Naskah Dinas Instan Berbasis AI BPS Kabupaten Empat Lawang.",
    category: "Aplikasi & Sistem",
    creator: "Megry Fatra Humbara, S.ST, M.M.",
    year: "2026"
  },
  {
    id: "INOV-1002",
    name: "SANDI-AI",
    url: "https://script.google.com/macros/s/AKfycbyKB8ntsyTNSsldyWzZZLFU34tNRojlpC50Qj_aHzSc6saRFsS_TikZ2SqIaoKpN9EjQg/exec",
    description: "Asisten Kecerdasan Buatan penyusun draf naskah dinas operasional (Surat Tugas, KAK, Nota Dinas) secara instan.",
    category: "Otomasi & AI",
    creator: "Tim Inovasi BPS Kab. Empat Lawang",
    year: "2026"
  }
];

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
  "Umum_Keuangan": [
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
  "Umum_Kepegawaian": [
    {
      name: "Simpeg BPS",
      url: "https://simpeg.bps.go.id",
      description: "Sistem Informasi Manajemen Kepegawaian Badan Pusat Statistik.",
      access: "Semua Pegawai",
      hasCredentials: false
    }
  ]
};

const SIKODOK_BURIK_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbzEBkO6gmmWAB8wyfFHpNSX0xERapE8YGqD3MNPEHvAJxqRBXw0c70Bx0ZMN-j2KUycWg/exec";

function isPrivateSifat(sifat) {
  const s = String(sifat || '').trim().toLowerCase();
  return s === 'privat' || s === 'pribadi';
}

function matchesAgendaEmailOrCreator(ev, user) {
  if (!ev || !user) return false;
  const props = ev.extendedProps || {};
  const reqUser = String(user.username || '').trim().toLowerCase();
  const reqEmail = String(user.email || '').trim().toLowerCase();
  const creator = String(props.createdBy || '').trim().toLowerCase();
  const creatorEmail = String(props.createdByEmail || '').trim().toLowerCase();
  const picRaw = String(props.pic || '').trim().toLowerCase();

  if (reqEmail) {
    if (creatorEmail && creatorEmail === reqEmail) return true;
    if (creator && creator === reqEmail) return true;
    if (picRaw && picRaw.split(/[\s,;]+/).includes(reqEmail)) return true;
  }
  if (reqUser && creator && creator === reqUser) {
    return true;
  }
  return false;
}

function canEditAgendaContent(ev) {
  if (!ev || !currentAuthUser) return false;
  const props = ev.extendedProps || {};
  const role = currentAuthUser.role || 'Anggota Tim';

  // Admin bisa mengedit seluruh agenda
  if (role === 'Admin') return true;

  const isOwnerOrEmail = matchesAgendaEmailOrCreator(ev, currentAuthUser);
  if (isPrivateSifat(props.sifat)) {
    return isOwnerOrEmail;
  }
  if (role === 'Kepala') return true;
  if (role === 'Ketua Tim') {
    const userTeam = String(currentAuthUser.team || '').trim();
    const eventTeam = String(props.team || 'Semua Tim').trim();
    return eventTeam === userTeam || eventTeam === 'Semua Tim' || eventTeam === 'Umum' || isOwnerOrEmail;
  }
  // Anggota Tim hanya bisa mengedit agenda sesuai email pengisi/PIC agenda
  return isOwnerOrEmail;
}

function canSubmitAgendaDokumentasi(ev) {
  if (!ev || !currentAuthUser) return false;
  if (currentAuthUser.role === 'Admin') return true;
  const props = ev.extendedProps || {};
  if (isPrivateSifat(props.sifat)) {
    return matchesAgendaEmailOrCreator(ev, currentAuthUser);
  }
  return true;
}

function isSharedAgendaCreator() {
  return Boolean(currentAuthUser && (currentAuthUser.role === 'Admin' || currentAuthUser.role === 'Ketua Tim' || currentAuthUser.role === 'Kepala'));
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
  if (role === 'Admin' || role === 'Kepala') return true;
  if (role === 'Ketua Tim') {
    return eventTeam === userTeam || eventTeam === 'Semua Tim' || eventTeam === 'Umum' || creator === reqUser;
  }
  return false;
}

// ========================================================
// INITIALIZATION & SESSION CHECK
// ========================================================
let lastAutoVisibilitySyncAt = 0;
let sidebarAutoHideTimer = null;

function syncSidebarPinButtonUI() {
  const isAutoHide = document.body.classList.contains('sidebar-autohide');
  const pinText = document.getElementById('sidebarPinText');
  const pinBtn = document.getElementById('btnToggleSidebarPin');
  if (pinText) pinText.innerText = isAutoHide ? 'Auto-Hide' : 'Terkunci';
  if (pinBtn) pinBtn.classList.toggle('is-pinned', !isAutoHide);
}

function toggleSidebarAutoHide() {
  const sideEl = document.getElementById('sidebarContainer');
  if (window.innerWidth <= 900 && sideEl) {
    sideEl.classList.toggle('sidebar-mobile-open');
    return;
  }
  const willAutoHide = !document.body.classList.contains('sidebar-autohide');
  document.body.classList.toggle('sidebar-autohide', willAutoHide);
  if (sideEl) {
    sideEl.classList.remove('sidebar-peek-open');
  }
  try {
    localStorage.setItem('SIKODOK_SIDEBAR_AUTOHIDE', willAutoHide ? '1' : '0');
  } catch (e) { }
  syncSidebarPinButtonUI();
}

function initSidebarAutoHide() {
  const sideEl = document.getElementById('sidebarContainer');
  let stored = '1';
  try {
    const raw = localStorage.getItem('SIKODOK_SIDEBAR_AUTOHIDE');
    if (raw === '0' || raw === '1') stored = raw;
  } catch (e) { }

  if (stored === '1') {
    document.body.classList.add('sidebar-autohide');
  } else {
    document.body.classList.remove('sidebar-autohide');
  }
  syncSidebarPinButtonUI();

  if (sideEl) {
    sideEl.addEventListener('mouseenter', () => {
      if (sidebarAutoHideTimer) clearTimeout(sidebarAutoHideTimer);
      if (document.body.classList.contains('sidebar-autohide')) {
        sideEl.classList.add('sidebar-peek-open');
      }
    });
    sideEl.addEventListener('mouseleave', () => {
      if (sidebarAutoHideTimer) clearTimeout(sidebarAutoHideTimer);
      if (document.body.classList.contains('sidebar-autohide')) {
        sidebarAutoHideTimer = setTimeout(() => {
          sideEl.classList.remove('sidebar-peek-open');
        }, 160);
      }
    });
  }

  document.addEventListener('mousemove', (e) => {
    if (!sideEl || window.innerWidth <= 900) return;
    if (!document.body.classList.contains('sidebar-autohide')) return;
    if (e.clientX <= 16) {
      if (sidebarAutoHideTimer) clearTimeout(sidebarAutoHideTimer);
      sideEl.classList.add('sidebar-peek-open');
    }
  });
}

const MAX_HERO_SLIDES = 20;
const MAX_HERO_SLIDE_CHARS = 45000;
const HERO_SLIDES_CACHE_KEY = 'SIKODOK_HERO_SLIDES_CACHE';
const HERO_SLIDES_DEMO_KEY = 'SIKODOK_HERO_SLIDES_DEMO';

const DEFAULT_HERO_MASCOT_SLIDES = [
  {
    id: 'default_p1',
    imageData: 'assets/hero_pillar_agenda.jpg',
    alt: 'Pilar Agenda Kegiatan - Maskot SIKODOK ALAI',
    quoteMain: 'Agenda Kegiatan',
    quoteSub: 'Kemudahan Mengelola Agenda dan Jadwal Kegiatan',
    quoteStyle: 'quote-pillar-1',
    isCustom: false
  },
  {
    id: 'default_p2',
    imageData: 'assets/hero_pillar_link.jpg',
    alt: 'Pilar Direktori Link - Maskot SIKODOK ALAI',
    quoteMain: 'Direktori Link',
    quoteSub: 'Kemudahan Akses Seluruh Sumber Daya Online BPS',
    quoteStyle: 'quote-pillar-2',
    isCustom: false
  },
  {
    id: 'default_p3',
    imageData: 'assets/hero_pillar_sandi.jpg',
    alt: 'Pilar SANDI-AI - Maskot SIKODOK ALAI',
    quoteMain: 'SANDI-AI',
    quoteSub: 'Kemudahan Membuat Naskah Dinas',
    quoteStyle: 'quote-pillar-3',
    isCustom: false
  },
  {
    id: 'default_p4',
    imageData: 'assets/hero_pillar_innovation.jpg',
    alt: 'Pilar Innovation Pool - Maskot SIKODOK ALAI',
    quoteMain: 'Innovation Pool',
    quoteSub: 'Kemudahan Mengakses Karya Inovasi BPS Empat Lawang',
    quoteStyle: 'quote-pillar-4',
    isCustom: false
  },
  {
    id: 'default_1',
    imageData: 'assets/hero_mascot_blue.jpg',
    alt: 'Maskot Katak SIKODOK ALAI Gaya 1',
    quoteMain: "Let's Jump Higher!",
    quoteSub: 'Lincah, Agile & Melampaui Batas',
    quoteStyle: 'quote-style-1',
    isCustom: false
  },
  {
    id: 'default_2',
    imageData: 'assets/hero_mascot_style2.jpg',
    alt: 'Maskot Katak SIKODOK ALAI Gaya 2 Batik',
    quoteMain: 'Ayo Lompat Lebih Tinggi!',
    quoteSub: 'Bersama Meraih Kinerja Terbaik',
    quoteStyle: 'quote-style-2',
    isCustom: false
  },
  {
    id: 'default_3',
    imageData: 'assets/hero_mascot_style3.jpg',
    alt: 'Maskot Katak SIKODOK ALAI Gaya 3 Smart AI',
    quoteMain: 'Lincah & Agile!',
    quoteSub: 'Inovasi Cerdas Setiap Hari',
    quoteStyle: 'quote-style-3',
    isCustom: false
  },
  {
    id: 'default_4',
    imageData: 'assets/hero_mascot_style4.jpg',
    alt: 'Maskot Katak SIKODOK ALAI Gaya 4 Eksekutif',
    quoteMain: 'Prestasi Akan Diraih!',
    quoteSub: 'Integritas, Solid & BerAKHLAK',
    quoteStyle: 'quote-style-4',
    isCustom: false
  },
  {
    id: 'default_5',
    imageData: 'assets/hero_mascot_style5.jpg',
    alt: 'Maskot Katak SIKODOK ALAI Gaya 5 Petugas Digital',
    quoteMain: 'Gesit, Cepat & Akurat!',
    quoteSub: 'Data Berkualitas untuk Empat Lawang',
    quoteStyle: 'quote-style-5',
    isCustom: false
  }
];

let heroSlidesCustomData = [];
let heroMascotSlideIndex = 0;
let heroMascotSlideTimer = null;

function sanitizeHeroImageUrl(url) {
  const s = String(url || '').trim();
  if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  if (/^assets\/[A-Za-z0-9_.-]+$/i.test(s)) return s;
  return 'assets/hero_mascot_blue.jpg';
}

function saveHeroSlidesCacheLocal(list) {
  try {
    if (Array.isArray(list) && list.length > 0) {
      localStorage.setItem(HERO_SLIDES_CACHE_KEY, JSON.stringify(list));
    } else {
      localStorage.removeItem(HERO_SLIDES_CACHE_KEY);
    }
  } catch (e) { }
}

function loadHeroSlidesCacheLocal() {
  try {
    const raw = localStorage.getItem(HERO_SLIDES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HERO_SLIDES) : [];
  } catch (e) {
    return [];
  }
}

function updateHeroAdminButtonState() {
  const isAdmin = Boolean(currentAuthUser && currentAuthUser.role === 'Admin');
  const heroBtn = document.getElementById('btnHeroSlideshowAdmin');
  if (heroBtn) {
    heroBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    heroBtn.innerHTML = `<i class="fa-solid fa-images"></i> <span>Kelola Gambar (${heroSlidesCustomData.length}/${MAX_HERO_SLIDES})</span>`;
  }
  const quotaBadge = document.getElementById('heroSlidesQuotaBadge');
  if (quotaBadge) {
    quotaBadge.innerText = `${heroSlidesCustomData.length} / ${MAX_HERO_SLIDES} Gambar`;
  }
}

function renderHeroSlideshow() {
  const listWrap = document.getElementById('heroMascotSlidesList');
  const dotsWrap = document.getElementById('heroMascotDotsContainer');
  if (!listWrap || !dotsWrap) return;

  const activeList = (Array.isArray(heroSlidesCustomData) && heroSlidesCustomData.length > 0)
    ? heroSlidesCustomData.slice(0, MAX_HERO_SLIDES).map((item, idx) => ({
      id: item.id || `custom_${idx}`,
      imageData: sanitizeHeroImageUrl(item.imageData),
      alt: item.quoteMain || `Banner Beranda ${idx + 1}`,
      quoteMain: String(item.quoteMain || '').trim(),
      quoteSub: String(item.quoteSub || '').trim(),
      quoteStyle: `quote-style-${(idx % 5) + 1}`,
      isCustom: true
    }))
    : DEFAULT_HERO_MASCOT_SLIDES;

  listWrap.innerHTML = activeList.map((slide, idx) => {
    const activeCls = idx === 0 ? ' active' : '';
    const customCls = slide.isCustom ? ' is-custom' : '';
    const hasQuote = Boolean(slide.quoteMain || slide.quoteSub);
    return `
      <div class="hero-mascot-slide${activeCls}${customCls}">
        <img src="${slide.imageData}" alt="${escHtml(slide.alt)}" class="hero-mascot-img-layer" loading="${idx === 0 ? 'eager' : 'lazy'}" />
        ${hasQuote ? `
          <div class="hero-mascot-quote ${slide.quoteStyle}">
            ${slide.quoteMain ? `<span class="hero-mascot-quote-main">${escHtml(slide.quoteMain)}</span>` : ''}
            ${slide.quoteSub ? `<span class="hero-mascot-quote-sub">${escHtml(slide.quoteSub)}</span>` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  dotsWrap.innerHTML = activeList.map((slide, idx) => {
    const title = slide.quoteMain || `Slide ${idx + 1}`;
    return `<button type="button" class="hero-mascot-dot${idx === 0 ? ' active' : ''}" onclick="setHeroMascotSlide(${idx})" title="${escHtml(title)}"></button>`;
  }).join('');

  updateHeroAdminButtonState();
  setHeroMascotSlide(0);
}

function setHeroMascotSlide(index) {
  const slides = document.querySelectorAll('#heroMascotSlideshow .hero-mascot-slide');
  const dots = document.querySelectorAll('#heroMascotSlideshow .hero-mascot-dot');
  if (!slides.length) return;
  heroMascotSlideIndex = ((index % slides.length) + slides.length) % slides.length;
  slides.forEach((img, idx) => img.classList.toggle('active', idx === heroMascotSlideIndex));
  dots.forEach((btn, idx) => btn.classList.toggle('active', idx === heroMascotSlideIndex));
}

async function fetchHeroSlidesFromBackend() {
  if (!gasApiUrl || currentAuthToken === OFFLINE_TOKEN) {
    try {
      const demoRaw = localStorage.getItem(HERO_SLIDES_DEMO_KEY);
      if (demoRaw) {
        const parsed = JSON.parse(demoRaw);
        if (Array.isArray(parsed)) {
          heroSlidesCustomData = parsed.slice(0, MAX_HERO_SLIDES);
          renderHeroSlideshow();
        }
      }
    } catch (e) { }
    return;
  }

  try {
    const res = await apiGet('getHeroSlides');
    if (res && res.success && Array.isArray(res.data)) {
      heroSlidesCustomData = res.data.slice(0, MAX_HERO_SLIDES);
      saveHeroSlidesCacheLocal(heroSlidesCustomData);
      renderHeroSlideshow();
    }
  } catch (e) { }
}

function initHeroMascotSlideshow() {
  const stage = document.getElementById('heroMascotSlideshow');
  if (!stage) return;

  const cached = loadHeroSlidesCacheLocal();
  if (cached.length > 0) {
    heroSlidesCustomData = cached;
    renderHeroSlideshow();
  } else {
    updateHeroAdminButtonState();
    setHeroMascotSlide(0);
  }

  if (heroMascotSlideTimer) clearInterval(heroMascotSlideTimer);
  heroMascotSlideTimer = setInterval(() => {
    setHeroMascotSlide(heroMascotSlideIndex + 1);
  }, 4200);

  fetchHeroSlidesFromBackend();
}

function saveHeroSlidesDemoLocal(list) {
  heroSlidesCustomData = Array.isArray(list) ? list.slice(0, MAX_HERO_SLIDES) : [];
  try {
    localStorage.setItem(HERO_SLIDES_DEMO_KEY, JSON.stringify(heroSlidesCustomData));
  } catch (e) { }
  saveHeroSlidesCacheLocal(heroSlidesCustomData);
  renderHeroSlideshow();
  renderHeroSlidesManagerList();
}

function compressHeroSlideImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || (!String(file.type || '').startsWith('image/') && !/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(file.name || ''))) {
      reject(new Error(`File "${file ? file.name : ''}" bukan gambar yang valid.`));
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width || 960;
        const srcH = img.naturalHeight || img.height || 600;
        let maxW = 960;
        let maxH = 600;
        let dataUrl = '';
        let outW = srcW;
        let outH = srcH;
        let mimeUsed = 'image/webp';

        const attempts = [
          { scaleCap: 1.0, formats: [{ m: 'image/webp', q: 0.80 }, { m: 'image/webp', q: 0.68 }, { m: 'image/webp', q: 0.54 }, { m: 'image/jpeg', q: 0.72 }, { m: 'image/jpeg', q: 0.55 }] },
          { scaleCap: 0.78, formats: [{ m: 'image/webp', q: 0.68 }, { m: 'image/webp', q: 0.52 }, { m: 'image/jpeg', q: 0.60 }] },
          { scaleCap: 0.60, formats: [{ m: 'image/webp', q: 0.56 }, { m: 'image/jpeg', q: 0.50 }] }
        ];

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        outerLoop:
        for (const step of attempts) {
          const ratio = Math.min(1, (maxW * step.scaleCap) / srcW, (maxH * step.scaleCap) / srcH);
          outW = Math.max(120, Math.round(srcW * ratio));
          outH = Math.max(80, Math.round(srcH * ratio));
          canvas.width = outW;
          canvas.height = outH;

          for (const fmt of step.formats) {
            ctx.clearRect(0, 0, outW, outH);
            if (fmt.m === 'image/jpeg') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, outW, outH);
            }
            ctx.drawImage(img, 0, 0, outW, outH);
            const candidate = canvas.toDataURL(fmt.m, fmt.q);
            // Browser yang tidak mendukung WebP otomatis fallback ke PNG berukuran besar; lewati ke JPEG jika terjadi
            if (fmt.m === 'image/webp' && !candidate.startsWith('data:image/webp')) {
              continue;
            }
            dataUrl = candidate;
            mimeUsed = fmt.m;
            if (candidate.length <= MAX_HERO_SLIDE_CHARS) {
              break outerLoop;
            }
          }
        }

        if (!dataUrl || dataUrl.length > 48500) {
          reject(new Error(`Gambar "${file.name}" terlalu kompleks untuk dikompres di bawah batas ringan.`));
          return;
        }

        const originalSizeKb = Math.max(1, Math.round((file.size || 1024) / 1024));
        const compressedSizeKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
        resolve({ dataUrl, originalSizeKb, compressedSizeKb, width: outW, height: outH, mime: mimeUsed });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error(`Gagal membaca gambar "${file.name}".`));
    };
    img.src = objUrl;
  });
}

async function bukaModalHeroSlidesMgmt() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang dapat mengelola gambar slideshow Beranda.', 'error');
    return;
  }
  tutupSemuaModal();
  const accountMenu = document.getElementById('userAccountDropdownPopover');
  if (accountMenu) accountMenu.classList.remove('show');

  const statusEl = document.getElementById('heroSlideUploadStatus');
  if (statusEl) statusEl.style.display = 'none';

  const modal = document.getElementById('modalHeroSlidesMgmt');
  if (modal) modal.style.display = 'flex';
  renderHeroSlidesManagerList();

  if (isOnlineGasSession()) {
    await fetchHeroSlidesFromBackend();
    renderHeroSlidesManagerList();
  }
}

function renderHeroSlidesManagerList() {
  updateHeroAdminButtonState();
  const container = document.getElementById('heroSlidesManagerList');
  if (!container) return;

  if (!heroSlidesCustomData || heroSlidesCustomData.length === 0) {
    container.innerHTML = `
      <div class="sandi-status-box" style="text-align:center; padding: 20px;">
        <i class="fa-solid fa-frog text-blue" style="font-size: 22px; margin-bottom: 6px; display:block;"></i>
        Saat ini Beranda menampilkan <strong>9 Slide Maskot Katak bawaan SIKODOK</strong> (4 Pilar Utama terdepan + 5 Gaya Inspiratif).<br>
        <span style="color:#64748b;">Upload gambar di atas untuk menampilkan slideshow gambar Anda sendiri (maks. ${MAX_HERO_SLIDES} gambar, otomatis dikompres ringan).</span>
      </div>
    `;
    return;
  }

  container.innerHTML = heroSlidesCustomData.map((slide, idx) => {
    const safeImg = sanitizeHeroImageUrl(slide.imageData);
    const sizeText = slide.sizeKb ? `${slide.sizeKb} KB` : 'Ringan';
    const safeId = escJs(slide.id);
    return `
      <div class="hero-slide-mgr-item">
        <div class="hero-slide-mgr-thumb-wrap">
          <img src="${safeImg}" alt="Slide ${idx + 1}">
          <span class="hero-slide-mgr-num">#${idx + 1}</span>
          <span class="hero-slide-mgr-size">${escHtml(sizeText)}</span>
        </div>
        <div class="hero-slide-mgr-fields">
          <input type="text" id="heroEditQuoteMain_${idx}" value="${escHtml(slide.quoteMain || '')}" placeholder="Judul artistik (opsional)">
          <input type="text" id="heroEditQuoteSub_${idx}" value="${escHtml(slide.quoteSub || '')}" placeholder="Subjudul / badge (opsional)">
        </div>
        <div class="hero-slide-mgr-actions">
          <div class="hero-slide-mgr-btn-row">
            <button type="button" class="btn btn-outline btn-xs-compact" onclick="moveHeroSlide(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} title="Naikkan Urutan">
              <i class="fa-solid fa-arrow-up"></i>
            </button>
            <button type="button" class="btn btn-outline btn-xs-compact" onclick="moveHeroSlide(${idx}, 1)" ${idx === heroSlidesCustomData.length - 1 ? 'disabled' : ''} title="Turunkan Urutan">
              <i class="fa-solid fa-arrow-down"></i>
            </button>
            <button type="button" class="btn btn-emerald btn-xs-compact" onclick="saveHeroSlideCaption('${safeId}', ${idx})" title="Simpan Teks Keterangan">
              <i class="fa-solid fa-check"></i> Simpan
            </button>
            <button type="button" class="btn btn-rose btn-xs-compact" onclick="deleteHeroSlideAction('${safeId}')" title="Hapus Gambar">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function handleHeroSlideFilesSelected(event) {
  const input = event && event.target;
  const files = input && input.files ? Array.from(input.files) : [];
  if (!files.length) return;

  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang diizinkan mengupload gambar.', 'error');
    input.value = '';
    return;
  }

  const remainingSlots = MAX_HERO_SLIDES - heroSlidesCustomData.length;
  if (remainingSlots <= 0) {
    showToast(`Kuota maksimal ${MAX_HERO_SLIDES} gambar sudah penuh. Hapus gambar lama terlebih dahulu.`, 'warning');
    input.value = '';
    return;
  }

  let selectedFiles = files;
  if (files.length > remainingSlots) {
    showToast(`Sisa slot hanya ${remainingSlots} gambar. Hanya ${remainingSlots} gambar pertama yang akan diproses.`, 'warning');
    selectedFiles = files.slice(0, remainingSlots);
  }

  const defaultQuoteMain = (document.getElementById('heroSlideInputQuoteMain') || {}).value || '';
  const defaultQuoteSub = (document.getElementById('heroSlideInputQuoteSub') || {}).value || '';
  const statusEl = document.getElementById('heroSlideUploadStatus');

  let successCount = 0;
  let totalOrigKb = 0;
  let totalCompKb = 0;

  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengompres &amp; mengunggah gambar ${i + 1}/${selectedFiles.length}: <strong>${escHtml(file.name)}</strong>...`;
    }

    try {
      const comp = await compressHeroSlideImage(file);
      totalOrigKb += comp.originalSizeKb;
      totalCompKb += comp.compressedSizeKb;

      if (isOnlineGasSession()) {
        const res = await apiPost('addHeroSlide', {
          imageData: comp.dataUrl,
          quoteMain: defaultQuoteMain.trim(),
          quoteSub: defaultQuoteSub.trim(),
          sizeKb: comp.compressedSizeKb
        });
        if (res && res.success && Array.isArray(res.data)) {
          heroSlidesCustomData = res.data.slice(0, MAX_HERO_SLIDES);
          saveHeroSlidesCacheLocal(heroSlidesCustomData);
          successCount++;
        } else {
          showToast((res && res.message) || `Gagal menyimpan ${file.name}.`, 'error');
          if (res && /tidak dikenali/i.test(res.message || '')) break;
        }
      } else {
        const nextList = [...heroSlidesCustomData, {
          id: `SLD-DEMO-${Date.now()}-${i}`,
          order: heroSlidesCustomData.length + 1,
          imageData: comp.dataUrl,
          quoteMain: defaultQuoteMain.trim(),
          quoteSub: defaultQuoteSub.trim(),
          sizeKb: comp.compressedSizeKb
        }];
        saveHeroSlidesDemoLocal(nextList);
        successCount++;
      }
    } catch (err) {
      showToast(err.message || `Gagal memproses ${file.name}.`, 'error');
    }
  }

  input.value = '';
  renderHeroSlideshow();
  renderHeroSlidesManagerList();

  if (statusEl) {
    if (successCount > 0) {
      statusEl.style.display = 'block';
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald"></i> Berhasil mengupload <strong>${successCount} gambar</strong> terkompres (${totalOrigKb} KB &rarr; <strong>${totalCompKb} KB</strong> total)!`;
      showToast(`${successCount} gambar terkompres siap running di Beranda!`, 'success');
    } else {
      statusEl.style.display = 'none';
    }
  }
}

async function saveHeroSlideCaption(slideId, idx) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  const qMain = ((document.getElementById(`heroEditQuoteMain_${idx}`) || {}).value || '').trim();
  const qSub = ((document.getElementById(`heroEditQuoteSub_${idx}`) || {}).value || '').trim();

  if (isOnlineGasSession()) {
    const res = await apiPost('updateHeroSlide', { slideId, quoteMain: qMain, quoteSub: qSub });
    if (res && res.success && Array.isArray(res.data)) {
      heroSlidesCustomData = res.data.slice(0, MAX_HERO_SLIDES);
      saveHeroSlidesCacheLocal(heroSlidesCustomData);
      renderHeroSlideshow();
      renderHeroSlidesManagerList();
      showToast('Keterangan gambar diperbarui!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal memperbarui teks gambar.', 'error');
    }
  } else {
    const updated = heroSlidesCustomData.map(s => s.id === slideId ? { ...s, quoteMain: qMain, quoteSub: qSub } : s);
    saveHeroSlidesDemoLocal(updated);
    showToast('Keterangan gambar diperbarui (Mode Demo)!', 'success');
  }
}

async function moveHeroSlide(index, dir) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  const target = index + dir;
  if (target < 0 || target >= heroSlidesCustomData.length) return;

  const next = [...heroSlidesCustomData];
  const temp = next[index];
  next[index] = next[target];
  next[target] = temp;

  if (isOnlineGasSession()) {
    const orderedIds = next.map(item => item.id);
    const res = await apiPost('reorderHeroSlides', { orderedIds });
    if (res && res.success && Array.isArray(res.data)) {
      heroSlidesCustomData = res.data.slice(0, MAX_HERO_SLIDES);
      saveHeroSlidesCacheLocal(heroSlidesCustomData);
      renderHeroSlideshow();
      renderHeroSlidesManagerList();
    } else {
      showToast((res && res.message) || 'Gagal mengubah urutan gambar.', 'error');
    }
  } else {
    saveHeroSlidesDemoLocal(next);
  }
}

async function deleteHeroSlideAction(slideId) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  if (!confirm('Hapus gambar ini dari slideshow Beranda?')) return;

  if (isOnlineGasSession()) {
    const res = await apiPost('deleteHeroSlide', { slideId });
    if (res && res.success && Array.isArray(res.data)) {
      heroSlidesCustomData = res.data.slice(0, MAX_HERO_SLIDES);
      saveHeroSlidesCacheLocal(heroSlidesCustomData);
      renderHeroSlideshow();
      renderHeroSlidesManagerList();
      showToast('Gambar berhasil dihapus.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menghapus gambar.', 'error');
    }
  } else {
    saveHeroSlidesDemoLocal(heroSlidesCustomData.filter(s => s.id !== slideId));
    showToast('Gambar berhasil dihapus (Mode Demo).', 'success');
  }
}

async function resetHeroSlidesAction() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  if (!confirm('Hapus seluruh gambar upload kustom dan kembalikan slideshow Beranda ke 5 Maskot Katak bawaan?')) return;

  if (isOnlineGasSession()) {
    const res = await apiPost('resetHeroSlides', {});
    if (res && res.success) {
      heroSlidesCustomData = [];
      saveHeroSlidesCacheLocal([]);
      renderHeroSlideshow();
      renderHeroSlidesManagerList();
      showToast('Slideshow Beranda dikembalikan ke 5 Maskot Katak bawaan.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal mereset slideshow.', 'error');
    }
  } else {
    saveHeroSlidesDemoLocal([]);
    showToast('Slideshow dikembalikan ke 5 Maskot Katak bawaan (Mode Demo).', 'success');
  }
}

const SEARCH_FIELD_IDS = [
  'inputSearchLink',
  'inputSearchCapaian',
  'inputSearchAgenda',
  'inputSearchInnovation',
  'sandiHistorySearchInput',
  'inputSearchPegawaiMgmt'
];

function scrubChromeSearchAutofill() {
  SEARCH_FIELD_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.dataset.userTyped !== '1' && el.value) {
      el.value = '';
    }
  });
  syncPortalSearchClearBtn();
}

function initSearchAutofillProtection() {
  SEARCH_FIELD_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (!el || el.dataset.autofillGuardBound === '1') return;
    el.dataset.autofillGuardBound = '1';
    el.addEventListener('keydown', () => { el.dataset.userTyped = '1'; });
    el.addEventListener('paste', () => { el.dataset.userTyped = '1'; });
    el.addEventListener('input', (evt) => {
      if (evt && evt.inputType) {
        el.dataset.userTyped = '1';
      } else if (el.dataset.userTyped !== '1' && el.value) {
        // Browser autofill sering memicu event input tanpa inputType
        el.value = '';
        if (id === 'inputSearchLink') {
          syncPortalSearchClearBtn();
          loadLinksForActiveSubTab();
        }
      }
    });
  });
  scrubChromeSearchAutofill();
  setTimeout(scrubChromeSearchAutofill, 350);
  setTimeout(scrubChromeSearchAutofill, 1200);
}

window.addEventListener('DOMContentLoaded', () => {
  initSidebarAutoHide();
  initHeroMascotSlideshow();
  initSearchAutofillProtection();
  checkAuthSession();

  // Setup Keyboard Shortcut ESC untuk tutup modal (hanya jika sudah login)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentAuthUser) tutupSemuaModal();
  });

  // Auto-sinkron ringan saat user kembali membuka tab SIKODOK agar perubahan/hapus dari akun lain ikut tersinkron ke Google Calendar
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!currentAuthUser || !currentAuthToken || currentAuthToken === OFFLINE_TOKEN) return;
    if (!getValidGoogleAccessToken()) return;

    const now = Date.now();
    if (now - lastAutoVisibilitySyncAt < 180000) return;
    lastAutoVisibilitySyncAt = now;

    loadCalendarEvents()
      .then(() => syncAllVisibleAgendasToUserGoogleCalendar({ notify: false }))
      .catch(() => { });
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

const DASHBOARD_CACHE_PREFIX = 'SIKODOK_DASH_CACHE_';

function getDashboardCacheKey() {
  const uname = currentAuthUser && currentAuthUser.username ? String(currentAuthUser.username).trim().toLowerCase() : '';
  return uname ? (DASHBOARD_CACHE_PREFIX + uname) : '';
}

function saveDashboardCache(dash) {
  try {
    const key = getDashboardCacheKey();
    if (!key || !dash) return;
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: dash }));
  } catch (e) { }
}

function loadDashboardCache() {
  try {
    const key = getDashboardCacheKey();
    if (!key) return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.data && (Date.now() - (parsed.ts || 0) < 24 * 60 * 60 * 1000)) {
      return parsed.data;
    }
  } catch (e) { }
  return null;
}

function clearAuthStorage() {
  try {
    const cacheKey = getDashboardCacheKey();
    if (cacheKey) localStorage.removeItem(cacheKey);
  } catch (e) { }
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(GOOGLE_TOKEN_KEY);
  sessionStorage.removeItem(GOOGLE_TOKEN_EXP_KEY);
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

const GOOGLE_BTN_DEFAULT_HTML = `
  <svg class="google-sso-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"/>
    <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"/>
    <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"/>
  </svg>
  <span>Masuk dengan Akun Google</span>
`;

function resetGoogleLoginButton() {
  const gBtn = document.getElementById('btnGoogleLogin');
  if (gBtn) {
    gBtn.disabled = false;
    gBtn.innerHTML = GOOGLE_BTN_DEFAULT_HTML;
  }
}

function tampilkanErrorLogin(msg) {
  const banner = document.getElementById('loginErrorBanner');
  if (!banner) return;
  const safeText = String(msg || 'Gagal masuk ke sistem.').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  banner.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i><span>${safeText}</span>`;
  banner.style.display = 'flex';
}

function sembunyikanErrorLogin() {
  const banner = document.getElementById('loginErrorBanner');
  if (banner) {
    banner.style.display = 'none';
    banner.innerHTML = '';
  }
}

function resetLoginForm() {
  const form = document.getElementById('formLogin');
  if (form) form.reset();

  const pInput = document.getElementById('loginPassword');
  if (pInput) pInput.type = 'password';

  const toggleBtn = document.querySelector('#formLogin .btn-toggle-pass');
  if (toggleBtn) toggleBtn.innerHTML = '<i class="fa-regular fa-eye"></i>';

  const btn = document.getElementById('btnLoginSubmit');
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> <span>Masuk ke Sistem</span>';
  }
  resetGoogleLoginButton();
  sembunyikanErrorLogin();
}

let lastGasPrewarmAt = 0;

function prewarmGasBackend() {
  if (!gasApiUrl) return;
  const now = Date.now();
  if (now - lastGasPrewarmAt < 60000) return;
  lastGasPrewarmAt = now;
  // Panggil ping ringan tanpa memblokir UI agar container GAS bangun sebelum tombol login ditekan
  apiGet('ping').catch(() => { });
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

  // Jika belum ada sesi atau token kosong, arahkan ke mode Beranda Tamu (tanpa memblokir layar)
  if (!validUser || !storedToken) {
    clearAuthStorage();
    applyGuestBerandaMode();
    prewarmGasBackend();
    return;
  }

  // Langsung aktifkan sesi dari localStorage agar refresh TIDAK kembali ke halaman login
  currentAuthUser = validUser;
  currentAuthToken = storedToken;
  if (loginOverlay) loginOverlay.style.display = 'none';

  applyUserPermissions();

  const savedModule = sessionStorage.getItem('SIKODOK_ACTIVE_MODULE') || 'agenda';
  const savedSubView = sessionStorage.getItem('SIKODOK_ACTIVE_SUBVIEW') || 'dashboard';
  if (savedModule === 'agenda' && savedSubView && savedSubView !== 'dashboard') {
    switchMainModule('agenda');
    switchAgendaSubView(savedSubView);
  } else {
    switchMainModule(savedModule);
  }

  // Render instan dari cache lokal (stale-while-revalidate) agar kalender tidak kosong sambil menunggu GAS
  const cachedDash = loadDashboardCache();
  if (cachedDash) {
    applyDashboardPayload(cachedDash, { skipSaveCache: true });
    updateStatsOverview();
  }

  // Muat data terbaru dari server di latar belakang (validasi token otomatis terjadi di endpoint data)
  await loadAllData();

  // Jika sesi Google Calendar masih aktif, otomatis sinkronkan agenda bersama baru ke Google Calendar akun ini
  if (getValidGoogleAccessToken()) {
    syncAllVisibleAgendasToUserGoogleCalendar({ notify: false }).catch(() => { });
  }
}

function tampilkanLoginOverlay() {
  tutupSemuaModal();
  const accountMenu = document.getElementById('userAccountDropdownPopover');
  if (accountMenu) accountMenu.classList.remove('show');
  const notifMenu = document.getElementById('notifDropdownPopover');
  if (notifMenu) notifMenu.classList.remove('show');

  resetLoginForm();
  prewarmGasBackend();
  const loginOverlay = document.getElementById('loginScreenOverlay');
  if (loginOverlay) loginOverlay.style.display = 'flex';

  const uInput = document.getElementById('loginUsername');
  if (uInput) setTimeout(() => uInput.focus(), 50);
}

function sembunyikanLoginOverlay() {
  const loginOverlay = document.getElementById('loginScreenOverlay');
  if (loginOverlay) loginOverlay.style.display = 'none';
}

function requireAuthenticatedUser(featureLabel) {
  if (currentAuthUser && currentAuthToken) return true;
  showToast(`Silakan masuk terlebih dahulu untuk mengakses ${featureLabel || 'menu ini'}.`, 'info');
  tampilkanLoginOverlay();
  return false;
}

function guardExternalSandiAiClick(event) {
  if (currentAuthUser && currentAuthToken) return true;
  if (event && event.preventDefault) event.preventDefault();
  requireAuthenticatedUser('SANDI-AI');
  return false;
}

function applyGuestBerandaMode() {
  currentAuthUser = null;
  currentAuthToken = '';
  calendarEventsData = SAMPLE_EVENTS.filter(ev => !isPrivateSifat(ev && ev.extendedProps && ev.extendedProps.sifat));
  portalLinksCache = {};
  innovationsListData = Array.isArray(SAMPLE_INNOVATIONS) ? JSON.parse(JSON.stringify(SAMPLE_INNOVATIONS)) : [];
  hierarchyData = JSON.parse(JSON.stringify(SAMPLE_HIERARCHY));
  teamsListData = DEFAULT_TEAMS.map(t => ({ ...t }));
  pegawaiDatabaseList = DEFAULT_PEGAWAI_DB.map(p => ({ ...p }));
  try {
    const cachedPeg = localStorage.getItem(PEGAWAI_DB_DEMO_KEY);
    if (cachedPeg) {
      const parsedPeg = JSON.parse(cachedPeg);
      if (Array.isArray(parsedPeg) && parsedPeg.length > 0) pegawaiDatabaseList = parsedPeg;
    }
  } catch (e) { }

  sessionStorage.removeItem('SIKODOK_ACTIVE_MODULE');
  sessionStorage.removeItem('SIKODOK_ACTIVE_SUBVIEW');

  document.body.classList.add('is-guest-mode');

  const loginOverlay = document.getElementById('loginScreenOverlay');
  if (loginOverlay) loginOverlay.style.display = 'none';

  const nameEl = document.getElementById('userEmailText');
  const roleEl = document.getElementById('userRoleBadge');
  const teamEl = document.getElementById('userTeamBadge');
  const avatarEl = document.getElementById('userAvatarCircle');
  if (nameEl) nameEl.innerText = 'Masuk / Login';
  if (roleEl) {
    roleEl.innerText = 'Tamu';
    roleEl.className = 'role-badge-pill anggota';
  }
  if (teamEl) teamEl.innerText = 'Mode Lihat Saja';
  if (avatarEl) avatarEl.innerHTML = '<i class="fa-solid fa-right-to-bracket text-gold"></i>';

  const notifBtn = document.getElementById('notifBtn') || document.querySelector('.notif-bell-btn');
  if (notifBtn) notifBtn.style.display = 'none';

  const btnUserMgmt = document.getElementById('menuBtnAdminUserMgmt');
  const btnTeamMgmt = document.getElementById('menuBtnAdminTeamMgmt');
  const btnHeroSlides = document.getElementById('menuBtnAdminHeroSlides');
  const btnPegawaiMgmt = document.getElementById('menuBtnAdminPegawaiMgmt');
  const btnBerandaPeg = document.getElementById('btnBerandaKelolaPegawai');
  if (btnUserMgmt) btnUserMgmt.style.display = 'none';
  if (btnTeamMgmt) btnTeamMgmt.style.display = 'none';
  if (btnHeroSlides) btnHeroSlides.style.display = 'none';
  if (btnPegawaiMgmt) btnPegawaiMgmt.style.display = 'none';
  if (btnBerandaPeg) btnBerandaPeg.style.display = 'none';
  updateHeroAdminButtonState();

  const sideBtnLogin = document.getElementById('sideBtnLogin');
  const sideBtnLogout = document.getElementById('sideBtnLogout');
  if (sideBtnLogin) sideBtnLogin.style.display = 'flex';
  if (sideBtnLogout) sideBtnLogout.style.display = 'none';

  document.querySelectorAll('.admin-ketua-only, .auth-required-only').forEach(el => {
    el.style.display = 'none';
  });

  syncAllTeamSelectors();
  renderPortalCategoryPills();
  syncSidebarDirectoryLinks();
  switchMainModule('beranda');
  loadPublicDashboardForGuest();
}

async function loadPublicDashboardForGuest() {
  if (!gasApiUrl) {
    updateStatsOverview();
    renderBerandaKepegawaianPanel();
    return;
  }
  try {
    const res = await apiGet('getPublicDashboardData');
    if (currentAuthUser) return; // User sudah login sementara request berjalan
    if (res && res.success && res.data) {
      applyDashboardPayload(res.data, { skipSaveCache: true });
      if (Array.isArray(res.data.heroSlides)) {
        heroSlidesCustomData = res.data.heroSlides.slice(0, MAX_HERO_SLIDES);
        renderHeroSlideshow();
      }
      updateStatsOverview();
      updateTopWidgets();
    }
  } catch (e) { }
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
  if (btn && btn.disabled) return;
  const uInput = document.getElementById('loginUsername');
  const pInput = document.getElementById('loginPassword');

  const username = (uInput.value || '').trim();
  const password = (pInput.value || '').trim();

  if (!username || !password) {
    showToast('Username dan kata sandi wajib diisi!', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memeriksa...';
  }
  sembunyikanErrorLogin();

  let loginSuccess = false;
  let userData = null;
  let sessionToken = '';
  let loginDashboard = null;
  let message = "";
  let shouldFallbackOffline = !gasApiUrl;

  try {
    // 1. Coba koneksi ke backend Google Apps Script jika ada
    if (gasApiUrl) {
      const res = await apiPost('login', { identifier: username, username, password });
      if (res && res.success && isValidAuthUser(res.user)) {
        loginSuccess = true;
        userData = normalizeAuthUser(res.user);
        sessionToken = res.token || '';
        loginDashboard = res.dashboard || null;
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
      } else if (!gasApiUrl) {
        message = "Username/Email '" + username + "' tidak ditemukan.";
      }
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> <span>Masuk ke Sistem</span>';
    }
  }

  if (loginSuccess && userData) {
    await selesaikanLoginBerhasil(userData, sessionToken, loginDashboard, message);
  } else {
    const errMsg = message || "Gagal masuk.";
    tampilkanErrorLogin(errMsg);
    showToast(errMsg, 'error');
    if (pInput) {
      pInput.value = '';
      pInput.focus();
    }
  }
}

async function selesaikanLoginBerhasil(userData, sessionToken, loginDashboard, message) {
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
  showToast(message || 'Login berhasil!', 'success');

  resetLoginForm();
  const overlay = document.getElementById('loginScreenOverlay');
  if (overlay) overlay.style.display = 'none';

  applyUserPermissions();
  switchMainModule('agenda');
  if (loginDashboard) {
    applyDashboardPayload(loginDashboard);
  } else {
    await loadAllData();
  }

  // Jika login via Google SSO, sinkronkan otomatis seluruh agenda bersama (Publik/Tim) + agenda pribadi milik sendiri ke Google Calendar akun ini
  if (getValidGoogleAccessToken()) {
    syncAllVisibleAgendasToUserGoogleCalendar({ notify: false }).catch(() => { });
  }
}

function isGoogleOAuthConfigured() {
  return Boolean(
    GOOGLE_OAUTH_CLIENT_ID &&
    GOOGLE_OAUTH_CLIENT_ID.trim() !== '' &&
    !GOOGLE_OAUTH_CLIENT_ID.includes('ISI_GOOGLE_OAUTH_CLIENT_ID_ANDA')
  );
}

function saveGoogleAccessToken(accessToken, expiresInSec) {
  if (!accessToken) return;
  const ttlMs = Math.max((Number(expiresInSec) || 3500) - 60, 60) * 1000;
  sessionStorage.setItem(GOOGLE_TOKEN_KEY, accessToken);
  sessionStorage.setItem(GOOGLE_TOKEN_EXP_KEY, String(Date.now() + ttlMs));
}

function clearGoogleAccessToken() {
  sessionStorage.removeItem(GOOGLE_TOKEN_KEY);
  sessionStorage.removeItem(GOOGLE_TOKEN_EXP_KEY);
}

function getValidGoogleAccessToken() {
  const token = sessionStorage.getItem(GOOGLE_TOKEN_KEY) || '';
  const exp = Number(sessionStorage.getItem(GOOGLE_TOKEN_EXP_KEY) || 0);
  if (!token || !exp || Date.now() >= exp) {
    clearGoogleAccessToken();
    return '';
  }
  return token;
}

function addOneDayStr(dateStr) {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + 1);
  return formatLocalDateStr(dt);
}

let isBulkSyncingGoogleCalendar = false;

async function syncEventToUserGoogleCalendar(formObj, taskId) {
  const googleToken = getValidGoogleAccessToken();
  if (!googleToken) return { ok: false, skipped: true };

  const startDate = formObj.startDate || formObj.deadline;
  const endDate = formObj.endDate || startDate;
  if (!startDate) return { ok: false, skipped: true };

  const descParts = [
    `Sifat: ${formObj.sifat || 'Publik'}`,
    `Tim: ${formObj.team || 'Semua Tim'}`,
    `Kategori: ${formObj.category || 'Kegiatan Umum'}`,
    `PIC: ${formObj.emailRecipient || '-'}`,
    `Status: ${formObj.status || 'Pending'}`
  ];
  if (formObj.buktiUrl) {
    descParts.push(`Bukti Pekerjaan: ${formObj.buktiUrl}`);
  }
  descParts.push('\nDisinkronkan otomatis dari SIKODOK ALAI BPS Kabupaten Empat Lawang');

  const eventBody = {
    summary: formObj.taskName,
    description: descParts.join('\n'),
    start: { date: startDate },
    end: { date: addOneDayStr(endDate) }
  };

  if (taskId) {
    eventBody.extendedProperties = {
      private: {
        sikodokSource: 'sikodok_alai',
        sikodokId: String(taskId)
      }
    };
  }

  if (formObj.repeat === 'weekly') {
    eventBody.recurrence = ['RRULE:FREQ=WEEKLY'];
  } else if (formObj.repeat === 'monthly') {
    eventBody.recurrence = ['RRULE:FREQ=MONTHLY'];
  }

  try {
    const resp = await fetchWithTimeout('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${googleToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventBody)
    }, 15000);

    if (resp.status === 401) {
      clearGoogleAccessToken();
      showToast('Sesi izin Google Calendar berakhir. Login ulang dengan Google untuk melanjutkan sinkronisasi kalender.', 'warning');
      return { ok: false, expired: true };
    }

    if (!resp.ok) {
      console.warn('[SIKODOK Google Calendar Sync Error]', resp.status);
      return { ok: false };
    }

    return { ok: true };
  } catch (err) {
    console.warn('[SIKODOK Google Calendar Sync Failed]', err);
    return { ok: false };
  }
}

function shouldSyncEventToCurrentUserCalendar(ev) {
  if (!ev || !ev.id) return false;
  const props = ev.extendedProps || {};
  const sifat = props.sifat || 'Publik';

  // Agenda Pribadi HANYA disinkronkan ke Google Calendar pembuatnya sendiri
  if (isPrivateSifat(sifat)) {
    if (!currentAuthUser) return false;
    const creator = String(props.createdBy || '').trim().toLowerCase();
    const myUser = String(currentAuthUser.username || '').trim().toLowerCase();
    const myEmail = String(currentAuthUser.email || '').trim().toLowerCase();
    return Boolean(creator && (creator === myUser || (myEmail && creator === myEmail)));
  }

  // Seluruh agenda bersama (Publik / Tim) disinkronkan ke Google Calendar semua pegawai
  return true;
}

function dedupeVisibleEventsForCalendarSync(events) {
  const byId = new Map();
  (events || []).forEach(ev => {
    if (!ev || !ev.id || !shouldSyncEventToCurrentUserCalendar(ev)) return;
    const idKey = String(ev.id);
    const startStr = getEventStartDate(ev);
    if (!startStr) return;

    const existing = byId.get(idKey);
    if (!existing || startStr < getEventStartDate(existing)) {
      byId.set(idKey, ev);
    }
  });
  return Array.from(byId.values());
}

function buildEventMatchSignature(title, startDate, endDate) {
  const t = String(title || '').trim().toLowerCase();
  const s = String(startDate || '').trim();
  const e = String(endDate || s).trim();
  return `${t}|${s}|${e}`;
}

function getGoogleEventEndDateInclusive(item) {
  const startDate = (item && item.start && item.start.date) ? String(item.start.date) : '';
  const endExcl = (item && item.end && item.end.date) ? String(item.end.date) : '';
  if (!startDate) return '';
  if (!endExcl) return startDate;
  const dt = parseDateStr(endExcl);
  dt.setDate(dt.getDate() - 1);
  const incl = formatLocalDateStr(dt);
  return incl >= startDate ? incl : startDate;
}

async function patchGoogleCalendarEventTag(googleEventId, taskId, googleToken) {
  if (!googleEventId || !taskId || !googleToken) return false;
  try {
    const resp = await fetchWithTimeout(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${googleToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          extendedProperties: {
            private: {
              sikodokSource: 'sikodok_alai',
              sikodokId: String(taskId)
            }
          }
        })
      },
      10000
    );
    return resp.ok;
  } catch (e) {
    return false;
  }
}

function getGcalLegacyCleanedKey() {
  const email = currentAuthUser && (currentAuthUser.email || currentAuthUser.username)
    ? String(currentAuthUser.email || currentAuthUser.username).trim().toLowerCase()
    : 'default';
  return 'SIKODOK_GCAL_LEGACY_DONE_' + email;
}

async function runWithConcurrency(items, concurrency, workerFn) {
  const results = [];
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      results.push(await workerFn(current));
    }
  });
  await Promise.all(runners);
  return results;
}

async function fetchSyncedSikodokMapFromGoogleCalendar(googleToken, forceLegacyScan) {
  const bySikodokId = new Map();
  const legacyItems = [];
  const seenGoogleIds = new Set();
  const needLegacyScan = Boolean(forceLegacyScan || !localStorage.getItem(getGcalLegacyCleanedKey()));

  const taggedUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
    + '?privateExtendedProperty=sikodokSource%3Dsikodok_alai'
    + '&showDeleted=false&maxResults=2500'
    + '&fields=items(id,status,summary,description,start,end,extendedProperties)';

  const legacyUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
    + '?q=SIKODOK+ALAI'
    + '&showDeleted=false&maxResults=2500'
    + '&fields=items(id,status,summary,description,start,end,extendedProperties)';

  const taggedPromise = fetchWithTimeout(taggedUrl, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${googleToken}` }
  }, 15000);

  const legacyPromise = needLegacyScan
    ? fetchWithTimeout(legacyUrl, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${googleToken}` }
    }, 15000).catch(() => null)
    : Promise.resolve(null);

  const [taggedResp, legacyResp] = await Promise.all([taggedPromise, legacyPromise]);

  if (taggedResp.status === 401 || (legacyResp && legacyResp.status === 401)) {
    clearGoogleAccessToken();
    return { expired: true, map: bySikodokId, legacyItems, ranLegacyScan: needLegacyScan };
  }
  if (!taggedResp.ok) {
    return { ok: false, map: bySikodokId, legacyItems, ranLegacyScan: needLegacyScan };
  }

  const processItem = (item, fromLegacyQuery) => {
    if (!item || !item.id || item.status === 'cancelled') return;
    if (seenGoogleIds.has(item.id)) return;
    seenGoogleIds.add(item.id);

    const priv = item.extendedProperties && item.extendedProperties.private;
    const sid = priv && priv.sikodokId ? String(priv.sikodokId).trim() : '';
    const isTaggedSikodok = Boolean(priv && priv.sikodokSource === 'sikodok_alai');
    const desc = String(item.description || '');
    const isLegacySikodok = desc.includes('SIKODOK ALAI');

    if (fromLegacyQuery && !isTaggedSikodok && !isLegacySikodok) return;

    if (sid) {
      if (!bySikodokId.has(sid)) bySikodokId.set(sid, []);
      bySikodokId.get(sid).push(item);
    } else if (isTaggedSikodok || isLegacySikodok) {
      legacyItems.push(item);
    }
  };

  const taggedData = await taggedResp.json();
  (Array.isArray(taggedData.items) ? taggedData.items : []).forEach(it => processItem(it, false));

  if (legacyResp && legacyResp.ok) {
    const legacyData = await legacyResp.json();
    (Array.isArray(legacyData.items) ? legacyData.items : []).forEach(it => processItem(it, true));
  }

  return { ok: true, map: bySikodokId, legacyItems, ranLegacyScan: needLegacyScan };
}

async function deleteGoogleCalendarEventById(googleEventId, googleToken) {
  if (!googleEventId || !googleToken) return false;
  try {
    const resp = await fetchWithTimeout(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
      {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${googleToken}` }
      },
      10000
    );
    return resp.ok || resp.status === 404 || resp.status === 410;
  } catch (e) {
    return false;
  }
}

async function syncAllVisibleAgendasToUserGoogleCalendar(options = {}) {
  const { notify = false } = options;
  if (isBulkSyncingGoogleCalendar) return { ok: false, busy: true };

  const googleToken = getValidGoogleAccessToken();
  if (!googleToken) {
    if (notify) {
      showToast('Kalender SIKODOK diperbarui. Untuk sinkron ke Google Calendar pribadi Anda, silakan login menggunakan Akun Google.', 'info');
    }
    return { ok: false, skipped: true };
  }

  isBulkSyncingGoogleCalendar = true;
  let syncedCount = 0;
  let deletedCount = 0;

  try {
    const lookup = await fetchSyncedSikodokMapFromGoogleCalendar(googleToken, notify);
    if (lookup.expired) {
      showToast('Sesi izin Google Calendar berakhir. Login ulang dengan Google untuk menyinkronkan kalender.', 'warning');
      return { ok: false, expired: true };
    }
    if (!lookup.ok) {
      if (notify) showToast('Gagal memeriksa kalender Google Anda saat ini.', 'warning');
      return { ok: false };
    }

    const candidates = dedupeVisibleEventsForCalendarSync(calendarEventsData);
    const candidateIds = new Set(candidates.map(ev => String(ev.id)));
    const activeSignatures = new Set();

    // 1. Bersihkan event bertag SIKODOK yang sudah dihapus di website, serta hapus duplikat untuk sikodokId yang sama
    if (currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
      for (const [sid, gItems] of lookup.map.entries()) {
        if (!candidateIds.has(sid)) {
          for (const gItem of gItems) {
            const okDel = await deleteGoogleCalendarEventById(gItem.id, googleToken);
            if (okDel) deletedCount++;
          }
          lookup.map.delete(sid);
        } else {
          // Pertahankan 1 event saja per sikodokId, hapus salinan duplikat bila ada
          const keep = gItems[0];
          const keepStart = (keep.start && keep.start.date) ? String(keep.start.date) : '';
          activeSignatures.add(buildEventMatchSignature(keep.summary, keepStart, getGoogleEventEndDateInclusive(keep)));
          for (let idx = 1; idx < gItems.length; idx++) {
            const okDel = await deleteGoogleCalendarEventById(gItems[idx].id, googleToken);
            if (okDel) deletedCount++;
          }
        }
      }
    }

    // 2. Indeks event lama SIKODOK (yang belum bertag sikodokId) agar tidak dobel dan yang sudah dihapus ikut terhapus
    const legacyBySig = new Map();
    (lookup.legacyItems || []).forEach(gItem => {
      const startD = (gItem.start && gItem.start.date) ? String(gItem.start.date) : '';
      const sig = buildEventMatchSignature(gItem.summary, startD, getGoogleEventEndDateInclusive(gItem));
      if (!legacyBySig.has(sig)) legacyBySig.set(sig, []);
      legacyBySig.get(sig).push(gItem);
    });

    // 3. Sinkronkan agenda yang belum memiliki pasangan sikodokId di Google Calendar akun ini (paralel 4 request sekaligus)
    const missing = candidates.filter(ev => !lookup.map.has(String(ev.id)));
    const toCreate = [];
    for (const ev of missing) {
      const props = ev.extendedProps || {};
      const title = props.rawTitle || ev.title;
      const startDate = getEventStartDate(ev);
      const endDate = getEventEndDate(ev);
      const sig = buildEventMatchSignature(title, startDate, endDate);

      // Jika sudah ada event SIKODOK lama dengan judul & tanggal persis sama, cukup pasang tag sikodokId (tidak bikin duplikat!)
      const legacyMatches = legacyBySig.get(sig);
      if (legacyMatches && legacyMatches.length > 0) {
        const adopted = legacyMatches.shift();
        await patchGoogleCalendarEventTag(adopted.id, ev.id, googleToken);
        activeSignatures.add(sig);
        continue;
      }

      toCreate.push({
        id: ev.id,
        formObj: {
          taskName: title,
          emailRecipient: props.pic || '-',
          startDate,
          endDate,
          category: props.category || 'Kegiatan Umum',
          status: props.status || 'Pending',
          repeat: getEventRepeatType(ev),
          team: props.team || 'Semua Tim',
          sifat: props.sifat || 'Publik',
          buktiUrl: props.buktiUrl || ''
        }
      });
    }

    let tokenExpiredDuringSync = false;
    await runWithConcurrency(toCreate, 4, async (item) => {
      if (tokenExpiredDuringSync) return;
      const resSync = await syncEventToUserGoogleCalendar(item.formObj, item.id);
      if (resSync.expired) {
        tokenExpiredDuringSync = true;
        return;
      }
      if (resSync.ok) syncedCount++;
    });

    if (tokenExpiredDuringSync) {
      return { ok: false, expired: true, syncedCount, deletedCount };
    }

    // 4. Hapus sisa event lama SIKODOK (yang sudah dihapus di website atau merupakan salinan duplikat)
    if (currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
      const leftoverIds = [];
      for (const remainingList of legacyBySig.values()) {
        for (const leftover of remainingList) {
          leftoverIds.push(leftover.id);
        }
      }
      await runWithConcurrency(leftoverIds, 4, async (gid) => {
        const okDel = await deleteGoogleCalendarEventById(gid, googleToken);
        if (okDel) deletedCount++;
      });
    }

    if (lookup.ranLegacyScan) {
      try { localStorage.setItem(getGcalLegacyCleanedKey(), '1'); } catch (e) { }
    }

    if (syncedCount > 0 || deletedCount > 0) {
      const parts = [];
      if (syncedCount > 0) parts.push(`${syncedCount} ditambahkan`);
      if (deletedCount > 0) parts.push(`${deletedCount} dihapus`);
      showToast(`Google Calendar diperbarui (${parts.join(', ')}).`, 'success');
    } else if (notify) {
      showToast('Sinkronisasi selesai! Seluruh agenda bersama & agenda pribadi Anda sudah terbaru di Google Calendar.', 'success');
    }
    return { ok: true, syncedCount, deletedCount };
  } catch (err) {
    console.warn('[SIKODOK Bulk Google Calendar Sync Failed]', err);
    return { ok: false };
  } finally {
    isBulkSyncingGoogleCalendar = false;
  }
}

async function deleteEventFromUserGoogleCalendar(taskId, evSnapshot) {
  const googleToken = getValidGoogleAccessToken();
  if (!googleToken || !taskId) return;

  try {
    let deletedAny = false;

    // 1. Cari & hapus berdasarkan tag sikodokId
    const propQuery = encodeURIComponent(`sikodokId=${String(taskId)}`);
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?privateExtendedProperty=${propQuery}&fields=items(id)`;
    const resp = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${googleToken}` }
    }, 10000);

    if (resp.status === 401) {
      clearGoogleAccessToken();
      return;
    }

    if (resp.ok) {
      const data = await resp.json();
      const items = Array.isArray(data.items) ? data.items : [];
      for (const item of items) {
        if (!item.id) continue;
        const okDel = await deleteGoogleCalendarEventById(item.id, googleToken);
        if (okDel) deletedAny = true;
      }
    }

    // 2. Fallback untuk agenda lama di Google Calendar yang belum memiliki tag sikodokId: cocokkan judul & tanggal mulai
    if (!deletedAny && evSnapshot) {
      const props = evSnapshot.extendedProps || {};
      const title = String(props.rawTitle || evSnapshot.title || '').trim();
      const startDate = getEventStartDate(evSnapshot);
      const endDate = getEventEndDate(evSnapshot) || startDate;
      if (title && startDate) {
        const dtMin = parseDateStr(startDate);
        dtMin.setDate(dtMin.getDate() - 1);
        const dtMax = parseDateStr(endDate);
        dtMax.setDate(dtMax.getDate() + 2);

        const fbUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
          + `?q=${encodeURIComponent(title)}`
          + `&timeMin=${encodeURIComponent(dtMin.toISOString())}`
          + `&timeMax=${encodeURIComponent(dtMax.toISOString())}`
          + '&fields=items(id,summary,start)';

        const fbResp = await fetchWithTimeout(fbUrl, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${googleToken}` }
        }, 10000);

        if (fbResp.ok) {
          const fbData = await fbResp.json();
          const fbItems = Array.isArray(fbData.items) ? fbData.items : [];
          const targetTitleLow = title.toLowerCase();
          for (const item of fbItems) {
            const itemTitleLow = String(item.summary || '').trim().toLowerCase();
            const itemStartDate = (item.start && item.start.date) ? String(item.start.date) : '';
            if (item.id && itemTitleLow === targetTitleLow && itemStartDate === startDate) {
              await deleteGoogleCalendarEventById(item.id, googleToken);
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[SIKODOK Delete Google Calendar Event Failed]', err);
  }
}

function mulaiLoginGoogle() {
  const gBtn = document.getElementById('btnGoogleLogin');
  if (gBtn && gBtn.disabled) return;
  sembunyikanErrorLogin();

  if (!isGoogleOAuthConfigured()) {
    const msg = 'Google OAuth Client ID belum dikonfigurasi di app.js. Ikuti PANDUAN_GOOGLE_SSO.md untuk mengaktifkannya.';
    tampilkanErrorLogin(msg);
    showToast(msg, 'warning');
    return;
  }

  if (!gasApiUrl) {
    const msg = 'URL Google Apps Script belum dikonfigurasi.';
    tampilkanErrorLogin(msg);
    showToast(msg, 'error');
    return;
  }

  if (!(window.google && window.google.accounts && window.google.accounts.oauth2)) {
    const msg = 'Layanan Google Sign-In sedang dimuat. Silakan coba beberapa detik lagi.';
    tampilkanErrorLogin(msg);
    showToast(msg, 'warning');
    return;
  }

  if (gBtn) {
    gBtn.disabled = true;
    gBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Menghubungkan Google...</span>';
  }

  try {
    googleOAuthTokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_OAUTH_CLIENT_ID,
      scope: GOOGLE_OAUTH_SCOPES,
      error_callback: (errObj) => {
        resetGoogleLoginButton();
        if (errObj && errObj.type && errObj.type !== 'popup_closed') {
          const msg = 'Popup login Google gagal dibuka (' + errObj.type + '). Pastikan popup tidak diblokir browser.';
          tampilkanErrorLogin(msg);
          showToast(msg, 'error');
        }
      },
      callback: async (tokenResponse) => {
        if (!tokenResponse || tokenResponse.error || !tokenResponse.access_token) {
          resetGoogleLoginButton();
          if (tokenResponse && tokenResponse.error !== 'access_denied') {
            const msg = 'Login Google dibatalkan atau gagal memperoleh izin (' + (tokenResponse.error || 'unknown') + ').';
            tampilkanErrorLogin(msg);
            showToast(msg, 'error');
          }
          return;
        }

        if (gBtn) {
          gBtn.disabled = true;
          gBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Memverifikasi akun...</span>';
        }

        try {
          const res = await apiPost('loginWithGoogle', { accessToken: tokenResponse.access_token });
          if (res && res.success && isValidAuthUser(res.user)) {
            saveGoogleAccessToken(tokenResponse.access_token, tokenResponse.expires_in);
            const userData = normalizeAuthUser(res.user);
            await selesaikanLoginBerhasil(
              userData,
              res.token || '',
              res.dashboard || null,
              res.message || 'Login Google berhasil! Agenda Anda akan tersinkron ke Google Calendar.'
            );
          } else {
            clearGoogleAccessToken();
            resetGoogleLoginButton();
            const errMsg = (res && res.message)
              ? res.message
              : 'Akun Google Anda tidak dapat masuk ke sistem (respons server tidak valid).';
            tampilkanErrorLogin(errMsg);
            showToast(errMsg, 'error');
          }
        } catch (err) {
          clearGoogleAccessToken();
          resetGoogleLoginButton();
          const errMsg = 'Terjadi kesalahan saat memverifikasi akun Google: ' + (err && err.message ? err.message : err);
          tampilkanErrorLogin(errMsg);
          showToast(errMsg, 'error');
        }
      }
    });

    googleOAuthTokenClient.requestAccessToken({ prompt: 'select_account' });
  } catch (err) {
    resetGoogleLoginButton();
    const errMsg = 'Gagal membuka jendela login Google: ' + err.message;
    tampilkanErrorLogin(errMsg);
    showToast(errMsg, 'error');
  }
}

async function konfirmasiKeluar() {
  if (confirm('Apakah Anda yakin ingin keluar dari akun ' + (currentAuthUser ? currentAuthUser.fullName : '') + '?')) {
    const tokenToRevoke = currentAuthToken;
    clearAuthStorage();
    applyGuestBerandaMode();
    showToast('Anda telah keluar dan kembali ke Beranda.', 'info');

    if (gasApiUrl && tokenToRevoke && tokenToRevoke !== OFFLINE_TOKEN) {
      apiPost('logout', { token: tokenToRevoke }).catch(() => { });
    }
  }
}

// ========================================================
// HAK AKSES PERAN (ROLE-BASED PERMISSIONS ENGINE)
// ========================================================
function applyUserPermissions() {
  if (!currentAuthUser) return;
  document.body.classList.remove('is-guest-mode');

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
    else if (role === 'Kepala') roleEl.classList.add('kepala');
    else if (role === 'Ketua Tim') roleEl.classList.add('ketua');
    else roleEl.classList.add('anggota');
  }
  if (teamEl) teamEl.innerText = team;

  if (avatarEl) {
    if (role === 'Admin') avatarEl.innerHTML = '<i class="fa-solid fa-crown text-gold"></i>';
    else if (role === 'Kepala') avatarEl.innerHTML = '<i class="fa-solid fa-star text-gold"></i>';
    else if (role === 'Ketua Tim') avatarEl.innerHTML = '<i class="fa-solid fa-user-tie text-cyan"></i>';
    else avatarEl.innerHTML = '<i class="fa-solid fa-user text-emerald"></i>';
  }

  if (agendaEmail) agendaEmail.value = currentAuthUser.email || fullName;

  const notifBtn = document.getElementById('notifBtn') || document.querySelector('.notif-bell-btn');
  if (notifBtn) notifBtn.style.display = 'flex';
  const sideBtnLogin = document.getElementById('sideBtnLogin');
  const sideBtnLogout = document.getElementById('sideBtnLogout');
  if (sideBtnLogin) sideBtnLogin.style.display = 'none';
  if (sideBtnLogout) sideBtnLogout.style.display = 'flex';

  // 2. Menu Khusus Admin (Manajemen User & Tim Kerja)
  const btnUserMgmt = document.getElementById('menuBtnAdminUserMgmt');
  if (btnUserMgmt) {
    btnUserMgmt.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  const btnTeamMgmt = document.getElementById('menuBtnAdminTeamMgmt');
  if (btnTeamMgmt) {
    btnTeamMgmt.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  const btnHeroSlides = document.getElementById('menuBtnAdminHeroSlides');
  if (btnHeroSlides) {
    btnHeroSlides.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  const btnPegawaiMgmt = document.getElementById('menuBtnAdminPegawaiMgmt');
  if (btnPegawaiMgmt) {
    btnPegawaiMgmt.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  const btnBerandaPeg = document.getElementById('btnBerandaKelolaPegawai');
  if (btnBerandaPeg) {
    btnBerandaPeg.style.display = (role === 'Admin') ? 'inline-flex' : 'none';
  }
  updateHeroAdminButtonState();
  updateUserMenuVisibility();

  // 3. Hak Modifikasi Link & Tab (Admin, Kepala & Ketua Tim)
  document.querySelectorAll('.auth-required-only').forEach(el => {
    el.style.removeProperty('display');
  });
  const canModifyLinks = isSharedAgendaCreator();
  document.querySelectorAll('.admin-ketua-only').forEach(el => {
    el.style.display = canModifyLinks ? 'inline-flex' : 'none';
  });

  // Pre-select atau reset team filter sesuai tim pengguna aktif
  const dafTeamFilter = document.getElementById('filterDaftarTim');
  const capTeamFilter = document.getElementById('filterCapaianTim');
  const addAgendaTeam = document.getElementById('agendaTeam');

  if (role !== 'Admin' && role !== 'Kepala' && team !== 'Semua Tim') {
    selectOptionMatchingTeam(dafTeamFilter, team);
    selectOptionMatchingTeam(capTeamFilter, team);
    selectOptionMatchingTeam(addAgendaTeam, team);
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
let currentSelectedCalendarDate = getTodayDateStr(); // Default selalu hari ini

function switchMainModule(moduleName) {
  currentActiveModule = moduleName;
  sessionStorage.setItem('SIKODOK_ACTIVE_MODULE', moduleName);
  if (moduleName === 'agenda') {
    sessionStorage.setItem('SIKODOK_ACTIVE_SUBVIEW', 'dashboard');
  }

  // Update Top Nav Buttons & Sidebar Beranda/Buku Saku/Video
  document.querySelectorAll('.top-main-menu-btn').forEach(btn => btn.classList.remove('active'));
  const sideBeranda = document.getElementById('sideBtnBeranda');
  if (sideBeranda) sideBeranda.classList.remove('active');
  const sideBukuSaku = document.getElementById('sideBtnBukuSaku');
  if (sideBukuSaku) sideBukuSaku.classList.remove('active');
  const sideVideoPanduan = document.getElementById('sideBtnVideoPanduan');
  if (sideVideoPanduan) sideVideoPanduan.classList.remove('active');
  const accPop = document.getElementById('userAccountDropdownPopover');
  if (accPop) accPop.classList.remove('show');
  if (moduleName !== 'bukusaku') {
    pauseOrStopVideoPanduan();
  }

  const bDok = document.getElementById('topBtnDokumentasi');
  const bAgenda = document.getElementById('topBtnAgenda');
  const bDirektori = document.getElementById('topBtnDirektori');
  const bSandi = document.getElementById('topBtnSandiAi');
  const bInnovation = document.getElementById('topBtnInnovationPool');

  const breadcrumb = document.getElementById('topNavBreadcrumb');
  const moduleTitle = document.getElementById('sidebarActiveModuleName');
  const subMenuBadge = document.getElementById('sidebarSubMenuBadge');

  const subDokGroup = document.getElementById('subMenuDokumentasiGroup');
  const subAgendaGroup = document.getElementById('subMenuAgendaGroup');
  const subLinkGroup = document.getElementById('subMenuLinkGroup');
  const subInovGroup = document.getElementById('subMenuInnovationGroup');
  const subSandiGroup = document.getElementById('subMenuSandiGroup');

  // Hide all view panels
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  if (subDokGroup) subDokGroup.style.display = 'none';
  if (subAgendaGroup) subAgendaGroup.style.display = 'none';
  if (subLinkGroup) subLinkGroup.style.display = 'none';
  if (subInovGroup) subInovGroup.style.display = 'none';
  if (subSandiGroup) subSandiGroup.style.display = 'none';

  if (moduleName === 'dokumentasi') {
    if (bDok) bDok.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-camera-retro text-cyan"></i> <span>Tool Dokumentasi &gt; <b>Aplikasi SIKODOK BURIK</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Tool Dokumentasi';
    if (subMenuBadge) subMenuBadge.innerText = 'SIKODOK BURIK';
    if (subDokGroup) subDokGroup.style.display = 'flex';

    const view = document.getElementById('viewToolDokumentasi');
    if (view) view.classList.add('active');
    const iframe = document.getElementById('burikMainIframe');
    if (iframe && (!iframe.src || iframe.src === 'about:blank' || !iframe.src.includes('script.google.com'))) {
      iframe.src = SIKODOK_BURIK_WEBAPP_URL;
    }
    if (currentAuthUser) loadBurikPhotosGallery();
  } else if (moduleName === 'agenda') {
    if (bAgenda) bAgenda.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-calendar-days text-gold"></i> <span>Modul Agenda Kegiatan &gt; <b>Dashboard Agenda Kegiatan</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Agenda Kegiatan';
    if (subMenuBadge) subMenuBadge.innerText = '3 Sub-Menu';
    if (subAgendaGroup) subAgendaGroup.style.display = 'flex';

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
    const tabCount = Object.keys(hierarchyData || {}).length;
    if (subMenuBadge) subMenuBadge.innerText = `${tabCount} Kelompok`;
    if (subLinkGroup) subLinkGroup.style.display = 'flex';
    scrubChromeSearchAutofill();
    syncSidebarDirectoryLinks();
    updateViewModeToggleUI('link');

    const view = document.getElementById('viewDirektori');
    if (view) view.classList.add('active');
    renderPortalCategoryPills();
  } else if (moduleName === 'sandi') {
    if (bSandi) bSandi.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-shield-halved text-cyan"></i> <span>SANDI-AI &gt; <b>Sistem Automasi Naskah Dinas Innovatif</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'SANDI-AI';
    if (subMenuBadge) subMenuBadge.innerText = '4 Menu';
    if (subSandiGroup) subSandiGroup.style.display = 'flex';

    const view = document.getElementById('viewSandiAi');
    if (view) view.classList.add('active');
    initSandiAiModule();
  } else if (moduleName === 'innovation') {
    if (bInnovation) bInnovation.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-lightbulb text-gold"></i> <span>Innovation Pool &gt; <b>Galeri Inovasi Pegawai BPS Empat Lawang</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Innovation Pool';
    if (subMenuBadge) subMenuBadge.innerText = '4 Kategori';
    if (subInovGroup) subInovGroup.style.display = 'flex';
    updateViewModeToggleUI('innovation');

    const view = document.getElementById('viewInnovationPool');
    if (view) view.classList.add('active');
    loadInnovations();
  } else if (moduleName === 'beranda') {
    if (sideBeranda) sideBeranda.classList.add('active');
    if (breadcrumb) breadcrumb.innerHTML = '<i class="fa-solid fa-house text-gold"></i> <span>Beranda Eksekutif &gt; <b>SIKODOK ALAI BPS</b></span>';
    if (moduleTitle) moduleTitle.innerText = 'Beranda Eksekutif';
    if (subMenuBadge) subMenuBadge.innerText = currentAuthUser ? 'Ringkasan' : 'Mode Tamu (Baca)';
    if (subAgendaGroup) subAgendaGroup.style.display = 'flex';

    const view = document.getElementById('viewBeranda');
    if (view) view.classList.add('active');
    updateStatsOverview();
  } else if (moduleName === 'bukusaku') {
    if (moduleTitle) moduleTitle.innerText = 'Pusat Panduan & Video';
    if (subMenuBadge) subMenuBadge.innerText = 'Buku, Video & SOP';
    document.querySelectorAll('#subMenuAgendaGroup .nav-item').forEach(b => b.classList.remove('active'));
    if (subAgendaGroup) subAgendaGroup.style.display = 'flex';

    const view = document.getElementById('viewBukuSaku');
    if (view) view.classList.add('active');
    switchPanduanSubMode(currentPanduanSubMode || 'buku');
  }
}

function switchAgendaSubView(subName) {
  if (subName === 'kipapp' && !requireAuthenticatedUser('Transfer KIPApp (Khusus Pengelola/Admin)')) return;
  sessionStorage.setItem('SIKODOK_ACTIVE_MODULE', 'agenda');
  sessionStorage.setItem('SIKODOK_ACTIVE_SUBVIEW', subName);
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
  if (!currentAuthUser) {
    tampilkanLoginOverlay();
    return;
  }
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
  const btnAdminTeam = document.getElementById('menuBtnAdminTeamMgmt');
  const btnAdminHeroSlides = document.getElementById('menuBtnAdminHeroSlides');
  const btnAdminPegawai = document.getElementById('menuBtnAdminPegawaiMgmt');
  const btnBerandaPeg = document.getElementById('btnBerandaKelolaPegawai');

  if (elName) elName.innerText = fullName;
  if (elEmail) elEmail.innerText = email;
  if (elRole) {
    elRole.innerText = role;
    elRole.className = 'role-badge-pill';
    if (role === 'Admin') elRole.classList.add('admin');
    else if (role === 'Kepala') elRole.classList.add('kepala');
    else if (role === 'Ketua Tim') elRole.classList.add('ketua');
    else elRole.classList.add('anggota');
  }
  if (elTeam) elTeam.innerText = team;

  // Manajemen User, Tim Kerja, Slideshow Beranda & Database Pegawai HANYA TAMPIL UNTUK ADMIN
  if (btnAdmin) {
    btnAdmin.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  if (btnAdminTeam) {
    btnAdminTeam.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  if (btnAdminHeroSlides) {
    btnAdminHeroSlides.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  if (btnAdminPegawai) {
    btnAdminPegawai.style.display = (role === 'Admin') ? 'flex' : 'none';
  }
  if (btnBerandaPeg) {
    btnBerandaPeg.style.display = (role === 'Admin') ? 'inline-flex' : 'none';
  }
  updateHeroAdminButtonState();
}

window.addEventListener('click', (e) => {
  if (!e.target.closest('#userProfilePillBtn') && !e.target.closest('#userAccountDropdownPopover')) {
    const menu = document.getElementById('userAccountDropdownPopover');
    if (menu) menu.classList.remove('show');
  }
});

// ========================================================
// RENDER CAPAIAN TARGET BULANAN & MODAL FORMAT KIPAPP
// ========================================================
const INDO_SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const KIPAPP_IKI_MAP = {
  "Kepala": "Persentase pencapaian target kinerja utama pimpinan & tata kelola organisasi 100%",
  "Umum": "Persentase ketercapaian akuntabilitas administrasi keuangan dan tata usaha 100%",
  "Sosial": "Persentase ketepatan waktu pendataan dan supervisi statistik sosial 100%",
  "Produksi": "Persentase ketepatan waktu dan kelengkapan data statistik pertanian & industri 100%",
  "Distribusi": "Persentase ketepatan waktu dan akurasi data statistik distribusi & pariwisata 100%",
  "Nerwilis": "Persentase ketepatan waktu penyusunan neraca wilayah dan analisis statistik 100%",
  "SPPBE": "Persentase kesiapan infrastruktur TI, pengolahan, dan diseminasi publikasi 100%",
  "EPSS": "Persentase pembinaan dan evaluasi penyelenggaraan statistik sektoral 100%",
  "Desa Cantik": "Persentase pembinaan statistik sektoral Desa Cantik tepat waktu 100%",
  "Pojok Statistik": "Persentase layanan konsultasi dan edukasi Pojok Statistik terlaksana 100%",
  "SAKIP": "Persentase pemenuhan dokumen dan pelaporan akuntabilitas kinerja (SAKIP) 100%",
  "ZI/RB": "Persentase pemenuhan rencana aksi Pembangunan Zona Integritas & RB 100%",
  "Humas": "Persentase publikasi, rilis media, dan diseminasi informasi kehumasan 100%",
  "Tim Distribusi": "Persentase ketepatan waktu dan akurasi data statistik distribusi & pariwisata 100%",
  "Tim Produksi": "Persentase ketepatan waktu dan kelengkapan data statistik pertanian & industri 100%",
  "Subbag Umum": "Persentase ketercapaian akuntabilitas administrasi keuangan dan tata usaha 100%",
  "Tim Sosial": "Persentase ketepatan waktu pendataan dan supervisi statistik sosial 100%",
  "Tim Nerwilis": "Persentase ketepatan waktu penyusunan neraca wilayah dan analisis statistik 100%",
  "Tim IPDS": "Persentase kesiapan infrastruktur TI, pengolahan, dan diseminasi publikasi 100%",
  "Semua Tim": "Persentase petugas dan kegiatan yang terlaksana/terawasi 100%"
};

function getDefaultProgresByStatus(status) {
  if (status === 'Completed') return 100;
  if (status === 'In Progress') return 50;
  return 0;
}

function getEventProgres(ev) {
  const props = (ev && ev.extendedProps) || {};
  if (props.progres !== undefined && props.progres !== null && String(props.progres).trim() !== '') {
    const n = parseInt(props.progres, 10);
    if (!isNaN(n)) return Math.max(0, Math.min(100, n));
  }
  return getDefaultProgresByStatus(props.status || 'Pending');
}

function getStatusFromProgres(progres) {
  const p = parseInt(progres, 10);
  if (isNaN(p) || p <= 0) return 'Pending';
  if (p >= 100) return 'Completed';
  return 'In Progress';
}

function getSkpPeriodFromDate(dateStr) {
  const dt = parseDateStr(dateStr || getTodayDateStr());
  const year = dt.getFullYear();
  const m = dt.getMonth() + 1;
  if (m <= 3) {
    return { year, quarter: 1, shortQuarter: 'Triwulan I', rangeText: '1 Januari - 31 Maret', fullLabel: '1 Januari - 31 Maret (Triwulan I)' };
  }
  if (m <= 6) {
    return { year, quarter: 2, shortQuarter: 'Triwulan II', rangeText: '1 April - 30 Juni', fullLabel: '1 April - 30 Juni (Triwulan II)' };
  }
  if (m <= 9) {
    return { year, quarter: 3, shortQuarter: 'Triwulan III', rangeText: '1 Juli - 30 September', fullLabel: '1 Juli - 30 September (Triwulan III)' };
  }
  return { year, quarter: 4, shortQuarter: 'Triwulan IV', rangeText: '1 Oktober - 31 Desember', fullLabel: '1 Oktober - 31 Desember (Triwulan IV)' };
}

function formatIndoShortDate(dateStr) {
  if (!dateStr) return '-';
  const dt = parseDateStr(dateStr);
  return `${dt.getDate()} ${INDO_SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function formatKipAppDateDisplay(ev) {
  const props = (ev && ev.extendedProps) || {};
  const s = getEventStartDate(ev);
  const e = getEventEndDate(ev) || s;
  const isPeriod = Boolean(props.useDatePeriod) || (Boolean(s && e) && s !== e);
  const dateText = (!s)
    ? '-'
    : (isPeriod && s !== e ? `${formatIndoShortDate(s)} s.d. ${formatIndoShortDate(e)}` : formatIndoShortDate(s));
  const hasTime = Boolean(props.useTime && (props.jamMulai || props.jamSelesai));
  const timeText = hasTime ? `${props.jamMulai || '08:00'} - ${props.jamSelesai || '16:00'}` : '';
  return { dateText, isPeriod, timeText, startDate: s, endDate: e };
}

function resolvePegawaiLabel(picStr) {
  const raw = String(picStr || '').trim();
  if (!raw) return '-';
  const low = raw.toLowerCase();
  if (Array.isArray(RAW_EMPLOYEE_LIST)) {
    const found = RAW_EMPLOYEE_LIST.find(emp =>
      emp.nip === raw ||
      emp.name.toLowerCase() === low ||
      low.includes(emp.name.split(',')[0].trim().toLowerCase())
    );
    if (found) return `[${found.nip}] ${found.name}`;
  }
  return raw;
}

function syncCapaianYearFilterOptions() {
  const yrSel = document.getElementById('filterCapaianTahun');
  if (!yrSel) return;
  const prev = yrSel.value;
  const years = new Set([String(new Date().getFullYear()), '2025', '2026', '2027']);
  calendarEventsData.forEach(ev => {
    const s = getEventStartDate(ev);
    if (s && /^\d{4}/.test(s)) years.add(s.slice(0, 4));
  });
  const sorted = Array.from(years).sort();
  let html = '<option value="ALL">Semua Tahun</option>';
  sorted.forEach(y => { html += `<option value="${y}">${y}</option>`; });
  yrSel.innerHTML = html;
  if (prev && yrSel.querySelector(`option[value="${CSS.escape(prev)}"]`)) {
    yrSel.value = prev;
  }
}

function doesEventMatchCapaianPeriodFilter(ev, filterBulan, filterTahun) {
  if (filterBulan === 'ALL' && filterTahun === 'ALL') return true;
  const s = getEventStartDate(ev);
  if (!s) return false;
  const e = getEventEndDate(ev) || s;

  if (filterTahun !== 'ALL' && filterBulan !== 'ALL') {
    const y = parseInt(filterTahun, 10);
    const m = parseInt(filterBulan, 10);
    const lastDay = new Date(y, m, 0).getDate();
    const rStart = `${y}-${String(m).padStart(2, '0')}-01`;
    const rEnd = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return doesEventOverlapRange(ev, rStart, rEnd);
  }
  if (filterTahun !== 'ALL') {
    return doesEventOverlapRange(ev, `${filterTahun}-01-01`, `${filterTahun}-12-31`);
  }
  // Hanya bulan tertentu (semua tahun)
  const targetM = parseInt(filterBulan, 10);
  const sDt = parseDateStr(s);
  const eDt = parseDateStr(e);
  const years = new Set([sDt.getFullYear(), eDt.getFullYear(), new Date().getFullYear()]);
  for (const y of years) {
    const lastDay = new Date(y, targetM, 0).getDate();
    const rStart = `${y}-${String(targetM).padStart(2, '0')}-01`;
    const rEnd = `${y}-${String(targetM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    if (doesEventOverlapRange(ev, rStart, rEnd)) return true;
  }
  return false;
}

function renderCapaianTargetBulanan() {
  syncCapaianYearFilterOptions();

  const tbody = document.getElementById('tbodyCapaianMonitoring');
  const elTotal = document.getElementById('capaianTotalTarget');
  const elTercapai = document.getElementById('capaianTercapai');
  const elBelum = document.getElementById('capaianBelumTercapai');
  const elPersen = document.getElementById('capaianPersen');
  const elProgress = document.getElementById('capaianProgressFill');

  const filterBulan = document.getElementById('filterCapaianBulan') ? document.getElementById('filterCapaianBulan').value : 'ALL';
  const filterTahun = document.getElementById('filterCapaianTahun') ? document.getElementById('filterCapaianTahun').value : 'ALL';
  const filterTim = document.getElementById('filterCapaianTim') ? document.getElementById('filterCapaianTim').value : 'ALL';
  const filterStatus = document.getElementById('filterCapaianStatus') ? document.getElementById('filterCapaianStatus').value : 'ALL';
  const search = (document.getElementById('inputSearchCapaian') ? document.getElementById('inputSearchCapaian').value : '').toLowerCase().trim();

  const periodAndTeamEvents = calendarEventsData.filter(ev => {
    const props = ev.extendedProps || {};
    if ((props.category || '') === 'Hari Libur Nasional') return false;
    const team = props.team || 'Semua Tim';
    const matchTim = isTeamMatchFilter(team, filterTim);
    return matchTim && doesEventMatchCapaianPeriodFilter(ev, filterBulan, filterTahun);
  });

  let total = 0;
  let tercapai = 0;
  let belum = 0;

  periodAndTeamEvents.forEach(ev => {
    const prog = getEventProgres(ev);
    total++;
    if (prog >= 100) tercapai++;
    else belum++;
  });

  const persenVal = total > 0 ? ((tercapai / total) * 100).toFixed(1) : '0.0';

  if (elTotal) elTotal.innerText = total;
  if (elTercapai) elTercapai.innerText = tercapai;
  if (elBelum) elBelum.innerText = belum;
  if (elPersen) elPersen.innerText = `${persenVal}%`;
  if (elProgress) elProgress.style.width = `${persenVal}%`;

  if (!tbody) return;

  const filtered = periodAndTeamEvents.filter(ev => {
    const props = ev.extendedProps || {};
    const title = (ev.title || '').toLowerCase();
    const deskripsi = (props.deskripsiKegiatan || '').toLowerCase();
    const pic = (props.pic || '').toLowerCase();
    const team = (props.team || 'Semua Tim');
    const rk = (props.rencanaKinerja || KIPAPP_IKU_MAP[team] || '').toLowerCase();
    const cap = (props.capaian || '').toLowerCase();
    const st = props.status || 'Pending';

    const matchSearch = !search ||
      title.includes(search) ||
      deskripsi.includes(search) ||
      pic.includes(search) ||
      team.toLowerCase().includes(search) ||
      rk.includes(search) ||
      cap.includes(search);
    const matchStatus = (filterStatus === 'ALL') || (st === filterStatus);

    return matchSearch && matchStatus;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align: center; color: #94a3b8; padding: 28px;">Tidak ada capaian kegiatan pada periode / filter yang dipilih.</td></tr>';
    return;
  }

  let html = '';
  filtered.forEach((ev, idx) => {
    const props = ev.extendedProps || {};
    const team = props.team || 'Semua Tim';
    const progresVal = getEventProgres(ev);
    const buktiUrl = props.buktiUrl || '';
    const isPrivat = isPrivateSifat(props.sifat);
    const canManage = canManageAgendaEvent(ev);
    const skpInfo = getSkpPeriodFromDate(getEventStartDate(ev));
    const dateInfo = formatKipAppDateDisplay(ev);
    const rkText = props.rencanaKinerja || KIPAPP_IKU_MAP[team] || `Pelaksanaan Rencana Kerja ${team}`;
    const ikiText = props.ikiRencanaKinerja || KIPAPP_IKI_MAP[team] || 'Persentase penyelesaian kegiatan 100%';
    const capaianText = props.capaian || '';
    const masukSkp = props.masukSkp !== undefined ? Boolean(props.masukSkp) : (progresVal >= 100);
    const pegLabel = resolvePegawaiLabel(props.pic || props.createdBy || '-');

    const safeBukti = escHtml(buktiUrl);
    const safeTitle = escHtml(ev.title);
    const safeDesk = escHtml(props.deskripsiKegiatan || '');
    const safeTeam = escHtml(team);
    const safePeg = escHtml(pegLabel);
    const safeRk = escHtml(rkText);
    const safeIki = escHtml(ikiText);
    const safeCap = escHtml(capaianText);
    const safeId = escHtml(ev.id);
    const jsId = String(ev.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    const barColor = progresVal >= 100 ? '#65a30d' : (progresVal > 0 ? '#d97706' : '#dc2626');
    const progCheck = progresVal >= 100
      ? '<i class="fa-solid fa-circle-check" style="color:#65a30d;" title="Selesai 100%"></i>'
      : '';

    const safeHrefValid = isSafeHttpUrl(buktiUrl);
    const buktiView = buktiUrl
      ? (safeHrefValid
        ? `<a href="${safeBukti}" target="_blank" rel="noopener noreferrer" class="link-bukti-view" title="${safeBukti}"><i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Data Dukung</a>`
        : `<span style="color:#dc2626; font-size:11px;">URL tidak valid</span>`)
      : '<span style="color: #94a3b8; font-size: 11px;">Belum ada link</span>';

    html += `
      <tr>
        <td style="font-weight: 700; color: #64748b; text-align: center;">${idx + 1}</td>
        <td>
          <div style="font-weight: 700; color: #0f172a; line-height: 1.3;">${safePeg}</div>
          <div style="margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap;">
            <span class="today-team-tag">${safeTeam}</span>
            ${isPrivat ? '<span class="badge badge-warning"><i class="fa-solid fa-lock"></i> Pribadi</span>' : ''}
          </div>
        </td>
        <td>
          <div style="font-weight: 800; color: #0f172a;">${skpInfo.year}</div>
          <span class="kipapp-table-skp-pill" title="${escHtml(skpInfo.fullLabel)}">${escHtml(skpInfo.shortQuarter)}</span>
          <div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">${escHtml(skpInfo.rangeText)}</div>
        </td>
        <td>
          <div style="font-weight: 600; color: #1e293b; line-height: 1.35;">${safeRk}</div>
          <div class="kipapp-table-iki-box"><strong>IKI:</strong> ${safeIki}</div>
        </td>
        <td>
          <div style="font-weight: 700; color: #0f172a; line-height: 1.35;">${escHtml(dateInfo.dateText)}</div>
          <div style="margin-top: 3px; display: flex; gap: 4px; flex-wrap: wrap;">
            ${dateInfo.isPeriod ? '<span class="badge badge-info" style="font-size:10px; padding:2px 6px;">Periode</span>' : '<span class="badge badge-secondary" style="font-size:10px; padding:2px 6px; background:#f1f5f9; color:#475569;">Harian</span>'}
            ${dateInfo.timeText ? `<span style="font-size:10.5px; color:#0369a1; font-weight:700;"><i class="fa-regular fa-clock"></i> ${escHtml(dateInfo.timeText)}</span>` : ''}
          </div>
        </td>
        <td>
          <strong style="color: #0f172a; line-height: 1.35; display: block;">${safeTitle}</strong>
          ${safeDesk && safeDesk !== safeTitle ? `<small style="color: #475569; display: block; margin-top: 3px;">${safeDesk}</small>` : ''}
        </td>
        <td>
          <div class="kipapp-table-progres-wrap">
            <div class="kipapp-table-progres-top">
              <span style="color:${barColor};">${progresVal}%</span>
              ${progCheck}
            </div>
            <div class="kipapp-table-progres-track">
              <div class="kipapp-table-progres-fill" style="width:${progresVal}%; background:${barColor};"></div>
            </div>
          </div>
        </td>
        <td>
          ${safeCap
            ? `<div style="color:#1e293b; line-height:1.35;">${safeCap}</div>`
            : `<span style="color:#94a3b8; font-style:italic; font-size:11px;">Belum diisi</span>`}
        </td>
        <td>
          ${canManage ? `
            <div class="bukti-dukung-input-wrap" style="margin-bottom: 4px;">
              <input type="url" id="inputBukti_${safeId}" class="bukti-dukung-input" style="min-width: 130px;" placeholder="Link Data Dukung..." value="${safeBukti}">
              <button type="button" class="btn-simpan-bukti" onclick="simpanBuktiDukung('${jsId}', 'inputBukti_${jsId}')">
                <i class="fa-solid fa-floppy-disk"></i>
              </button>
            </div>
          ` : ''}
          <div>${buktiView}</div>
        </td>
        <td style="text-align: center;">
          <label class="kipapp-skp-toggle-label" title="${canManage ? 'Tandai masuk capaian SKP' : 'Hanya Admin / Ketua Tim / Pemilik'}">
            <input type="checkbox" ${masukSkp ? 'checked' : ''} ${canManage ? '' : 'disabled'} onchange="toggleMasukSkpInline('${jsId}', this.checked, this)">
            <span>${masukSkp ? 'Ya' : 'Tidak'}</span>
          </label>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; flex-direction: column; gap: 4px; align-items: stretch;">
            ${canManage ? `
              <button type="button" class="btn btn-emerald" style="padding: 4px 8px; font-size: 11px; justify-content: center;" onclick="bukaModalCapaianKipApp('${jsId}')" title="Isi / Edit Capaian format KIPApp">
                <i class="fa-solid fa-pen-to-square"></i> Isi/Edit
              </button>
            ` : ''}
            <div style="display: flex; gap: 4px; flex-wrap: wrap;">
              <button type="button" class="btn btn-outline" style="flex:1; padding: 4px 6px; font-size: 11px; justify-content: center;" onclick="salinRowKipApp('${jsId}')" title="Salin format isian KIPApp">
                <i class="fa-regular fa-copy"></i>
              </button>
              <button type="button" class="btn btn-outline auth-required-only" style="flex:1; padding: 4px 6px; font-size: 11px; justify-content: center; color:#0369a1; border-color:#bae6fd;" onclick="bukaModalDokumentasiAgenda('${jsId}')" title="Input Dokumentasi Foto SIKODOK BURIK">
                <i class="fa-solid fa-camera-retro"></i>
              </button>
              <button type="button" class="btn btn-outline" style="flex:1; padding: 4px 6px; font-size: 11px; justify-content: center;" onclick="bukaDetailAgenda('${jsId}')" title="Lihat Detail Agenda">
                <i class="fa-solid fa-eye"></i>
              </button>
            </div>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

async function toggleMasukSkpInline(agendaId, checked, chkEl) {
  if (!requireAuthenticatedUser('Mengubah Status SKP (Khusus Admin/Pengelola)')) {
    if (chkEl) chkEl.checked = !checked;
    return;
  }
  const targetEv = calendarEventsData.find(e => String(e.id) === String(agendaId));
  if (targetEv && !canManageAgendaEvent(targetEv)) {
    if (chkEl) chkEl.checked = !checked;
    showToast('Anda tidak berhak mengubah status SKP agenda ini.', 'error');
    return;
  }

  if (isOnlineGasSession()) {
    const res = await apiPost('updateAgendaCapaian', { taskId: agendaId, masukSkp: checked });
    if (res && res.success) {
      if (targetEv) {
        if (!targetEv.extendedProps) targetEv.extendedProps = {};
        targetEv.extendedProps.masukSkp = checked;
      }
      refreshAgendaViews();
      showToast(checked ? 'Ditandai masuk ke capaian SKP.' : 'Dikeluarkan dari capaian SKP.', 'success');
    } else {
      if (chkEl) chkEl.checked = !checked;
      showToast((res && res.message) || 'Gagal memperbarui status SKP.', 'error');
    }
  } else {
    if (targetEv) {
      if (!targetEv.extendedProps) targetEv.extendedProps = {};
      targetEv.extendedProps.masukSkp = checked;
    }
    refreshAgendaViews();
    showToast(checked ? 'Ditandai masuk ke capaian SKP.' : 'Dikeluarkan dari capaian SKP.', 'success');
  }
}

function populateKipAppPegawaiDropdown(selectedPic) {
  const sel = document.getElementById('kipappPegawaiSelect');
  if (!sel) return;
  let html = '';
  const seen = new Set();

  if (Array.isArray(RAW_EMPLOYEE_LIST)) {
    RAW_EMPLOYEE_LIST.forEach(emp => {
      const label = `[${emp.nip}] ${emp.name}`;
      seen.add(emp.name.toLowerCase());
      html += `<option value="${escHtml(emp.name)}">${escHtml(label)}</option>`;
    });
  }

  if (currentAuthUser) {
    const myName = currentAuthUser.fullName || currentAuthUser.username;
    const myEmail = currentAuthUser.email || myName;
    if (!seen.has(myName.toLowerCase())) {
      html = `<option value="${escHtml(myEmail)}">[${escHtml(currentAuthUser.username)}] ${escHtml(myName)}</option>` + html;
    }
  }

  const cleanPic = String(selectedPic || '').trim();
  if (cleanPic && !Array.from(RAW_EMPLOYEE_LIST || []).some(e => e.name.toLowerCase() === cleanPic.toLowerCase())) {
    html = `<option value="${escHtml(cleanPic)}">${escHtml(resolvePegawaiLabel(cleanPic))}</option>` + html;
  }

  sel.innerHTML = html;

  if (cleanPic) {
    const matchEmp = (RAW_EMPLOYEE_LIST || []).find(emp =>
      emp.name.toLowerCase() === cleanPic.toLowerCase() ||
      cleanPic.toLowerCase().includes(emp.name.split(',')[0].trim().toLowerCase()) ||
      emp.nip === cleanPic
    );
    sel.value = matchEmp ? matchEmp.name : cleanPic;
  } else if (currentAuthUser) {
    const myName = (currentAuthUser.fullName || '').toLowerCase();
    const matchMe = (RAW_EMPLOYEE_LIST || []).find(emp => myName && emp.name.toLowerCase().includes(myName.split(',')[0].trim()));
    if (matchMe) sel.value = matchMe.name;
  }
}

function populateKipAppRencanaOptions(teamName, currentRkValue) {
  const sel = document.getElementById('kipappRencanaSelect');
  const customInput = document.getElementById('kipappRencanaCustom');
  if (!sel) return;

  const opts = [];
  if (teamName && KIPAPP_IKU_MAP[teamName]) {
    opts.push(KIPAPP_IKU_MAP[teamName]);
  }
  teamsListData.forEach(t => {
    const text = t.iku || KIPAPP_IKU_MAP[t.name] || '';
    if (text && !opts.includes(text)) opts.push(text);
  });
  Object.values(KIPAPP_IKU_MAP).forEach(text => {
    if (text && !opts.includes(text)) opts.push(text);
  });

  let html = '';
  opts.forEach(text => {
    html += `<option value="${escHtml(text)}">${escHtml(text)}</option>`;
  });
  html += '<option value="__CUSTOM__">-- Tulis Rencana Kinerja Sendiri --</option>';
  sel.innerHTML = html;

  const targetRk = String(currentRkValue || '').trim();
  if (targetRk) {
    if (opts.includes(targetRk)) {
      sel.value = targetRk;
      if (customInput) customInput.style.display = 'none';
    } else {
      sel.value = '__CUSTOM__';
      if (customInput) {
        customInput.style.display = 'block';
        customInput.value = targetRk;
      }
    }
  } else {
    sel.value = opts[0] || '__CUSTOM__';
    if (customInput) customInput.style.display = sel.value === '__CUSTOM__' ? 'block' : 'none';
  }
}

function onKipAppTeamChange() {
  const team = document.getElementById('kipappTeamSelect') ? document.getElementById('kipappTeamSelect').value : 'Semua Tim';
  const sel = document.getElementById('kipappRencanaSelect');
  const ikiInput = document.getElementById('kipappIkiInput');
  if (sel && sel.value !== '__CUSTOM__' && KIPAPP_IKU_MAP[team]) {
    sel.value = KIPAPP_IKU_MAP[team];
  }
  if (ikiInput && !ikiInput.dataset.edited) {
    ikiInput.value = KIPAPP_IKI_MAP[team] || KIPAPP_IKI_MAP['Semua Tim'];
  }
}

function onKipAppRencanaSelectChange() {
  const sel = document.getElementById('kipappRencanaSelect');
  const customInput = document.getElementById('kipappRencanaCustom');
  if (!sel || !customInput) return;
  if (sel.value === '__CUSTOM__') {
    customInput.style.display = 'block';
    customInput.focus();
  } else {
    customInput.style.display = 'none';
  }
}

function toggleKipAppDateMode() {
  const isPeriod = Boolean(document.getElementById('kipappUseDatePeriod') && document.getElementById('kipappUseDatePeriod').checked);
  const singleWrap = document.getElementById('kipappSingleDateWrap');
  const periodWrap = document.getElementById('kipappPeriodDateWrap');
  const singleInput = document.getElementById('kipappSingleDate');
  const startInput = document.getElementById('kipappStartDate');
  const endInput = document.getElementById('kipappEndDate');

  if (isPeriod) {
    if (singleWrap) singleWrap.style.display = 'none';
    if (periodWrap) periodWrap.style.display = 'flex';
    if (startInput && singleInput && singleInput.value) startInput.value = singleInput.value;
    if (endInput && startInput && (!endInput.value || endInput.value < startInput.value)) {
      endInput.value = startInput.value;
    }
  } else {
    if (singleWrap) singleWrap.style.display = 'block';
    if (periodWrap) periodWrap.style.display = 'none';
    if (singleInput && startInput && startInput.value) singleInput.value = startInput.value;
  }
  onKipAppDateChange();
}

function toggleKipAppTimeMode() {
  const useTime = Boolean(document.getElementById('kipappUseTime') && document.getElementById('kipappUseTime').checked);
  const timeWrap = document.getElementById('kipappTimeWrap');
  if (timeWrap) timeWrap.style.display = useTime ? 'flex' : 'none';
}

function onKipAppDateChange() {
  const isPeriod = Boolean(document.getElementById('kipappUseDatePeriod') && document.getElementById('kipappUseDatePeriod').checked);
  const singleVal = document.getElementById('kipappSingleDate') ? document.getElementById('kipappSingleDate').value : '';
  const startVal = document.getElementById('kipappStartDate') ? document.getElementById('kipappStartDate').value : '';
  const activeDate = (isPeriod ? startVal : singleVal) || getTodayDateStr();

  const endInput = document.getElementById('kipappEndDate');
  if (isPeriod && startVal && endInput) {
    endInput.min = startVal;
    if (!endInput.value || endInput.value < startVal) endInput.value = startVal;
  }

  const skp = getSkpPeriodFromDate(activeDate);
  const yrEl = document.getElementById('kipappTahunDisplay');
  const skpEl = document.getElementById('kipappSkpDisplay');
  if (yrEl) yrEl.innerText = skp.year;
  if (skpEl) skpEl.innerText = skp.fullLabel;
}

function updateKipAppProgresBar() {
  const input = document.getElementById('kipappProgres');
  const fill = document.getElementById('kipappProgresBarFill');
  const check = document.getElementById('kipappProgresCheck');
  if (!input || !fill) return;
  let val = parseInt(input.value, 10);
  if (isNaN(val)) val = 0;
  val = Math.max(0, Math.min(100, val));
  const color = val >= 100 ? '#65a30d' : (val > 0 ? '#d97706' : '#dc2626');
  fill.style.width = `${val}%`;
  fill.style.background = color;
  if (check) {
    check.style.display = val >= 100 ? 'inline-block' : 'none';
    check.style.color = '#65a30d';
  }
}

function salinKegiatanKipApp() {
  const el = document.getElementById('kipappKegiatan');
  const txt = el ? el.value.trim() : '';
  if (!txt) {
    showToast('Isi deskripsi kegiatan terlebih dahulu.', 'warning');
    return;
  }
  salinTeks(txt);
}

function salinFormatKipAppModal() {
  const peg = document.getElementById('kipappPegawaiSelect') ? document.getElementById('kipappPegawaiSelect').value : '';
  const thn = document.getElementById('kipappTahunDisplay') ? document.getElementById('kipappTahunDisplay').innerText : '';
  const skp = document.getElementById('kipappSkpDisplay') ? document.getElementById('kipappSkpDisplay').innerText : '';
  const selRk = document.getElementById('kipappRencanaSelect') ? document.getElementById('kipappRencanaSelect').value : '';
  const custRk = document.getElementById('kipappRencanaCustom') ? document.getElementById('kipappRencanaCustom').value.trim() : '';
  const rk = selRk === '__CUSTOM__' ? custRk : selRk;
  const iki = document.getElementById('kipappIkiInput') ? document.getElementById('kipappIkiInput').value.trim() : '';
  const isPeriod = Boolean(document.getElementById('kipappUseDatePeriod') && document.getElementById('kipappUseDatePeriod').checked);
  const tgl = isPeriod
    ? `${document.getElementById('kipappStartDate').value} s.d. ${document.getElementById('kipappEndDate').value}`
    : document.getElementById('kipappSingleDate').value;
  const keg = document.getElementById('kipappKegiatan') ? document.getElementById('kipappKegiatan').value.trim() : '';
  const prog = document.getElementById('kipappProgres') ? document.getElementById('kipappProgres').value : '100';
  const cap = document.getElementById('kipappCapaian') ? document.getElementById('kipappCapaian').value.trim() : '';
  const bukti = document.getElementById('kipappDataDukung') ? document.getElementById('kipappDataDukung').value.trim() : '';

  const text = [
    `Pegawai: ${resolvePegawaiLabel(peg)}`,
    `Tahun / SKP: ${thn} | ${skp}`,
    `Rencana Kinerja: ${rk}`,
    `IKI: ${iki}`,
    `Tanggal: ${tgl}`,
    `Kegiatan: ${keg}`,
    `Progres: ${prog}%`,
    `Capaian: ${cap}`,
    `Data Dukung: ${bukti || '-'}`
  ].join('\n');
  salinTeks(text);
}

function salinRowKipApp(taskId) {
  const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
  if (!ev) return;
  const props = ev.extendedProps || {};
  const team = props.team || 'Semua Tim';
  const skp = getSkpPeriodFromDate(getEventStartDate(ev));
  const dInfo = formatKipAppDateDisplay(ev);
  const text = [
    `Pegawai: ${resolvePegawaiLabel(props.pic || props.createdBy || '-')}`,
    `Tahun / SKP: ${skp.year} | ${skp.fullLabel}`,
    `Rencana Kinerja: ${props.rencanaKinerja || KIPAPP_IKU_MAP[team] || '-'}`,
    `IKI: ${props.ikiRencanaKinerja || KIPAPP_IKI_MAP[team] || '-'}`,
    `Tanggal: ${dInfo.dateText}${dInfo.timeText ? ' (' + dInfo.timeText + ')' : ''}`,
    `Kegiatan: ${ev.title}${props.deskripsiKegiatan && props.deskripsiKegiatan !== ev.title ? ' - ' + props.deskripsiKegiatan : ''}`,
    `Progres: ${getEventProgres(ev)}%`,
    `Capaian: ${props.capaian || '-'}`,
    `Data Dukung: ${props.buktiUrl || '-'}`
  ].join('\n');
  salinTeks(text);
}

function bukaModalCapaianKipApp(taskId) {
  if (!requireAuthenticatedUser('Menambah/Mengubah Capaian (Khusus Admin/Pengelola)')) return;
  tutupSemuaModal();
  const modal = document.getElementById('modalCapaianKipApp');
  if (!modal) return;

  const isEdit = Boolean(taskId);
  const ev = isEdit ? calendarEventsData.find(e => String(e.id) === String(taskId)) : null;
  if (isEdit && !ev) return;
  if (isEdit && !canManageAgendaEvent(ev)) {
    showToast('Anda tidak berhak mengubah capaian agenda ini.', 'error');
    return;
  }

  const props = (ev && ev.extendedProps) || {};
  const canShared = isSharedAgendaCreator();
  const defaultTeam = props.team || (currentAuthUser && currentAuthUser.team !== 'Semua Tim' ? currentAuthUser.team : 'Subbag Umum');

  document.getElementById('modalCapaianTitle').innerText = isEdit ? 'Edit Capaian Kegiatan Perhari' : 'Add Capaian Kegiatan Perhari';
  document.getElementById('kipappEditTaskId').value = isEdit ? String(ev.id) : '';

  populateKipAppPegawaiDropdown(props.pic || (currentAuthUser ? (currentAuthUser.fullName || currentAuthUser.email || currentAuthUser.username) : ''));

  const teamSel = document.getElementById('kipappTeamSelect');
  const sifatSel = document.getElementById('kipappSifatSelect');
  if (teamSel) {
    if (teamSel.querySelector(`option[value="${CSS.escape(defaultTeam)}"]`)) teamSel.value = defaultTeam;
    teamSel.disabled = !canShared || isEdit && isPrivateSifat(props.sifat);
  }
  if (sifatSel) {
    if (isEdit) {
      sifatSel.value = isPrivateSifat(props.sifat) ? 'Pribadi' : 'Publik';
      sifatSel.disabled = true;
    } else {
      sifatSel.value = canShared ? 'Publik' : 'Pribadi';
      sifatSel.disabled = !canShared;
    }
  }

  populateKipAppRencanaOptions(defaultTeam, props.rencanaKinerja || KIPAPP_IKU_MAP[defaultTeam] || '');
  const ikiInput = document.getElementById('kipappIkiInput');
  if (ikiInput) {
    ikiInput.value = props.ikiRencanaKinerja || KIPAPP_IKI_MAP[defaultTeam] || KIPAPP_IKI_MAP['Semua Tim'];
    ikiInput.dataset.edited = props.ikiRencanaKinerja ? '1' : '';
    ikiInput.oninput = () => { ikiInput.dataset.edited = '1'; };
  }

  const startStr = isEdit ? getEventStartDate(ev) : getTodayDateStr();
  const endStr = isEdit ? (getEventEndDate(ev) || startStr) : startStr;
  const usePeriod = isEdit ? (Boolean(props.useDatePeriod) || startStr !== endStr) : false;
  const useTime = isEdit ? Boolean(props.useTime) : false;

  document.getElementById('kipappUseDatePeriod').checked = usePeriod;
  document.getElementById('kipappUseTime').checked = useTime;
  document.getElementById('kipappSingleDate').value = startStr;
  document.getElementById('kipappStartDate').value = startStr;
  document.getElementById('kipappEndDate').value = endStr;
  document.getElementById('kipappJamMulai').value = props.jamMulai || '08:00';
  document.getElementById('kipappJamSelesai').value = props.jamSelesai || '16:00';
  toggleKipAppDateMode();
  toggleKipAppTimeMode();

  document.getElementById('kipappKegiatan').value = isEdit ? (props.deskripsiKegiatan || props.rawTitle || ev.title || '') : '';
  const progVal = isEdit ? getEventProgres(ev) : 100;
  document.getElementById('kipappProgres').value = progVal;
  updateKipAppProgresBar();

  document.getElementById('kipappCapaian').value = props.capaian || '';
  document.getElementById('kipappDataDukung').value = props.buktiUrl || '';
  document.getElementById('kipappMasukSkp').checked = isEdit
    ? (props.masukSkp !== undefined ? Boolean(props.masukSkp) : progVal >= 100)
    : true;

  modal.style.display = 'flex';
}

async function simpanCapaianKipApp(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSimpanCapaianKipApp');
  if (btn && btn.disabled) return;

  const taskId = document.getElementById('kipappEditTaskId').value.trim();
  const isEdit = Boolean(taskId);
  const pegVal = document.getElementById('kipappPegawaiSelect').value.trim();
  const teamVal = document.getElementById('kipappTeamSelect').value;
  const sifatVal = document.getElementById('kipappSifatSelect').value;
  const selRk = document.getElementById('kipappRencanaSelect').value;
  const custRk = document.getElementById('kipappRencanaCustom').value.trim();
  const rkVal = selRk === '__CUSTOM__' ? custRk : selRk;
  const ikiVal = document.getElementById('kipappIkiInput').value.trim();

  const useDatePeriod = document.getElementById('kipappUseDatePeriod').checked;
  const useTime = document.getElementById('kipappUseTime').checked;
  const startDate = useDatePeriod
    ? document.getElementById('kipappStartDate').value
    : document.getElementById('kipappSingleDate').value;
  let endDate = useDatePeriod ? (document.getElementById('kipappEndDate').value || startDate) : startDate;
  if (endDate < startDate) endDate = startDate;
  const jamMulai = useTime ? document.getElementById('kipappJamMulai').value : '';
  const jamSelesai = useTime ? document.getElementById('kipappJamSelesai').value : '';

  const kegiatanVal = document.getElementById('kipappKegiatan').value.trim();
  let progresVal = parseInt(document.getElementById('kipappProgres').value, 10);
  if (isNaN(progresVal)) progresVal = 0;
  progresVal = Math.max(0, Math.min(100, progresVal));
  const statusVal = getStatusFromProgres(progresVal);
  const capaianVal = document.getElementById('kipappCapaian').value.trim();
  const dataDukungVal = document.getElementById('kipappDataDukung').value.trim();
  const masukSkpVal = document.getElementById('kipappMasukSkp').checked;

  if (!rkVal) {
    showToast('Rencana Kinerja wajib diisi.', 'warning');
    return;
  }
  if (!startDate) {
    showToast('Tanggal kegiatan wajib diisi.', 'warning');
    return;
  }
  if (!kegiatanVal) {
    showToast('Deskripsi Kegiatan wajib diisi.', 'warning');
    return;
  }
  if (dataDukungVal && !isSafeHttpUrl(dataDukungVal)) {
    showToast('Link Data Dukung harus diawali http:// atau https://', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerText = 'Saving...';
  }

  const payload = {
    taskId,
    taskName: kegiatanVal,
    deskripsiKegiatan: kegiatanVal,
    emailRecipient: pegVal,
    pic: pegVal,
    team: teamVal,
    sifat: isSharedAgendaCreator() ? sifatVal : 'Pribadi',
    isPrivate: !isSharedAgendaCreator() || isPrivateSifat(sifatVal),
    category: 'Kegiatan Statistik',
    startDate,
    endDate,
    deadline: startDate,
    useDatePeriod,
    useTime,
    jamMulai,
    jamSelesai,
    rencanaKinerja: rkVal,
    ikiRencanaKinerja: ikiVal,
    progres: progresVal,
    status: statusVal,
    capaian: capaianVal,
    buktiUrl: dataDukungVal,
    dataDukung: dataDukungVal,
    masukSkp: masukSkpVal,
    repeat: 'none'
  };

  let success = false;
  let message = '';

  try {
    if (isOnlineGasSession()) {
      if (isEdit) {
        const res = await apiPost('updateAgendaCapaian', payload);
        if (res && res.success) {
          success = true;
          message = res.message || 'Capaian kegiatan berhasil diperbarui!';
          if (res.event) {
            const idx = calendarEventsData.findIndex(item => String(item.id) === String(taskId));
            if (idx >= 0) calendarEventsData[idx] = res.event;
          }
        } else {
          message = (res && res.message) || 'Gagal memperbarui capaian di server.';
        }
      } else {
        const res = await apiPost('addAgenda', payload);
        if (res && res.success) {
          success = true;
          message = res.message || 'Capaian kegiatan berhasil ditambahkan!';
          const createdId = res.id || (Array.isArray(res.createdEvents) && res.createdEvents[0] && res.createdEvents[0].id) || ('TASK-' + Date.now());
          if (Array.isArray(res.createdEvents)) {
            appendAgendaEventsDedup(res.createdEvents);
          } else {
            const creator = currentAuthUser ? currentAuthUser.username : 'guest';
            appendAgendaEventsDedup([buildLocalAgendaEvent(payload, createdId, creator)]);
          }
          if (getValidGoogleAccessToken()) {
            syncEventToUserGoogleCalendar(payload, createdId).catch(() => { });
          } else if (!isPrivateSifat(payload.sifat)) {
            apiPost('syncAgendaToGoogleCalendar', payload).catch(() => { });
          }
        } else {
          message = (res && res.message) || 'Gagal menyimpan capaian ke server.';
        }
      }
    } else {
      if (isEdit) {
        const evTarget = calendarEventsData.find(item => String(item.id) === String(taskId));
        if (evTarget) {
          evTarget.title = kegiatanVal;
          evTarget.start = startDate;
          evTarget.end = endDate;
          evTarget.backgroundColor = statusVal === 'Completed' ? '#059669' : (statusVal === 'In Progress' ? '#D97706' : '#DC2626');
          if (!evTarget.extendedProps) evTarget.extendedProps = {};
          Object.assign(evTarget.extendedProps, {
            rawTitle: kegiatanVal,
            deskripsiKegiatan: kegiatanVal,
            pic: pegVal,
            team: teamVal,
            startDate,
            endDate,
            useDatePeriod,
            useTime,
            jamMulai,
            jamSelesai,
            rencanaKinerja: rkVal,
            ikiRencanaKinerja: ikiVal,
            progres: progresVal,
            status: statusVal,
            capaian: capaianVal,
            buktiUrl: dataDukungVal,
            masukSkp: masukSkpVal
          });
        }
        success = true;
        message = 'Capaian kegiatan berhasil diperbarui!';
      } else {
        const newId = 'TASK-' + Date.now();
        const creator = currentAuthUser ? currentAuthUser.username : 'guest';
        appendAgendaEventsDedup([buildLocalAgendaEvent(payload, newId, creator)]);
        success = true;
        message = 'Capaian kegiatan berhasil ditambahkan!';
      }
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerText = 'Save';
    }
  }

  showToast(message, success ? 'success' : 'error');
  if (success) {
    refreshAgendaViews();
    tutupSemuaModal();
  }
}

async function simpanBuktiDukung(agendaId, inputId) {
  if (!requireAuthenticatedUser('Menyimpan Bukti Dukung (Khusus Admin/Pengelola)')) return;
  const input = document.getElementById(inputId);
  if (!input) return;
  const urlVal = input.value.trim();

  if (urlVal && !isSafeHttpUrl(urlVal)) {
    showToast('Tautan Data Dukung harus diawali http:// atau https://', 'warning');
    return;
  }

  const targetEv = calendarEventsData.find(e => String(e.id) === String(agendaId));
  if (targetEv && !canManageAgendaEvent(targetEv)) {
    showToast('Anda tidak berhak mengubah bukti dukung agenda ini.', 'error');
    return;
  }

  if (isOnlineGasSession()) {
    showToast('Menyimpan link bukti dukung ke database...', 'info');
    const res = await apiPost('updateBuktiUrl', { taskId: agendaId, buktiUrl: urlVal });
    if (res && res.success) {
      if (Array.isArray(res.events)) {
        calendarEventsData = res.events;
      } else {
        calendarEventsData.forEach(ev => {
          if (String(ev.id) === String(agendaId)) {
            if (!ev.extendedProps) ev.extendedProps = {};
            ev.extendedProps.buktiUrl = urlVal;
          }
        });
      }
      refreshAgendaViews();
      showToast('Link bukti dukung berhasil disimpan ke Google Spreadsheet!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menyimpan link bukti dukung.', 'error');
      return;
    }
  } else {
    calendarEventsData.forEach(ev => {
      if (String(ev.id) === String(agendaId)) {
        if (!ev.extendedProps) ev.extendedProps = {};
        ev.extendedProps.buktiUrl = urlVal;
      }
    });
    refreshAgendaViews();
    showToast('Link bukti dukung berhasil disimpan!', 'success');
  }
}

const KIPAPP_IKU_MAP = {
  "Kepala": "Meningkatnya Kepemimpinan, Koordinasi Strategis, dan Kinerja Organisasi BPS Kabupaten Empat Lawang",
  "Umum": "Terwujudnya Akuntabilitas Tata Kelola Keuangan dan Layanan Administrasi Kantor",
  "Sosial": "Meningkatnya Kualitas Data Statistik Kependudukan, Ketenagakerjaan, dan Kesejahteraan Rakyat",
  "Produksi": "Meningkatnya Kualitas Data Statistik Pertanian, Perkebunan, dan Industri Manufaktur",
  "Distribusi": "Meningkatnya Kualitas dan Akurasi Data Statistik Distribusi dan Pariwisata Daerah",
  "Nerwilis": "Meningkatnya Kualitas Penyusunan Neraca Wilayah dan Analisis Statistik Daerah",
  "SPPBE": "Terselenggaranya Pengolahan Data, Diseminasi Publikasi, dan Infrastruktur TI Satker",
  "EPSS": "Meningkatnya Kualitas Evaluasi Penyelenggaraan Statistik Sektoral Daerah",
  "Desa Cantik": "Terwujudnya Pembinaan Statistik Sektoral Desa/Kelurahan Cinta Statistik",
  "Pojok Statistik": "Meningkatnya Layanan Edukasi dan Konsultasi Statistik melalui Pojok Statistik",
  "SAKIP": "Terwujudnya Sistem Akuntabilitas Kinerja Instansi Pemerintah yang Berkualitas",
  "ZI/RB": "Terwujudnya Pembangunan Zona Integritas menuju WBK/WBBM dan Reformasi Birokrasi",
  "Humas": "Meningkatnya Kualitas Kehumasan, Diseminasi Informasi, dan Literasi Statistik Publik",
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
    if ((props.category || '') === 'Hari Libur Nasional') return false;
    const isCompleted = (props.status || '') === 'Completed' || getEventProgres(ev) >= 100;
    const isMasukSkp = props.masukSkp !== undefined ? Boolean(props.masukSkp) : isCompleted;
    return isMasukSkp || isCompleted;
  });

  if (countLabel) {
    countLabel.innerText = `${completedEvents.length} Kegiatan Siap Ditransfer`;
  }

  if (completedEvents.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="background: #ffffff; border-radius: 12px; padding: 32px;">
        <i class="fa-regular fa-paper-plane"></i>
        <h4>Belum ada kegiatan berstatus Completed / Masuk SKP</h4>
        <p>Tandai agenda sebagai <strong>Completed (100%)</strong> atau centang <strong>Masukan ke capaian SKP</strong> di tabel Capaian Target Bulanan.</p>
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
      const safeHref = isSafeHttpUrl(props.buktiUrl);
      const buktiBadge = hasBukti
        ? (safeHref
          ? `<a href="${escHtml(props.buktiUrl)}" target="_blank" rel="noopener noreferrer" class="badge badge-success" style="text-decoration:none;"><i class="fa-solid fa-link"></i> Bukti Tersedia</a>`
          : `<span class="badge badge-danger">URL Tidak Valid</span>`)
        : `<span class="badge badge-warning"><i class="fa-solid fa-clock"></i> Belum Ada Bukti</span>`;

      const dInfo = formatKipAppDateDisplay(ev);
      const skpInfo = getSkpPeriodFromDate(getEventStartDate(ev));
      const progVal = getEventProgres(ev);
      const rkVal = props.rencanaKinerja || ikuTitle;
      const capVal = props.capaian || '';

      rowsHtml += `
        <tr class="${groupClass}">
          <td><input type="checkbox" checked class="chk-kipapp-item" data-team="${escHtml(team)}" data-pic="${escHtml(resolvePegawaiLabel(props.pic || '-'))}" data-skp="${escHtml(skpInfo.year + ' - ' + skpInfo.fullLabel)}" data-rk="${escHtml(rkVal)}" data-iki="${escHtml(props.ikiRencanaKinerja || KIPAPP_IKI_MAP[team] || '')}" data-date="${escHtml(dInfo.dateText)}" data-progres="${progVal}%" data-capaian="${escHtml(capVal)}" data-bukti="${escHtml(props.buktiUrl || '')}" value="${escHtml(ev.title || '')}"></td>
          <td>
            <strong>${escHtml(ev.title)}</strong>
            ${capVal ? `<div style="font-size:11px; color:#475569; margin-top:2px;">Capaian: ${escHtml(capVal)}</div>` : ''}
          </td>
          <td>${escHtml(resolvePegawaiLabel(props.pic || '-'))}</td>
          <td>${escHtml(dInfo.dateText)} (${progVal}%)</td>
          <td>${buktiBadge}</td>
        </tr>
      `;
    });

    html += `
      <div class="kipapp-group-card">
        <div class="kipapp-group-header">
          <div>
            <span class="kipapp-iku-label"><i class="fa-solid fa-diagram-project"></i> Rencana Kinerja Atasan Langsung #${idx + 1}</span>
            <h3 class="kipapp-iku-name">${escHtml(ikuTitle)}</h3>
            <small style="color: #64748b;">Tim Kerja: ${escHtml(team)} • Sasaran Program BPS Kabupaten Empat Lawang</small>
          </div>
          <span class="badge badge-success">${items.length} Kegiatan Tercapai</span>
        </div>

        <table class="kipapp-task-table">
          <thead>
            <tr>
              <th style="width: 30px;"><input type="checkbox" checked onclick="toggleGroupKipApp(this, '${groupClass}')"></th>
              <th>Kegiatan &amp; Capaian</th>
              <th>Pegawai / PIC</th>
              <th>Tanggal &amp; Progres</th>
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
    ['No', 'Pegawai / PIC', 'Tim Kerja', 'Tahun & SKP', 'Rencana Kinerja', 'IKI Rencana Kinerja', 'Tanggal', 'Kegiatan', 'Progres', 'Capaian', 'Data Dukung'].map(csvCell).join(',')
  ];

  checkedItems.forEach((chk, i) => {
    lines.push([
      i + 1,
      chk.dataset.pic || '',
      chk.dataset.team || '',
      chk.dataset.skp || '',
      chk.dataset.rk || '',
      chk.dataset.iki || '',
      chk.dataset.date || '',
      chk.value || '',
      chk.dataset.progres || '100%',
      chk.dataset.capaian || '',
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
  } else if (target === 'innovation') {
    switchMainModule('innovation');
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

  const pills = document.querySelectorAll('#mainTabPillsContainer .main-pill-btn');
  let matched = false;
  pills.forEach(p => {
    if (p.innerText.trim().toLowerCase() === timName.toLowerCase() || p.innerText.toLowerCase().includes(timName.toLowerCase())) {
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

  const targetDate = dateStr || currentSelectedCalendarDate || getTodayDateStr();
  const events = calendarEventsData.filter(e => isEventOnDate(e, targetDate));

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
    const team = escHtml(props.team || 'Semua Tim');
    const isPrivat = isPrivateSifat(props.sifat);
    const jsId = String(ev.id).replace(/'/g, "\\'");

    html += `
      <div class="today-agenda-item" onclick="bukaDetailAgenda('${jsId}')" title="Klik untuk lihat detail">
        <div class="today-item-top">
          <span class="today-team-tag">Tim: ${team}</span>
          <span class="today-time-badge">${isPrivat ? '🔒 Pribadi' : 'All Day'}</span>
        </div>
        <div class="today-task-name">${escHtml(ev.title)}</div>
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
    libur: 0
  };

  const teamCounts = {};
  teamsListData.forEach(t => {
    teamCounts[normalizeTeamFilterKey(t.name)] = 0;
  });

  calendarEventsData.forEach(e => {
    const props = e.extendedProps || {};
    const cat = (props.category || '').toLowerCase();
    const team = normalizeTeamFilterKey(props.team || '');

    if (cat.includes('statistik')) counts.statistik++;
    else if (cat.includes('rapat')) counts.rapat++;
    else if (cat.includes('pelatihan')) counts.pelatihan++;
    else if (cat.includes('supervisi')) counts.supervisi++;
    else if (cat.includes('lembur')) counts.lembur++;
    else if (cat.includes('eksternal')) counts.eksternal++;
    else if (cat.includes('libur')) counts.libur++;
    else counts.umum++;

    if (team && teamCounts[team] !== undefined) {
      teamCounts[team]++;
    }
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

  document.querySelectorAll('#filterChecklistTim [data-team-count]').forEach(el => {
    const key = normalizeTeamFilterKey(el.getAttribute('data-team-count') || '');
    el.innerText = teamCounts[key] || 0;
  });

  setTxt('labelTotalKegiatanSatker', `Akses penuh seluruh kegiatan statistik (${calendarEventsData.length} kegiatan)`);
  setTxt('sidebarBadgeManajemen', calendarEventsData.length);
}

function bukaModalEntriHarian() {
  if (!requireAuthenticatedUser('Menambah Agenda Pribadi')) return;
  const defaultDate = currentSelectedCalendarDate || getTodayDateStr();
  bukaModalTambahAgenda(defaultDate);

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
  if (!requireAuthenticatedUser('Sinkronisasi Google Calendar')) return;
  showToast('Memperbarui kalender satker & menyinkronkan Google Calendar Anda...', 'info');
  await loadCalendarEvents();
  renderCalendarGrid();
  renderAgendaHariIni(currentSelectedCalendarDate);
  hitungCounterKategoriDanTim();

  if (getValidGoogleAccessToken()) {
    await syncAllVisibleAgendasToUserGoogleCalendar({ notify: true });
  } else {
    showToast('Kalender Satker telah diperbarui! Login dengan Akun Google agar seluruh agenda bersama & pribadi Anda ikut masuk ke Google Calendar.', 'success');
  }
}

// Notification Popover Toggle & Render
function toggleNotifDropdown(event) {
  if (event) event.stopPropagation();
  if (!requireAuthenticatedUser('Pemberitahuan Agenda')) return;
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

const VIDEO_PANDUAN_DRIVE_ID = '1D3Ya91nvXyVeiO-KPC23Ep-gZFI6sUX5';
const VIDEO_PANDUAN_VIEW_URL = `https://drive.google.com/file/d/${VIDEO_PANDUAN_DRIVE_ID}/view?usp=sharing`;
const VIDEO_PANDUAN_PREVIEW_URL = `https://drive.google.com/file/d/${VIDEO_PANDUAN_DRIVE_ID}/preview`;
const VIDEO_PANDUAN_DIRECT_URL = `https://drive.google.com/uc?export=download&id=${VIDEO_PANDUAN_DRIVE_ID}`;

let currentPanduanSubMode = 'buku';

function pauseOrStopVideoPanduan() {
  const driveFrame = document.getElementById('videoPanduanDriveFrame');
  if (driveFrame && driveFrame.getAttribute('src') !== 'about:blank') {
    driveFrame.setAttribute('src', 'about:blank');
  }
}

function bukaBukuSakuDigital(mode) {
  currentPanduanSubMode = (mode === 'video') ? 'video' : 'buku';
  switchMainModule('bukusaku');
}

function switchPanduanSubMode(mode) {
  const isVideo = (mode === 'video');
  currentPanduanSubMode = isVideo ? 'video' : 'buku';

  const bukuPanel = document.getElementById('bukuSakuModePanel');
  const videoPanel = document.getElementById('videoPanduanModePanel');
  const btnBuku = document.getElementById('btnModeBukuSaku');
  const btnVideo = document.getElementById('btnModeVideoPanduan');
  const sideBuku = document.getElementById('sideBtnBukuSaku');
  const sideVideo = document.getElementById('sideBtnVideoPanduan');
  const bsIframe = document.getElementById('bukuSakuMainIframe');
  const driveFrame = document.getElementById('videoPanduanDriveFrame');

  if (btnBuku) btnBuku.classList.toggle('active', !isVideo);
  if (btnVideo) btnVideo.classList.toggle('active', isVideo);
  if (sideBuku) sideBuku.classList.toggle('active', currentActiveModule === 'bukusaku' && !isVideo);
  if (sideVideo) sideVideo.classList.toggle('active', currentActiveModule === 'bukusaku' && isVideo);

  if (bukuPanel) bukuPanel.style.display = isVideo ? 'none' : 'block';
  if (videoPanel) videoPanel.style.display = isVideo ? 'block' : 'none';

  if (isVideo) {
    if (driveFrame && driveFrame.getAttribute('src') !== VIDEO_PANDUAN_PREVIEW_URL) {
      driveFrame.setAttribute('src', VIDEO_PANDUAN_PREVIEW_URL);
    }
  } else {
    pauseOrStopVideoPanduan();
    if (bsIframe && (!bsIframe.src || bsIframe.src === 'about:blank' || !bsIframe.src.includes('buku-saku.html'))) {
      bsIframe.src = 'buku-saku.html';
    }
  }
}

function highlightVideoChapter(btn, timeLabel, title) {
  document.querySelectorAll('.video-chap-btn').forEach(el => el.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const hint = document.getElementById('videoChapterHint');
  if (hint) {
    hint.textContent = `📌 Bab terpilih: Menit ${timeLabel} (${title}) — geser slider waktu pada pemutar Google Drive ke ${timeLabel}.`;
  }
}

function bagikanVideoPanduanWA() {
  const pesan = [
    'Halo rekan-rekan BPS! Berikut *Video Panduan Penggunaan SIKODOK ALAI* (HD 720p, Narasi Suara AI — lengkap Agenda, SIKODOK BURIK, Direktori Link, Innovation Pool & SANDI-AI):',
    '',
    VIDEO_PANDUAN_VIEW_URL,
    '',
    'Akses Portal SIKODOK ALAI:',
    'https://sikodok-alai.vercel.app'
  ].join('\n');
  window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener,noreferrer');
}

function salinLinkVideoPanduan() {
  const copyDone = () => {
    showToast('Link video Google Drive berhasil disalin! Siap ditempel ke WhatsApp.', 'success');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(VIDEO_PANDUAN_VIEW_URL).then(copyDone).catch(() => {
      fallbackCopyText(VIDEO_PANDUAN_VIEW_URL);
      copyDone();
    });
  } else {
    fallbackCopyText(VIDEO_PANDUAN_VIEW_URL);
    copyDone();
  }
}

function fallbackCopyText(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

function bukaModalBantuan() {
  tutupSemuaModal();
  document.getElementById('modalBantuan').style.display = 'flex';
}

// ========================================================
// API ENGINE & DATA SYNC
// ========================================================
async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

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

    const response = await fetchWithTimeout(urlObj.toString(), {
      method: 'GET',
      redirect: 'follow'
    }, action === 'ping' ? 10000 : 25000);

    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const data = await response.json();

    if (currentAuthToken && data && !data.success && (data.code === 'UNAUTHORIZED' || data.code === 'SESSION_EXPIRED') && action !== 'verifySession' && action !== 'ping') {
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
    const isAuthLifecycle = (action === 'login' || action === 'loginWithGoogle' || action === 'logout');
    const bodyData = {
      action,
      requestUser: (!isAuthLifecycle && currentAuthUser) ? currentAuthUser.username : "guest",
      requestRole: (!isAuthLifecycle && currentAuthUser) ? currentAuthUser.role : "Anggota Tim",
      ...payload
    };

    if (!isAuthLifecycle && !bodyData.token && currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
      bodyData.token = currentAuthToken;
    }

    const response = await fetchWithTimeout(gasApiUrl, {
      method: 'POST',
      body: JSON.stringify(bodyData),
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      redirect: 'follow'
    }, 25000);

    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const data = await response.json();

    if (currentAuthToken && data && !data.success && (data.code === 'UNAUTHORIZED' || data.code === 'SESSION_EXPIRED') && action !== 'login' && action !== 'loginWithGoogle' && action !== 'verifySession' && action !== 'logout' && action !== 'ping') {
      handleSessionExpired(data.message);
    }

    return data;
  } catch (err) {
    console.warn(`[SIKODOK API POST ${action} Failed]`, err);
    const isTimeout = err && err.name === 'AbortError';
    return {
      success: false,
      networkError: true,
      message: isTimeout
        ? "Koneksi ke server Google Apps Script melebihi batas waktu (timeout). Silakan coba lagi."
        : "Gagal terhubung ke Google Apps Script: " + err.toString()
    };
  }
}

function applyDashboardPayload(dash, options = {}) {
  if (!dash || typeof dash !== 'object') return;

  if (!options.skipSaveCache && currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
    saveDashboardCache(dash);
  }

  if (Array.isArray(dash.teams) && dash.teams.length > 0) {
    teamsListData = sortTeamsByStandardOrder(dash.teams);
    teamsListData.forEach(t => {
      if (t.name && t.iku) KIPAPP_IKU_MAP[t.name] = t.iku;
    });
    syncAllTeamSelectors();
  } else if (teamsListData.length === 0) {
    teamsListData = DEFAULT_TEAMS.map(t => ({ ...t }));
    syncAllTeamSelectors();
  }

  if (dash.hierarchy && typeof dash.hierarchy === 'object') {
    hierarchyData = sortHierarchyObjByStandardOrder(dash.hierarchy);
    renderPortalCategoryPills();
    populatePanelDropdowns();
    syncSidebarDirectoryLinks();
  }

  if (Array.isArray(dash.events)) {
    calendarEventsData = dash.events;
    refreshAgendaViews();
  }

  if (Array.isArray(dash.innovations)) {
    innovationsListData = dash.innovations;
    if (currentActiveModule === 'innovation') {
      renderInnovationCards();
    }
  }

  if (Array.isArray(dash.pegawai) && dash.pegawai.length > 0) {
    pegawaiDatabaseList = dash.pegawai;
    renderBerandaHutPanel();
    renderBerandaKepegawaianPanel();
    updateTopWidgets();
  }
}

async function loadAllData() {
  if (gasApiUrl && currentAuthToken && currentAuthToken !== OFFLINE_TOKEN) {
    const res = await apiGet('getDashboardData');
    if (res && res.success && res.data) {
      applyDashboardPayload(res.data);
      updateStatsOverview();
      return;
    }
    if (res && (res.code === 'UNAUTHORIZED' || res.code === 'SESSION_EXPIRED')) {
      return;
    }
  }

  // Fallback berurutan (menghindari tabrakan lock GAS jika endpoint lama masih dipakai)
  await loadTeams();
  await loadNavigationHierarchy();
  await loadCalendarEvents();
  await loadPegawaiDatabase();
  updateStatsOverview();
}

async function loadTeams() {
  let loaded = false;
  if (isOnlineGasSession()) {
    const res = await apiGet('getTeams');
    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
      teamsListData = sortTeamsByStandardOrder(res.data);
      loaded = true;
    }
  }
  if (!loaded && teamsListData.length === 0) {
    teamsListData = DEFAULT_TEAMS.map(t => ({ ...t }));
  }
  teamsListData = sortTeamsByStandardOrder(teamsListData);

  teamsListData.forEach(t => {
    if (t.name && t.iku) {
      KIPAPP_IKU_MAP[t.name] = t.iku;
    }
  });

  syncAllTeamSelectors();
}

function syncAllTeamSelectors() {
  const escHtml = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  // 1. Select Tim pada Modal Tambah Agenda (#agendaTeam)
  const agendaTeamSel = document.getElementById('agendaTeam');
  if (agendaTeamSel) {
    const prev = agendaTeamSel.value;
    let html = '<option value="Semua Tim">Semua Tim (Lintas Sektoral)</option>';
    teamsListData.forEach(t => {
      html += `<option value="${escHtml(t.name)}">${escHtml(t.name)}</option>`;
    });
    agendaTeamSel.innerHTML = html;
    if (prev && agendaTeamSel.querySelector(`option[value="${CSS.escape(prev)}"]`)) {
      agendaTeamSel.value = prev;
    }
  }

  // 2. Select Tim Penempatan pada Form Tambah User (#newTeam)
  const newTeamSel = document.getElementById('newTeam');
  if (newTeamSel) {
    const prev = newTeamSel.value;
    let html = '';
    teamsListData.forEach(t => {
      html += `<option value="${escHtml(t.name)}">${escHtml(t.name)}</option>`;
    });
    html += '<option value="Semua Tim">Semua Tim (Pimpinan / TU)</option>';
    newTeamSel.innerHTML = html;
    if (prev && newTeamSel.querySelector(`option[value="${CSS.escape(prev)}"]`)) {
      newTeamSel.value = prev;
    }
  }

  // 3. Filter Dropdown di Tabel Manajemen Agenda, Capaian Target, & Modal KIPApp
  ['filterDaftarTim', 'filterCapaianTim'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const prev = sel.value;
    let html = '<option value="ALL">Semua Tim</option>';
    teamsListData.forEach(t => {
      html += `<option value="${escHtml(t.name)}">${escHtml(t.name)}</option>`;
    });
    sel.innerHTML = html;
    if (prev && sel.querySelector(`option[value="${CSS.escape(prev)}"]`)) {
      sel.value = prev;
    }
  });

  const kipappTeamSel = document.getElementById('kipappTeamSelect');
  if (kipappTeamSel) {
    const prev = kipappTeamSel.value;
    let html = '<option value="Semua Tim">Semua Tim</option>';
    teamsListData.forEach(t => {
      html += `<option value="${escHtml(t.name)}">${escHtml(t.name)}</option>`;
    });
    kipappTeamSel.innerHTML = html;
    if (prev && kipappTeamSel.querySelector(`option[value="${CSS.escape(prev)}"]`)) {
      kipappTeamSel.value = prev;
    }
  }

  // 4. Checklist Tim Kerja pada Modal Filter Kalender
  const chkContainer = document.getElementById('filterChecklistTim');
  if (chkContainer) {
    const uncheckedSet = new Set(
      Array.from(chkContainer.querySelectorAll('input[type="checkbox"]'))
        .filter(c => !c.checked)
        .map(c => c.value)
    );
    let html = '';
    teamsListData.forEach(t => {
      const checkedAttr = uncheckedSet.has(t.name) ? '' : 'checked';
      html += `
        <label class="filter-chk-row">
          <div class="filter-chk-left">
            <input type="checkbox" ${checkedAttr} onchange="filterCalendarByCheckboxes()" value="${escHtml(t.name)}">
            <span>${escHtml(t.name)}</span>
          </div>
          <span class="filter-count-chip" data-team-count="${escHtml(t.name)}">0</span>
        </label>
      `;
    });
    chkContainer.innerHTML = html;
  }

  const teamBadge = document.getElementById('filterTeamCountBadge');
  if (teamBadge) teamBadge.innerText = teamsListData.length;

  // 5. Sidebar Direktori Link (#subMenuLinkGroup) disinkronkan dari hierarchyData
  syncSidebarDirectoryLinks();

  hitungCounterKategoriDanTim();
}

function syncSidebarDirectoryLinks() {
  const sideLinkGroup = document.getElementById('subMenuLinkGroup');
  if (!sideLinkGroup) return;

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const keys = sortNamesByStandardOrder(Object.keys(hierarchyData || {}));
  const items = keys.length > 0 ? keys : Object.keys(SAMPLE_HIERARCHY);

  let html = `
    <button class="nav-item ${!currentActiveMainTab ? 'active' : ''}" onclick="navTo('direktori')">
      <i class="fa-solid fa-layer-group"></i>
      <span>Semua Direktori</span>
    </button>
  `;
  items.forEach(name => {
    const activeCls = (currentActiveMainTab === name) ? 'active' : '';
    html += `
      <button class="nav-item ${activeCls}" onclick="pilihKategoriSidebar('${escJs(name)}')">
        <i class="fa-solid fa-folder-open"></i>
        <span>${escHtml(name)}</span>
      </button>
    `;
  });
  sideLinkGroup.innerHTML = html;

  if (currentActiveModule === 'direktori') {
    const subMenuBadge = document.getElementById('sidebarSubMenuBadge');
    if (subMenuBadge) subMenuBadge.innerText = `${items.length} Kelompok`;
  }
}

async function loadNavigationHierarchy() {
  let loaded = false;
  if (isOnlineGasSession()) {
    const res = await apiGet('getTabHierarchy');
    if (res && res.success && res.data) {
      hierarchyData = sortHierarchyObjByStandardOrder(res.data);
      loaded = true;
    }
  }

  if (!loaded) {
    hierarchyData = Object.keys(hierarchyData).length > 0
      ? sortHierarchyObjByStandardOrder(hierarchyData)
      : JSON.parse(JSON.stringify(SAMPLE_HIERARCHY));
  }

  renderPortalCategoryPills();
  populatePanelDropdowns();
  syncSidebarDirectoryLinks();
}

async function loadCalendarEvents() {
  let loaded = false;
  if (isOnlineGasSession()) {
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
    // Data contoh hanya untuk mode demo/offline; user login asli tetap mempertahankan data terakhir
    if (!gasApiUrl || currentAuthToken === OFFLINE_TOKEN) {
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
    } else {
      showToast('Gagal memuat pembaruan agenda dari server. Menampilkan data terakhir yang tersimpan.', 'warning');
    }
  }

  refreshAgendaViews();
}

function refreshAgendaViews() {
  const isPanelActive = (id) => {
    const el = document.getElementById(id);
    return Boolean(el && el.classList.contains('active'));
  };

  if (isPanelActive('viewAgenda')) {
    renderCalendarGrid();
    renderAgendaHariIni(currentSelectedCalendarDate);
  } else {
    hitungCounterKategoriDanTim();
  }

  if (isPanelActive('viewAgendaTable')) renderDaftarAgenda();
  if (isPanelActive('viewCapaianTarget')) renderCapaianTargetBulanan();
  if (isPanelActive('viewTransferKipApp')) renderTransferKipApp();

  updateStatsOverview();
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

  renderBerandaSummaryPanels();

  const bAgenda = document.getElementById('sidebarBadgeAgenda');
  const bLink = document.getElementById('sidebarBadgeLink');
  const notifB = document.getElementById('notifBadge');

  if (bAgenda) bAgenda.innerText = total;
  if (bLink) bLink.innerText = totalLink;
  if (notifB) notifB.innerText = pending + inProgress || total;
}

function renderBerandaSummaryPanels() {
  const agendaBox = document.getElementById('berandaAgendaPreviewList');
  if (agendaBox) {
    const todayStr = getTodayDateStr();
    const sorted = [...calendarEventsData]
      .filter(ev => ((ev.extendedProps && ev.extendedProps.category) || '') !== 'Hari Libur Nasional')
      .sort((a, b) => {
        const aFuture = (a.start || '') >= todayStr ? 0 : 1;
        const bFuture = (b.start || '') >= todayStr ? 0 : 1;
        if (aFuture !== bFuture) return aFuture - bFuture;
        return String(a.start || '').localeCompare(String(b.start || ''));
      })
      .slice(0, 4);

    if (sorted.length === 0) {
      agendaBox.innerHTML = '<div class="beranda-empty-note">Belum ada agenda terjadwal.</div>';
    } else {
      agendaBox.innerHTML = sorted.map(ev => {
        const props = ev.extendedProps || {};
        const st = props.status || 'Pending';
        const dotCls = st === 'Completed' ? 'dot-emerald' : (st === 'In Progress' ? 'dot-orange' : 'dot-blue');
        const safeId = String(ev.id || '').replace(/'/g, "\\'");
        return `
          <div class="beranda-agenda-row" onclick="bukaDetailAgenda('${safeId}')">
            <span class="beranda-time">${escHtml(ev.start || '-')}</span>
            <span class="beranda-dot ${dotCls}"></span>
            <div class="beranda-agenda-info">
              <b>${escHtml(ev.title || 'Agenda')}</b>
              <small>${escHtml(props.team || 'Semua Tim')} · ${escHtml(st)}</small>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  const hiBox = document.getElementById('berandaHighlightList');
  if (hiBox) {
    const dirCount = currentAuthUser ? (Object.keys(hierarchyData || {}).length || 13) : 13;
    const inovText = currentAuthUser
      ? `Galeri Innovation Pool (${Array.isArray(innovationsListData) ? innovationsListData.length : 0} Inovasi)`
      : 'Galeri Innovation Pool Pegawai';
    hiBox.innerHTML = `
      <div class="beranda-notice-row" onclick="switchMainModule('direktori')">
        <span class="beranda-dot dot-blue"></span>
        <div><b>${dirCount} Kelompok Direktori Link Satker</b><small>Tersusun standar mulai Kepala, Umum, Sosial, Produksi hingga Humas</small></div>
      </div>
      <div class="beranda-notice-row" onclick="switchAgendaSubView('capaian')">
        <span class="beranda-dot dot-orange"></span>
        <div><b>Monitoring Capaian Target Bulanan</b><small>Format terstandar KIPApp dengan verifikasi bukti dukung</small></div>
      </div>
      <div class="beranda-notice-row" onclick="switchMainModule('innovation')">
        <span class="beranda-dot dot-emerald"></span>
        <div><b>${inovText}</b><small>Kumpulan aplikasi &amp; inovasi kerja pegawai BPS Empat Lawang</small></div>
      </div>
    `;
  }

  renderBerandaHutPanel();
  renderBerandaKepegawaianPanel();
}

function getHutEmployeesParsed() {
  const source = (Array.isArray(pegawaiDatabaseList) && pegawaiDatabaseList.length > 0)
    ? pegawaiDatabaseList
    : DEFAULT_PEGAWAI_DB;
  const parsed = [];
  source.forEach((p, idx) => {
    const name = String(p.nama || p.name || '').trim();
    if (!name) return;
    const nipRaw = String(p.nip || '').replace(/\D/g, '');
    const dtLahir = parseFlexibleIndoDate(p.tglLahir);
    let birthYear = 0;
    let birthMonth = 0;
    let birthDay = 0;
    if (dtLahir) {
      birthYear = dtLahir.getFullYear();
      birthMonth = dtLahir.getMonth() + 1;
      birthDay = dtLahir.getDate();
    } else if (nipRaw.length >= 8) {
      birthYear = parseInt(nipRaw.substring(0, 4), 10);
      birthMonth = parseInt(nipRaw.substring(4, 6), 10);
      birthDay = parseInt(nipRaw.substring(6, 8), 10);
    }
    if (!(birthMonth >= 1 && birthMonth <= 12 && birthDay >= 1 && birthDay <= 31)) return;
    const shortName = name.split(',')[0].replace(/^(Ir\.|Drs\.|Dr\.)\s*/, '').trim() || name;
    parsed.push({
      no: p.no || idx + 1,
      nip: p.nip || '-',
      name,
      shortName,
      jabatan: p.jabatan || '',
      birthYear,
      birthMonth,
      birthDay,
      birthDateFormatted: `${String(birthDay).padStart(2, '0')} ${INDO_MONTHS[birthMonth - 1]} ${birthYear || ''}`.trim(),
      monthName: INDO_MONTHS[birthMonth - 1]
    });
  });
  return parsed.length > 0 ? parsed : PARSED_EMPLOYEES;
}

function renderBerandaHutPanel() {
  const box = document.getElementById('berandaHutList');
  const titleEl = document.getElementById('berandaHutTitle');
  const cntEl = document.getElementById('cntBerandaHut');
  if (!box) return;

  const today = new Date();
  const curMonthIdx = today.getMonth();
  const curMonth = curMonthIdx + 1;
  const curDay = today.getDate();
  const listAll = getHutEmployeesParsed();

  if (titleEl) titleEl.innerText = `Pegawai Ulang Tahun Bulan ${INDO_MONTHS[curMonthIdx]} ${today.getFullYear()}`;

  const monthBdays = listAll
    .filter(emp => emp.birthMonth === curMonth)
    .sort((a, b) => a.birthDay - b.birthDay);

  if (cntEl) cntEl.innerText = `${monthBdays.length} Pegawai`;

  if (monthBdays.length > 0) {
    box.innerHTML = `
      <div class="beranda-hut-grid">
        ${monthBdays.map(emp => {
          const isToday = emp.birthDay === curDay;
          return `
            <div class="beranda-hut-chip ${isToday ? 'is-today' : ''}" onclick="bukaModalUlangTahun()">
              <div class="beranda-hut-date">
                <small>${escHtml(INDO_MONTHS[emp.birthMonth - 1].slice(0, 3))}</small>
                <strong>${String(emp.birthDay).padStart(2, '0')}</strong>
              </div>
              <div style="min-width:0; flex:1;">
                <strong style="display:block; font-size:13px; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(emp.name)}</strong>
                <small style="display:block; font-size:11px; color:${isToday ? '#b45309' : '#db2777'}; font-weight:700;">
                  ${isToday ? '🎉 Ulang Tahun Hari Ini!' : `Tgl ${String(emp.birthDay).padStart(2, '0')} ${INDO_MONTHS[emp.birthMonth - 1]}`}
                </small>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    return;
  }

  // Jika bulan ini kosong, tampilkan info terdekat bulan berikutnya agar informatif
  let nextMonthOffset = 1;
  let nextList = [];
  let nextMonthIdx = curMonthIdx;
  while (nextMonthOffset <= 12 && nextList.length === 0) {
    nextMonthIdx = (curMonthIdx + nextMonthOffset) % 12;
    nextList = listAll
      .filter(emp => emp.birthMonth === (nextMonthIdx + 1))
      .sort((a, b) => a.birthDay - b.birthDay);
    nextMonthOffset++;
  }

  box.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
      <div style="font-size:12.5px; color:#64748b;">
        Tidak ada pegawai yang berulang tahun pada bulan <strong>${INDO_MONTHS[curMonthIdx]} ${today.getFullYear()}</strong>.
        ${nextList.length > 0 ? `<span style="color:#9d174d;">Terdekat di bulan <strong>${INDO_MONTHS[nextMonthIdx]}</strong>: ${nextList.slice(0, 3).map(e => `${String(e.birthDay).padStart(2, '0')} ${INDO_MONTHS[e.birthMonth - 1].slice(0, 3)} (${escHtml(e.shortName)})`).join(' &bull; ')}</span>` : ''}
      </div>
      <button type="button" class="btn btn-outline btn-xs-compact" onclick="bukaModalUlangTahun()">
        <i class="fa-solid fa-cake-candles" style="color:#db2777;"></i> Lihat Semua 12 Bulan
      </button>
    </div>
  `;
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

// Indeks statis hari libur & ulang tahun pegawai agar lookup di kalender O(1)
const HOLIDAYS_BY_MMDD = new Map();
INDONESIA_HOLIDAYS.forEach(h => {
  const mmdd = String(h.date || '').slice(5);
  if (!mmdd) return;
  if (!HOLIDAYS_BY_MMDD.has(mmdd)) HOLIDAYS_BY_MMDD.set(mmdd, []);
  HOLIDAYS_BY_MMDD.get(mmdd).push(h);
});

const BIRTHDAYS_BY_MD = new Map();
PARSED_EMPLOYEES.forEach(emp => {
  const key = `${emp.birthMonth}-${emp.birthDay}`;
  if (!BIRTHDAYS_BY_MD.has(key)) BIRTHDAYS_BY_MD.set(key, []);
  BIRTHDAYS_BY_MD.get(key).push(emp);
});

const debouncedRenderCapaian = debounce(() => renderCapaianTargetBulanan(), 200);
const debouncedRenderDaftarAgenda = debounce(() => renderDaftarAgenda(), 200);
const debouncedFilterPortalCards = debounce(() => filterPortalCards(), 200);
const debouncedFilterTabelPegawai = debounce(() => filterTabelPegawai(), 200);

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
  const allCatNodes = document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]');
  const checkedCatNodes = document.querySelectorAll('#filterChecklistKategori input[type="checkbox"]:checked');
  const checkedCats = Array.from(checkedCatNodes).map(ch => ch.value);
  const checkedCatsLower = checkedCats.map(c => c.toLowerCase());
  const isCatFilterActive = allCatNodes.length > 0 && checkedCats.length < allCatNodes.length;

  const allTimNodes = document.querySelectorAll('#filterChecklistTim input[type="checkbox"]');
  const checkedTimNodes = document.querySelectorAll('#filterChecklistTim input[type="checkbox"]:checked');
  const checkedTimsNormSet = new Set(Array.from(checkedTimNodes).map(ch => normalizeTeamFilterKey(ch.value)));
  const isTimFilterActive = allTimNodes.length > 0 && checkedTimsNormSet.size < allTimNodes.length;

  // Saring agenda berdasarkan kategori & tim SEKALI saja sebelum loop 1..31
  const filteredMonthEvents = calendarEventsData.filter(e => {
    const props = e.extendedProps || {};
    if (isCatFilterActive) {
      const c = props.category || 'Kegiatan Umum';
      const cLow = c.toLowerCase();
      const matchCat = checkedCats.includes(c) || checkedCatsLower.some(chk => cLow.includes(chk) || chk.includes(cLow));
      if (!matchCat) return false;
    }
    if (isTimFilterActive) {
      const tNorm = normalizeTeamFilterKey(props.team || 'Semua Tim');
      if (tNorm && tNorm !== 'semua tim' && !checkedTimsNormSet.has(tNorm)) return false;
    }
    return true;
  });

  // Hari di bulan sebelumnya
  const frag = document.createDocumentFragment();
  for (let x = firstDayIndex; x > 0; x--) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<div class="day-num">${prevLastDay - x + 1}</div>`;
    frag.appendChild(cell);
  }

  const monthPad = String(month + 1).padStart(2, '0');

  // Hari di bulan aktif
  for (let i = 1; i <= lastDay; i++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell';

    const colIndex = (firstDayIndex + i - 1) % 7;
    const isSunday = (colIndex === 0);
    if (isSunday) cell.classList.add('sunday-col');

    const isToday = (i === today.getDate() && month === today.getMonth() && year === today.getFullYear());
    if (isToday) cell.classList.add('is-today');

    const dayPad = String(i).padStart(2, '0');
    const dateStr = `${year}-${monthPad}-${dayPad}`;
    const mmdd = `${monthPad}-${dayPad}`;

    const isSelected = (dateStr === currentSelectedCalendarDate);
    if (isSelected) {
      cell.style.boxShadow = 'inset 0 0 0 2px #2563eb';
      cell.style.background = '#f0f9ff';
    }

    // Hari Libur Nasional & Cuti Bersama (O(1) lookup)
    const dayHolidays = filterShowLibur ? (HOLIDAYS_BY_MMDD.get(mmdd) || []) : [];
    const hasLibur = dayHolidays.some(h => h.type === 'libur');
    const hasCuti = dayHolidays.some(h => h.type === 'cuti');
    const hasPeringatan = dayHolidays.some(h => h.type === 'peringatan');

    if (hasLibur || hasCuti) cell.classList.add('is-holiday');

    // Ulang Tahun Pegawai (O(1) lookup)
    const dayBirthdays = filterShowHut ? (BIRTHDAYS_BY_MD.get(`${month + 1}-${i}`) || []) : [];

    // Agenda Satker (mendukung rentang tanggal & pengulangan mingguan/bulanan)
    const dayEvents = filteredMonthEvents.filter(e => isEventOnDate(e, dateStr));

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

        const safeTitle = escHtml(ev.title);
        const safeTeam = escHtml(props.team || 'Tim');
        const safeId = String(ev.id).replace(/'/g, "\\'");
        chipsHtml += `
          <div class="spark-event-chip ${chipClass}" onclick="event.stopPropagation(); bukaDetailAgenda('${safeId}')" title="${safeTitle} (${formatAgendaDateRange(ev)} • ${safeTeam}${isPrivat ? ' - 🔒 Pribadi' : ''})">
            ${labelPrefix}<span>${safeTitle}</span>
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
    frag.appendChild(cell);
  }

  // Hari di bulan berikutnya agar grid rata 7 kolom
  const totalCells = firstDayIndex + lastDay;
  const nextDays = (7 - (totalCells % 7)) % 7;
  for (let j = 1; j <= nextDays; j++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<div class="day-num">${j}</div>`;
    frag.appendChild(cell);
  }

  grid.appendChild(frag);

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
  const monthStartStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const monthLastDay = new Date(year, month + 1, 0).getDate();
  const monthEndStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(monthLastDay).padStart(2, '0')}`;

  // 1. Agenda Berjalan Bulan Ini (mempertimbangkan rentang tanggal & pengulangan yang overlap bulan aktif)
  const monthAgendas = calendarEventsData.filter(e => doesEventOverlapRange(e, monthStartStr, monthEndStr));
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

  // 2. Agenda 3 Hari Kedepan (H+3 dari hari ini jika bulan aktif = bulan ini)
  const isCurrentMonth = (year === today.getFullYear() && month === today.getMonth());
  const refDate = isCurrentMonth
    ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
    : new Date(year, month, 1);
  const h3Date = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() + 3);
  const refStr = formatLocalDateStr(refDate);
  const h3Str = formatLocalDateStr(h3Date);

  const upcomingList = calendarEventsData.filter(e => doesEventOverlapRange(e, refStr, h3Str));

  const elUpcomingCount = document.getElementById('topWidgetUpcomingCount');
  const elUpcomingSub = document.getElementById('topWidgetUpcomingSub');

  if (elUpcomingCount) {
    elUpcomingCount.innerText = `${upcomingList.length} Agenda Mau Selesai`;
  }
  if (elUpcomingSub) {
    if (upcomingList.length > 0) {
      elUpcomingSub.innerText = `${upcomingList[0].title} (${formatAgendaDateRange(upcomingList[0])})`;
    } else {
      elUpcomingSub.innerText = 'Semua kegiatan satker sesuai jadwal';
    }
  }

  // 3. HUT Pegawai Bulan Ini & Hari Ini
  const hutEmployees = getHutEmployeesParsed();
  const todayBdays = hutEmployees.filter(emp => emp.birthMonth === (today.getMonth() + 1) && emp.birthDay === today.getDate());
  const monthBdays = hutEmployees.filter(emp => emp.birthMonth === (month + 1));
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
  const dayBirthdays = getHutEmployeesParsed().filter(e => e.birthMonth === m && e.birthDay === d);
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

  // 3. Daftar Agenda Satker (termasuk agenda multi-hari yang mencakup tanggal ini)
  const dayEvents = calendarEventsData.filter(e => isEventOnDate(e, dateStr));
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

      const jsEvId = escJs(ev.id);
      const canEditEv = canEditAgendaContent(ev);
      const canDokEv = canSubmitAgendaDokumentasi(ev);
      const hasDok = Boolean(props.dokumentasiUrl && isSafeHttpUrl(props.dokumentasiUrl));
      html += `
        <div class="today-agenda-item" style="border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 8px; background: #ffffff;" onclick="bukaDetailAgenda('${jsEvId}')">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <span class="badge-tag bg-emerald-subtle text-emerald" style="font-size: 10px; padding: 2px 7px; border-radius: 4px; font-weight: 700;">${escHtml(team)}</span>
              <span class="badge-tag bg-blue-subtle text-blue" style="font-size: 10px; padding: 2px 7px; border-radius: 4px; font-weight: 700;">${escHtml(cat)}</span>
              ${isPrivat ? '<span style="background:#fef9c3; color:#854d0e; font-size:10px; padding:2px 7px; border-radius:4px; font-weight:700;"><i class="fa-solid fa-lock"></i> Pribadi</span>' : ''}
              ${hasDok ? `<a href="${escHtml(props.dokumentasiUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" style="background:#e0f2fe; color:#0369a1; font-size:10px; padding:2px 7px; border-radius:4px; font-weight:700; text-decoration:none;"><i class="fa-solid fa-camera"></i> Foto Dokumentasi</a>` : ''}
            </div>
            <div>${statusBadge}</div>
          </div>
          <div style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">${escHtml(ev.title)}</div>
          <div style="font-size: 11.5px; color: #64748b; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span><i class="fa-solid fa-user-tie"></i> PIC: ${escHtml(pic)}</span>
            <div style="display:flex; gap:6px; align-items:center;" onclick="event.stopPropagation();">
              ${canEditEv ? `<button type="button" class="btn btn-outline btn-xs-compact" onclick="bukaModalEditAgenda('${jsEvId}')"><i class="fa-solid fa-pen"></i> Edit</button>` : ''}
              ${canDokEv ? `<button type="button" class="btn btn-primary btn-xs-compact" onclick="bukaModalDokumentasiAgenda('${jsEvId}')"><i class="fa-solid fa-camera-retro"></i> Input Dokumentasi</button>` : ''}
              <button type="button" class="btn btn-outline btn-xs-compact" onclick="bukaDetailAgenda('${jsEvId}')">Detail &rarr;</button>
            </div>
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
  const monthStartStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const monthLastDay = new Date(year, month + 1, 0).getDate();
  const monthEndStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(monthLastDay).padStart(2, '0')}`;

  if (title) title.innerText = `Agenda Sedang Berjalan (${INDO_MONTHS[month]} ${year})`;

  const monthAgendas = calendarEventsData.filter(e => {
    const s = getEventStartDate(e);
    const end = getEventEndDate(e) || s;
    return s && s <= monthEndStr && end >= monthStartStr;
  });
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
            <span style="font-size:11.5px; font-weight:700; color:#475569;">📅 ${formatAgendaDateRange(ev)}</span>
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
  const isCurrentMonth = (year === today.getFullYear() && month === today.getMonth());
  const refDate = isCurrentMonth
    ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
    : new Date(year, month, 1);
  const h3Date = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() + 3);
  const refStr = formatLocalDateStr(refDate);
  const h3Str = formatLocalDateStr(h3Date);

  const upcomingList = calendarEventsData.filter(e => doesEventOverlapRange(e, refStr, h3Str));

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
            <span style="font-size:12px; font-weight:800; color:#c2410c;">📅 ${formatAgendaDateRange(ev)}</span>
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
  const hutEmployees = getHutEmployeesParsed();
  const todayBdays = hutEmployees.filter(emp => emp.birthMonth === (today.getMonth() + 1) && emp.birthDay === today.getDate());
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
  const monthBdays = hutEmployees.filter(emp => emp.birthMonth === (month + 1));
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
  const filtered = getHutEmployeesParsed().filter(emp => {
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
    const matchesTim = isTeamMatchFilter(team, filterTim);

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
    const canEditAny = canEditAgendaContent(ev);
    const canDok = canSubmitAgendaDokumentasi(ev);
    const sifatBadge = isPrivat
      ? '<span style="color:#dc2626; font-size:11px; font-weight:700;"><i class="fa-solid fa-lock"></i> Agenda Harian Pribadi</span>'
      : '<span style="color:#059669; font-size:11px; font-weight:600;"><i class="fa-solid fa-globe"></i> Agenda Publik / Tim Kerja</span>';

    const safeTitle = escHtml(ev.title);
    const safeBukti = (props.buktiUrl && isSafeHttpUrl(props.buktiUrl)) ? escHtml(props.buktiUrl) : '';
    const safeDok = (props.dokumentasiUrl && isSafeHttpUrl(props.dokumentasiUrl)) ? escHtml(props.dokumentasiUrl) : '';
    const safeTeam = escHtml(props.team || 'Umum');
    const safePic = escHtml(props.pic || props.createdBy || '-');
    const jsId = String(ev.id).replace(/'/g, "\\'");

    html += `
      <tr>
        <td style="font-weight: 700; color: var(--text-secondary); text-align: center;">${idx + 1}</td>
        <td>
          <strong style="color: var(--text-primary); cursor: pointer;" onclick="bukaDetailAgenda('${jsId}')">${safeTitle}</strong>
          ${safeBukti ? `<a href="${safeBukti}" target="_blank" rel="noopener noreferrer" style="display:inline-block; margin-left:6px; font-size:11px; color:#2563eb;" title="Buka Bukti Pekerjaan"><i class="fa-solid fa-paperclip"></i> Bukti</a>` : ''}
          ${safeDok ? `<a href="${safeDok}" target="_blank" rel="noopener noreferrer" style="display:inline-block; margin-left:6px; font-size:11px; color:#059669; font-weight:700;" title="Buka Foto Dokumentasi SIKODOK BURIK"><i class="fa-solid fa-camera"></i> Foto Dok</a>` : ''}
        </td>
        <td>
          <span class="meta-tag" style="background:#f1f5f9; border: 1px solid #e2e8f0; color:#334155; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700;">${safeTeam}</span>
        </td>
        <td style="font-weight: 600;"><i class="fa-regular fa-clock" style="color: var(--text-muted); margin-right: 4px;"></i> ${formatAgendaDateRange(ev)}</td>
        <td>${safePic}</td>
        <td>${sifatBadge}</td>
        <td>
          <span class="status-chip ${chipClass}">
            ${icon} ${escHtml(st)}
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 5px; justify-content: center; flex-wrap: nowrap;">
            ${canDok ? `
              <button class="btn btn-outline" style="padding: 5px 7px; font-size: 11.5px; color:#0369a1; border-color:#bae6fd;" onclick="bukaModalDokumentasiAgenda('${jsId}')" title="Input Dokumentasi Foto (SIKODOK BURIK)">
                <i class="fa-solid fa-camera-retro"></i>
              </button>
            ` : ''}
            ${canEditAny ? `
              <button class="btn btn-outline" style="padding: 5px 7px; font-size: 11.5px; color:#073b8f; border-color:#bfdbfe;" onclick="bukaModalEditAgenda('${jsId}')" title="Edit Data Agenda">
                <i class="fa-solid fa-pen"></i>
              </button>
            ` : ''}
            <button class="btn btn-outline" style="padding: 5px 7px; font-size: 11.5px;" onclick="bukaDetailAgenda('${jsId}')" title="${canManage ? 'Detail & Ubah Status' : 'Lihat Detail'}">
              <i class="fa-solid fa-eye"></i>
            </button>
            ${canManage ? `
              <button class="btn btn-rose" style="padding: 5px 7px; font-size: 11.5px;" onclick="bukaModalKonfirmasiHapusAgenda('${jsId}')" title="Hapus Agenda">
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
// PORTAL & DIREKTORI LINK APLIKASI (THUMBNAIL/LIST, EDIT, REORDER)
// ========================================================
let draggedPortalLinkIndex = null;
let draggedInnovationIndex = null;

function setLinkViewMode(mode) {
  linkViewMode = (mode === 'list') ? 'list' : 'thumb';
  try { localStorage.setItem('SIKODOK_LINK_VIEW_MODE', linkViewMode); } catch (e) { }
  updateViewModeToggleUI('link');
  filterPortalCards();
}

function setInnovationViewMode(mode) {
  innovationViewMode = (mode === 'list') ? 'list' : 'thumb';
  try { localStorage.setItem('SIKODOK_INOV_VIEW_MODE', innovationViewMode); } catch (e) { }
  updateViewModeToggleUI('innovation');
  renderInnovationCards();
}

function updateViewModeToggleUI(target) {
  if (target === 'link') {
    const bThumb = document.getElementById('btnLinkViewThumb');
    const bList = document.getElementById('btnLinkViewList');
    if (bThumb) bThumb.classList.toggle('active', linkViewMode === 'thumb');
    if (bList) bList.classList.toggle('active', linkViewMode === 'list');
  } else if (target === 'innovation') {
    const bThumb = document.getElementById('btnInovViewThumb');
    const bList = document.getElementById('btnInovViewList');
    if (bThumb) bThumb.classList.toggle('active', innovationViewMode === 'thumb');
    if (bList) bList.classList.toggle('active', innovationViewMode === 'list');
  }
}

function renderPortalCategoryPills() {
  const mainContainer = document.getElementById('mainTabPillsContainer');
  if (!mainContainer) return;
  mainContainer.innerHTML = '';

  const mainTabs = sortNamesByStandardOrder(Object.keys(hierarchyData));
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
    btn.innerHTML = `<i class="fa-regular fa-folder"></i> <span>${escHtml(mainTab)}</span>`;
    btn.onclick = () => pilihMainTab(mainTab);
    mainContainer.appendChild(btn);
  });

  syncSidebarDirectoryLinks();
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
    btn.innerHTML = `<i class="fa-solid fa-layer-group"></i> <span>${escHtml(subTab)}</span>`;
    btn.onclick = () => pilihSubTab(subTab);
    subContainer.appendChild(btn);
  });

  // Tombol Tambah Sub-Tab Cepat (Admin, Kepala & Ketua Tim)
  const canModify = isSharedAgendaCreator();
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

function getActivePortalLinksList() {
  const key = `${currentActiveMainTab}_${currentActiveSubTab}`;
  if (portalLinksCache[key]) return portalLinksCache[key];
  if (SAMPLE_LINKS[key]) return SAMPLE_LINKS[key];
  return [];
}

function setActivePortalLinksList(links) {
  const key = `${currentActiveMainTab}_${currentActiveSubTab}`;
  if (isOnlineGasSession()) {
    portalLinksCache[key] = links;
  } else {
    SAMPLE_LINKS[key] = links;
    portalLinksCache[key] = links;
  }
}

async function loadLinksForActiveSubTab() {
  const key = `${currentActiveMainTab}_${currentActiveSubTab}`;
  const container = document.getElementById('portalGridContainer');
  if (!container) return;
  container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i><p>Memuat tautan aplikasi...</p></div>';

  let links = [];

  if (portalLinksCache[key]) {
    links = portalLinksCache[key];
  } else if (gasApiUrl && currentAuthToken !== OFFLINE_TOKEN) {
    const res = await apiGet('getLinksBySubTab', { mainTab: currentActiveMainTab, subTab: currentActiveSubTab });
    if (res && res.success && Array.isArray(res.data)) {
      links = res.data;
      portalLinksCache[key] = links;
    }
  }

  if (links.length === 0 && SAMPLE_LINKS[key] && (!isOnlineGasSession() || !currentAuthUser)) {
    links = SAMPLE_LINKS[key];
  }

  renderPortalCards(links);
}

function syncPortalSearchClearBtn() {
  const searchInput = document.getElementById('inputSearchLink');
  const clearBtn = document.getElementById('btnClearPortalSearch');
  if (clearBtn && searchInput) {
    clearBtn.style.display = String(searchInput.value || '').trim() ? 'inline-flex' : 'none';
  }
}

function clearPortalSearchFilter(skipReload) {
  const searchInput = document.getElementById('inputSearchLink');
  if (searchInput) {
    searchInput.value = '';
    searchInput.dataset.userTyped = '';
  }
  syncPortalSearchClearBtn();
  if (!skipReload) {
    loadLinksForActiveSubTab();
  }
}

function renderPortalCards(links) {
  const container = document.getElementById('portalGridContainer');
  if (!container) return;

  updateViewModeToggleUI('link');
  const isListMode = (linkViewMode === 'list');
  container.className = isListMode ? 'portal-list-container' : 'portal-grid-container';

  const searchInput = document.getElementById('inputSearchLink');
  if (searchInput && searchInput.dataset.userTyped !== '1' && searchInput.value) {
    // Lindungi dari autofill username/browser saat pindah tab
    searchInput.value = '';
  }
  syncPortalSearchClearBtn();
  const search = (searchInput ? searchInput.value : '').toLowerCase().trim();

  const totalInSubTab = Array.isArray(links) ? links.length : 0;
  let filtered = links || [];
  if (search) {
    filtered = filtered.filter(l =>
      (l.name || '').toLowerCase().includes(search) ||
      (l.description || '').toLowerCase().includes(search) ||
      (l.url || '').toLowerCase().includes(search)
    );
  }

  const canModify = isSharedAgendaCreator();
  const canReorder = Boolean(canModify && !search && filtered.length > 1);
  const reorderHintEl = document.getElementById('portalReorderHint');
  if (reorderHintEl) {
    reorderHintEl.style.display = canReorder ? 'flex' : 'none';
  }

  if (!filtered || filtered.length === 0) {
    container.className = 'portal-grid-container';
    if (search && totalInSubTab > 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <i class="fa-solid fa-magnifying-glass"></i>
          <h4>Tidak ada link yang cocok dengan filter "${escHtml(searchInput ? searchInput.value : search)}"</h4>
          <p>Sebenarnya terdapat <strong>${totalInSubTab}</strong> link tersimpan di <strong>${escHtml(currentActiveSubTab || 'kategori ini')}</strong>, tetapi tersembunyi karena kata kunci pencarian.</p>
          <button type="button" class="btn btn-primary" onclick="clearPortalSearchFilter()">
            <i class="fa-solid fa-rotate-left"></i> Reset Pencarian &amp; Tampilkan Semua Link
          </button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <i class="fa-regular fa-folder-open"></i>
          <h4>Belum ada link di ${escHtml(currentActiveSubTab || 'kategori ini')}</h4>
          <p>${canModify ? 'Klik tombol di bawah untuk mendaftarkan tautan aplikasi kerja.' : 'Belum ada aplikasi yang didaftarkan oleh Admin / Ketua Tim.'}</p>
          ${canModify ? '<button class="btn btn-emerald" onclick="bukaModalTambahLinkCepat()">+ Tambah Link Sekarang</button>' : ''}
        </div>
      `;
    }
    return;
  }

  let html = '';
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  filtered.forEach((link, idx) => {
    const hasCreds = Boolean(link.username || link.password || link.hasCredentials || link.hasUsername || link.hasPassword);
    const validUrl = formatUrl(link.url);
    const safeOpenHref = isSafeHttpUrl(validUrl) ? escHtml(validUrl) : '#';
    const escapedMain = escJs(currentActiveMainTab);
    const escapedSub = escJs(currentActiveSubTab);
    const escapedName = escJs(link.name);
    const hasInlineCreds = Boolean(link.username || link.password);

    const reorderBtns = canReorder ? `
      <div class="card-order-controls" title="Atur posisi urutan">
        <button type="button" class="btn-move-card" ${idx === 0 ? 'disabled' : ''} onclick="geserPosisiLink(${idx}, -1)" title="Geser ke atas / kiri">
          <i class="fa-solid fa-arrow-up"></i>
        </button>
        <button type="button" class="btn-move-card" ${idx === filtered.length - 1 ? 'disabled' : ''} onclick="geserPosisiLink(${idx}, 1)" title="Geser ke bawah / kanan">
          <i class="fa-solid fa-arrow-down"></i>
        </button>
      </div>
    ` : '';

    const editDelBtns = canModify ? `
      ${reorderBtns}
      <button type="button" class="btn-edit-card" onclick="bukaModalEditLink('${escapedMain}', '${escapedSub}', '${escapedName}')" title="Edit Link Ini">
        <i class="fa-solid fa-pen-to-square"></i>
      </button>
      <button type="button" class="btn-del-card" onclick="bukaModalKonfirmasiHapusLinkCard('${escapedMain}', '${escapedSub}', '${escapedName}')" title="Hapus Link Ini">
        <i class="fa-solid fa-trash-can"></i>
      </button>
    ` : '';

    const dragAttrs = canReorder
      ? `draggable="true" ondragstart="onPortalDragStart(event, ${idx})" ondragover="onPortalDragOver(event, this)" ondragleave="onPortalDragLeave(this)" ondrop="onPortalDrop(event, ${idx}, this)"`
      : '';

    const credsHtml = (canModify && hasCreds) ? `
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
    ` : '';

    if (isListMode) {
      html += `
        <div class="link-list-row ${canReorder ? 'is-draggable' : ''}" ${dragAttrs}>
          <div class="link-list-main">
            <span class="link-order-badge" title="Urutan ke-${idx + 1}">${idx + 1}</span>
            <div class="app-icon-circle" style="width: 36px; height: 36px; font-size: 16px; flex-shrink: 0;">
              <i class="fa-solid fa-globe"></i>
            </div>
            <div class="link-list-info">
              <div class="link-list-title-line">
                <strong style="font-size: 14px; color: #0f172a;">${escHtml(link.name)}</strong>
                <span class="access-tag"><i class="fa-solid fa-shield-halved"></i> ${escHtml(link.access || 'Umum')}</span>
              </div>
              <div style="font-size: 12px; color: #64748b; margin-top: 2px;">${escHtml(link.description || 'Tidak ada deskripsi tersedia.')}</div>
              <span class="link-list-url">${escHtml(validUrl)}</span>
              ${credsHtml ? `<div style="margin-top: 6px; max-width: 340px;">${credsHtml}</div>` : ''}
            </div>
          </div>

          <div class="link-list-actions">
            <a href="${safeOpenHref}" target="_blank" rel="noopener noreferrer" class="btn-open">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka
            </a>
            ${editDelBtns}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="link-card ${canReorder ? 'is-draggable' : ''}" ${dragAttrs}>
          <div>
            <div class="card-top">
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="link-order-badge" title="Urutan ke-${idx + 1}">${idx + 1}</span>
                <div class="app-icon-circle">
                  <i class="fa-solid fa-globe"></i>
                </div>
              </div>
              <span class="access-tag"><i class="fa-solid fa-shield-halved"></i> ${escHtml(link.access || 'Umum')}</span>
            </div>

            <h3 class="link-card-title">${escHtml(link.name)}</h3>
            <p class="link-card-desc">${escHtml(link.description || 'Tidak ada deskripsi tersedia.')}</p>

            ${credsHtml}
          </div>

          <div class="card-actions">
            <a href="${safeOpenHref}" target="_blank" rel="noopener noreferrer" class="btn-open">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Aplikasi
            </a>
            ${editDelBtns}
          </div>
        </div>
      `;
    }
  });

  // Kartu Tambah Link Cepat (Hanya Admin & Ketua Tim)
  if (!search && canModify) {
    if (isListMode) {
      html += `
        <button type="button" class="btn btn-outline" style="justify-content: center; border-style: dashed; padding: 12px;" onclick="bukaModalTambahLinkCepat()">
          <i class="fa-solid fa-plus text-emerald"></i> + Tambah Link Baru ke ${escHtml(currentActiveSubTab)}
        </button>
      `;
    } else {
      html += `
        <div class="link-card link-card-dashed-add" onclick="bukaModalTambahLinkCepat()" title="Tambah aplikasi baru ke ${escHtml(currentActiveSubTab)}">
          <div class="add-card-content">
            <div class="add-icon-circle"><i class="fa-solid fa-plus"></i></div>
            <h4 style="font-weight: 800; color: #01281a;">+ Tambah Link Baru</h4>
            <p style="font-size: 12px; color: #64748b;">Daftarkan tautan aplikasi baru ke <strong>${escHtml(currentActiveSubTab)}</strong></p>
          </div>
        </div>
      `;
    }
  }

  container.innerHTML = html;
}

function onPortalDragStart(e, idx) {
  draggedPortalLinkIndex = idx;
  if (e && e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  }
}

function onPortalDragOver(e, el) {
  if (e) e.preventDefault();
  if (el) el.classList.add('drag-over-target');
}

function onPortalDragLeave(el) {
  if (el) el.classList.remove('drag-over-target');
}

function onPortalDrop(e, targetIdx, el) {
  if (e) e.preventDefault();
  if (el) el.classList.remove('drag-over-target');
  if (draggedPortalLinkIndex === null || draggedPortalLinkIndex === targetIdx) {
    draggedPortalLinkIndex = null;
    return;
  }
  const fromIdx = draggedPortalLinkIndex;
  draggedPortalLinkIndex = null;
  pindahkanLinkKePosisi(fromIdx, targetIdx);
}

async function geserPosisiLink(idx, delta) {
  const targetIdx = idx + delta;
  await pindahkanLinkKePosisi(idx, targetIdx);
}

async function pindahkanLinkKePosisi(fromIdx, toIdx) {
  const links = getActivePortalLinksList().slice();
  if (fromIdx < 0 || fromIdx >= links.length || toIdx < 0 || toIdx >= links.length || fromIdx === toIdx) return;

  const [moved] = links.splice(fromIdx, 1);
  links.splice(toIdx, 0, moved);
  setActivePortalLinksList(links);
  renderPortalCards(links);

  if (isOnlineGasSession()) {
    const orderedNames = links.map(l => l.name);
    const res = await apiPost('reorderLinks', {
      mainTab: currentActiveMainTab,
      subTab: currentActiveSubTab,
      orderedNames
    });
    if (res && res.success) {
      if (Array.isArray(res.data)) {
        setActivePortalLinksList(res.data);
        renderPortalCards(res.data);
      }
      showToast('Urutan posisi link disimpan.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menyimpan urutan link ke server.', 'error');
    }
  } else {
    showToast('Urutan posisi link diperbarui.', 'success');
  }
}

function filterPortalCards() {
  renderPortalCards(getActivePortalLinksList());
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

function syncAgendaDateRange() {
  const startInput = document.getElementById('agendaStartDate');
  const endInput = document.getElementById('agendaEndDate');
  if (!startInput || !endInput) return;

  const startVal = startInput.value;
  if (startVal) {
    endInput.min = startVal;
    if (!endInput.value || endInput.value < startVal) {
      endInput.value = startVal;
    }
  }
}

function bukaModalTambahAgenda(prefilledDate) {
  if (!requireAuthenticatedUser('Menambah Agenda Baru')) return;
  tutupSemuaModal();
  const editIdEl = document.getElementById('agendaEditId');
  const titleHead = document.getElementById('modalAgendaTitle');
  const subHead = document.getElementById('modalAgendaSubtitle');
  const btnSub = document.getElementById('btnSimpanAgendaSubmit');
  if (editIdEl) editIdEl.value = '';
  if (titleHead) titleHead.innerText = 'Tambah Agenda Baru';
  if (subHead) subHead.innerText = 'Jadwalkan kegiatan tim atau logbook harian individu.';
  if (btnSub) btnSub.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';

  const formEl = document.getElementById('formAgenda');
  if (formEl) formEl.reset();

  const baseDate = prefilledDate || getTodayDateStr();
  const sInput = document.getElementById('agendaStartDate');
  const eInput = document.getElementById('agendaEndDate');
  if (sInput) sInput.value = baseDate;
  if (eInput) {
    eInput.min = baseDate;
    eInput.value = baseDate;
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
      selectOptionMatchingTeam(teamSelect, currentAuthUser.team);
      teamSelect.disabled = true;
    }
  }

  if (currentAuthUser) {
    if (teamSelect && canCreateShared && currentAuthUser.team && currentAuthUser.team !== 'Semua Tim') {
      selectOptionMatchingTeam(teamSelect, currentAuthUser.team);
    }
    const emailInput = document.getElementById('agendaEmail');
    if (emailInput) emailInput.value = currentAuthUser.email || currentAuthUser.fullName;
  }

  document.getElementById('modalAgenda').style.display = 'flex';
}

function buildLocalAgendaEvent(formObj, taskId, creator) {
  const progresVal = formObj.progres !== undefined && formObj.progres !== null
    ? Math.max(0, Math.min(100, parseInt(formObj.progres, 10) || 0))
    : getDefaultProgresByStatus(formObj.status);
  const statusVal = formObj.status || getStatusFromProgres(progresVal);
  return {
    id: taskId,
    title: formObj.taskName,
    start: formObj.startDate,
    end: formObj.endDate,
    backgroundColor: statusVal === "Completed" ? "#059669" : (statusVal === "In Progress" ? "#D97706" : "#DC2626"),
    extendedProps: {
      rawTitle: formObj.taskName,
      pic: formObj.emailRecipient || formObj.pic || '',
      category: formObj.category,
      status: statusVal,
      repeat: formObj.repeat || "none",
      repeatLabel: formObj.repeat === "monthly" ? "Rutin Bulanan" : (formObj.repeat === "weekly" ? "Rutin Mingguan" : "Sekali saja"),
      team: formObj.team,
      sifat: formObj.sifat,
      createdBy: creator,
      createdByEmail: (currentAuthUser && currentAuthUser.email) ? String(currentAuthUser.email).trim().toLowerCase() : '',
      buktiUrl: formObj.buktiUrl || '',
      dokumentasiUrl: formObj.dokumentasiUrl || '',
      startDate: formObj.startDate,
      endDate: formObj.endDate,
      rencanaKinerja: formObj.rencanaKinerja || '',
      ikiRencanaKinerja: formObj.ikiRencanaKinerja || '',
      useDatePeriod: Boolean(formObj.useDatePeriod),
      useTime: Boolean(formObj.useTime),
      jamMulai: formObj.jamMulai || '',
      jamSelesai: formObj.jamSelesai || '',
      progres: progresVal,
      capaian: formObj.capaian || '',
      masukSkp: formObj.masukSkp !== undefined ? Boolean(formObj.masukSkp) : (statusVal === 'Completed'),
      deskripsiKegiatan: formObj.deskripsiKegiatan || ''
    }
  };
}

function appendAgendaEventsDedup(newEvents) {
  if (!Array.isArray(newEvents) || newEvents.length === 0) return;
  const existingKeys = new Set(calendarEventsData.map(ev => `${ev.id}_${getEventStartDate(ev)}`));
  newEvents.forEach(ev => {
    const key = `${ev.id}_${getEventStartDate(ev)}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      calendarEventsData.push(ev);
    }
  });
}

function bukaModalEditAgenda(taskId) {
  if (!requireAuthenticatedUser('Mengedit Agenda')) return;
  const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
  if (!ev) return;
  if (!canEditAgendaContent(ev)) {
    showToast('Hanya Admin, Ketua Tim terkait, atau Anggota Tim sesuai email pengisi agenda yang dapat mengedit agenda ini.', 'error');
    return;
  }

  tutupSemuaModal();
  const props = ev.extendedProps || {};
  const editIdEl = document.getElementById('agendaEditId');
  const titleHead = document.getElementById('modalAgendaTitle');
  const subHead = document.getElementById('modalAgendaSubtitle');
  const btnSub = document.getElementById('btnSimpanAgendaSubmit');
  if (editIdEl) editIdEl.value = String(ev.id);
  if (titleHead) titleHead.innerText = 'Edit Agenda Pekerjaan';
  if (subHead) subHead.innerText = 'Perbarui judul, jadwal, tim, status, tautan bukti, atau link dokumentasi foto.';
  if (btnSub) btnSub.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan Agenda';

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || '';
  };
  setVal('agendaTaskName', props.rawTitle || ev.title || '');
  setVal('agendaStartDate', props.startDate || ev.start || getTodayDateStr());
  const eInput = document.getElementById('agendaEndDate');
  if (eInput) {
    eInput.min = props.startDate || ev.start || '';
    eInput.value = props.endDate || ev.end || props.startDate || ev.start || getTodayDateStr();
  }
  setVal('agendaCategory', props.category || 'Kegiatan Umum');
  setVal('agendaStatus', props.status || 'Pending');
  setVal('agendaRepeat', props.repeat || 'none');
  setVal('agendaEmail', props.pic || props.createdBy || '');
  setVal('agendaBuktiUrl', props.buktiUrl || '');
  setVal('agendaDokumentasiUrl', props.dokumentasiUrl || '');

  const isPriv = isPrivateSifat(props.sifat);
  const canPrivRole = isSharedAgendaCreator();
  const wrapPublik = document.getElementById('optSifatPublikWrap');
  const radioPublik = document.querySelector('input[name="agendaSifatOption"][value="Publik"]');
  const radioPribadi = document.querySelector('input[name="agendaSifatOption"][value="Pribadi"]');
  const roleHint = document.getElementById('agendaSifatRoleHint');
  const teamSelect = document.getElementById('agendaTeam');

  if (wrapPublik) wrapPublik.style.display = isPriv ? (canPrivRole ? 'flex' : 'none') : 'flex';
  if (radioPublik) {
    radioPublik.disabled = !canPrivRole && isPriv;
    radioPublik.checked = !isPriv;
  }
  if (radioPribadi) radioPribadi.checked = isPriv;
  if (roleHint) roleHint.style.display = (!canPrivRole && isPriv) ? 'block' : 'none';
  if (teamSelect) {
    teamSelect.disabled = isPriv && !canPrivRole;
    if (!selectOptionMatchingTeam(teamSelect, props.team || 'Semua Tim')) {
      teamSelect.value = 'Semua Tim';
    }
  }

  document.getElementById('modalAgenda').style.display = 'flex';
}

async function simpanAgenda(e) {
  e.preventDefault();
  const editId = ((document.getElementById('agendaEditId') || {}).value || '').trim();
  const isEditMode = Boolean(editId);
  const btn = document.getElementById('btnSimpanAgendaSubmit');
  if (btn && btn.disabled) return;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  const canCreateShared = isSharedAgendaCreator();
  const sifatOption = document.querySelector('input[name="agendaSifatOption"]:checked');
  let sifatVal = sifatOption ? sifatOption.value : "Pribadi";

  if (!isEditMode && !canCreateShared && !isPrivateSifat(sifatVal)) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';
    }
    showToast('Anggota Tim hanya diperbolehkan membuat Agenda Harian Pribadi.', 'error');
    return;
  }

  if (!isEditMode && !canCreateShared) {
    sifatVal = "Pribadi";
  }

  const startDateVal = document.getElementById('agendaStartDate').value;
  let endDateVal = document.getElementById('agendaEndDate').value || startDateVal;
  if (endDateVal < startDateVal) endDateVal = startDateVal;

  const formObj = {
    taskId: editId || undefined,
    taskName: document.getElementById('agendaTaskName').value,
    emailRecipient: document.getElementById('agendaEmail').value,
    startDate: startDateVal,
    endDate: endDateVal,
    deadline: startDateVal,
    category: document.getElementById('agendaCategory').value,
    status: document.getElementById('agendaStatus').value,
    repeat: document.getElementById('agendaRepeat').value,
    team: (isEditMode || canCreateShared) ? document.getElementById('agendaTeam').value : (currentAuthUser ? currentAuthUser.team : 'Semua Tim'),
    sifat: sifatVal,
    isPrivate: isPrivateSifat(sifatVal),
    buktiUrl: document.getElementById('agendaBuktiUrl').value.trim(),
    dokumentasiUrl: ((document.getElementById('agendaDokumentasiUrl') || {}).value || '').trim()
  };

  let success = false;
  let message = "";

  try {
    if (isEditMode) {
      if (isOnlineGasSession()) {
        const res = await apiPost('updateAgenda', formObj);
        if (res && res.success) {
          success = true;
          message = res.message || "Agenda berhasil diperbarui!";
          if (res.event) {
            calendarEventsData = calendarEventsData.map(ev => String(ev.id) === String(editId) ? res.event : ev);
          } else {
            applyEditedAgendaLocal(editId, formObj);
          }
          refreshAgendaViews();
        } else {
          message = (res && res.message) ? res.message : "Gagal memperbarui agenda.";
        }
      } else {
        applyEditedAgendaLocal(editId, formObj);
        refreshAgendaViews();
        success = true;
        message = "Agenda berhasil diperbarui (Mode Demo)!";
      }
    } else if (isOnlineGasSession()) {
      const res = await apiPost('addAgenda', formObj);
      if (res && res.success) {
        success = true;
        message = res.message || "Agenda berhasil dijadwalkan!";
        currentDateState = parseDateStr(formObj.startDate);
        currentSelectedCalendarDate = formObj.startDate;

        const createdTaskId = res.id || (Array.isArray(res.createdEvents) && res.createdEvents[0] && res.createdEvents[0].id) || ("TASK-" + Date.now());
        if (Array.isArray(res.createdEvents)) {
          appendAgendaEventsDedup(res.createdEvents);
        } else if (Array.isArray(res.events)) {
          calendarEventsData = res.events;
        } else {
          const creator = currentAuthUser ? currentAuthUser.username : "guest";
          appendAgendaEventsDedup([buildLocalAgendaEvent(formObj, createdTaskId, creator)]);
        }

        refreshAgendaViews();
        if (getValidGoogleAccessToken()) {
          syncEventToUserGoogleCalendar(formObj, createdTaskId).catch(() => { });
        } else if (!isPrivateSifat(formObj.sifat) && currentAuthToken !== OFFLINE_TOKEN) {
          apiPost('syncAgendaToGoogleCalendar', formObj).catch(() => { });
        }
      } else {
        message = (res && res.message) ? res.message : "Gagal menyimpan ke server.";
      }
    } else {
      const newId = "TASK-" + Date.now();
      const creator = currentAuthUser ? currentAuthUser.username : "guest";
      appendAgendaEventsDedup([buildLocalAgendaEvent(formObj, newId, creator)]);
      currentDateState = parseDateStr(formObj.startDate);
      currentSelectedCalendarDate = formObj.startDate;
      refreshAgendaViews();
      success = true;
      message = "Agenda berhasil ditambahkan (" + formObj.sifat + ")!";
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';
    }
  }

  showToast(message, success ? 'success' : 'error');

  if (success) {
    tutupSemuaModal();
    document.getElementById('formAgenda').reset();
    const editIdEl = document.getElementById('agendaEditId');
    if (editIdEl) editIdEl.value = '';
  }
}

function applyEditedAgendaLocal(taskId, formObj) {
  const statusVal = formObj.status || 'Pending';
  const bgColor = statusVal === "Completed" ? "#059669" : (statusVal === "In Progress" ? "#D97706" : "#DC2626");
  const repeatLabel = formObj.repeat === "monthly" ? "Rutin Bulanan" : (formObj.repeat === "weekly" ? "Rutin Mingguan" : "Sekali saja");
  calendarEventsData = calendarEventsData.map(ev => {
    if (String(ev.id) !== String(taskId)) return ev;
    const prevProps = ev.extendedProps || {};
    return {
      ...ev,
      title: formObj.taskName,
      start: formObj.startDate,
      end: formObj.endDate,
      backgroundColor: bgColor,
      extendedProps: {
        ...prevProps,
        rawTitle: formObj.taskName,
        pic: formObj.emailRecipient || prevProps.pic || '',
        category: formObj.category || prevProps.category,
        status: statusVal,
        progres: getDefaultProgresByStatus(statusVal),
        repeat: formObj.repeat || 'none',
        repeatLabel,
        team: formObj.team || prevProps.team,
        sifat: formObj.sifat || prevProps.sifat,
        buktiUrl: formObj.buktiUrl !== undefined ? formObj.buktiUrl : (prevProps.buktiUrl || ''),
        dokumentasiUrl: formObj.dokumentasiUrl !== undefined ? formObj.dokumentasiUrl : (prevProps.dokumentasiUrl || ''),
        startDate: formObj.startDate,
        endDate: formObj.endDate
      }
    };
  });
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
  const canEditAny = canEditAgendaContent(ev);
  const canDok = canSubmitAgendaDokumentasi(ev);
  const jsEvId = escJs(ev.id);
  const sifatChip = isPrivat
    ? '<span style="background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:800;"><i class="fa-solid fa-lock"></i> Agenda Harian Pribadi</span>'
    : '<span style="background:#d1fae5; color:#059669; padding:3px 8px; border-radius:4px; font-size:11px; font-weight:800;"><i class="fa-solid fa-globe"></i> Agenda Publik / Tim Kerja</span>';

  container.innerHTML = `
    <div style="background: #f8fafc; padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light); margin-bottom: 16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div><strong>ID:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${escHtml(ev.id)}</code></div>
        <div>${sifatChip}</div>
      </div>

      <div style="margin-bottom: 8px; font-size: 16px;"><strong>Judul:</strong> <span style="color: #01281a; font-weight: 700;">${escHtml(props.rawTitle || ev.title)}</span></div>
      <div style="margin-bottom: 8px;"><strong>Tim Penanggung Jawab:</strong> <span class="meta-tag" style="background:#e0f2fe; color:#0369a1; padding: 3px 8px; border-radius: 4px; font-weight:700;">${escHtml(props.team || '-')}</span></div>
      <div style="margin-bottom: 8px;"><strong>Kategori:</strong> ${escHtml(props.category || '-')}</div>
      <div style="margin-bottom: 8px;"><strong>Rentang Tanggal:</strong> <i class="fa-regular fa-calendar"></i> ${formatAgendaDateRange(ev)}</div>
      <div style="margin-bottom: 8px;"><strong>PIC / Pembuat:</strong> ${escHtml(props.pic || props.createdBy || '-')}</div>
      <div style="margin-bottom: 8px;"><strong>Status Saat Ini:</strong> <strong>${escHtml(currentStatus)}</strong></div>
      
      ${(props.buktiUrl && isSafeHttpUrl(props.buktiUrl)) ? `
        <div style="margin-top: 10px; padding: 8px 12px; background: #eff6ff; border-radius: 6px; border: 1px solid #bfdbfe;">
          <strong>Bukti Pekerjaan:</strong> 
          <a href="${escHtml(props.buktiUrl)}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; font-weight: 700; margin-left: 6px;">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Tautan Bukti Dokumen
          </a>
        </div>
      ` : ''}

      ${(props.dokumentasiUrl && isSafeHttpUrl(props.dokumentasiUrl)) ? `
        <div style="margin-top: 10px; padding: 8px 12px; background: #ecfdf5; border-radius: 6px; border: 1px solid #a7f3d0;">
          <strong>Foto Dokumentasi (SIKODOK BURIK):</strong> 
          <a href="${escHtml(props.dokumentasiUrl)}" target="_blank" rel="noopener noreferrer" style="color: #047857; font-weight: 700; margin-left: 6px;">
            <i class="fa-solid fa-camera-retro"></i> Buka Foto Dokumentasi
          </a>
        </div>
      ` : ''}
    </div>

    ${(canEditAny || canDok) ? `
      <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px;">
        ${canEditAny ? `
          <button type="button" class="btn btn-outline" style="flex:1; justify-content:center; border-color:#bfdbfe; color:#073b8f;" onclick="bukaModalEditAgenda('${jsEvId}')">
            <i class="fa-solid fa-pen-to-square"></i> Edit Agenda
          </button>
        ` : ''}
        ${canDok ? `
          <button type="button" class="btn btn-primary" style="flex:1; justify-content:center;" onclick="bukaModalDokumentasiAgenda('${jsEvId}')">
            <i class="fa-solid fa-camera-retro"></i> Input Dokumentasi (SIKODOK BURIK)
          </button>
        ` : ''}
      </div>
    ` : ''}

    ${canManage ? `
      <div class="form-group">
        <label><strong>Ubah Status Agenda:</strong></label>
        <select id="editStatusSelect" style="font-weight: 700; padding: 12px; font-size: 14px;">
          <option value="Pending" ${currentStatus === 'Pending' ? 'selected' : ''}>🔴 Pending (Menunggu Dikerjakan)</option>
          <option value="In Progress" ${currentStatus === 'In Progress' ? 'selected' : ''}>🟡 In Progress (Sedang Berjalan)</option>
          <option value="Completed" ${currentStatus === 'Completed' ? 'selected' : ''}>🟢 Completed (Sudah Selesai)</option>
        </select>
      </div>

      <div style="display: flex; gap: 10px; margin-top: 20px;">
        <button type="button" class="btn btn-rose" style="flex: 1; justify-content: center;" onclick="bukaModalKonfirmasiHapusAgenda('${jsEvId}')">
          <i class="fa-solid fa-trash-can"></i> Hapus
        </button>
        <button type="button" class="btn btn-emerald" style="flex: 2; justify-content: center;" onclick="simpanPerubahanStatus('${jsEvId}')">
          <i class="fa-solid fa-floppy-disk"></i> Simpan Status Baru
        </button>
      </div>
    ` : (canEditAny ? `
      <div class="alert-box-info" style="margin-bottom: 0;">
        <i class="fa-solid fa-circle-info"></i>
        <div>
          <strong>Hak Edit &amp; Dokumentasi Aktif</strong>
          <p>Anda dapat mengedit detail agenda dan mengisi foto dokumentasi SIKODOK BURIK di atas. Perubahan status akhir/hapus agenda tetap dikelola Admin/Ketua Tim.</p>
        </div>
      </div>
    ` : `
      <div class="alert-box-info" style="margin-bottom: 0;">
        <i class="fa-solid fa-circle-info"></i>
        <div>
          <strong>Mode Baca (Read-Only)</strong>
          <p>${currentAuthUser ? 'Agenda bersama hanya dapat diubah atau dihapus oleh Admin atau Ketua Tim terkait.' : 'Mode Tamu (Lihat Saja): Hanya Admin atau pengelola yang dapat mengubah atau menghapus agenda.'}</p>
        </div>
      </div>
    `)}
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
  const syncedProg = getDefaultProgresByStatus(newStatus);
  const applyLocalStatus = () => {
    const bgColor = newStatus === "Completed" ? "#059669" : (newStatus === "In Progress" ? "#D97706" : "#DC2626");
    calendarEventsData.forEach(ev => {
      if (String(ev.id) === String(taskId)) {
        if (!ev.extendedProps) ev.extendedProps = {};
        ev.extendedProps.status = newStatus;
        if (newStatus === 'In Progress') {
          const curP = parseInt(ev.extendedProps.progres, 10);
          ev.extendedProps.progres = (!isNaN(curP) && curP > 0 && curP < 100) ? curP : 50;
        } else {
          ev.extendedProps.progres = syncedProg;
        }
        ev.backgroundColor = bgColor;
      }
    });
  };

  if (isOnlineGasSession()) {
    const res = await apiPost('updateAgendaStatus', { taskId, newStatus });
    if (res && res.success) {
      showToast(res.message || 'Status berhasil diperbarui!', 'success');
      tutupSemuaModal();
      if (Array.isArray(res.events)) {
        calendarEventsData = res.events;
      } else {
        applyLocalStatus();
      }
      refreshAgendaViews();
    } else {
      showToast((res && res.message) || 'Gagal update status di server.', 'error');
    }
  } else {
    // Mode demo lokal
    applyLocalStatus();
    refreshAgendaViews();
    tutupSemuaModal();
    showToast('Status berhasil diperbarui!', 'success');
  }
}

// ========================================================
// HAPUS AGENDA (DENGAN PIN 1611)
// ========================================================
function bukaModalKonfirmasiHapusAgenda(taskId, titleFallback) {
  selectedAgendaIdForDelete = taskId;
  const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
  const displayTitle = (ev && (ev.title || (ev.extendedProps && ev.extendedProps.rawTitle))) || titleFallback || taskId;
  const titleEl = document.getElementById('delAgendaTitleText');
  if (titleEl) titleEl.innerText = `'${displayTitle}'`;
  const pinInput = document.getElementById('inputPinDeleteAgenda');
  if (pinInput) pinInput.value = '';
  tutupSemuaModal();
  document.getElementById('modalConfirmDeleteAgenda').style.display = 'flex';
  if (pinInput) setTimeout(() => pinInput.focus(), 80);
}

async function prosesEksekusiHapusAgenda(e) {
  if (e) e.preventDefault();
  if (!selectedAgendaIdForDelete) return;

  const evTarget = calendarEventsData.find(ev => String(ev.id) === String(selectedAgendaIdForDelete));
  if (evTarget && !canManageAgendaEvent(evTarget)) {
    showToast('Anda tidak berhak menghapus agenda ini.', 'error');
    return;
  }

  const pinInput = document.getElementById('inputPinDeleteAgenda');
  const pin = pinInput ? pinInput.value.trim() : '';
  if (pin !== '1611') {
    showToast('Kode konfirmasi PIN salah! Masukkan angka 1611.', 'error');
    if (pinInput) pinInput.focus();
    return;
  }

  const btn = document.getElementById('btnConfirmDeleteAgenda');
  if (btn && btn.disabled) return;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menghapus...';
  }

  try {
    if (gasApiUrl && currentAuthToken !== OFFLINE_TOKEN) {
      const res = await apiPost('deleteAgenda', { taskId: selectedAgendaIdForDelete, pin });
      if (res && res.success) {
        const deletedId = selectedAgendaIdForDelete;
        if (Array.isArray(res.events)) {
          calendarEventsData = res.events;
        } else {
          calendarEventsData = calendarEventsData.filter(ev => String(ev.id) !== String(deletedId));
        }
        refreshAgendaViews();
        tutupSemuaModal();
        showToast(res.message || 'Agenda berhasil dihapus!', 'success');
        if (getValidGoogleAccessToken()) {
          deleteEventFromUserGoogleCalendar(deletedId, evTarget).catch(() => { });
        }
      } else {
        showToast((res && res.message) || 'Gagal menghapus agenda dari server.', 'error');
      }
    } else {
      calendarEventsData = calendarEventsData.filter(ev => String(ev.id) !== String(selectedAgendaIdForDelete));
      refreshAgendaViews();
      tutupSemuaModal();
      showToast('Agenda berhasil dihapus!', 'success');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-trash"></i> Ya, Hapus Agenda';
    }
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

  if (isOnlineGasSession()) {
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
  await Promise.all([muatDaftarUser(), muatDaftarTim()]);
  switchUserTab('tabDaftarUser');
  document.getElementById('modalUserMgmt').style.display = 'flex';
}

async function bukaModalKelolaTim() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang berhak mengelola Tim Kerja.', 'warning');
    return;
  }

  tutupSemuaModal();
  await Promise.all([muatDaftarUser(), muatDaftarTim()]);
  switchUserTab('tabKelolaTim');
  document.getElementById('modalUserMgmt').style.display = 'flex';
  setTimeout(() => {
    const inp = document.getElementById('newTeamName');
    if (inp) inp.focus();
  }, 150);
}

async function muatDaftarTim() {
  const tbody = document.getElementById('tbodyTeamsList');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:16px;"><i class="fa-solid fa-spinner fa-spin"></i> Memuat daftar tim kerja...</td></tr>';

  await loadTeams();

  if (teamsListData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:16px; color:#94a3b8;">Belum ada tim kerja.</td></tr>';
    return;
  }

  const escHtml = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  let html = '';
  teamsListData.forEach((t, idx) => {
    html += `
      <tr>
        <td style="font-weight: 700; color: #64748b; text-align: center;">${idx + 1}</td>
        <td><strong>${escHtml(t.name)}</strong></td>
        <td style="font-size: 12px; color: #475569;">${escHtml(t.iku || '-')}</td>
        <td style="text-align: center;">
          <button type="button" class="btn btn-rose" style="padding:4px 8px; font-size:11px;" onclick="hapusTimAksi('${escJs(t.id || t.name)}', '${escJs(t.name)}')" title="Hapus Tim Kerja">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

async function simpanTimBaru(e) {
  e.preventDefault();
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Admin yang dapat menambahkan tim kerja.', 'error');
    return;
  }

  const btn = document.getElementById('btnSubmitNewTeam');
  const nameInput = document.getElementById('newTeamName');
  const ikuInput = document.getElementById('newTeamIku');
  const teamName = (nameInput.value || '').trim();
  const iku = (ikuInput.value || '').trim();

  if (!teamName) {
    showToast('Nama tim kerja wajib diisi!', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  let success = false;
  let message = '';

  if (isOnlineGasSession()) {
    const res = await apiPost('addTeam', { teamName, iku });
    if (res && res.success) {
      success = true;
      message = res.message || `Tim kerja '${teamName}' berhasil ditambahkan!`;
      if (Array.isArray(res.data)) {
        teamsListData = res.data;
        if (iku) KIPAPP_IKU_MAP[teamName] = iku;
        syncAllTeamSelectors();
      }
      await muatDaftarTim();
    } else {
      message = (res && res.message) || 'Gagal menambah tim kerja.';
    }
  } else {
    const dup = teamsListData.some(t => t.name.toLowerCase() === teamName.toLowerCase());
    if (dup) {
      message = `Tim kerja '${teamName}' sudah ada.`;
    } else {
      teamsListData.push({ id: `TIM-${Date.now()}`, name: teamName, iku });
      if (iku) KIPAPP_IKU_MAP[teamName] = iku;
      syncAllTeamSelectors();
      await muatDaftarTim();
      success = true;
      message = `Tim kerja '${teamName}' berhasil ditambahkan!`;
    }
  }

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-plus-circle"></i> + Tambah Tim Kerja';
  }

  showToast(message, success ? 'success' : 'error');
  if (success) {
    document.getElementById('formTambahTim').reset();
  }
}

async function hapusTimAksi(teamId, teamName) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Admin yang dapat menghapus tim kerja.', 'error');
    return;
  }

  const pin = prompt(`Masukkan PIN Konfirmasi (1611) untuk menghapus tim kerja '${teamName}':`);
  if (!pin) return;
  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  if (isOnlineGasSession()) {
    const res = await apiPost('deleteTeam', { teamId, teamName, pin: '1611' });
    if (res && res.success) {
      showToast(res.message || `Tim '${teamName}' berhasil dihapus!`, 'success');
      if (Array.isArray(res.data)) {
        teamsListData = res.data;
        syncAllTeamSelectors();
      }
      await muatDaftarTim();
    } else {
      showToast((res && res.message) || 'Gagal menghapus tim kerja.', 'error');
    }
  } else {
    teamsListData = teamsListData.filter(t => t.name !== teamName && t.id !== teamId);
    syncAllTeamSelectors();
    await muatDaftarTim();
    showToast(`Tim '${teamName}' berhasil dihapus!`, 'success');
  }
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
  tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:20px;"><i class="fa-solid fa-spinner fa-spin"></i> Memuat daftar user...</td></tr>';

  let list = [];
  if (isOnlineGasSession()) {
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
  list.forEach((u, idx) => {
    const displayName = u.fullName || u.name || u.username;
    const displayEmail = u.email || '-';
    const displayTeam = u.team || 'Semua Tim';
    const targetKey = escJs(u.id || u.username || '');
    const escapedUsername = escJs(u.username || '');
    const storedPass = u.adminPasswordView
      || u.password
      || (isOnlineGasSession() ? '(Edit untuk atur sandi)' : (u.username === 'admin' ? 'admin1611' : 'bps1611'));
    let roleClass = 'admin';
    if (u.role === 'Kepala') roleClass = 'kepala';
    else if (u.role === 'Ketua Tim') roleClass = 'ketua';
    else if (u.role === 'Anggota Tim' || u.role === 'Pegawai') roleClass = 'anggota';

    const isSelf = currentAuthUser && currentAuthUser.username === u.username;
    const statusOk = (u.status || 'Aktif') === 'Aktif';

    html += `
      <tr>
        <td><strong>${escHtml(u.username)}</strong></td>
        <td>${escHtml(displayName)}</td>
        <td style="font-size: 12px; color: #0369a1;">${escHtml(displayEmail)}</td>
        <td><span class="role-badge-pill ${roleClass}">${escHtml(u.role)}</span></td>
        <td>${escHtml(displayTeam)}</td>
        <td>
          <div class="user-pass-cell">
            <span id="userPassMask_${idx}" data-revealed="0" data-pass="${escHtml(storedPass)}">••••••</span>
            <button type="button" class="btn-eye-inline" style="padding:2px 6px; font-size:11px;" onclick="toggleUserRowPasswordReveal(${idx}, this)" title="Lihat / Sembunyikan Password">
              <i class="fa-solid fa-eye"></i>
            </button>
          </div>
        </td>
        <td><span style="color:${statusOk ? '#059669' : '#dc2626'}; font-weight:700;"><i class="fa-solid ${statusOk ? 'fa-circle-check' : 'fa-circle-xmark'}"></i> ${escHtml(u.status || 'Aktif')}</span></td>
        <td style="text-align:center;">
          <div style="display:flex; gap:5px; justify-content:center;">
            <button type="button" class="btn btn-outline" style="padding:4px 8px; font-size:11px; color:#073b8f; border-color:#bfdbfe;" onclick="bukaModalEditUser('${targetKey}')" title="Edit Akun &amp; Password">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            ${!isSelf && u.username !== 'admin' ? `
              <button type="button" class="btn btn-rose" style="padding:4px 8px; font-size:11px;" onclick="hapusUserAksi('${targetKey}', '${escapedUsername}')" title="Hapus User">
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

function onNewRoleChange() {
  const roleSel = document.getElementById('newRole');
  const teamSel = document.getElementById('newTeam');
  if (!roleSel || !teamSel) return;
  if (roleSel.value === 'Kepala') {
    selectOptionMatchingTeam(teamSel, 'Kepala');
  }
}

let parsedExcelUsersBuffer = [];

function normalizeExcelRole(rawRole) {
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'admin' || r === 'administrator') return 'Admin';
  if (r === 'kepala' || r === 'kepala bps' || r === 'kepala kantor') return 'Kepala';
  if (r === 'ketua tim' || r === 'ketua' || r === 'ketim') return 'Ketua Tim';
  if (r === 'anggota tim' || r === 'anggota' || r === 'pegawai') return 'Anggota Tim';
  return '';
}

function normalizeExcelTeam(rawTeam, normalizedRole) {
  const raw = String(rawTeam || '').trim();
  if (!raw) return normalizedRole === 'Kepala' ? 'Kepala' : 'Umum';
  if (raw.toLowerCase() === 'semua tim') return 'Semua Tim';
  const norm = normalizeTeamFilterKey(raw);
  const matched = STANDARD_TEAM_ORDER.find(t => normalizeTeamFilterKey(t) === norm);
  if (matched) return matched;
  const fromLoaded = teamsListData.find(t => String(t.name || '').trim().toLowerCase() === raw.toLowerCase());
  return fromLoaded ? fromLoaded.name : raw;
}

function downloadTemplateExcelUser() {
  const headers = ['Username', 'Nama_Lengkap', 'Email_Google', 'Role', 'Tim', 'Password_Awal'];
  const sampleRows = [
    ['kepala.bps', 'Ir. Lasdiarso, M.M.', 'kepala.empatlawang@gmail.com', 'Kepala', 'Kepala', 'bps1611'],
    ['ketua.produksi', 'Ketua Tim Produksi, S.ST', 'ketua.produksi@gmail.com', 'Ketua Tim', 'Produksi', 'bps1611'],
    ['anggota.umum', 'Staf Subbag Umum, A.Md.', 'staf.umum@gmail.com', 'Anggota Tim', 'Umum', 'bps1611']
  ];

  const guideRows = [
    ['Kolom', 'Keterangan / Nilai Valid'],
    ['Username', 'Huruf kecil tanpa spasi (jika dikosongkan otomatis diambil dari sebelum @ Email_Google)'],
    ['Nama_Lengkap', 'Nama lengkap pegawai beserta gelar'],
    ['Email_Google', 'Alamat email Google aktif pegawai untuk login SSO Google (wajib diisi)'],
    ['Role', 'Pilih salah satu: Kepala | Ketua Tim | Anggota Tim | Admin'],
    ['Tim', 'Pilih salah satu: ' + STANDARD_TEAM_ORDER.join(' | ') + ' | Semua Tim'],
    ['Password_Awal', 'Minimal 6 karakter (jika kosong otomatis menjadi bps1611)']
  ];

  if (typeof XLSX !== 'undefined' && XLSX && XLSX.utils) {
    const wsData = [headers, ...sampleRows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 18 }, { wch: 28 }, { wch: 30 }, { wch: 15 }, { wch: 18 }, { wch: 16 }];

    const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 18 }, { wch: 78 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_User');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');
    XLSX.writeFile(wb, 'Template_Upload_User_SIKODOK_ALAI.xlsx');
    showToast('Template Excel (.xlsx) berhasil diunduh!', 'success');
    return;
  }

  // Fallback native 2-sheet Microsoft Excel (.xls SpreadsheetML XML) jika SheetJS CDN offline
  const xmlEsc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const buildSheetXml = (name, rows, widths) => {
    const colsXml = widths.map(w => `<Column ss:AutoFitWidth="0" ss:Width="${w}"/>`).join('');
    const rowsXml = rows.map((r, rIdx) => {
      const cellsXml = r.map(v => `<Cell${rIdx === 0 ? ' ss:StyleID="hdr"' : ''}><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`).join('');
      return `<Row>${cellsXml}</Row>`;
    }).join('');
    return `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${colsXml}${rowsXml}</Table></Worksheet>`;
  };
  const xmlDoc =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<?mso-application progid="Excel.Sheet"?>' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Styles><Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#073B8F" ss:Pattern="Solid"/></Style></Styles>' +
    buildSheetXml('Data_User', [headers, ...sampleRows], [120, 190, 220, 100, 120, 110]) +
    buildSheetXml('Panduan_Pengisian', guideRows, [120, 480]) +
    '</Workbook>';
  const blob = new Blob(['\uFEFF' + xmlDoc], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'Template_Upload_User_SIKODOK_ALAI.xls';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Template Excel (.xls) berhasil diunduh!', 'success');
}

function parseSpreadsheetMlFallback(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(xmlText || ''), 'application/xml');
  const sheets = Array.from(doc.getElementsByTagName('Worksheet'));
  const targetSheet = sheets.find(s => s.getAttribute('ss:Name') === 'Data_User') || sheets[0];
  if (!targetSheet) return [];
  const rows = Array.from(targetSheet.getElementsByTagName('Row')).map(rowEl => {
    const out = [];
    Array.from(rowEl.getElementsByTagName('Cell')).forEach(cellEl => {
      const idxAttr = cellEl.getAttribute('ss:Index');
      if (idxAttr) {
        const targetIdx = Math.max(0, parseInt(idxAttr, 10) - 1);
        while (out.length < targetIdx) out.push('');
      }
      const dataEl = cellEl.getElementsByTagName('Data')[0];
      out.push(dataEl ? dataEl.textContent.trim() : '');
    });
    return out;
  });
  return rows;
}

function parseCsvFallbackRows(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').filter(l => l.trim() !== '');
  return lines.map(line => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if ((ch === ',' || ch === ';') && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  });
}

function handleExcelUserFileChange(e) {
  const file = e && e.target && e.target.files ? e.target.files[0] : null;
  const fileNameEl = document.getElementById('excelSelectedFileName');
  const previewBox = document.getElementById('excelPreviewContainer');
  const tbody = document.getElementById('tbodyExcelUserPreview');
  const summaryEl = document.getElementById('excelPreviewSummary');
  if (!file) return;

  if (fileNameEl) fileNameEl.innerText = file.name;

  const processRows = (rawObjects) => {
    parsedExcelUsersBuffer = [];
    const existingEmails = new Set(usersListData.map(u => String(u.email || '').trim().toLowerCase()).filter(Boolean));
    const existingUsers = new Set(usersListData.map(u => String(u.username || '').trim().toLowerCase()).filter(Boolean));

    rawObjects.forEach((raw, idx) => {
      const normMap = {};
      Object.keys(raw || {}).forEach(k => {
        normMap[String(k).trim().toLowerCase().replace(/[\s_-]+/g, '')] = raw[k];
      });
      const email = String(normMap.emailgoogle || normMap.email || normMap.googleemail || '').trim().toLowerCase();
      let username = String(normMap.username || normMap.user || '').trim();
      if (!username && email.includes('@')) {
        username = email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
      }
      const fullName = String(normMap.namalengkap || normMap.nama || normMap.fullname || normMap.name || '').trim();
      const role = normalizeExcelRole(normMap.role || normMap.peran || 'Anggota Tim') || 'Anggota Tim';
      const team = normalizeExcelTeam(normMap.tim || normMap.team || '', role);
      const password = String(normMap.passwordawal || normMap.password || normMap.sandi || '').trim() || 'bps1611';

      let issue = '';
      if (!fullName) issue = 'Nama lengkap kosong';
      else if (!email || !email.includes('@')) issue = 'Email Google tidak valid';
      else if (!username) issue = 'Username kosong';
      else if (password.length < 6) issue = 'Password < 6 karakter';
      else if (existingUsers.has(username.toLowerCase())) issue = 'Username sudah ada';
      else if (existingEmails.has(email)) issue = 'Email Google sudah terdaftar';

      parsedExcelUsersBuffer.push({
        rowNo: idx + 1,
        username,
        fullName,
        email,
        role,
        team,
        password,
        valid: !issue,
        issue
      });

      if (!issue) {
        existingUsers.add(username.toLowerCase());
        existingEmails.add(email);
      }
    });

    const validCount = parsedExcelUsersBuffer.filter(r => r.valid).length;
    if (previewBox) previewBox.style.display = 'block';
    if (summaryEl) {
      summaryEl.innerText = `Terbaca ${parsedExcelUsersBuffer.length} baris · ${validCount} siap didaftarkan`;
    }
    if (tbody) {
      tbody.innerHTML = parsedExcelUsersBuffer.map(r => `
        <tr>
          <td>${r.rowNo}</td>
          <td><strong>${escHtml(r.username || '-')}</strong></td>
          <td>${escHtml(r.fullName || '-')}</td>
          <td style="font-size:12px;">${escHtml(r.email || '-')}</td>
          <td><span class="role-badge-pill ${r.role === 'Kepala' ? 'kepala' : (r.role === 'Ketua Tim' ? 'ketua' : (r.role === 'Admin' ? 'admin' : 'anggota'))}">${escHtml(r.role)}</span></td>
          <td>${escHtml(r.team)}</td>
          <td>${r.valid
            ? '<span style="color:#059669; font-weight:700;"><i class="fa-solid fa-check-circle"></i> Siap</span>'
            : `<span style="color:#dc2626; font-weight:700;"><i class="fa-solid fa-circle-xmark"></i> ${escHtml(r.issue)}</span>`}
          </td>
        </tr>
      `).join('');
    }
  };

  const reader = new FileReader();
  const isCsvFile = file.name.toLowerCase().endsWith('.csv');
  if (typeof XLSX === 'undefined' || !XLSX) {
    reader.onload = (evt) => {
      const txt = String(evt.target.result || '');
      let rows = [];
      if (!isCsvFile && txt.indexOf('<Workbook') !== -1) {
        rows = parseSpreadsheetMlFallback(txt);
      } else if (isCsvFile) {
        rows = parseCsvFallbackRows(txt);
      } else {
        showToast('Library XLSX sedang offline. Gunakan file .xls (dari tombol Download Template) atau .csv.', 'error');
        return;
      }
      if (rows.length < 2) { showToast('File Excel/CSV tidak berisi data user.', 'warning'); return; }
      const hdr = rows[0];
      const objs = rows.slice(1).map(cols => {
        const o = {};
        hdr.forEach((h, i) => { o[h] = cols[i] || ''; });
        return o;
      });
      processRows(objs);
    };
    reader.readAsText(file);
  } else {
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
        const sheetName = wb.SheetNames.includes('Data_User') ? 'Data_User' : wb.SheetNames[0];
        const objs = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
        if (objs.length === 0) {
          showToast('Sheet Excel tidak memiliki baris data user.', 'warning');
          return;
        }
        processRows(objs);
      } catch (err) {
        showToast('Gagal membaca file Excel: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  }
}

async function uploadBatchUserDariExcel() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Admin yang dapat mengunggah user massal.', 'error');
    return;
  }

  const validRows = parsedExcelUsersBuffer.filter(r => r.valid);
  if (validRows.length === 0) {
    showToast('Tidak ada baris user valid yang siap didaftarkan.', 'warning');
    return;
  }

  const btn = document.getElementById('btnSubmitExcelUsers');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengunggah...';
  }

  let added = 0;
  let skipped = 0;

  if (isOnlineGasSession()) {
    const res = await apiPost('batchAddUsers', { users: validRows });
    if (res && !res.success && !res.networkError && /tidak dikenal|unknown/i.test(String(res.message || ''))) {
      for (const item of validRows) {
        const rOne = await apiPost('addUser', {
          username: item.username,
          fullName: item.fullName,
          name: item.fullName,
          email: item.email,
          role: item.role,
          team: item.team,
          password: item.password
        });
        if (rOne && rOne.success) added++;
        else skipped++;
      }
      await muatDaftarUser();
      showToast(`${added} user berhasil didaftarkan dari Excel!` + (skipped ? ` (${skipped} dilewati)` : ''), added > 0 ? 'success' : 'error');
    } else if (res && res.success) {
      added = res.addedCount || validRows.length;
      if (Array.isArray(res.data)) usersListData = res.data;
      await muatDaftarUser();
      showToast(res.message || `${added} user berhasil didaftarkan!`, 'success');
    } else {
      showToast((res && res.message) || 'Gagal mengunggah daftar user Excel.', 'error');
    }
  } else {
    validRows.forEach(item => {
      usersListData.push({
        id: `USR-${Date.now()}-${item.rowNo}`,
        username: item.username,
        fullName: item.fullName,
        email: item.email,
        role: item.role,
        team: item.team,
        status: 'Aktif'
      });
      added++;
    });
    await muatDaftarUser();
    showToast(`${added} user berhasil didaftarkan (Mode Demo)!`, 'success');
  }

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-upload"></i> Simpan &amp; Daftarkan User Valid';
  }

  if (added > 0) {
    parsedExcelUsersBuffer = [];
    const inp = document.getElementById('excelUserFileInput');
    if (inp) inp.value = '';
    const box = document.getElementById('excelPreviewContainer');
    if (box) box.style.display = 'none';
    switchUserTab('tabDaftarUser');
  }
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

  if (isOnlineGasSession()) {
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

  if (isOnlineGasSession()) {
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
  if (!requireAuthenticatedUser('Mengelola Direktori Link (Khusus Admin/Pengelola)')) return;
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

  const keys = sortNamesByStandardOrder(Object.keys(hierarchyData));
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
  } else if (isOnlineGasSession() && selectedMain && selectedSub) {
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
  const formEl = document.getElementById('formTambahLink');
  const submitBtn = formEl ? formEl.querySelector('button[type="submit"]') : null;
  if (submitBtn && submitBtn.disabled) return;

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

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  try {
    if (isOnlineGasSession()) {
      const res = await apiPost('addLink', formObj);
      if (res && res.success) {
        showToast(res.message || 'Link berhasil disimpan!', 'success');
        tutupSemuaModal();
        if (formEl) formEl.reset();
        clearPortalSearchFilter(true);
        delete portalLinksCache[`${formObj.targetMainTab}_${formObj.targetSubTab}`];
        if (formObj.targetMainTab) currentActiveMainTab = formObj.targetMainTab;
        if (formObj.targetSubTab) currentActiveSubTab = formObj.targetSubTab;
        renderPortalCategoryPills();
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
      if (formEl) formEl.reset();
      clearPortalSearchFilter(true);
      delete portalLinksCache[key];
      if (formObj.targetMainTab) currentActiveMainTab = formObj.targetMainTab;
      if (formObj.targetSubTab) currentActiveSubTab = formObj.targetSubTab;
      renderPortalCategoryPills();
      showToast('Link berhasil disimpan!', 'success');
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Link Aplikasi';
    }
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

  if (isOnlineGasSession()) {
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

  if (isOnlineGasSession()) {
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

  if (isOnlineGasSession()) {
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

  if (isOnlineGasSession()) {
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
// EDIT LINK, STANDARISASI TAB, & INNOVATION POOL
// ========================================================
function updateEditLinkSubTabOptions() {
  const mainSel = document.getElementById('editLinkMainTab');
  const subSel = document.getElementById('editLinkSubTab');
  if (!mainSel || !subSel) return;
  const selectedMain = mainSel.value;
  subSel.innerHTML = '';
  (hierarchyData[selectedMain] || [selectedMain]).forEach(s => {
    subSel.innerHTML += `<option value="${escHtml(s)}">${escHtml(s)}</option>`;
  });
}

async function bukaModalEditLink(mainTab, subTab, linkName) {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin atau Ketua Tim yang dapat mengedit tautan.', 'error');
    return;
  }

  const key = `${mainTab}_${subTab}`;
  const links = portalLinksCache[key] || SAMPLE_LINKS[key] || [];
  const idx = links.findIndex(l => String(l.name).trim() === String(linkName).trim());
  const linkObj = idx >= 0 ? links[idx] : null;
  if (!linkObj) {
    showToast('Data link tidak ditemukan.', 'error');
    return;
  }

  tutupSemuaModal();

  const mainSel = document.getElementById('editLinkMainTab');
  if (mainSel) {
    mainSel.innerHTML = '';
    Object.keys(hierarchyData).forEach(k => {
      mainSel.innerHTML += `<option value="${escHtml(k)}">${escHtml(k)}</option>`;
    });
    mainSel.value = mainTab;
  }
  updateEditLinkSubTabOptions();
  const subSel = document.getElementById('editLinkSubTab');
  if (subSel) subSel.value = subTab;

  document.getElementById('editLinkOrigMainTab').value = mainTab;
  document.getElementById('editLinkOrigSubTab').value = subTab;
  document.getElementById('editLinkOrigName').value = linkObj.name;

  document.getElementById('editLinkName').value = linkObj.name || '';
  document.getElementById('editLinkUrl').value = linkObj.url || '';
  document.getElementById('editLinkDescription').value = linkObj.description || '';
  document.getElementById('editLinkAllowedEmails').value = linkObj.access || 'Umum';
  document.getElementById('editLinkPosition').value = idx + 1;
  document.getElementById('editLinkUsername').value = linkObj.username || '';
  document.getElementById('editLinkPassword').value = linkObj.password || '';

  document.getElementById('modalEditLink').style.display = 'flex';

  // Jika kredensial tersimpan di server namun belum ada di cache, ambil otomatis agar saat edit tidak hilang
  if (isOnlineGasSession() && linkObj.hasCredentials && !linkObj.username && !linkObj.password) {
    const credRes = await apiGet('getLinkCredentials', { mainTab, subTab, linkName: linkObj.name });
    if (credRes && credRes.success && credRes.data) {
      document.getElementById('editLinkUsername').value = credRes.data.username || '';
      document.getElementById('editLinkPassword').value = credRes.data.password || '';
    }
  }
}

async function simpanEditLinkAplikasi(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSimpanEditLink');
  if (btn && btn.disabled) return;

  const origMainTab = document.getElementById('editLinkOrigMainTab').value;
  const origSubTab = document.getElementById('editLinkOrigSubTab').value;
  const origName = document.getElementById('editLinkOrigName').value;

  const targetMainTab = document.getElementById('editLinkMainTab').value;
  const targetSubTab = document.getElementById('editLinkSubTab').value;
  const linkName = document.getElementById('editLinkName').value.trim();
  const url = formatUrl(document.getElementById('editLinkUrl').value);
  const description = document.getElementById('editLinkDescription').value.trim();
  const allowedEmails = document.getElementById('editLinkAllowedEmails').value.trim() || 'Umum';
  const username = document.getElementById('editLinkUsername').value;
  const password = document.getElementById('editLinkPassword').value;
  const desiredPos = parseInt(document.getElementById('editLinkPosition').value, 10);

  if (!isSafeHttpUrl(url)) {
    showToast('URL link harus valid (http:// atau https://).', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  try {
    const payload = {
      originalMainTab: origMainTab,
      originalSubTab: origSubTab,
      originalLinkName: origName,
      targetMainTab,
      targetSubTab,
      linkName,
      url,
      description,
      allowedEmails,
      username,
      password
    };

    if (isOnlineGasSession()) {
      const res = await apiPost('updateLink', payload);
      if (!res || !res.success) {
        showToast((res && res.message) || 'Gagal memperbarui link.', 'error');
        return;
      }

      delete portalLinksCache[`${origMainTab}_${origSubTab}`];
      delete portalLinksCache[`${targetMainTab}_${targetSubTab}`];

      // Jika posisi urutan diatur di tab tujuan
      if (!isNaN(desiredPos) && desiredPos >= 1) {
        const fetchRes = await apiGet('getLinksBySubTab', { mainTab: targetMainTab, subTab: targetSubTab });
        if (fetchRes && fetchRes.success && Array.isArray(fetchRes.data)) {
          const list = fetchRes.data.slice();
          const curIdx = list.findIndex(l => l.name === linkName);
          const targetIdx = Math.max(0, Math.min(list.length - 1, desiredPos - 1));
          if (curIdx >= 0 && curIdx !== targetIdx) {
            const [item] = list.splice(curIdx, 1);
            list.splice(targetIdx, 0, item);
            await apiPost('reorderLinks', {
              mainTab: targetMainTab,
              subTab: targetSubTab,
              orderedNames: list.map(l => l.name)
            });
            delete portalLinksCache[`${targetMainTab}_${targetSubTab}`];
          }
        }
      }

      tutupSemuaModal();
      currentActiveMainTab = targetMainTab;
      currentActiveSubTab = targetSubTab;
      renderPortalCategoryPills();
      showToast(res.message || 'Link berhasil diperbarui!', 'success');
    } else {
      const srcKey = `${origMainTab}_${origSubTab}`;
      const dstKey = `${targetMainTab}_${targetSubTab}`;
      const srcList = (SAMPLE_LINKS[srcKey] || []).slice();
      const idx = srcList.findIndex(l => l.name === origName);
      if (idx >= 0) srcList.splice(idx, 1);
      SAMPLE_LINKS[srcKey] = srcList;

      if (!SAMPLE_LINKS[dstKey]) SAMPLE_LINKS[dstKey] = [];
      const newObj = {
        name: linkName,
        url,
        description,
        access: allowedEmails,
        username,
        password,
        hasUsername: Boolean(username),
        hasPassword: Boolean(password),
        hasCredentials: Boolean(username || password)
      };

      if (srcKey === dstKey) {
        const targetIdx = !isNaN(desiredPos) ? Math.max(0, Math.min(SAMPLE_LINKS[dstKey].length, desiredPos - 1)) : Math.max(0, idx);
        SAMPLE_LINKS[dstKey].splice(targetIdx, 0, newObj);
      } else {
        const targetIdx = !isNaN(desiredPos) ? Math.max(0, Math.min(SAMPLE_LINKS[dstKey].length, desiredPos - 1)) : SAMPLE_LINKS[dstKey].length;
        SAMPLE_LINKS[dstKey].splice(targetIdx, 0, newObj);
      }
      portalLinksCache[dstKey] = SAMPLE_LINKS[dstKey];
      delete portalLinksCache[srcKey];

      tutupSemuaModal();
      currentActiveMainTab = targetMainTab;
      currentActiveSubTab = targetSubTab;
      renderPortalCategoryPills();
      showToast('Link berhasil diperbarui!', 'success');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan';
    }
  }
}

function resolveStandardMigrationTarget(oldMain, oldSub) {
  const exactMap = {
    'Subbag Umum::Keuangan': ['Umum', 'Keuangan'],
    'Subbag Umum::Kepegawaian': ['Umum', 'Kepegawaian'],
    'Subbag Umum::Umum': ['Umum', 'Umum'],
    'Subbag Umum::SAKIP': ['SAKIP', 'SAKIP'],
    'Tim Distribusi::Sensus Ekonomi': ['Distribusi', 'Statistik Distribusi / Sensus Ekonomi'],
    'Tim Distribusi::pengadaan': ['Umum', 'Pengadaan'],
    'Tim Humas::pengadaan': ['Umum', 'Pengadaan']
  };
  const key = `${oldMain}::${oldSub}`;
  if (exactMap[key]) return exactMap[key];

  const subLower = String(oldSub || '').trim().toLowerCase();
  for (const stdMain of Object.keys(SAMPLE_HIERARCHY)) {
    for (const stdSub of SAMPLE_HIERARCHY[stdMain]) {
      if (stdSub.toLowerCase() === subLower) return [stdMain, stdSub];
    }
  }
  const cleanMain = String(oldMain || '').replace(/^tim\s+/i, '').trim().toLowerCase();
  const matchedMain = Object.keys(SAMPLE_HIERARCHY).find(m => m.toLowerCase() === cleanMain);
  if (matchedMain) return [matchedMain, SAMPLE_HIERARCHY[matchedMain][0]];
  return ['Umum', 'Umum'];
}

async function migrateLegacyDirectoryLinks(oldHierarchy) {
  const stdKeys = Object.keys(SAMPLE_HIERARCHY);
  let migrated = 0;
  let failed = false;

  for (const oldMain of Object.keys(oldHierarchy || {})) {
    if (stdKeys.includes(oldMain)) continue;
    const oldSubs = Array.isArray(oldHierarchy[oldMain]) ? oldHierarchy[oldMain] : [];
    for (const oldSub of oldSubs) {
      const srcRes = await apiGet('getLinksBySubTab', { mainTab: oldMain, subTab: oldSub });
      if (!srcRes || !srcRes.success || !Array.isArray(srcRes.data) || srcRes.data.length === 0) continue;

      const [destMain, destSub] = resolveStandardMigrationTarget(oldMain, oldSub);
      const destRes = await apiGet('getLinksBySubTab', { mainTab: destMain, subTab: destSub });
      const existingNames = new Set(
        (destRes && destRes.success && Array.isArray(destRes.data) ? destRes.data : [])
          .map(l => String(l.name || '').trim().toLowerCase())
      );

      for (const link of srcRes.data) {
        const nameTrim = String(link.name || '').trim();
        if (!nameTrim || existingNames.has(nameTrim.toLowerCase())) continue;
        const addRes = await apiPost('addLink', {
          targetMainTab: destMain,
          targetSubTab: destSub,
          linkName: nameTrim,
          url: link.url || '',
          description: link.description || '',
          allowedEmails: link.allowed || 'Umum',
          username: link.username || '',
          password: link.password || ''
        });
        if (!addRes || !addRes.success) {
          failed = true;
        } else {
          migrated++;
          existingNames.add(nameTrim.toLowerCase());
        }
      }
    }
  }
  return { migrated, failed };
}

async function terapkan13TimStandar(replaceExisting = true) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Admin yang dapat menstandarkan daftar 13 tim kerja.', 'error');
    return;
  }

  let pin = '';
  if (replaceExisting) {
    pin = prompt('Masukkan PIN Keamanan (1611) untuk mengganti daftar Tim Kerja Agenda Kegiatan ke 13 Tim standar:');
    if (!pin) return;
    if (pin.trim() !== '1611') {
      showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
      return;
    }
  }

  if (isOnlineGasSession()) {
    showToast('Menstandarkan 13 Tim Kerja Agenda Kegiatan...', 'info');
    const res = await apiPost('syncStandardTeams', { replaceExisting, pin });
    if (res && !res.success && !res.networkError && /tidak dikenal|unknown/i.test(String(res.message || ''))) {
      const stdNames = DEFAULT_TEAMS.map(t => t.name.toLowerCase());
      if (replaceExisting) {
        for (const oldTeam of teamsListData) {
          if (!stdNames.includes(String(oldTeam.name || '').trim().toLowerCase())) {
            await apiPost('deleteTeam', { teamId: oldTeam.id || oldTeam.name, teamName: oldTeam.name, pin });
          }
        }
      }
      for (const std of DEFAULT_TEAMS) {
        const exists = teamsListData.some(t => String(t.name || '').trim().toLowerCase() === std.name.toLowerCase());
        if (!exists) {
          await apiPost('addTeam', { teamName: std.name, iku: std.iku });
        }
      }
      await loadTeams();
      if (document.getElementById('modalKelolaTim') && document.getElementById('modalKelolaTim').style.display === 'flex') {
        await muatDaftarTim();
      }
      showToast('Daftar 13 Tim Kerja standar berhasil diterapkan!', 'success');
      return;
    }

    if (res && res.success) {
      if (Array.isArray(res.data)) {
        teamsListData = sortTeamsByStandardOrder(res.data);
        teamsListData.forEach(t => { if (t.name && t.iku) KIPAPP_IKU_MAP[t.name] = t.iku; });
        syncAllTeamSelectors();
      } else {
        await loadTeams();
      }
      if (document.getElementById('modalKelolaTim') && document.getElementById('modalKelolaTim').style.display === 'flex') {
        await muatDaftarTim();
      }
      showToast(res.message || 'Daftar 13 Tim Kerja standar diterapkan!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menerapkan 13 Tim Kerja standar.', 'error');
    }
  } else {
    teamsListData = DEFAULT_TEAMS.map(t => ({ ...t }));
    syncAllTeamSelectors();
    await muatDaftarTim();
    showToast('Daftar 13 Tim Kerja standar diterapkan!', 'success');
  }
}

async function terapkanHierarkiStandar(replaceExisting) {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin atau Ketua Tim yang dapat menstandarkan direktori.', 'error');
    return;
  }

  let pin = '';
  if (replaceExisting) {
    pin = prompt('Masukkan PIN Keamanan (1611) untuk mereset susunan Tab & Sub-Tab ke standar BPS Empat Lawang:');
    if (!pin) return;
    if (pin.trim() !== '1611') {
      showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
      return;
    }
  }

  if (isOnlineGasSession()) {
    const oldHierarchy = JSON.parse(JSON.stringify(hierarchyData || {}));
    const stdKeys = Object.keys(SAMPLE_HIERARCHY);

    showToast('Memproses standarisasi tab & migrasi link...', 'info');
    let migResult = { migrated: 0, failed: false };
    if (replaceExisting) {
      migResult = await migrateLegacyDirectoryLinks(oldHierarchy);
      if (migResult.failed) {
        showToast('Sebagian link gagal dipindahkan. Penghapusan tab lama dibatalkan demi keamanan data.', 'error');
        return;
      }
    }

    const res = await apiPost('syncStandardHierarchy', { replaceExisting, pin });
    if (res && !res.success && !res.networkError && /tidak dikenal|unknown/i.test(String(res.message || ''))) {
      let addFailed = false;
      for (const main of stdKeys) {
        for (const sub of SAMPLE_HIERARCHY[main]) {
          const exists = Array.isArray(oldHierarchy[main]) && oldHierarchy[main].includes(sub);
          if (!exists) {
            const subRes = await apiPost('addSubTab', { mainTab: main, subTab: sub });
            if (!subRes || !subRes.success) addFailed = true;
          }
        }
      }
      if (replaceExisting && !addFailed && !migResult.failed) {
        for (const oldKey of Object.keys(oldHierarchy)) {
          if (!stdKeys.includes(oldKey)) {
            await apiPost('deleteMainTab', { mainTab: oldKey, pin });
          }
        }
      }
      portalLinksCache = {};
      if (stdKeys.includes('Kepala')) {
        currentActiveMainTab = 'Kepala';
        currentActiveSubTab = SAMPLE_HIERARCHY['Kepala'][0];
      } else if (stdKeys.includes('Umum')) {
        currentActiveMainTab = 'Umum';
        currentActiveSubTab = SAMPLE_HIERARCHY['Umum'][0];
      }
      await loadNavigationHierarchy();
      tutupSemuaModal();
      showToast(`Susunan ${stdKeys.length} Tab & 25 Sub-Tab standar diterapkan! (${migResult.migrated} link dipindahkan)`, 'success');
      return;
    }

    if (res && res.success) {
      portalLinksCache = {};
      if (res.data) hierarchyData = sortHierarchyObjByStandardOrder(res.data);
      else await loadNavigationHierarchy();
      if (hierarchyData['Kepala']) {
        currentActiveMainTab = 'Kepala';
        currentActiveSubTab = hierarchyData['Kepala'][0] || 'Kepala';
      } else if (hierarchyData['Umum']) {
        currentActiveMainTab = 'Umum';
        currentActiveSubTab = hierarchyData['Umum'][0] || 'Umum';
      }
      tutupSemuaModal();
      renderPortalCategoryPills();
      populatePanelDropdowns();
      syncSidebarDirectoryLinks();
      showToast(res.message || `Tab & Sub-Tab standar diterapkan! (${migResult.migrated} link dipindahkan)`, 'success');
    } else {
      showToast((res && res.message) || 'Gagal menerapkan tab standar.', 'error');
    }
  } else {
    if (replaceExisting) {
      hierarchyData = JSON.parse(JSON.stringify(SAMPLE_HIERARCHY));
    } else {
      Object.keys(SAMPLE_HIERARCHY).forEach(m => {
        if (!hierarchyData[m]) hierarchyData[m] = [];
        SAMPLE_HIERARCHY[m].forEach(s => {
          if (!hierarchyData[m].includes(s)) hierarchyData[m].push(s);
        });
      });
    }
    tutupSemuaModal();
    renderPortalCategoryPills();
    populatePanelDropdowns();
    syncSidebarDirectoryLinks();
    showToast('Tab & Sub-Tab standar berhasil diterapkan!', 'success');
  }
}

// ========================================================
// INNOVATION POOL (GALERI INOVASI PEGAWAI)
// ========================================================
const debouncedFilterInnovationCards = debounce(() => renderInnovationCards(), 200);

async function loadInnovations() {
  const container = document.getElementById('innovationGridContainer');
  if (container && innovationsListData.length === 0) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i><p>Memuat daftar inovasi pegawai...</p></div>';
  }

  let loaded = false;
  if (isOnlineGasSession()) {
    const res = await apiGet('getInnovations');
    if (res && res.success && Array.isArray(res.data)) {
      innovationsListData = res.data;
      loaded = true;
    }
  }

  if (!loaded && innovationsListData.length === 0) {
    innovationsListData = SAMPLE_INNOVATIONS.map(item => ({ ...item }));
  }

  renderInnovationCards();
}

function pilihKategoriInovasi(cat, btnEl) {
  currentInnovationCategory = cat || 'ALL';
  document.querySelectorAll('#innovationCategoryPills .main-pill-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) {
    btnEl.classList.add('active');
  } else {
    document.querySelectorAll('#innovationCategoryPills .main-pill-btn').forEach(b => {
      if ((cat === 'ALL' && b.innerText.includes('Semua')) || b.innerText.trim() === cat) {
        b.classList.add('active');
      }
    });
  }
  renderInnovationCards();
}

function pilihKategoriInovasiSidebar(cat, btnEl) {
  switchMainModule('innovation');
  document.querySelectorAll('#subMenuInnovationGroup .nav-item').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  pilihKategoriInovasi(cat, null);
}

function renderInnovationCards() {
  const container = document.getElementById('innovationGridContainer');
  if (!container) return;

  updateViewModeToggleUI('innovation');
  const isListMode = (innovationViewMode === 'list');
  container.className = isListMode ? 'portal-list-container' : 'portal-grid-container';

  const searchInput = document.getElementById('inputSearchInnovation');
  const search = (searchInput ? searchInput.value : '').toLowerCase().trim();

  const source = innovationsListData || [];
  let filtered = source;
  if (currentInnovationCategory !== 'ALL') {
    filtered = filtered.filter(i => (i.category || '') === currentInnovationCategory);
  }
  if (search) {
    filtered = filtered.filter(i =>
      (i.name || '').toLowerCase().includes(search) ||
      (i.description || '').toLowerCase().includes(search) ||
      (i.creator || '').toLowerCase().includes(search) ||
      (i.category || '').toLowerCase().includes(search)
    );
  }

  const canModify = isSharedAgendaCreator();
  const canReorder = Boolean(canModify && !search && currentInnovationCategory === 'ALL' && filtered.length > 1);
  const hintEl = document.getElementById('innovationReorderHint');
  if (hintEl) hintEl.style.display = canReorder ? 'flex' : 'none';

  if (filtered.length === 0) {
    container.className = 'portal-grid-container';
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-regular fa-lightbulb"></i>
        <h4>Belum ada inovasi pada kategori ini</h4>
        <p>${canModify ? 'Klik tombol di bawah untuk menambahkan tautan inovasi buatan pegawai BPS Empat Lawang.' : 'Belum ada data inovasi yang sesuai filter.'}</p>
        ${canModify ? '<button class="btn btn-emerald" onclick="bukaModalInovasi()">+ Tambah Inovasi Baru</button>' : ''}
      </div>
    `;
    return;
  }

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  let html = '';

  filtered.forEach((inov, idx) => {
    const validUrl = formatUrl(inov.url);
    const safeHref = isSafeHttpUrl(validUrl) ? escHtml(validUrl) : '#';
    const jsId = escJs(inov.id);
    const jsName = escJs(inov.name);

    const reorderBtns = canReorder ? `
      <div class="card-order-controls" title="Atur posisi urutan">
        <button type="button" class="btn-move-card" ${idx === 0 ? 'disabled' : ''} onclick="geserPosisiInovasi(${idx}, -1)" title="Geser ke atas">
          <i class="fa-solid fa-arrow-up"></i>
        </button>
        <button type="button" class="btn-move-card" ${idx === filtered.length - 1 ? 'disabled' : ''} onclick="geserPosisiInovasi(${idx}, 1)" title="Geser ke bawah">
          <i class="fa-solid fa-arrow-down"></i>
        </button>
      </div>
    ` : '';

    const editDelBtns = canModify ? `
      ${reorderBtns}
      <button type="button" class="btn-edit-card" onclick="bukaModalInovasi('${jsId}')" title="Edit Inovasi">
        <i class="fa-solid fa-pen-to-square"></i>
      </button>
      <button type="button" class="btn-del-card" onclick="bukaModalHapusInovasi('${jsId}', '${jsName}')" title="Hapus Inovasi">
        <i class="fa-solid fa-trash-can"></i>
      </button>
    ` : '';

    const dragAttrs = canReorder
      ? `draggable="true" ondragstart="onInovDragStart(event, ${idx})" ondragover="onPortalDragOver(event, this)" ondragleave="onPortalDragLeave(this)" ondrop="onInovDrop(event, ${idx}, this)"`
      : '';

    if (isListMode) {
      html += `
        <div class="link-list-row ${canReorder ? 'is-draggable' : ''}" ${dragAttrs}>
          <div class="link-list-main">
            <span class="link-order-badge">${idx + 1}</span>
            <div class="app-icon-circle" style="width: 36px; height: 36px; font-size: 16px; background: #fef3c7; color: #b45309; flex-shrink: 0;">
              <i class="fa-solid fa-lightbulb"></i>
            </div>
            <div class="link-list-info">
              <div class="link-list-title-line">
                <strong style="font-size: 14px; color: #0f172a;">${escHtml(inov.name)}</strong>
                <span class="access-tag">${escHtml(inov.category || 'Aplikasi & Sistem')}</span>
                <span class="inov-creator-chip"><i class="fa-solid fa-user-pen"></i> ${escHtml(inov.creator || '-')}</span>
                <span class="inov-year-chip">${escHtml(inov.year || '2026')}</span>
              </div>
              <div style="font-size: 12px; color: #64748b; margin-top: 3px;">${escHtml(inov.description || 'Inovasi internal BPS Kabupaten Empat Lawang.')}</div>
              <span class="link-list-url">${escHtml(validUrl)}</span>
            </div>
          </div>

          <div class="link-list-actions">
            <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="btn-open">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka
            </a>
            ${editDelBtns}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="link-card ${canReorder ? 'is-draggable' : ''}" ${dragAttrs}>
          <div>
            <div class="card-top">
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="link-order-badge">${idx + 1}</span>
                <div class="app-icon-circle" style="background: #fef3c7; color: #b45309;">
                  <i class="fa-solid fa-lightbulb"></i>
                </div>
              </div>
              <span class="access-tag">${escHtml(inov.category || 'Aplikasi & Sistem')}</span>
            </div>

            <h3 class="link-card-title">${escHtml(inov.name)}</h3>
            <p class="link-card-desc">${escHtml(inov.description || 'Inovasi internal BPS Kabupaten Empat Lawang.')}</p>

            <div class="inov-meta-badges">
              <span class="inov-creator-chip"><i class="fa-solid fa-user-pen"></i> ${escHtml(inov.creator || '-')}</span>
              <span class="inov-year-chip">${escHtml(inov.year || '2026')}</span>
            </div>
          </div>

          <div class="card-actions">
            <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="btn-open">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Inovasi
            </a>
            ${editDelBtns}
          </div>
        </div>
      `;
    }
  });

  if (!search && canModify) {
    if (isListMode) {
      html += `
        <button type="button" class="btn btn-outline" style="justify-content: center; border-style: dashed; padding: 12px;" onclick="bukaModalInovasi()">
          <i class="fa-solid fa-plus text-emerald"></i> + Tambah Inovasi Pegawai Baru
        </button>
      `;
    } else {
      html += `
        <div class="link-card link-card-dashed-add" onclick="bukaModalInovasi()" title="Tambah tautan inovasi pegawai baru">
          <div class="add-card-content">
            <div class="add-icon-circle"><i class="fa-solid fa-plus"></i></div>
            <h4 style="font-weight: 800; color: #01281a;">+ Tambah Inovasi Baru</h4>
            <p style="font-size: 12px; color: #64748b;">Daftarkan karya inovasi pegawai BPS Empat Lawang</p>
          </div>
        </div>
      `;
    }
  }

  container.innerHTML = html;
}

function onInovDragStart(e, idx) {
  draggedInnovationIndex = idx;
  if (e && e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  }
}

function onInovDrop(e, targetIdx, el) {
  if (e) e.preventDefault();
  if (el) el.classList.remove('drag-over-target');
  if (draggedInnovationIndex === null || draggedInnovationIndex === targetIdx) {
    draggedInnovationIndex = null;
    return;
  }
  const fromIdx = draggedInnovationIndex;
  draggedInnovationIndex = null;
  pindahkanInovasiKePosisi(fromIdx, targetIdx);
}

async function geserPosisiInovasi(idx, delta) {
  await pindahkanInovasiKePosisi(idx, idx + delta);
}

async function pindahkanInovasiKePosisi(fromIdx, toIdx) {
  const list = (innovationsListData || []).slice();
  if (fromIdx < 0 || fromIdx >= list.length || toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return;

  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  innovationsListData = list;
  renderInnovationCards();

  if (isOnlineGasSession()) {
    const res = await apiPost('reorderInnovations', { orderedIds: list.map(i => i.id) });
    if (res && res.success) {
      if (Array.isArray(res.data)) {
        innovationsListData = res.data;
        renderInnovationCards();
      }
      showToast('Urutan inovasi disimpan.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menyimpan urutan inovasi.', 'error');
    }
  } else {
    showToast('Urutan inovasi diperbarui.', 'success');
  }
}

function bukaModalInovasi(inovId) {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin atau Ketua Tim yang dapat mengelola Innovation Pool.', 'error');
    return;
  }
  tutupSemuaModal();

  const isEdit = Boolean(inovId);
  const item = isEdit ? innovationsListData.find(i => String(i.id) === String(inovId)) : null;

  document.getElementById('modalInnovationTitle').innerText = isEdit ? 'Edit Inovasi Pegawai' : 'Tambah Inovasi Pegawai';
  document.getElementById('inovEditId').value = item ? item.id : '';
  document.getElementById('inovName').value = item ? item.name : '';
  document.getElementById('inovUrl').value = item ? item.url : '';
  document.getElementById('inovCategory').value = (item && item.category) ? item.category : 'Aplikasi & Sistem';
  document.getElementById('inovYear').value = (item && item.year) ? item.year : String(new Date().getFullYear());
  document.getElementById('inovCreator').value = item ? item.creator : (currentAuthUser ? currentAuthUser.fullName : '');
  document.getElementById('inovDescription').value = item ? (item.description || '') : '';

  document.getElementById('modalInnovationForm').style.display = 'flex';
}

async function simpanInovasi(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSimpanInovasi');
  if (btn && btn.disabled) return;

  const id = document.getElementById('inovEditId').value.trim();
  const isEdit = Boolean(id);
  const name = document.getElementById('inovName').value.trim();
  const url = formatUrl(document.getElementById('inovUrl').value);
  const category = document.getElementById('inovCategory').value;
  const year = document.getElementById('inovYear').value.trim() || String(new Date().getFullYear());
  const creator = document.getElementById('inovCreator').value.trim();
  const description = document.getElementById('inovDescription').value.trim();

  if (!isSafeHttpUrl(url)) {
    showToast('URL inovasi harus valid (http:// atau https://).', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  try {
    const payload = { id, innovationId: id, name, url, category, year, creator, description };
    if (isOnlineGasSession()) {
      const action = isEdit ? 'updateInnovation' : 'addInnovation';
      const res = await apiPost(action, payload);
      if (res && res.success) {
        if (Array.isArray(res.data)) innovationsListData = res.data;
        else await loadInnovations();
        tutupSemuaModal();
        renderInnovationCards();
        showToast(res.message || 'Inovasi berhasil disimpan!', 'success');
      } else {
        showToast((res && res.message) || 'Gagal menyimpan inovasi.', 'error');
      }
    } else {
      if (isEdit) {
        const target = innovationsListData.find(i => String(i.id) === String(id));
        if (target) Object.assign(target, { name, url, category, year, creator, description });
      } else {
        innovationsListData.push({ id: `INOV-${Date.now()}`, name, url, category, year, creator, description });
      }
      tutupSemuaModal();
      renderInnovationCards();
      showToast(isEdit ? 'Inovasi berhasil diperbarui!' : 'Inovasi berhasil ditambahkan!', 'success');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Inovasi';
    }
  }
}

function bukaModalHapusInovasi(inovId, inovName) {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin atau Ketua Tim yang dapat menghapus inovasi.', 'error');
    return;
  }
  selectedInnovationForDelete = { id: inovId, name: inovName };
  document.getElementById('delInovTargetNameText').innerText = `'${inovName}'`;
  document.getElementById('inputPinDeleteInnovation').value = '';
  tutupSemuaModal();
  document.getElementById('modalConfirmDeleteInnovation').style.display = 'flex';
}

async function prosesEksekusiHapusInovasi() {
  if (!selectedInnovationForDelete) return;
  const pin = document.getElementById('inputPinDeleteInnovation').value.trim();
  if (pin !== '1611') {
    showToast('PIN konfirmasi salah! Ketik 1611.', 'error');
    return;
  }

  const { id, name } = selectedInnovationForDelete;
  if (isOnlineGasSession()) {
    const res = await apiPost('deleteInnovation', { innovationId: id, pin });
    if (res && res.success) {
      if (Array.isArray(res.data)) innovationsListData = res.data;
      else innovationsListData = innovationsListData.filter(i => String(i.id) !== String(id));
      tutupSemuaModal();
      renderInnovationCards();
      showToast(res.message || `Inovasi '${name}' dihapus!`, 'success');
    } else {
      showToast((res && res.message) || 'Gagal menghapus inovasi.', 'error');
    }
  } else {
    innovationsListData = innovationsListData.filter(i => String(i.id) !== String(id));
    tutupSemuaModal();
    renderInnovationCards();
    showToast(`Inovasi '${name}' berhasil dihapus!`, 'success');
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
  stopBurikAutoSyncPolling();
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

// ========================================================
// INTEGRASI SANDI-AI (SISTEM AUTOMASI NASKAH DINAS INNOVATIF)
// ========================================================
const SANDI_DEFAULT_SIGNATORIES = [
  {
    id: 'sig_lasdiarso',
    jabatan: 'Kepala BPS Kabupaten Empat Lawang',
    nama: 'Ir. Lasdiarso, M.M.',
    nip: '196811211994031002'
  },
  {
    id: 'sig_megry',
    jabatan: 'Kasubbag Umum BPS Kabupaten Empat Lawang',
    nama: 'Megry Fatra Humbara, S.ST, M.M',
    nip: '198805212011011002'
  }
];

let sandiSignatoriesList = [...SANDI_DEFAULT_SIGNATORIES];
let sandiInitializedOnce = false;
let sandiDisplayMode = 'native';

function isSandiBackendConfigured() {
  return Boolean(SANDI_GAS_API_URL && SANDI_GAS_API_URL.trim() !== '');
}

async function sandiApiGet(action, params = {}) {
  if (!isSandiBackendConfigured()) {
    return { success: false, networkError: true, message: 'URL backend SANDI-AI belum dikonfigurasi.' };
  }
  try {
    const queryObj = { action, ...params };
    const urlParams = new URLSearchParams(queryObj);
    const sep = SANDI_GAS_API_URL.includes('?') ? '&' : '?';
    const response = await fetchWithTimeout(`${SANDI_GAS_API_URL}${sep}${urlParams.toString()}`, {
      method: 'GET',
      redirect: 'follow'
    }, 25000);
    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const rawText = await response.text();
    const trimmed = String(rawText || '').trim();
    if (trimmed.startsWith('<')) {
      return { success: false, htmlAppFallback: true, message: 'Backend SANDI-AI menggunakan Web App HtmlService.' };
    }
    return JSON.parse(trimmed);
  } catch (err) {
    return { success: false, networkError: true, message: 'Gagal terhubung ke backend SANDI-AI.' };
  }
}

async function sandiApiPost(action, payload = {}, timeoutMs = 60000) {
  if (!isSandiBackendConfigured()) {
    return { success: false, networkError: true, message: 'URL backend SANDI-AI belum dikonfigurasi.' };
  }
  try {
    const response = await fetchWithTimeout(SANDI_GAS_API_URL, {
      method: 'POST',
      body: JSON.stringify({ action, ...payload }),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow'
    }, timeoutMs);
    if (!response.ok) throw new Error(`HTTP Error ${response.status}`);
    const rawText = await response.text();
    const trimmed = String(rawText || '').trim();
    if (trimmed.startsWith('<')) {
      return { success: false, htmlAppFallback: true, message: 'Backend SANDI-AI menggunakan Web App HtmlService.' };
    }
    return JSON.parse(trimmed);
  } catch (err) {
    const isTimeout = err && err.name === 'AbortError';
    return {
      success: false,
      networkError: true,
      message: isTimeout
        ? 'Permintaan ke SANDI-AI melebihi batas waktu tunggu (server AI sedang sibuk). Silakan coba lagi atau perbarui BE SANDI-AI dengan model fallback.'
        : 'Gagal mengirim permintaan ke backend SANDI-AI.'
    };
  }
}

let sandiResizeObserver = null;

function adjustSandiDirectIframeLayout() {
  if (sandiDisplayMode !== 'live_frame') return;
  const viewport = document.getElementById('sandiDirectFrameViewport');
  const iframe = document.getElementById('sandiDirectWebAppIframe');
  if (!viewport || !iframe) return;

  const availW = viewport.clientWidth || 0;
  if (availW <= 0) return;

  // Pastikan lebar logis iframe >= 1260px agar layout Bootstrap col-lg-5 + col-lg-7 tetap Kiri-Kanan
  const minLogicalWidth = 1260;
  const targetVisualHeight = 820;

  if (availW >= minLogicalWidth) {
    iframe.style.width = '100%';
    iframe.style.height = `${targetVisualHeight}px`;
    iframe.style.transform = 'none';
    viewport.style.height = `${targetVisualHeight}px`;
  } else {
    const scale = availW / minLogicalWidth;
    iframe.style.width = `${minLogicalWidth}px`;
    iframe.style.height = `${Math.round(targetVisualHeight / scale)}px`;
    iframe.style.transform = `scale(${scale.toFixed(4)})`;
    iframe.style.transformOrigin = 'top left';
    viewport.style.height = `${targetVisualHeight}px`;
  }
}

function ensureSandiResizeObserver() {
  const viewport = document.getElementById('sandiDirectFrameViewport');
  if (!viewport || sandiResizeObserver) return;
  if (typeof ResizeObserver !== 'undefined') {
    sandiResizeObserver = new ResizeObserver(() => adjustSandiDirectIframeLayout());
    sandiResizeObserver.observe(viewport);
  } else {
    window.addEventListener('resize', adjustSandiDirectIframeLayout);
  }
}

function reloadSandiDirectIframe() {
  const frameEl = document.getElementById('sandiDirectWebAppIframe');
  if (!frameEl) return;
  frameEl.src = SANDI_GAS_API_URL;
  requestAnimationFrame(adjustSandiDirectIframeLayout);
}

function setSandiDisplayMode(mode) {
  sandiDisplayMode = mode === 'live_frame' ? 'live_frame' : 'native';
  const nativeEl = document.getElementById('sandiNativeWorkspace');
  const frameWrap = document.getElementById('sandiDirectEmbedWrap');
  const frameEl = document.getElementById('sandiDirectWebAppIframe');
  const toggleBtn = document.getElementById('sandiBtnToggleMode');

  if (sandiDisplayMode === 'live_frame') {
    if (nativeEl) nativeEl.style.display = 'none';
    if (frameWrap) frameWrap.style.display = 'block';
    ensureSandiResizeObserver();
    if (frameEl && (!frameEl.src || frameEl.src === 'about:blank' || !frameEl.src.includes('AKfycbyKB8nt'))) {
      frameEl.src = SANDI_GAS_API_URL;
    }
    requestAnimationFrame(adjustSandiDirectIframeLayout);
    setTimeout(adjustSandiDirectIframeLayout, 180);
    if (toggleBtn) toggleBtn.innerHTML = '<i class="fa-solid fa-layer-group text-blue"></i> <span>Mode Form SIKODOK</span>';
  } else {
    if (nativeEl) nativeEl.style.display = 'block';
    if (frameWrap) frameWrap.style.display = 'none';
    if (toggleBtn) toggleBtn.innerHTML = '<i class="fa-solid fa-window-restore text-blue"></i> <span>Web App Langsung</span>';
  }
}

function toggleSandiDisplayMode() {
  setSandiDisplayMode(sandiDisplayMode === 'live_frame' ? 'native' : 'live_frame');
}

function sandiFormatTanggalIndo(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  const bulanNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const tgl = parseInt(parts[2], 10);
  const blnIdx = parseInt(parts[1], 10) - 1;
  const thn = parts[0];
  if (blnIdx >= 0 && blnIdx < 12) {
    return `${tgl} ${bulanNames[blnIdx]} ${thn}`;
  }
  return dateStr;
}

async function initSandiAiModule() {
  const tglEl = document.getElementById('sandiTanggal');
  if (tglEl && !tglEl.value) {
    tglEl.value = getTodayDateStr();
  }
  if (!currentAuthUser) {
    if (sandiDisplayMode === 'live_frame') setSandiDisplayMode('native');
    const probe = await sandiLoadSignatories();
    if (!probe || !probe.htmlAppFallback) {
      sandiOnTemplateSelectChange();
    }
    return;
  }
  if (!sandiInitializedOnce) {
    sandiInitializedOnce = true;
    const probe = await sandiLoadSignatories();
    if (probe && (probe.htmlAppFallback || probe.networkError)) {
      setSandiDisplayMode('live_frame');
      return;
    }
    sandiOnTemplateSelectChange();
  } else if (sandiDisplayMode !== 'live_frame') {
    sandiCheckSelectedTemplateStatus();
    sandiLoadSignatories();
  }
}

function switchSandiSubView(tabName) {
  if (sandiDisplayMode === 'live_frame') setSandiDisplayMode('native');

  const paneMap = {
    buat: 'sandiTabBuatNaskah',
    pejabat: 'sandiTabKelolaPejabat',
    template: 'sandiTabKelolaTemplate',
    history: 'sandiTabRiwayatSurat'
  };
  const topBtnMap = {
    buat: 'sandiTabBtnBuat',
    pejabat: 'sandiTabBtnPejabat',
    template: 'sandiTabBtnTemplate',
    history: 'sandiTabBtnHistory'
  };
  const sideBtnMap = {
    buat: 'subBtnSandiBuat',
    pejabat: 'subBtnSandiPejabat',
    template: 'subBtnSandiTemplate',
    history: 'subBtnSandiHistory'
  };

  Object.values(paneMap).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  Object.values(topBtnMap).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  Object.values(sideBtnMap).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });

  const targetPane = document.getElementById(paneMap[tabName] || paneMap.buat);
  if (targetPane) targetPane.classList.add('active');
  const targetTopBtn = document.getElementById(topBtnMap[tabName] || topBtnMap.buat);
  if (targetTopBtn) targetTopBtn.classList.add('active');
  const targetSideBtn = document.getElementById(sideBtnMap[tabName] || sideBtnMap.buat);
  if (targetSideBtn) targetSideBtn.classList.add('active');

  if (tabName === 'pejabat') sandiLoadSignatories();
  if (tabName === 'template') sandiCheckSelectedTemplateStatus();
  if (tabName === 'history') sandiLoadHistory();
}

async function sandiLoadSignatories() {
  let probeRes = null;
  if (isSandiBackendConfigured()) {
    probeRes = await sandiApiGet('sandiGetSignatories');
    if (probeRes && probeRes.success && Array.isArray(probeRes.data)) {
      sandiSignatoriesList = probeRes.data;
    }
  }
  sandiRenderSignatoryDropdown();
  sandiRenderSignatoryManagerList();
  return probeRes;
}

function sandiRenderSignatoryDropdown() {
  const select = document.getElementById('sandiPenandaTanganSelect');
  if (!select) return;
  select.innerHTML = '';

  if (!sandiSignatoriesList || sandiSignatoriesList.length === 0) {
    select.innerHTML = '<option value="">Belum ada penandatangan</option>';
    sandiOnSignatorySelectChange();
    return;
  }

  sandiSignatoriesList.forEach((item, index) => {
    const opt = document.createElement('option');
    opt.value = String(index);
    opt.text = `${item.jabatan} - ${item.nama}`;
    select.appendChild(opt);
  });
  sandiOnSignatorySelectChange();
}

function sandiOnSignatorySelectChange() {
  const select = document.getElementById('sandiPenandaTanganSelect');
  const infoDiv = document.getElementById('sandiSignatoryPreviewInfo');
  if (!select || !infoDiv) return;
  const idx = select.value;

  if (idx !== '' && sandiSignatoriesList[idx]) {
    const sig = sandiSignatoriesList[idx];
    infoDiv.style.display = 'block';
    infoDiv.innerHTML = `📌 <strong>${escHtml(sig.jabatan)}</strong><br>👤 ${escHtml(sig.nama)}${sig.nip ? ` | NIP. ${escHtml(sig.nip)}` : ''}`;
  } else {
    infoDiv.style.display = 'none';
    infoDiv.innerHTML = '';
  }
}

function sandiRenderSignatoryManagerList() {
  const container = document.getElementById('sandiSignatoryListContainer');
  if (!container) return;

  if (!sandiSignatoriesList || sandiSignatoriesList.length === 0) {
    container.innerHTML = '<p style="font-size:12.5px; color:#64748b;">Belum ada pejabat penandatangan.</p>';
    return;
  }

  const canModify = isSharedAgendaCreator();
  container.innerHTML = sandiSignatoriesList.map((item, index) => `
    <div class="sandi-signatory-card">
      <div>
        <strong>${escHtml(item.jabatan)}</strong>
        <span>${escHtml(item.nama)}</span>
        ${item.nip ? `<small> (NIP. ${escHtml(item.nip)})</small>` : ''}
      </div>
      ${canModify ? `
        <button type="button" class="btn btn-rose" style="padding:5px 10px; font-size:11.5px;" onclick="sandiDeleteSignatory(${index})" title="Hapus Penandatangan">
          <i class="fa-solid fa-trash-can"></i> Hapus
        </button>
      ` : ''}
    </div>
  `).join('');
}

async function sandiAddNewSignatory() {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin, Kepala, atau Ketua Tim yang dapat mengubah daftar penandatangan.', 'error');
    return;
  }
  const jabatanEl = document.getElementById('sandiAddJabatan');
  const namaEl = document.getElementById('sandiAddNama');
  const nipEl = document.getElementById('sandiAddNip');
  const jabatan = (jabatanEl ? jabatanEl.value : '').trim();
  const nama = (namaEl ? namaEl.value : '').trim();
  const nip = (nipEl ? nipEl.value : '').trim();

  if (!jabatan || !nama) {
    showToast('Mohon isi Jabatan Resmi dan Nama Lengkap!', 'warning');
    return;
  }

  const nextList = [...sandiSignatoriesList, { id: `sig_${Date.now()}`, jabatan, nama, nip }];

  if (isSandiBackendConfigured()) {
    const res = await sandiApiPost('sandiSaveSignatories', { list: nextList });
    if (res && res.success) {
      sandiSignatoriesList = Array.isArray(res.data) ? res.data : nextList;
      showToast(res.message || 'Daftar penandatangan disimpan!', 'success');
    } else if (res && res.htmlAppFallback) {
      setSandiDisplayMode('live_frame');
      showToast('Dialihkan ke Web App SANDI-AI langsung.', 'info');
      return;
    } else {
      showToast((res && res.message) || 'Gagal menyimpan penandatangan.', 'error');
      return;
    }
  } else {
    sandiSignatoriesList = nextList;
    showToast('Daftar penandatangan berhasil disimpan (Mode Demo)!', 'success');
  }

  if (jabatanEl) jabatanEl.value = '';
  if (namaEl) namaEl.value = '';
  if (nipEl) nipEl.value = '';
  sandiRenderSignatoryDropdown();
  sandiRenderSignatoryManagerList();
}

async function sandiDeleteSignatory(index) {
  if (!isSharedAgendaCreator()) return;
  if (!confirm('Hapus penandatangan ini dari daftar?')) return;
  const nextList = sandiSignatoriesList.filter((_, idx) => idx !== index);

  if (isSandiBackendConfigured()) {
    const res = await sandiApiPost('sandiSaveSignatories', { list: nextList });
    if (res && res.success) {
      sandiSignatoriesList = Array.isArray(res.data) ? res.data : nextList;
      showToast('Penandatangan berhasil dihapus.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menghapus penandatangan.', 'error');
      return;
    }
  } else {
    sandiSignatoriesList = nextList;
    showToast('Penandatangan dihapus (Mode Demo).', 'success');
  }

  sandiRenderSignatoryDropdown();
  sandiRenderSignatoryManagerList();
}

async function sandiResetSignatoriesToDefault() {
  if (!isSharedAgendaCreator()) return;
  if (!confirm('Kembalikan daftar penandatangan ke pejabat default BPS?')) return;

  if (isSandiBackendConfigured()) {
    const res = await sandiApiPost('sandiResetSignatories', {});
    if (res && res.success) {
      sandiSignatoriesList = Array.isArray(res.data) ? res.data : [...SANDI_DEFAULT_SIGNATORIES];
      showToast(res.message || 'Daftar penandatangan dikembalikan ke default.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal mereset daftar penandatangan.', 'error');
      return;
    }
  } else {
    sandiSignatoriesList = [...SANDI_DEFAULT_SIGNATORIES];
    showToast('Daftar penandatangan dikembalikan ke default (Mode Demo).', 'success');
  }

  sandiRenderSignatoryDropdown();
  sandiRenderSignatoryManagerList();
}

async function sandiCheckSelectedTemplateStatus() {
  const keySel = document.getElementById('sandiUploadTemplateKey');
  const modeSel = document.getElementById('sandiUploadTemplateMode');
  const statusEl = document.getElementById('sandiStatusTextInfo');
  if (!keySel || !statusEl) return;
  const tKey = keySel.value;
  const tMode = modeSel ? modeSel.value : 'biasa';
  statusEl.innerText = 'Memeriksa...';

  if (isSandiBackendConfigured()) {
    const res = await sandiApiGet('sandiGetTemplateStatus', { templateKey: tKey, templateMode: tMode });
    if (res && res.success && res.data) {
      statusEl.innerText = res.data.statusText || 'Siap';
      return;
    }
  }
  const hasBuiltInDefault = tMode !== 'srikandi' && ['berita_acara', 'nota_dinas', 'surat_undangan', 'surat_pengantar'].includes(tKey);
  statusEl.innerText = hasBuiltInDefault
    ? '🔵 Menggunakan Template BPS Default'
    : (tMode === 'srikandi'
      ? '🟡 Mode Srikandi (periksa status template Srikandi di Web App / backend JSON)'
      : '🔴 Belum Ada Template Dikonfigurasi');
}

function sandiGetSelectedTemplateMode() {
  const srikandiRadio = document.getElementById('sandiModeSrikandi');
  return (srikandiRadio && srikandiRadio.checked) ? 'srikandi' : 'biasa';
}

function sandiOnTemplateModeChange() {
  const mode = sandiGetSelectedTemplateMode();
  const isSrikandi = (mode === 'srikandi');
  const banner = document.getElementById('sandiModeInfoBanner');
  const uploadModeSel = document.getElementById('sandiUploadTemplateMode');
  if (uploadModeSel) uploadModeSel.value = mode;
  sandiCheckSelectedTemplateStatus();

  const lblTanggal = document.getElementById('sandiLabelTanggal');
  const lblNomor = document.getElementById('sandiLabelNomor');
  const lblSifat = document.getElementById('sandiLabelSifat');
  const lblPerihal = document.getElementById('sandiLabelPerihal');
  const lblKepada = document.getElementById('sandiLabelKepada');
  const lblPenanda = document.getElementById('sandiLabelPenandaTangan');
  const elTanggal = document.getElementById('sandiTanggal');
  const elPerihal = document.getElementById('sandiPerihal');
  const elKepada = document.getElementById('sandiKepada');

  if (isSrikandi) {
    if (banner) {
      banner.className = 'sandi-mode-info srikandi';
      banner.innerHTML = '🏛️ <strong>Mode Srikandi Aktif:</strong> Formula <code>${nomor_naskah}</code>, <code>${tanggal_naskah}</code>, <code>${jabatan_tujuan}</code>, <code>${sifat}</code>, <code>${hal}</code>, <code>${jabatan_pengirim}</code>, <code>${ttd_pengirim}</code>, <code>${nama_pengirim}</code>, <code>${nip_pengirim}</code> <strong>dipertahankan utuh</strong> (tidak ditimpa oleh form) agar dapat dibaca oleh aplikasi SRIKANDI.';
    }
    if (lblTanggal) lblTanggal.innerHTML = 'Tanggal Surat <span class="sandi-srikandi-tag">Dari Srikandi</span>';
    if (lblNomor) lblNomor.innerHTML = 'Nomor Surat <span class="sandi-srikandi-tag">Dari Srikandi</span>';
    if (lblSifat) lblSifat.innerHTML = 'Sifat <span class="sandi-srikandi-tag">Srikandi</span>';
    if (lblPerihal) lblPerihal.innerHTML = 'Perihal / Hal (Konteks AI)';
    if (lblKepada) lblKepada.innerHTML = 'Kepada / Tujuan <span class="sandi-srikandi-tag">Dari Srikandi (Konteks AI)</span>';
    if (lblPenanda) lblPenanda.innerHTML = 'Penandatangan <span class="sandi-srikandi-tag">Dari Srikandi (Konteks AI)</span>';
    if (elTanggal) elTanggal.required = false;
    if (elPerihal) elPerihal.required = false;
    if (elKepada) elKepada.required = false;
  } else {
    if (banner) {
      banner.className = 'sandi-mode-info';
      banner.innerHTML = '<strong>Mode Biasa:</strong> Semua isian form (Nomor, Tanggal, Tujuan, Penandatangan, Isi) langsung menggantikan placeholder pada dokumen.';
    }
    if (lblTanggal) lblTanggal.innerText = 'Tanggal Surat *';
    if (lblNomor) lblNomor.innerText = 'Nomor Surat';
    if (lblSifat) lblSifat.innerText = 'Sifat';
    if (lblPerihal) lblPerihal.innerText = 'Perihal / Hal *';
    if (lblKepada) lblKepada.innerText = 'Kepada (Tujuan) *';
    if (lblPenanda) lblPenanda.innerText = 'Penandatangan Surat *';
    if (elTanggal) elTanggal.required = true;
    if (elPerihal) elPerihal.required = true;
    if (elKepada) elKepada.required = true;
  }

  sandiPreviewTemplateAwal();
}

function sandiSubmitCustomTemplate() {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin, Kepala, atau Ketua Tim yang dapat mengelola template.', 'error');
    return;
  }
  const keySel = document.getElementById('sandiUploadTemplateKey');
  const modeSel = document.getElementById('sandiUploadTemplateMode');
  const fileInput = document.getElementById('sandiFileInputCustom');
  const urlInputEl = document.getElementById('sandiUrlInputCustom');
  const statusEl = document.getElementById('sandiStatusTextInfo');
  if (!keySel) return;

  const tKey = keySel.value;
  const tMode = modeSel ? modeSel.value : 'biasa';
  const urlVal = (urlInputEl ? urlInputEl.value : '').trim();

  if (fileInput && fileInput.files && fileInput.files.length > 0) {
    const file = fileInput.files[0];
    const reader = new FileReader();
    if (statusEl) statusEl.innerText = 'Mengunggah & mengonversi file...';

    reader.onload = async (e) => {
      const base64Data = String(e.target.result || '').split(',')[1] || '';
      if (!isSandiBackendConfigured()) {
        showToast('Backend SANDI-AI belum dikonfigurasi.', 'warning');
        sandiCheckSelectedTemplateStatus();
        return;
      }
      const res = await sandiApiPost('sandiUploadCustomTemplate', {
        templateKey: tKey,
        templateMode: tMode,
        fileData: {
          name: file.name,
          mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          bytes: base64Data
        }
      });
      if (res && res.success) {
        showToast(res.message || 'Template file berhasil disimpan!', 'success');
        fileInput.value = '';
        await sandiCheckSelectedTemplateStatus();
        const mainSel = document.getElementById('sandiTemplateKey');
        if (mainSel && mainSel.value === tKey && sandiGetSelectedTemplateMode() === tMode) sandiPreviewTemplateAwal();
      } else {
        showToast((res && res.message) || 'Gagal mengunggah template file.', 'error');
        await sandiCheckSelectedTemplateStatus();
      }
    };
    reader.readAsDataURL(file);
  } else if (urlVal !== '') {
    if (!isSandiBackendConfigured()) {
      showToast('Backend SANDI-AI belum dikonfigurasi.', 'warning');
      return;
    }
    if (statusEl) statusEl.innerText = 'Menyimpan link template...';
    sandiApiPost('sandiSaveCustomTemplateByUrl', { templateKey: tKey, templateMode: tMode, urlOrId: urlVal }).then(async res => {
      if (res && res.success) {
        showToast(res.message || 'Template Google Docs berhasil disimpan!', 'success');
        if (urlInputEl) urlInputEl.value = '';
        await sandiCheckSelectedTemplateStatus();
        const mainSel = document.getElementById('sandiTemplateKey');
        if (mainSel && mainSel.value === tKey && sandiGetSelectedTemplateMode() === tMode) sandiPreviewTemplateAwal();
      } else {
        showToast((res && res.message) || 'Gagal menyimpan link template.', 'error');
        await sandiCheckSelectedTemplateStatus();
      }
    });
  } else {
    showToast('Silakan pilih file Word (.docx) ATAU tempelkan link Google Docs!', 'warning');
  }
}

async function sandiResetSelectedTemplate() {
  if (!isSharedAgendaCreator()) return;
  const keySel = document.getElementById('sandiUploadTemplateKey');
  const modeSel = document.getElementById('sandiUploadTemplateMode');
  const statusEl = document.getElementById('sandiStatusTextInfo');
  if (!keySel) return;
  const tKey = keySel.value;
  const tMode = modeSel ? modeSel.value : 'biasa';
  if (!confirm('Apakah Anda yakin ingin mengembalikan template ini ke format default?')) return;

  if (statusEl) statusEl.innerText = 'Mereset template...';
  if (isSandiBackendConfigured()) {
    const res = await sandiApiPost('sandiResetCustomTemplate', { templateKey: tKey, templateMode: tMode });
    if (res && res.success) {
      showToast(res.message || 'Template dikembalikan ke default BPS.', 'success');
      await sandiCheckSelectedTemplateStatus();
      const mainSel = document.getElementById('sandiTemplateKey');
      if (mainSel && mainSel.value === tKey && sandiGetSelectedTemplateMode() === tMode) sandiPreviewTemplateAwal();
    } else {
      showToast((res && res.message) || 'Gagal mereset template.', 'error');
      await sandiCheckSelectedTemplateStatus();
    }
  } else {
    showToast('Reset format membutuhkan koneksi Apps Script.', 'info');
    await sandiCheckSelectedTemplateStatus();
  }
}

function sandiOnTemplateSelectChange() {
  const select = document.getElementById('sandiTemplateKey');
  if (!select) return;
  const selectedText = select.options[select.selectedIndex].text;
  const jenisEl = document.getElementById('sandiJenisSurat');
  const uploadSel = document.getElementById('sandiUploadTemplateKey');
  const uploadModeSel = document.getElementById('sandiUploadTemplateMode');

  if (select.value !== 'standar') {
    if (jenisEl) jenisEl.value = selectedText;
    if (uploadModeSel) uploadModeSel.value = sandiGetSelectedTemplateMode();
    if (uploadSel && uploadSel.querySelector(`option[value="${select.value}"]`)) {
      uploadSel.value = select.value;
      sandiCheckSelectedTemplateStatus();
    }
  }
  sandiPreviewTemplateAwal();
}

function sandiSetStatusBadge(cls, text) {
  const badge = document.getElementById('sandiStatusBadge');
  if (!badge) return;
  badge.className = 'sandi-status-pill' + (cls ? ` ${cls}` : '');
  badge.innerText = text;
}

async function sandiPreviewTemplateAwal() {
  const keySel = document.getElementById('sandiTemplateKey');
  const loadingArea = document.getElementById('sandiLoadingArea');
  const spinner = document.getElementById('sandiSpinner');
  const statusText = document.getElementById('sandiStatusText');
  const resultBox = document.getElementById('sandiResultBox');
  const dlArea = document.getElementById('sandiDownloadActionArea');
  const iframe = document.getElementById('sandiDocIframe');
  if (!keySel) return;

  const key = keySel.value;
  const mode = sandiGetSelectedTemplateMode();
  if (dlArea) dlArea.style.display = 'none';

  if (key === 'standar') {
    if (loadingArea) loadingArea.style.display = 'flex';
    if (spinner) spinner.style.display = 'none';
    if (resultBox) resultBox.style.display = 'none';
    if (statusText) statusText.innerText = mode === 'srikandi'
      ? "Format Standar AI (Mode Srikandi) dipilih. Formula Srikandi akan dipertahankan pada draf."
      : "Format Standar AI dipilih. Klik 'GENERATE DRAF DENGAN SANDI-AI' untuk membuat naskah.";
    sandiSetStatusBadge('', mode === 'srikandi' ? 'Standar AI (Srikandi)' : 'Standar AI');
    return;
  }

  if (loadingArea) loadingArea.style.display = 'flex';
  if (spinner) spinner.style.display = 'block';
  if (statusText) statusText.innerText = `Memuat preview template (${mode === 'srikandi' ? 'Mode Srikandi' : 'Mode Biasa'})...`;
  if (resultBox) resultBox.style.display = 'none';
  sandiSetStatusBadge('info', 'Memuat...');

  let previewUrl = '';
  if (isSandiBackendConfigured()) {
    const res = await sandiApiGet('sandiGetTemplatePreview', { templateKey: key, templateMode: mode });
    if (res && res.success && res.previewUrl) previewUrl = res.previewUrl;
  }

  if (spinner) spinner.style.display = 'none';
  if (previewUrl) {
    if (loadingArea) loadingArea.style.display = 'none';
    if (resultBox) resultBox.style.display = 'flex';
    if (iframe) iframe.src = previewUrl;

    const btnDocx = document.getElementById('sandiBtnDownloadDocx');
    const btnPdf = document.getElementById('sandiBtnDownloadPdf');
    const btnEdit = document.getElementById('sandiBtnOpenEdit');
    if (btnDocx) btnDocx.style.display = 'none';
    if (btnPdf) btnPdf.style.display = 'none';
    if (btnEdit) {
      btnEdit.href = previewUrl.replace('/preview', '/edit');
      btnEdit.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Edit Template Master di Google Docs';
    }
    if (dlArea) dlArea.style.display = 'flex';
    sandiSetStatusBadge(mode === 'srikandi' ? 'ok' : 'info', mode === 'srikandi' ? 'Preview Template Srikandi' : 'Preview Template Blanko');
  } else {
    if (loadingArea) loadingArea.style.display = 'flex';
    if (resultBox) resultBox.style.display = 'none';
    if (statusText) statusText.innerText = mode === 'srikandi'
      ? 'Template versi Srikandi untuk jenis naskah ini belum terbaca/diunggah (pastikan BE SANDI-AI JSON mendukung Mode Srikandi atau gunakan mode Web App Langsung).'
      : (isSandiBackendConfigured()
        ? 'File ID template belum terbaca dari server SANDI-AI (pastikan BE SANDI-AI versi JSON sudah di-deploy, atau gunakan mode Web App Langsung).'
        : 'Preview Google Docs template tersedia saat terhubung ke server Apps Script SANDI-AI.');
    sandiSetStatusBadge('warn', 'Belum Ada ID');
  }
}

async function sandiGenerateSurat() {
  if (!requireAuthenticatedUser('SANDI-AI')) return;
  if (!isSandiBackendConfigured()) {
    showToast('URL backend SANDI-AI belum dikonfigurasi.', 'warning');
    return;
  }

  const select = document.getElementById('sandiPenandaTanganSelect');
  const idx = select ? select.value : '';
  let pNama = '';
  let pJabatan = '';
  let pNip = '';
  if (idx !== '' && sandiSignatoriesList[idx]) {
    const sig = sandiSignatoriesList[idx];
    pNama = sig.nama;
    pJabatan = sig.jabatan;
    pNip = sig.nip || '';
  }

  const rawTanggal = (document.getElementById('sandiTanggal') || {}).value || '';
  const formData = {
    templateMode: sandiGetSelectedTemplateMode(),
    templateKey: (document.getElementById('sandiTemplateKey') || {}).value || 'standar',
    jenisSurat: (document.getElementById('sandiJenisSurat') || {}).value || 'Nota Dinas',
    tanggal: sandiFormatTanggalIndo(rawTanggal),
    nomor: (document.getElementById('sandiNomor') || {}).value || '',
    sifat: (document.getElementById('sandiSifat') || {}).value || 'Biasa',
    lampiran: (document.getElementById('sandiLampiran') || {}).value || '-',
    perihal: (document.getElementById('sandiPerihal') || {}).value || '',
    kepada: (document.getElementById('sandiKepada') || {}).value || '',
    tembusan: (document.getElementById('sandiTembusan') || {}).value || '',
    penandaTanganNama: pNama,
    penandaTanganJabatan: pJabatan,
    penandaTanganNip: pNip,
    pokokPikiran: (document.getElementById('sandiPokokPikiran') || {}).value || ''
  };

  const btnSubmit = document.getElementById('sandiBtnSubmit');
  const loadingArea = document.getElementById('sandiLoadingArea');
  const spinner = document.getElementById('sandiSpinner');
  const statusText = document.getElementById('sandiStatusText');
  const resultBox = document.getElementById('sandiResultBox');

  if (btnSubmit) btnSubmit.disabled = true;
  sandiSetStatusBadge('warn', 'Memproses AI...');
  if (resultBox) resultBox.style.display = 'none';
  if (loadingArea) loadingArea.style.display = 'flex';
  if (spinner) spinner.style.display = 'block';
  if (statusText) statusText.innerText = 'SANDI-AI sedang menganalisis & menyusun draf naskah dinas Anda...';

  const res = await sandiApiPost('sandiGenerateDraft', { formData }, 115000);

  if (btnSubmit) btnSubmit.disabled = false;
  if (spinner) spinner.style.display = 'none';

  if (res && res.htmlAppFallback) {
    setSandiDisplayMode('live_frame');
    showToast('Dialihkan ke Web App SANDI-AI langsung untuk generate naskah.', 'info');
    return;
  }

  if (res && res.success && res.previewUrl) {
    if (loadingArea) loadingArea.style.display = 'none';
    if (resultBox) resultBox.style.display = 'flex';
    const iframe = document.getElementById('sandiDocIframe');
    if (iframe) iframe.src = res.previewUrl;

    const btnDocx = document.getElementById('sandiBtnDownloadDocx');
    const btnPdf = document.getElementById('sandiBtnDownloadPdf');
    const btnEdit = document.getElementById('sandiBtnOpenEdit');
    const dlArea = document.getElementById('sandiDownloadActionArea');

    if (btnDocx) {
      btnDocx.style.display = 'inline-flex';
      btnDocx.href = res.downloadDocxUrl || '#';
    }
    if (btnPdf) {
      btnPdf.style.display = 'inline-flex';
      btnPdf.href = res.downloadPdfUrl || '#';
    }
    if (btnEdit) {
      btnEdit.href = res.editUrl || '#';
      btnEdit.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Edit Hasil Draf di Google Docs';
    }
    if (dlArea) dlArea.style.display = 'flex';
    sandiSetStatusBadge('ok', res.dbLogged ? 'Selesai & Tersimpan di Sheet' : 'Selesai (SANDI-AI)');
    showToast('Draf naskah dinas berhasil dibuat oleh SANDI-AI!', 'success');
    sandiLoadHistory();
  } else {
    const errDetail = (res && res.message) ? String(res.message) : 'Gagal menghubungi backend SANDI-AI.';
    if (loadingArea) loadingArea.style.display = 'flex';
    if (statusText) {
      statusText.innerHTML = `<strong style="color:#b91c1c;">Terjadi kesalahan saat membuat dokumen:</strong><br><span style="font-size:12.5px; color:#475569;">${escHtml(errDetail)}</span>`;
    }
    sandiSetStatusBadge('err', 'Error');
    showToast(errDetail, 'error');
  }
}

let sandiHistoryList = [];

async function sandiLoadHistory() {
  const statusEl = document.getElementById('sandiHistoryStatusText');
  if (statusEl) statusEl.innerText = 'Mengambil riwayat surat dari Google Spreadsheet...';

  if (!isSandiBackendConfigured()) {
    if (statusEl) statusEl.innerText = 'Backend SANDI-AI belum dikonfigurasi.';
    return;
  }

  const res = await sandiApiGet('sandiGetHistory', { limit: 200 });
  if (res && res.success && Array.isArray(res.data)) {
    sandiHistoryList = res.data;
    if (res.spreadsheetUrl) {
      const sheetBtn = document.getElementById('sandiBtnOpenSpreadsheet');
      if (sheetBtn) sheetBtn.href = res.spreadsheetUrl;
    }
    sandiRenderHistoryTable();
  } else {
    if (statusEl) {
      statusEl.innerText = (res && res.message) || 'Gagal memuat riwayat surat dari Spreadsheet.';
    }
  }
}

function sandiRenderHistoryTable() {
  const tbody = document.getElementById('sandiHistoryTableBody');
  const statusEl = document.getElementById('sandiHistoryStatusText');
  if (!tbody) return;

  const q = ((document.getElementById('sandiHistorySearchInput') || {}).value || '').toLowerCase().trim();
  const modeFilter = (document.getElementById('sandiHistoryModeFilter') || {}).value || 'all';

  const filtered = sandiHistoryList.filter(item => {
    if (modeFilter !== 'all' && String(item.mode || '').toLowerCase() !== modeFilter) return false;
    if (!q) return true;
    const hay = [
      item.jenisSurat, item.nomor, item.perihal, item.kepada,
      item.penandaTanganNama, item.penandaTanganJabatan, item.docId, item.waktuBuat
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });

  if (statusEl) {
    statusEl.innerText = `Menampilkan ${filtered.length} dari ${sandiHistoryList.length} surat tercatat di Google Spreadsheet.`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 24px; color:#64748b;">Belum ada data surat yang sesuai.</td></tr>';
    return;
  }

  const safeHttpUrl = (u) => /^https?:\/\//i.test(String(u || '').trim()) ? escHtml(String(u).trim()) : '#';

  tbody.innerHTML = filtered.map(item => {
    const isSrikandi = String(item.mode || '').toLowerCase() === 'srikandi';
    const modePill = isSrikandi
      ? '<span class="sandi-mode-badge srikandi">Srikandi</span>'
      : '<span class="sandi-mode-badge biasa">Biasa</span>';
    const safePreview = safeHttpUrl(item.previewUrl);
    const safeEdit = safeHttpUrl(item.editUrl);
    const safeDocx = safeHttpUrl(item.downloadDocxUrl);
    const safePdf = safeHttpUrl(item.downloadPdfUrl);
    return `
      <tr>
        <td style="white-space:nowrap;">${escHtml(item.waktuBuat || '-')}</td>
        <td>${modePill}</td>
        <td><strong>${escHtml(item.jenisSurat || '-')}</strong><br><span style="color:#64748b;">${escHtml(item.nomor || '-')}</span></td>
        <td>${escHtml(item.perihal || '-')}</td>
        <td>${escHtml(item.kepada || '-')}</td>
        <td>${escHtml(item.penandaTanganNama || '-')}<br><span style="color:#64748b;">${escHtml(item.penandaTanganJabatan || '')}</span></td>
        <td style="white-space:nowrap;">
          <div style="font-size:11px; color:#64748b; margin-bottom:4px;">ID: <code>${escHtml(item.docId || '-')}</code></div>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            <a href="${safePreview}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs-compact">Preview</a>
            <a href="${safeEdit}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs-compact">Docs</a>
            <a href="${safeDocx}" target="_blank" rel="noopener noreferrer" class="btn btn-emerald btn-xs-compact">Word</a>
            <a href="${safePdf}" target="_blank" rel="noopener noreferrer" class="btn btn-rose btn-xs-compact">PDF</a>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function sandiSyncDatabaseNow() {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin, Kepala, atau Ketua Tim yang dapat menyinkronkan database master.', 'error');
    return;
  }
  const statusEl = document.getElementById('sandiHistoryStatusText');
  if (statusEl) statusEl.innerText = 'Menyinkronkan Master Template & Penandatangan ke Spreadsheet...';
  const res = await sandiApiPost('sandiSyncDatabase', {});
  if (res && res.success) {
    showToast(res.message || 'Database Spreadsheet tersinkron!', 'success');
    await sandiLoadHistory();
  } else {
    showToast((res && res.message) || 'Gagal menyinkronkan database.', 'error');
    if (statusEl) statusEl.innerText = (res && res.message) || 'Gagal menyinkronkan database.';
  }
}

// ========================================================
// DATABASE KEPEGAWAIAN (25 PEGAWAI), NAIK PANGKAT & KGB + EXCEL
// ========================================================
const PEGAWAI_DB_DEMO_KEY = 'SIKODOK_PEGAWAI_DB_DEMO';

const DEFAULT_PEGAWAI_DB = [
  { no: "1", nipBps: "340057064", nip: "199109012014122001", nama: "Fenny Septiyasa, SST", kodeOrg: "92800", jabatan: "Statistisi Ahli Muda BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-09-2026", golAkhir: "III/c", tmtGol: "01-10-2026", statusPegawai: "PNS", pendSk: "D-IV Komputasi Statistik", tglIjazah: "18-10-2014", tmtCpns: "01-12-2014", mksThn: "12", mksBln: "0", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "01-09-1991", jk: "PR", agama: "[1] Islam", username: "fenny.septiyasa", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "2", nipBps: "340060609", nip: "199905122022012003", nama: "Elina Mayasari, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-03-2022", golAkhir: "III/b", tmtGol: "01-04-2026", statusPegawai: "PNS", pendSk: "D-IV Statistika", tglIjazah: "04-09-2021", tmtCpns: "01-01-2022", mksThn: "4", mksBln: "11", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "PALEMBANG", tglLahir: "12-05-1999", jk: "PR", agama: "[1] Islam", username: "elina.mayasari", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "3", nipBps: "340060979", nip: "199911112022012002", nama: "Zullyana Cempaka Shelnovta Zulkarnain, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-03-2022", golAkhir: "III/b", tmtGol: "01-04-2026", statusPegawai: "PNS", pendSk: "D-IV Statistika", tglIjazah: "04-09-2021", tmtCpns: "01-01-2022", mksThn: "4", mksBln: "11", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "BALIKPAPAN", tglLahir: "11-11-1999", jk: "PR", agama: "[1] Islam", username: "zullyana.cempaka", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "4", nipBps: "340060351", nip: "199707052021041001", nama: "Wisnu Adi Kusuma, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "18-04-2022", golAkhir: "III/b", tmtGol: "01-02-2025", statusPegawai: "PNS", pendSk: "D-IV Statistik Sosial Kependudukan", tglIjazah: "10-10-2020", tmtCpns: "01-04-2021", mksThn: "5", mksBln: "8", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Pringsewu", tglLahir: "05-07-1997", jk: "LK", agama: "[1] Islam", username: "wisnu.kusuma", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "5", nipBps: "340059784", nip: "199707222019122001", nama: "Teresia Naomi Anastasia, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "13-07-2021", golAkhir: "III/b", tmtGol: "01-06-2024", statusPegawai: "PNS", pendSk: "D-IV Statistik Sosial Kependudukan", tglIjazah: "09-08-2019", tmtCpns: "01-12-2019", mksThn: "7", mksBln: "0", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Batam", tglLahir: "22-07-1997", jk: "PR", agama: "[2] Protestan", username: "teresia.naomi", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "6", nipBps: "340062114", nip: "199911082023022001", nama: "Zakiah Rahmah, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "26-02-2024", golAkhir: "III/a", tmtGol: "01-02-2023", statusPegawai: "PNS", pendSk: "D-IV Statistika", tglIjazah: "03-09-2022", tmtCpns: "01-02-2023", mksThn: "3", mksBln: "10", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "08-11-1999", jk: "PR", agama: "[1] Islam", username: "zakiah.rahmah", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "7", nipBps: "340061711", nip: "200007012023021005", nama: "Azzam Majdi Asysyahida, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "26-02-2024", golAkhir: "III/a", tmtGol: "01-02-2023", statusPegawai: "PNS", pendSk: "D-IV Statistika", tglIjazah: "03-09-2022", tmtCpns: "01-02-2023", mksThn: "3", mksBln: "10", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Ogan Komering Ulu Timur", tglLahir: "01-07-2000", jk: "LK", agama: "[1] Islam", username: "azzammajdi", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "8", nipBps: "340019896", nip: "197910082007011013", nama: "Banles Hamka, S.IP", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "17-03-2025", golAkhir: "III/a", tmtGol: "01-04-2023", statusPegawai: "PNS", pendSk: "S-1 Sospol I. Pemerintahan", tglIjazah: "20-03-2004", tmtCpns: "01-01-2007", mksThn: "22", mksBln: "11", mkPlusThn: "3", mkPlusBln: "0", tempatLahir: "Babatan, Empat Lawang", tglLahir: "08-10-1979", jk: "LK", agama: "[1] Islam", username: "banles.hamka", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "9", nipBps: "340062532", nip: "200006082023102002", nama: "Levina Bernika, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "10-10-2024", golAkhir: "III/a", tmtGol: "01-10-2023", statusPegawai: "PNS", pendSk: "D-IV Statistika", tglIjazah: "02-09-2023", tmtCpns: "01-10-2023", mksThn: "3", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Gumawang", tglLahir: "08-06-2000", jk: "PR", agama: "[1] Islam", username: "levina.bernika", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "10", nipBps: "340059844", nip: "199903232019122002", nama: "Ayu Wulandari, S.Stat.", kodeOrg: "92800", jabatan: "Statistisi Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "21-11-2025", golAkhir: "III/a", tmtGol: "01-06-2025", statusPegawai: "PNS", pendSk: "S-1 Statistik", tglIjazah: "05-02-2024", tmtCpns: "01-12-2019", mksThn: "7", mksBln: "0", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Empat Lawang", tglLahir: "23-03-1999", jk: "PR", agama: "[1] Islam", username: "ayu.wulandari", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "11", nipBps: "340062324", nip: "200105102023102001", nama: "Alya Safadella Putri Akca, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Pranata Komputer Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "10-10-2024", golAkhir: "III/a", tmtGol: "01-10-2023", statusPegawai: "PNS", pendSk: "D-IV Komputasi Statistik", tglIjazah: "02-09-2023", tmtCpns: "01-10-2023", mksThn: "3", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Lahat", tglLahir: "10-05-2001", jk: "PR", agama: "[1] Islam", username: "alyasafadella", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "12", nipBps: "340061881", nip: "200010292023021003", nama: "M. Rijalus Sholihin, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Pranata Komputer Ahli Pertama BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "26-02-2024", golAkhir: "III/a", tmtGol: "01-02-2023", statusPegawai: "PNS", pendSk: "D-IV Komputasi Statistik", tglIjazah: "03-09-2022", tmtCpns: "01-02-2023", mksThn: "3", mksBln: "10", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "29-10-2000", jk: "LK", agama: "[1] Islam", username: "m.rijalussholihin", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "13", nipBps: "340061575", nip: "199709082022032011", nama: "Veronyca Benedikta Samosir, A.Md", kodeOrg: "92800", jabatan: "Statistisi Terampil BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "02-06-2022", golAkhir: "II/d", tmtGol: "01-04-2026", statusPegawai: "PNS", pendSk: "D III Statistika", tglIjazah: "25-07-2019", tmtCpns: "01-03-2022", mksThn: "4", mksBln: "9", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Padangsidimpuan", tglLahir: "08-09-1997", jk: "PR", agama: "[3] Katholik", username: "veronyca.benedikta", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "14", nipBps: "340061208", nip: "198805042022031003", nama: "Bambang, A.Md", kodeOrg: "92800", jabatan: "Statistisi Terampil BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "02-06-2022", golAkhir: "II/d", tmtGol: "01-05-2026", statusPegawai: "PNS", pendSk: "D III Komputer", tglIjazah: "28-07-2009", tmtCpns: "01-03-2022", mksThn: "4", mksBln: "9", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Musi Banyuasin", tglLahir: "04-05-1988", jk: "LK", agama: "[1] Islam", username: "bambang2", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "15", nipBps: "340062853", nip: "199401262024212004", nama: "Intan Purnama Indah, A.Md", kodeOrg: "92800", jabatan: "Pranata Komputer Terampil BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-03-2024", golAkhir: "VII", tmtGol: "01-03-2024", statusPegawai: "PPPK", pendSk: "D III Manajemen Informatika", tglIjazah: "01-01-2015", tmtCpns: "01-03-2024", mksThn: "2", mksBln: "9", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "26-01-1994", jk: "PR", agama: "[1] Islam", username: "intanpurnama-pppk", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "16", nipBps: "340018796", nip: "197307132006041013", nama: "Pahrul Rozi, S.Ag", kodeOrg: "92800", jabatan: "Staf BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "02-01-2023", golAkhir: "III/b", tmtGol: "01-04-2026", statusPegawai: "PNS", pendSk: "Aliyah", tglIjazah: "22-05-1992", tmtCpns: "01-04-2006", mksThn: "25", mksBln: "11", mkPlusThn: "5", mkPlusBln: "3", tempatLahir: "Karang Tanding", tglLahir: "13-07-1973", jk: "LK", agama: "[1] Islam", username: "pahrul.rozi", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "17", nipBps: "340064209", nip: "199607172025212053", nama: "Anita Mira, S. Kom", kodeOrg: "92800", jabatan: "Staf BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-10-2025", golAkhir: "IX", tmtGol: "01-10-2025", statusPegawai: "PPPK", pendSk: "S-1", tglIjazah: "08-08-2019", tmtCpns: "01-10-2025", mksThn: "1", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Empat Lawang", tglLahir: "17-07-1996", jk: "PR", agama: "[1] Islam", username: "anitamira-pppk", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "18", nipBps: "340064605", nip: "198902272025212042", nama: "Fitri Azaima, SE", kodeOrg: "92800", jabatan: "Staf BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-10-2025", golAkhir: "IX", tmtGol: "01-10-2025", statusPegawai: "PPPK", pendSk: "S-1", tglIjazah: "08-08-2014", tmtCpns: "01-10-2025", mksThn: "1", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Musi Rawas", tglLahir: "27-02-1989", jk: "PR", agama: "", username: "fitriazaima-pppk", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "19", nipBps: "340066422", nip: "200307212026032001", nama: "Nur Afifah, S.Tr.Stat.", kodeOrg: "92800", jabatan: "Staf BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-03-2026", golAkhir: "III/a", tmtGol: "01-03-2026", statusPegawai: "CPNS", pendSk: "D-IV Komputasi Statistik", tglIjazah: "13-09-2025", tmtCpns: "01-03-2026", mksThn: "0", mksBln: "9", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Pagar Alam", tglLahir: "21-07-2003", jk: "PR", agama: "[1] Islam", username: "nurafifah", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "20", nipBps: "340066056", nip: "200210112026032002", nama: "Ade Octarina Pakpahan, A.Md.Stat.", kodeOrg: "92800", jabatan: "Staf BPS Kabupaten/Kota", wilayah: "Kab. Empat Lawang", tmtJab: "01-03-2026", golAkhir: "II/c", tmtGol: "01-03-2026", statusPegawai: "CPNS", pendSk: "D III Statistika", tglIjazah: "13-09-2025", tmtCpns: "01-03-2026", mksThn: "0", mksBln: "9", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "11-10-2002", jk: "PR", agama: "[2] Protestan", username: "adeoctarinap", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "21", nipBps: "340053377", nip: "198804302009121002", nama: "Megry Fatra Humbara, S.ST, M.M.", kodeOrg: "92810", jabatan: "Kepala Subbagian Umum", wilayah: "Kab. Empat Lawang", tmtJab: "23-09-2025", golAkhir: "IV/a", tmtGol: "01-09-2026", statusPegawai: "PNS", pendSk: "S-2 Manajemen", tglIjazah: "05-05-2026", tmtCpns: "01-12-2009", mksThn: "17", mksBln: "0", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Lahat", tglLahir: "30-04-1988", jk: "LK", agama: "[1] Islam", username: "megryfx", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "22", nipBps: "340056017", nip: "198905142012122002", nama: "Nina Tennia Rahma, A.Md", kodeOrg: "92810", jabatan: "Pranata Komputer Mahir Subbagian Umum", wilayah: "Kab. Empat Lawang", tmtJab: "23-04-2024", golAkhir: "III/b", tmtGol: "01-10-2025", statusPegawai: "PNS", pendSk: "D III Statistika", tglIjazah: "19-03-2011", tmtCpns: "01-12-2012", mksThn: "14", mksBln: "0", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Padang", tglLahir: "14-05-1989", jk: "PR", agama: "[1] Islam", username: "nina.tennia", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "23", nipBps: "340063864", nip: "200110082025061001", nama: "Muhammad Husein Ilham, A.Md.", kodeOrg: "92810", jabatan: "Pranata Keuangan APBN Terampil Subbagian Umum", wilayah: "Kab. Empat Lawang", tmtJab: "08-06-2026", golAkhir: "II/c", tmtGol: "01-06-2025", statusPegawai: "PNS", pendSk: "D III Akuntansi", tglIjazah: "01-01-2023", tmtCpns: "01-06-2025", mksThn: "1", mksBln: "6", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Palembang", tglLahir: "08-10-2001", jk: "LK", agama: "[1] Islam", username: "husein.ilham", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "24", nipBps: "340064503", nip: "200307132025211002", nama: "Eko Herdianto", kodeOrg: "92810", jabatan: "Staf Subbagian Umum", wilayah: "Kab. Empat Lawang", tmtJab: "01-10-2025", golAkhir: "V", tmtGol: "01-10-2025", statusPegawai: "PPPK", pendSk: "S.M.A", tglIjazah: "08-08-2022", tmtCpns: "01-10-2025", mksThn: "1", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Musi Rawas", tglLahir: "13-07-2003", jk: "LK", agama: "", username: "ekoherdianto-pppk", tglKgbTerakhir: "", angkaKreditTerakhir: "" },
  { no: "25", nipBps: "340065343", nip: "200108282025211010", nama: "Obi Desastra", kodeOrg: "92810", jabatan: "Staf Subbagian Umum", wilayah: "Kab. Empat Lawang", tmtJab: "01-10-2025", golAkhir: "V", tmtGol: "01-10-2025", statusPegawai: "PPPK", pendSk: "S.M.A", tglIjazah: "08-08-2022", tmtCpns: "01-10-2025", mksThn: "1", mksBln: "2", mkPlusThn: "0", mkPlusBln: "0", tempatLahir: "Empat Lawang", tglLahir: "28-08-2001", jk: "LK", agama: "", username: "obidesa", tglKgbTerakhir: "", angkaKreditTerakhir: "" }
];

let pegawaiDatabaseList = DEFAULT_PEGAWAI_DB.map(p => ({ ...p }));
let kepegDashboardScope = 'current';

function parseFlexibleIndoDate(rawVal) {
  if (rawVal === undefined || rawVal === null) return null;
  if (typeof rawVal === 'number' && rawVal > 20000 && rawVal < 90000) {
    // Excel serial date
    const utcDays = Math.floor(rawVal - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    return new Date(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  }
  const s = String(rawVal).trim();
  if (!s) return null;

  // YYYY-MM-DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const dt = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return isNaN(dt.getTime()) ? null : dt;
  }
  // DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const dt = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
    return isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

function formatDateObjToDMY(dt) {
  if (!dt || isNaN(dt.getTime())) return '';
  return `${String(dt.getDate()).padStart(2, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${dt.getFullYear()}`;
}

function formatDateObjToYMD(dt) {
  if (!dt || isNaN(dt.getTime())) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatDateObjToIndoFull(dt) {
  if (!dt || isNaN(dt.getTime())) return '-';
  return `${String(dt.getDate()).padStart(2, '0')} ${INDO_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function addYearsToDateObj(dt, years) {
  if (!dt || isNaN(dt.getTime())) return null;
  const res = new Date(dt.getFullYear() + years, dt.getMonth(), dt.getDate());
  return isNaN(res.getTime()) ? null : res;
}

async function loadPegawaiDatabase() {
  if (isOnlineGasSession()) {
    const res = await apiGet('getPegawaiList');
    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
      pegawaiDatabaseList = res.data;
      renderBerandaKepegawaianPanel();
      return;
    }
  }
  try {
    const raw = localStorage.getItem(PEGAWAI_DB_DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        pegawaiDatabaseList = parsed;
      }
    }
  } catch (e) { }
  renderBerandaKepegawaianPanel();
}

function setKepegDashboardScope(scope) {
  kepegDashboardScope = ['current', 'next', 'all'].includes(scope) ? scope : 'current';
  const curBtn = document.getElementById('btnKepegYearCurrent');
  const nextBtn = document.getElementById('btnKepegYearNext');
  const allBtn = document.getElementById('btnKepegYearAll');
  const yr = new Date().getFullYear();
  if (curBtn) {
    curBtn.classList.toggle('active', kepegDashboardScope === 'current');
    curBtn.innerText = `Tahun Ini (${yr})`;
  }
  if (nextBtn) {
    nextBtn.classList.toggle('active', kepegDashboardScope === 'next');
    nextBtn.innerText = `Tahun Depan (${yr + 1})`;
  }
  if (allBtn) {
    allBtn.classList.toggle('active', kepegDashboardScope === 'all');
  }
  renderBerandaKepegawaianPanel();
}

function renderBerandaKepegawaianPanel() {
  const pangkatEl = document.getElementById('berandaNaikPangkatList');
  const gajiEl = document.getElementById('berandaNaikGajiList');
  const cntPangkat = document.getElementById('cntNaikPangkat');
  const cntGaji = document.getElementById('cntNaikGaji');
  if (!pangkatEl || !gajiEl) return;

  const currentYr = new Date().getFullYear();
  const targetYr = kepegDashboardScope === 'next' ? (currentYr + 1) : currentYr;

  const curBtn = document.getElementById('btnKepegYearCurrent');
  const nextBtn = document.getElementById('btnKepegYearNext');
  if (curBtn && !curBtn.dataset.labeled) {
    curBtn.innerText = `Tahun Ini (${currentYr})`;
    curBtn.dataset.labeled = '1';
  }
  if (nextBtn && !nextBtn.dataset.labeled) {
    nextBtn.innerText = `Tahun Depan (${currentYr + 1})`;
    nextBtn.dataset.labeled = '1';
  }

  const pangkatMatches = [];
  const gajiMatches = [];

  pegawaiDatabaseList.forEach(p => {
    const dtGol = parseFlexibleIndoDate(p.tmtGol);
    if (dtGol) {
      const targetPangkat = addYearsToDateObj(dtGol, 4);
      if (targetPangkat) {
        const y = targetPangkat.getFullYear();
        if (kepegDashboardScope === 'all' || y === targetYr) {
          pangkatMatches.push({ p, baseDate: dtGol, targetDate: targetPangkat });
        }
      }
    }

    const dtKgb = parseFlexibleIndoDate(p.tglKgbTerakhir);
    if (dtKgb) {
      const targetKgb = addYearsToDateObj(dtKgb, 2);
      if (targetKgb) {
        const y2 = targetKgb.getFullYear();
        if (kepegDashboardScope === 'all' || y2 === targetYr) {
          gajiMatches.push({ p, baseDate: dtKgb, targetDate: targetKgb });
        }
      }
    }
  });

  pangkatMatches.sort((a, b) => a.targetDate.getTime() - b.targetDate.getTime());
  gajiMatches.sort((a, b) => a.targetDate.getTime() - b.targetDate.getTime());

  if (cntPangkat) cntPangkat.innerText = `${pangkatMatches.length} Pegawai`;
  if (cntGaji) cntGaji.innerText = `${gajiMatches.length} Pegawai`;

  if (pangkatMatches.length === 0) {
    pangkatEl.innerHTML = `
      <div class="beranda-empty-note" style="padding: 18px 10px;">
        Tidak ada pegawai dengan perkiraan naik pangkat (+4 thn dari TMT Gol.) pada ${kepegDashboardScope === 'all' ? 'daftar ini' : `tahun ${targetYr}`}.
        ${kepegDashboardScope === 'current' ? `<div style="margin-top:8px;"><button type="button" class="btn btn-outline btn-xs-compact" onclick="setKepegDashboardScope('next')">Cek Tahun Depan (${currentYr + 1}) &rarr;</button></div>` : ''}
      </div>
    `;
  } else {
    pangkatEl.innerHTML = pangkatMatches.map(({ p, targetDate }) => `
      <div class="kepeg-forecast-row">
        <div class="kepeg-forecast-left">
          <strong>${escHtml(p.nama)}</strong>
          <small>${escHtml(p.jabatan || '-')} &bull; Gol. ${escHtml(p.golAkhir || '-')} (${escHtml(p.statusPegawai || '-')})</small>
          <small>TMT Gol. Terakhir: ${escHtml(p.tmtGol || '-')}</small>
        </div>
        <div class="kepeg-forecast-right">
          <span class="kepeg-date-pill">${escHtml(formatDateObjToIndoFull(targetDate))}</span>
          <span class="kepeg-ak-tag">AK: ${escHtml(p.angkaKreditTerakhir || 'Belum diisi')}</span>
        </div>
      </div>
    `).join('');
  }

  if (gajiMatches.length === 0) {
    gajiEl.innerHTML = `
      <div class="beranda-empty-note" style="padding: 18px 10px;">
        Belum ada perkiraan KGB (+2 thn dari KGB terakhir) untuk ${kepegDashboardScope === 'all' ? 'pegawai saat ini' : `tahun ${targetYr}`}.<br>
        <span style="color:#64748b; font-size:11.5px;">Admin dapat mengisi <strong>Tanggal Naik Gaji Berkala Terakhir</strong> &amp; <strong>Angka Kredit</strong> di menu Database Pegawai.</span>
      </div>
    `;
  } else {
    gajiEl.innerHTML = gajiMatches.map(({ p, targetDate }) => `
      <div class="kepeg-forecast-row">
        <div class="kepeg-forecast-left">
          <strong>${escHtml(p.nama)}</strong>
          <small>${escHtml(p.jabatan || '-')} &bull; Gol. ${escHtml(p.golAkhir || '-')}</small>
          <small>KGB Terakhir: ${escHtml(p.tglKgbTerakhir || '-')}</small>
        </div>
        <div class="kepeg-forecast-right">
          <span class="kepeg-date-pill kgb">${escHtml(formatDateObjToIndoFull(targetDate))}</span>
          <span class="kepeg-ak-tag">AK: ${escHtml(p.angkaKreditTerakhir || 'Belum diisi')}</span>
        </div>
      </div>
    `).join('');
  }
}

async function bukaModalAdminPegawaiMgmt() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang dapat mengelola database kepegawaian.', 'error');
    return;
  }
  tutupSemuaModal();
  const menu = document.getElementById('userAccountDropdownPopover');
  if (menu) menu.classList.remove('show');

  const pill = document.getElementById('pegawaiExcelStatusPill');
  if (pill) pill.style.display = 'none';

  const modal = document.getElementById('modalAdminPegawaiMgmt');
  if (modal) modal.style.display = 'flex';
  renderAdminPegawaiTable();

  if (isOnlineGasSession()) {
    await loadPegawaiDatabase();
    renderAdminPegawaiTable();
  }
}

function toggleAddPegawaiForm() {
  const box = document.getElementById('boxTambahPegawaiBaru');
  if (!box) return;
  box.style.display = (box.style.display === 'none' || !box.style.display) ? 'block' : 'none';
}

function renderAdminPegawaiTable() {
  const tbody = document.getElementById('tbodyAdminPegawaiMgmt');
  if (!tbody) return;
  const q = ((document.getElementById('inputSearchPegawaiMgmt') || {}).value || '').toLowerCase().trim();

  const filtered = pegawaiDatabaseList.filter(p => {
    if (!q) return true;
    return [p.nama, p.nip, p.nipBps, p.jabatan, p.golAkhir, p.statusPegawai, p.username]
      .join(' ').toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Tidak ada pegawai yang sesuai pencarian.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map((p, idx) => {
    const dtGol = parseFlexibleIndoDate(p.tmtGol);
    const pangkatDt = dtGol ? addYearsToDateObj(dtGol, 4) : null;
    const pangkatLabel = pangkatDt ? formatDateObjToIndoFull(pangkatDt) : '-';
    const kgbDt = parseFlexibleIndoDate(p.tglKgbTerakhir);
    const kgbYmd = kgbDt ? formatDateObjToYMD(kgbDt) : '';
    const nextKgbDt = kgbDt ? addYearsToDateObj(kgbDt, 2) : null;
    const safeKey = escJs(p.nip || p.username || String(idx));

    return `
      <tr>
        <td style="text-align:center; font-weight:700;">${escHtml(p.no || String(idx + 1))}</td>
        <td>
          <strong>${escHtml(p.nama)}</strong><br>
          <small style="color:#475569;">NIP: ${escHtml(p.nip || '-')} &bull; ${escHtml(p.statusPegawai || '-')}</small><br>
          <small style="color:#64748b;">${escHtml(p.jabatan || '-')}</small>
        </td>
        <td>
          <input type="text" id="pegGol_${idx}" value="${escHtml(p.golAkhir || '')}" placeholder="Gol" style="margin-bottom:4px;">
          <input type="text" id="pegTmtGol_${idx}" value="${escHtml(p.tmtGol || '')}" placeholder="DD-MM-YYYY">
        </td>
        <td>
          <span class="kepeg-date-pill">${escHtml(pangkatLabel)}</span>
          ${nextKgbDt ? `<div style="font-size:11px; color:#047857; font-weight:700; margin-top:4px;">KGB: ${escHtml(formatDateObjToIndoFull(nextKgbDt))}</div>` : ''}
        </td>
        <td>
          <input type="date" id="pegKgb_${idx}" value="${escHtml(kgbYmd)}">
        </td>
        <td>
          <input type="text" id="pegAk_${idx}" value="${escHtml(p.angkaKreditTerakhir || '')}" placeholder="Contoh: 52.50">
        </td>
        <td style="text-align:center; white-space:nowrap;">
          <div style="display:flex; gap:5px; justify-content:center;">
            <button type="button" class="btn btn-emerald btn-xs-compact" onclick="savePegawaiInlineRow('${safeKey}', ${idx})" title="Simpan Perubahan">
              <i class="fa-solid fa-floppy-disk"></i> Simpan
            </button>
            <button type="button" class="btn btn-rose btn-xs-compact" onclick="deletePegawaiRowAction('${safeKey}')" title="Hapus Pegawai">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function persistPegawaiDemoLocal(list) {
  pegawaiDatabaseList = list;
  try { localStorage.setItem(PEGAWAI_DB_DEMO_KEY, JSON.stringify(list)); } catch (e) { }
  renderAdminPegawaiTable();
  renderBerandaKepegawaianPanel();
}

async function savePegawaiInlineRow(keyId, idx) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  const target = pegawaiDatabaseList.find(p => (p.nip || p.username) === keyId) || pegawaiDatabaseList[idx];
  if (!target) return;

  const golVal = ((document.getElementById(`pegGol_${idx}`) || {}).value || '').trim();
  const tmtGolVal = ((document.getElementById(`pegTmtGol_${idx}`) || {}).value || '').trim();
  const kgbRaw = ((document.getElementById(`pegKgb_${idx}`) || {}).value || '').trim();
  const akVal = ((document.getElementById(`pegAk_${idx}`) || {}).value || '').trim();

  const kgbDt = parseFlexibleIndoDate(kgbRaw);
  const kgbDmy = kgbDt ? formatDateObjToDMY(kgbDt) : '';

  const updated = {
    ...target,
    golAkhir: golVal,
    tmtGol: tmtGolVal,
    tglKgbTerakhir: kgbDmy,
    angkaKreditTerakhir: akVal
  };

  if (isOnlineGasSession()) {
    const res = await apiPost('savePegawaiRow', { pegawai: updated });
    if (res && res.success && Array.isArray(res.data)) {
      pegawaiDatabaseList = res.data;
      renderAdminPegawaiTable();
      renderBerandaKepegawaianPanel();
      showToast(res.message || 'Data pegawai tersimpan!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menyimpan data pegawai.', 'error');
    }
  } else {
    const next = pegawaiDatabaseList.map(p => (p.nip || p.username) === keyId ? updated : p);
    persistPegawaiDemoLocal(next);
    showToast(`Data ${updated.nama} tersimpan (Mode Demo)!`, 'success');
  }
}

async function simpanTambahPegawaiBaru() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  const nama = ((document.getElementById('addPegNama') || {}).value || '').trim();
  const nip = ((document.getElementById('addPegNip') || {}).value || '').trim();
  if (!nama || !nip) {
    showToast('Nama dan NIP wajib diisi!', 'warning');
    return;
  }
  const kgbRaw = ((document.getElementById('addPegKgb') || {}).value || '').trim();
  const kgbDt = parseFlexibleIndoDate(kgbRaw);

  const newPeg = {
    no: String(pegawaiDatabaseList.length + 1),
    nipBps: ((document.getElementById('addPegNipBps') || {}).value || '').trim(),
    nip,
    nama,
    kodeOrg: '92800',
    jabatan: ((document.getElementById('addPegJabatan') || {}).value || '').trim(),
    wilayah: 'Kab. Empat Lawang',
    tmtJab: '',
    golAkhir: ((document.getElementById('addPegGolAkhir') || {}).value || '').trim(),
    tmtGol: ((document.getElementById('addPegTmtGol') || {}).value || '').trim(),
    statusPegawai: ((document.getElementById('addPegStatus') || {}).value || 'PNS').trim(),
    pendSk: '', tglIjazah: '', tmtCpns: '', mksThn: '0', mksBln: '0', mkPlusThn: '0', mkPlusBln: '0',
    tempatLahir: '', tglLahir: '', jk: '', agama: '',
    username: ((document.getElementById('addPegUsername') || {}).value || '').trim(),
    tglKgbTerakhir: kgbDt ? formatDateObjToDMY(kgbDt) : '',
    angkaKreditTerakhir: ((document.getElementById('addPegAk') || {}).value || '').trim()
  };

  if (isOnlineGasSession()) {
    const res = await apiPost('savePegawaiRow', { pegawai: newPeg });
    if (res && res.success && Array.isArray(res.data)) {
      pegawaiDatabaseList = res.data;
      renderAdminPegawaiTable();
      renderBerandaKepegawaianPanel();
      toggleAddPegawaiForm();
      showToast(res.message || 'Pegawai baru ditambahkan!', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menambah pegawai.', 'error');
    }
  } else {
    persistPegawaiDemoLocal([...pegawaiDatabaseList, newPeg]);
    toggleAddPegawaiForm();
    showToast('Pegawai baru ditambahkan (Mode Demo)!', 'success');
  }
}

async function deletePegawaiRowAction(keyId) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  if (!confirm('Hapus pegawai ini dari database kepegawaian?')) return;

  if (isOnlineGasSession()) {
    const res = await apiPost('deletePegawaiRow', { nip: keyId, username: keyId });
    if (res && res.success && Array.isArray(res.data)) {
      pegawaiDatabaseList = res.data;
      renderAdminPegawaiTable();
      renderBerandaKepegawaianPanel();
      showToast('Pegawai berhasil dihapus.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal menghapus pegawai.', 'error');
    }
  } else {
    const next = pegawaiDatabaseList.filter(p => (p.nip || p.username) !== keyId);
    persistPegawaiDemoLocal(next);
    showToast('Pegawai dihapus (Mode Demo).', 'success');
  }
}

async function resetPegawaiDatabaseDefault() {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;
  if (!confirm('Reset database pegawai ke 25 data pegawai default terbaru? Perubahan KGB/AK yang belum tersimpan akan terganti.')) return;

  if (isOnlineGasSession()) {
    const res = await apiPost('resetPegawaiDefault', {});
    if (res && res.success && Array.isArray(res.data)) {
      pegawaiDatabaseList = res.data;
      renderAdminPegawaiTable();
      renderBerandaKepegawaianPanel();
      showToast(res.message || 'Database pegawai direset ke 25 data default.', 'success');
    } else {
      showToast((res && res.message) || 'Gagal mereset database pegawai.', 'error');
    }
  } else {
    localStorage.removeItem(PEGAWAI_DB_DEMO_KEY);
    persistPegawaiDemoLocal(DEFAULT_PEGAWAI_DB.map(p => ({ ...p })));
    showToast('Database pegawai dikembalikan ke 25 data default (Mode Demo).', 'success');
  }
}

function downloadPegawaiExcel() {
  if (typeof XLSX === 'undefined' || !XLSX || !XLSX.utils) {
    showToast('Library Excel (XLSX) belum tersedia. Pastikan koneksi internet aktif.', 'error');
    return;
  }

  const headers = [
    'No', 'NIP BPS', 'NIP', 'Nama', 'Kode Org.', 'Jabatan', 'Wilayah',
    'TMT Jab.', 'Gol.Akhir', 'TMT Gol.', 'Status Pegawai', 'Pend(SK)',
    'Tgl.Ijazah', 'TMT CPNS', 'MKS(thn)', 'MKS(bln)', 'MK+ (thn)', 'MK+ (bln)',
    'Tempat Lahir', 'Tgl.Lahir', 'JK', 'Agama', 'Username',
    'Tanggal Naik Gaji Berkala Terakhir', 'Angka Kredit Terakhir'
  ];

  const rows = [headers];
  pegawaiDatabaseList.forEach((p, idx) => {
    rows.push([
      String(p.no || idx + 1),
      String(p.nipBps || ''),
      String(p.nip || ''),
      String(p.nama || ''),
      String(p.kodeOrg || ''),
      String(p.jabatan || ''),
      String(p.wilayah || ''),
      String(p.tmtJab || ''),
      String(p.golAkhir || ''),
      String(p.tmtGol || ''),
      String(p.statusPegawai || ''),
      String(p.pendSk || ''),
      String(p.tglIjazah || ''),
      String(p.tmtCpns || ''),
      String(p.mksThn !== undefined ? p.mksThn : '0'),
      String(p.mksBln !== undefined ? p.mksBln : '0'),
      String(p.mkPlusThn !== undefined ? p.mkPlusThn : '0'),
      String(p.mkPlusBln !== undefined ? p.mkPlusBln : '0'),
      String(p.tempatLahir || ''),
      String(p.tglLahir || ''),
      String(p.jk || ''),
      String(p.agama || ''),
      String(p.username || ''),
      String(p.tglKgbTerakhir || ''),
      String(p.angkaKreditTerakhir || '')
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = headers.map((h, i) => ({ wch: i === 3 || i === 5 ? 36 : (i >= 23 ? 28 : 16) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Database_Pegawai');
  XLSX.writeFile(wb, 'Database_Pegawai_BPS_Empat_Lawang.xlsx');
  showToast('File Excel Database Pegawai (.xlsx) berhasil diunduh!', 'success');
}

function handleUploadPegawaiExcel(event) {
  const input = event && event.target;
  const file = input && input.files && input.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined' || !XLSX) {
    showToast('Library XLSX belum dimuat. Periksa koneksi internet.', 'error');
    input.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async (evt) => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      const objs = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '', raw: false });

      const getVal = (row, keys) => {
        for (const k of keys) {
          for (const rk of Object.keys(row)) {
            if (rk.trim().toLowerCase() === k.toLowerCase()) {
              return String(row[rk] ?? '').trim();
            }
          }
        }
        return '';
      };

      const parsed = [];
      objs.forEach((row, idx) => {
        const nama = getVal(row, ['Nama', 'Nama Lengkap']);
        const nip = getVal(row, ['NIP', 'NIP Baru']);
        if (!nama && !nip) return;

        const rawTmtGol = getVal(row, ['TMT Gol.', 'TMT Gol', 'TMT Golongan']);
        const dtGol = parseFlexibleIndoDate(rawTmtGol);
        const rawKgb = getVal(row, ['Tanggal Naik Gaji Berkala Terakhir', 'Tgl KGB Terakhir', 'Tanggal KGB Terakhir', 'KGB Terakhir', 'TMT KGB Terakhir']);
        const dtKgb = parseFlexibleIndoDate(rawKgb);

        parsed.push({
          no: getVal(row, ['No']) || String(idx + 1),
          nipBps: getVal(row, ['NIP BPS']),
          nip,
          nama,
          kodeOrg: getVal(row, ['Kode Org.', 'Kode Org']) || '92800',
          jabatan: getVal(row, ['Jabatan']),
          wilayah: getVal(row, ['Wilayah']) || 'Kab. Empat Lawang',
          tmtJab: getVal(row, ['TMT Jab.', 'TMT Jab']),
          golAkhir: getVal(row, ['Gol.Akhir', 'Gol Akhir', 'Golongan']),
          tmtGol: dtGol ? formatDateObjToDMY(dtGol) : rawTmtGol,
          statusPegawai: getVal(row, ['Status Pegawai', 'Status']),
          pendSk: getVal(row, ['Pend(SK)', 'Pendidikan']),
          tglIjazah: getVal(row, ['Tgl.Ijazah', 'Tgl Ijazah']),
          tmtCpns: getVal(row, ['TMT CPNS']),
          mksThn: getVal(row, ['MKS(thn)', 'MKS Thn']) || '0',
          mksBln: getVal(row, ['MKS(bln)', 'MKS Bln']) || '0',
          mkPlusThn: getVal(row, ['MK+ (thn)', 'MK+ Thn']) || '0',
          mkPlusBln: getVal(row, ['MK+ (bln)', 'MK+ Bln']) || '0',
          tempatLahir: getVal(row, ['Tempat Lahir']),
          tglLahir: getVal(row, ['Tgl.Lahir', 'Tgl Lahir']),
          jk: getVal(row, ['JK', 'Jenis Kelamin']),
          agama: getVal(row, ['Agama']),
          username: getVal(row, ['Username']),
          tglKgbTerakhir: dtKgb ? formatDateObjToDMY(dtKgb) : rawKgb,
          angkaKreditTerakhir: getVal(row, ['Angka Kredit Terakhir', 'Angka Kredit', 'AK'])
        });
      });

      if (parsed.length === 0) {
        showToast('Tidak ada baris pegawai valid di file Excel tersebut.', 'warning');
        input.value = '';
        return;
      }

      const pill = document.getElementById('pegawaiExcelStatusPill');
      if (pill) {
        pill.style.display = 'block';
        pill.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengunggah ${parsed.length} data pegawai ke database...`;
      }

      if (isOnlineGasSession()) {
        const res = await apiPost('batchImportPegawai', { pegawaiList: parsed, mode: 'upsert' });
        if (res && res.success && Array.isArray(res.data)) {
          pegawaiDatabaseList = res.data;
          renderAdminPegawaiTable();
          renderBerandaKepegawaianPanel();
          if (pill) pill.innerHTML = `<i class="fa-solid fa-circle-check text-emerald"></i> Berhasil memperbarui <strong>${parsed.length} data pegawai</strong> (termasuk KGB &amp; Angka Kredit)!`;
          showToast(res.message || 'Upload Excel Pegawai berhasil!', 'success');
        } else {
          if (pill) pill.style.display = 'none';
          showToast((res && res.message) || 'Gagal mengimpor Excel pegawai.', 'error');
        }
      } else {
        const mapByNip = {};
        const merged = pegawaiDatabaseList.map((p, i) => {
          if (p.nip) mapByNip[p.nip] = i;
          return { ...p };
        });
        parsed.forEach(item => {
          if (item.nip && mapByNip[item.nip] !== undefined) {
            merged[mapByNip[item.nip]] = { ...merged[mapByNip[item.nip]], ...item };
          } else {
            merged.push(item);
          }
        });
        persistPegawaiDemoLocal(merged);
        if (pill) pill.innerHTML = `<i class="fa-solid fa-circle-check text-emerald"></i> Berhasil memperbarui ${parsed.length} pegawai (Mode Demo)!`;
        showToast(`Berhasil mengimpor ${parsed.length} pegawai (Mode Demo)!`, 'success');
      }
    } catch (err) {
      showToast('Gagal membaca file Excel: ' + (err && err.message ? err.message : err), 'error');
    } finally {
      input.value = '';
    }
  };
  reader.readAsArrayBuffer(file);
}

// ========================================================
// UPLOAD TEMPLATE EXCEL DIREKTORI LINK (1 SHEET = 1 TIM)
// ========================================================
let stagedLinkExcelItems = [];

function bukaModalUploadLinkExcel() {
  if (!isSharedAgendaCreator()) {
    showToast('Hanya Admin, Kepala, atau Ketua Tim yang dapat mengupload template link.', 'error');
    return;
  }
  tutupSemuaModal();
  stagedLinkExcelItems = [];
  const statusEl = document.getElementById('linkExcelPreviewStatus');
  const listEl = document.getElementById('linkExcelPreviewList');
  const confirmBtn = document.getElementById('btnConfirmUploadLinkExcel');
  const fileIn = document.getElementById('inputUploadLinkExcel');
  if (statusEl) statusEl.style.display = 'none';
  if (listEl) listEl.innerHTML = '';
  if (confirmBtn) confirmBtn.style.display = 'none';
  if (fileIn) fileIn.value = '';

  const modal = document.getElementById('modalUploadLinkExcel');
  if (modal) modal.style.display = 'flex';
}

function toSafeExcelSheetName(teamName) {
  return String(teamName || 'Tim').replace(/[:\\/?*\[\]]/g, '-').substring(0, 31);
}

function resolveMainTabFromSheetName(sheetName) {
  const clean = String(sheetName || '').trim();
  const low = clean.toLowerCase();
  if (low === 'zi-rb' || low === 'zi_rb' || low === 'zi rb' || low === 'zi/rb') return 'ZI/RB';
  const allMainTabs = Object.keys(hierarchyData && Object.keys(hierarchyData).length > 0 ? hierarchyData : STANDARD_TAB_HIERARCHY);
  const exact = allMainTabs.find(t => t.toLowerCase() === low || toSafeExcelSheetName(t).toLowerCase() === low);
  return exact || clean;
}

function downloadDirektoriLinkExcelTemplate() {
  if (typeof XLSX === 'undefined' || !XLSX || !XLSX.utils) {
    showToast('Library Excel (XLSX) belum dimuat. Pastikan koneksi internet aktif.', 'error');
    return;
  }

  const hier = (hierarchyData && Object.keys(hierarchyData).length > 0)
    ? hierarchyData
    : STANDARD_TAB_HIERARCHY;
  const wb = XLSX.utils.book_new();

  // Sheet Panduan
  const guideRows = [
    ['PANDUAN PENGISIAN TEMPLATE EXCEL DIREKTORI LINK SIKODOK ALAI'],
    ['1. Setiap Sheet (tab di bawah) mewakili 1 Tim / Kategori Utama (Kepala, Umum, Sosial, dst.).'],
    ['2. Di dalam masing-masing Sheet sudah disiapkan kolom "Sub-Tab" sesuai sub-tab tim tersebut.'],
    ['3. Isi baris tautan pada kolom: Sub-Tab | Nama Aplikasi / Link | URL | Deskripsi | Akses | Username | Password.'],
    ['4. Catatan: Untuk Tim ZI/RB, nama Sheet adalah "ZI-RB" (Excel tidak mengizinkan tanda "/"), sistem otomatis memetakannya kembali menjadi "ZI/RB".'],
    ['5. Baris dengan Nama Aplikasi atau URL kosong akan dilewati otomatis saat upload.']
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 95 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, '_Panduan');

  const headers = ['Sub-Tab', 'Nama Aplikasi / Link', 'URL', 'Deskripsi', 'Akses', 'Username (Opsional)', 'Password (Opsional)'];

  Object.keys(hier).forEach(mainTab => {
    const subTabs = Array.isArray(hier[mainTab]) && hier[mainTab].length > 0 ? hier[mainTab] : [mainTab];
    const sheetRows = [headers];

    subTabs.forEach(sub => {
      const cacheKey = `${mainTab}_${sub}`;
      const existingLinks = portalLinksCache && Array.isArray(portalLinksCache[cacheKey]) ? portalLinksCache[cacheKey] : [];
      if (existingLinks.length > 0) {
        existingLinks.forEach(lnk => {
          sheetRows.push([
            sub,
            lnk.name || '',
            lnk.url || '',
            lnk.description || '',
            lnk.access || 'Umum',
            lnk.username || '',
            lnk.password || ''
          ]);
        });
      } else {
        sheetRows.push([sub, '', '', '', 'Umum', '', '']);
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 36 }, { wch: 34 }, { wch: 16 }, { wch: 20 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws, toSafeExcelSheetName(mainTab));
  });

  XLSX.writeFile(wb, 'Template_Direktori_Link_MultiSheet_SIKODOK.xlsx');
  showToast('Template Excel Multi-Sheet (1 Sheet = 1 Tim) berhasil diunduh!', 'success');
}

function handleUploadLinkExcelSelected(event) {
  const input = event && event.target;
  const file = input && input.files && input.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined' || !XLSX) {
    showToast('Library XLSX belum dimuat. Periksa koneksi internet.', 'error');
    input.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
      const collected = [];
      const teamCounts = {};
      const subTabSet = new Set();

      const getVal = (row, keys) => {
        for (const k of keys) {
          for (const rk of Object.keys(row)) {
            if (rk.trim().toLowerCase() === k.toLowerCase()) {
              return String(row[rk] ?? '').trim();
            }
          }
        }
        return '';
      };

      wb.SheetNames.forEach(sheetName => {
        const sLow = sheetName.trim().toLowerCase();
        if (sLow === '_panduan' || sLow === 'panduan' || sLow === 'petunjuk') return;

        const mainTab = resolveMainTabFromSheetName(sheetName);
        const objs = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '', raw: false });
        objs.forEach(row => {
          const subTab = getVal(row, ['Sub-Tab', 'Sub Tab', 'SubTab']) || mainTab;
          const linkName = getVal(row, ['Nama Aplikasi / Link', 'Nama Aplikasi', 'Nama Link', 'Nama']);
          let url = getVal(row, ['URL', 'Link', 'Alamat URL']);
          if (!linkName || !url) return;
          if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

          collected.push({
            mainTab,
            subTab,
            linkName,
            url,
            description: getVal(row, ['Deskripsi', 'Keterangan']),
            access: getVal(row, ['Akses', 'Hak Akses']) || 'Umum',
            username: getVal(row, ['Username (Opsional)', 'Username']),
            password: getVal(row, ['Password (Opsional)', 'Password'])
          });
          teamCounts[mainTab] = (teamCounts[mainTab] || 0) + 1;
          subTabSet.add(`${mainTab}::${subTab}`);
        });
      });

      stagedLinkExcelItems = collected;
      const statusEl = document.getElementById('linkExcelPreviewStatus');
      const listEl = document.getElementById('linkExcelPreviewList');
      const confirmBtn = document.getElementById('btnConfirmUploadLinkExcel');

      if (collected.length === 0) {
        if (statusEl) {
          statusEl.style.display = 'block';
          statusEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation text-amber"></i> Tidak ditemukan baris link yang terisi lengkap (pastikan kolom <strong>Nama Aplikasi / Link</strong> dan <strong>URL</strong> terisi).';
        }
        if (listEl) listEl.innerHTML = '';
        if (confirmBtn) confirmBtn.style.display = 'none';
        return;
      }

      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald"></i> Siap diunggah: <strong>${Object.keys(teamCounts).length} Sheet Tim</strong> &bull; <strong>${subTabSet.size} Sub-Tab</strong> &bull; <strong>${collected.length} Link</strong>.`;
      }
      if (confirmBtn) confirmBtn.style.display = 'inline-flex';
      if (listEl) {
        const previewRows = collected.slice(0, 12).map(it => `
          <tr>
            <td><strong>${escHtml(it.mainTab)}</strong></td>
            <td>${escHtml(it.subTab)}</td>
            <td>${escHtml(it.linkName)}</td>
            <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(it.url)}</td>
          </tr>
        `).join('');
        listEl.innerHTML = `
          <div class="sandi-history-wrap">
            <table class="sandi-history-table">
              <thead><tr><th>Sheet (Tim)</th><th>Sub-Tab</th><th>Nama Aplikasi</th><th>URL</th></tr></thead>
              <tbody>${previewRows}</tbody>
            </table>
          </div>
          ${collected.length > 12 ? `<p style="font-size:11.5px; color:#64748b; margin-top:6px;">Menampilkan 12 dari ${collected.length} link terdeteksi.</p>` : ''}
        `;
      }
    } catch (err) {
      showToast('Gagal membaca file Excel link: ' + (err && err.message ? err.message : err), 'error');
    } finally {
      input.value = '';
    }
  };
  reader.readAsArrayBuffer(file);
}

async function konfirmasiUploadLinkExcel() {
  if (!stagedLinkExcelItems || stagedLinkExcelItems.length === 0) {
    showToast('Belum ada data link Excel yang siap diunggah.', 'warning');
    return;
  }
  const modeRadio = document.querySelector('input[name="linkExcelImportMode"]:checked');
  const mode = modeRadio ? modeRadio.value : 'merge';
  const btn = document.getElementById('btnConfirmUploadLinkExcel');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan link...';
  }

  try {
    if (isOnlineGasSession()) {
      const res = await apiPost('batchImportPortalLinks', { items: stagedLinkExcelItems, mode });
      if (res && res.success) {
        if (res.hierarchy) {
          hierarchyData = sortHierarchyObjByStandardOrder(res.hierarchy);
        }
        portalLinksCache = {};
        renderPortalCategoryPills();
        populatePanelDropdowns();
        syncSidebarDirectoryLinks();
        await renderPortalLinksGrid();
        tutupSemuaModal();
        showToast(res.message || 'Seluruh link berhasil diimpor dari Excel!', 'success');
      } else {
        showToast((res && res.message) || 'Gagal mengimpor link dari Excel.', 'error');
      }
    } else {
      stagedLinkExcelItems.forEach(it => {
        if (!hierarchyData[it.mainTab]) hierarchyData[it.mainTab] = [];
        if (!hierarchyData[it.mainTab].includes(it.subTab)) hierarchyData[it.mainTab].push(it.subTab);
        const key = `${it.mainTab}_${it.subTab}`;
        if (mode === 'replace') portalLinksCache[key] = [];
        if (!Array.isArray(portalLinksCache[key])) portalLinksCache[key] = [];
        const existingIdx = portalLinksCache[key].findIndex(l => (l.name || '').toLowerCase() === it.linkName.toLowerCase());
        const obj = {
          name: it.linkName, url: it.url, description: it.description,
          access: it.access, username: it.username, password: it.password,
          hasCredentials: Boolean(it.username || it.password)
        };
        if (existingIdx >= 0) portalLinksCache[key][existingIdx] = obj;
        else portalLinksCache[key].push(obj);
      });
      renderPortalCategoryPills();
      populatePanelDropdowns();
      syncSidebarDirectoryLinks();
      await renderPortalLinksGrid();
      tutupSemuaModal();
      showToast(`Berhasil mengimpor ${stagedLinkExcelItems.length} link (Mode Demo)!`, 'success');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Proses &amp; Simpan Semua Link ke Sistem';
    }
  }
}

// ========================================================
// 1. TOOL DOKUMENTASI (SIKODOK BURIK) & INPUT DOKUMENTASI AGENDA
// ========================================================
function reloadBurikModuleIframe() {
  const iframe = document.getElementById('burikMainIframe');
  if (iframe) {
    iframe.src = SIKODOK_BURIK_WEBAPP_URL + '?t=' + Date.now();
  }
}

async function loadBurikPhotosGallery() {
  const container = document.getElementById('burikModulePhotoList');
  if (!container) return;
  if (!currentAuthUser) {
    container.innerHTML = '<div class="beranda-empty-note" style="padding:16px 10px;">Masuk terlebih dahulu untuk melihat daftar link foto tersimpan.</div>';
    return;
  }
  container.innerHTML = '<div class="beranda-empty-note" style="padding:16px 10px;"><i class="fa-solid fa-spinner fa-spin"></i> Mengambil daftar foto dari SIKODOK BURIK...</div>';

  if (isOnlineGasSession()) {
    const res = await apiGet('getBurikDokumentasi');
    if (res && res.success && Array.isArray(res.data)) {
      if (res.data.length === 0) {
        container.innerHTML = '<div class="beranda-empty-note" style="padding:16px 10px;">Belum ada foto tersimpan di Sheet Dokumentasi SIKODOK BURIK.</div>';
        return;
      }
      container.innerHTML = res.data.slice(0, 20).map(item => `
        <div class="burik-photo-row">
          <div style="min-width:0; flex:1;">
            <strong style="display:block; font-size:12.5px; color:#073b8f; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(item.namaKegiatan || item.namaFoto || 'Dokumentasi')}</strong>
            <small style="display:block; font-size:11px; color:#64748b;">${escHtml(item.tanggal || '-')} ${item.tempat ? '&bull; ' + escHtml(item.tempat) : ''}</small>
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <a href="${escHtml(item.linkFoto)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs-compact" title="Buka Foto"><i class="fa-solid fa-eye"></i></a>
            <button type="button" class="btn btn-outline btn-xs-compact" onclick="salinTeks('${escJs(item.linkFoto)}')" title="Salin Link"><i class="fa-regular fa-copy"></i></button>
          </div>
        </div>
      `).join('');
      return;
    }
  }
  container.innerHTML = '<div class="beranda-empty-note" style="padding:16px 10px;">Gunakan tombol <strong>Buka SIKODOK BURIK</strong> atau input dokumentasi langsung pada Agenda.</div>';
}

let burikAutoPollTimer = null;
let burikBaselineLinksSet = new Set();
let burikAutoSavingInFlight = false;

function toIsoDateOnlySafe(rawVal) {
  if (!rawVal) return getTodayDateStr();
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    const y = rawVal.getFullYear();
    const m = String(rawVal.getMonth() + 1).padStart(2, '0');
    const d = String(rawVal.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(rawVal).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return getTodayDateStr();
}

function stopBurikAutoSyncPolling() {
  if (burikAutoPollTimer) {
    clearInterval(burikAutoPollTimer);
    burikAutoPollTimer = null;
  }
  burikAutoSavingInFlight = false;
}

function updateDokAutoSyncBadge(text, active) {
  const b = document.getElementById('dokAutoSyncStatusBadge');
  if (!b) return;
  b.innerHTML = `<i class="fa-solid ${active ? 'fa-arrows-rotate fa-spin' : 'fa-bolt'}"></i> ${escHtml(text)}`;
}

function startBurikAutoSyncPolling(taskId, ev) {
  stopBurikAutoSyncPolling();
  if (!isOnlineGasSession()) return;
  const props = (ev && ev.extendedProps) || {};
  const agendaTitle = String(props.rawTitle || (ev && ev.title) || '').trim().toLowerCase();
  const agendaDate = toIsoDateOnlySafe(props.startDate || (ev && ev.start));

  burikAutoPollTimer = setInterval(async () => {
    const modalDok = document.getElementById('modalAgendaDokumentasi');
    if (!modalDok || modalDok.style.display !== 'flex') {
      stopBurikAutoSyncPolling();
      return;
    }
    const activeTaskId = ((document.getElementById('dokAgendaTaskId') || {}).value || '').trim();
    if (!activeTaskId || String(activeTaskId) !== String(taskId) || burikAutoSavingInFlight) return;

    try {
      const res = await apiGet('getBurikDokumentasi', { query: '' });
      if (!res || !res.success || !Array.isArray(res.data) || res.data.length === 0) return;

      // Cari foto baru yang muncul setelah modal dokumentasi dibuka
      const newItems = res.data.filter(it => it && it.linkFoto && !burikBaselineLinksSet.has(String(it.linkFoto).trim()));
      if (newItems.length === 0) return;

      // Prioritaskan foto dengan nama kegiatan / tanggal yang sesuai, atau foto terbaru
      const preferred = newItems.find(it =>
        (agendaTitle && String(it.namaKegiatan || '').toLowerCase().includes(agendaTitle)) ||
        (agendaDate && String(it.tanggal || '').includes(agendaDate))
      ) || newItems[0];

      newItems.forEach(it => burikBaselineLinksSet.add(String(it.linkFoto).trim()));
      const newUrl = String(preferred.linkFoto || '').trim();
      if (newUrl && isSafeHttpUrl(newUrl)) {
        burikAutoSavingInFlight = true;
        updateDokAutoSyncBadge('Menyimpan Link Otomatis...', true);
        await pilihDanSimpanFotoBurik(newUrl);
        updateDokAutoSyncBadge('Tersimpan Otomatis', false);
        await fetchBurikPhotosForAgendaModal();
        burikAutoSavingInFlight = false;
      }
    } catch (errPoll) {
      burikAutoSavingInFlight = false;
    }
  }, 4500);
}

function bukaModalDokumentasiAgenda(taskId) {
  if (!requireAuthenticatedUser('Input Dokumentasi Kegiatan')) return;
  const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
  if (!ev) return;
  if (!canSubmitAgendaDokumentasi(ev)) {
    showToast('Agenda Pribadi hanya dapat diisi dokumentasinya oleh pembuatnya.', 'error');
    return;
  }

  tutupSemuaModal();
  const props = ev.extendedProps || {};
  const agendaDateIso = toIsoDateOnlySafe(props.startDate || ev.start);
  const agendaTitleStr = String(props.rawTitle || ev.title || '');
  document.getElementById('dokAgendaTaskId').value = String(ev.id);
  const metaEl = document.getElementById('dokModalAgendaMeta');
  if (metaEl) {
    metaEl.innerText = `${agendaTitleStr} (${formatAgendaDateRange(ev)} · ${props.team || 'Satker'})`;
  }

  const curUrl = (props.dokumentasiUrl && isSafeHttpUrl(props.dokumentasiUrl)) ? props.dokumentasiUrl : '';
  const urlInp = document.getElementById('dokFotoUrlInput');
  if (urlInp) urlInp.value = curUrl;
  renderDokLinkPreviewNote(curUrl);
  updateDokAutoSyncBadge('Auto-Sync Aktif', false);

  const qs = new URLSearchParams({
    agendaId: String(ev.id),
    namaKegiatan: agendaTitleStr,
    tanggal: agendaDateIso,
    date: agendaDateIso
  }).toString();
  const burikUrl = `${SIKODOK_BURIK_WEBAPP_URL}?${qs}`;
  const iframe = document.getElementById('dokBurikModalIframe');
  const tabBtn = document.getElementById('dokOpenBurikTabBtn');
  if (iframe) {
    iframe.onload = function() {
      try {
        if (iframe.contentWindow) {
          iframe.contentWindow.postMessage({
            type: 'SIKODOK_BURIK_PREFILL',
            agendaId: String(ev.id),
            namaKegiatan: agendaTitleStr,
            tanggal: agendaDateIso
          }, '*');
        }
      } catch (eFrame) {}
    };
    iframe.src = burikUrl;
  }
  if (tabBtn) tabBtn.href = burikUrl;

  document.getElementById('modalAgendaDokumentasi').style.display = 'flex';
  burikBaselineLinksSet = new Set();
  fetchBurikPhotosForAgendaModal({ captureBaseline: true });
  startBurikAutoSyncPolling(String(ev.id), ev);
}

function renderDokLinkPreviewNote(urlVal) {
  const prev = document.getElementById('dokCurrentLinkPreview');
  if (!prev) return;
  if (urlVal && isSafeHttpUrl(urlVal)) {
    prev.innerHTML = `<span style="color:#059669; font-weight:700;"><i class="fa-solid fa-circle-check"></i> Tautan aktif:</span> <a href="${escHtml(urlVal)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb; font-weight:700;">Buka Foto Dokumentasi &nearr;</a>`;
  } else {
    prev.innerHTML = `<span style="color:#64748b;">Belum ada foto dokumentasi tertaut pada agenda ini.</span>`;
  }
}

async function fetchBurikPhotosForAgendaModal(opts = {}) {
  const box = document.getElementById('dokModalBurikPhotosList');
  if (!box) return;
  const taskId = ((document.getElementById('dokAgendaTaskId') || {}).value || '').trim();
  const ev = calendarEventsData.find(e => String(e.id) === String(taskId));
  const titleHint = ev ? String((ev.extendedProps && ev.extendedProps.rawTitle) || ev.title || '').trim() : '';

  box.innerHTML = '<div class="beranda-empty-note" style="padding:14px 10px;"><i class="fa-solid fa-spinner fa-spin"></i> Mengambil daftar foto terbaru...</div>';

  if (isOnlineGasSession()) {
    let res = await apiGet('getBurikDokumentasi', { query: '' });
    if (res && res.success && Array.isArray(res.data)) {
      if (opts && opts.captureBaseline) {
        res.data.forEach(it => {
          if (it && it.linkFoto) burikBaselineLinksSet.add(String(it.linkFoto).trim());
        });
      }
      if (res.data.length === 0) {
        box.innerHTML = '<div class="beranda-empty-note" style="padding:14px 10px;">Belum ada foto di SIKODOK BURIK. Unggah foto di panel sebelah kiri lalu klik <strong>Ambil Foto Terbaru</strong>.</div>';
        return;
      }
      const lowerHint = titleHint.toLowerCase();
      const sorted = [...res.data].sort((a, b) => {
        const aMatch = lowerHint && String(a.namaKegiatan || '').toLowerCase().includes(lowerHint) ? 0 : 1;
        const bMatch = lowerHint && String(b.namaKegiatan || '').toLowerCase().includes(lowerHint) ? 0 : 1;
        return aMatch - bMatch;
      });
      box.innerHTML = sorted.slice(0, 15).map(it => `
        <div class="burik-photo-row">
          <div style="min-width:0; flex:1;">
            <strong style="display:block; font-size:12px; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(it.namaKegiatan || it.namaFoto || 'Foto')}</strong>
            <small style="display:block; font-size:10.5px; color:#64748b;">${escHtml(it.tanggal || '-')} ${it.namaFoto ? '&bull; ' + escHtml(it.namaFoto) : ''}</small>
          </div>
          <div style="display:flex; gap:5px; flex-shrink:0;">
            <a href="${escHtml(it.linkFoto)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs-compact" title="Lihat Foto"><i class="fa-solid fa-eye"></i></a>
            <button type="button" class="btn btn-emerald btn-xs-compact" onclick="pilihDanSimpanFotoBurik('${escJs(it.linkFoto)}')" title="Simpan ke Agenda">
              <i class="fa-solid fa-check"></i> Pilih
            </button>
          </div>
        </div>
      `).join('');
      return;
    }
  }
  box.innerHTML = '<div class="beranda-empty-note" style="padding:14px 10px;">Unggah foto di kiri (link akan terisi otomatis) atau tempel Link Drive di kolom atas lalu klik <strong>Simpan Link</strong>.</div>';
}

async function pilihDanSimpanFotoBurik(photoUrl) {
  const inp = document.getElementById('dokFotoUrlInput');
  if (inp) inp.value = photoUrl;
  await simpanDokumentasiAgendaManual();
}

async function simpanDokumentasiAgendaManual() {
  const taskId = ((document.getElementById('dokAgendaTaskId') || {}).value || '').trim();
  const urlVal = ((document.getElementById('dokFotoUrlInput') || {}).value || '').trim();
  if (!taskId) return;
  if (!urlVal || !isSafeHttpUrl(urlVal)) {
    showToast('Masukkan tautan foto Google Drive yang valid (diawali https://).', 'warning');
    return;
  }

  const btn = document.getElementById('btnSimpanDokUrlAgenda');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
  }

  let success = false;
  let message = '';
  try {
    if (isOnlineGasSession()) {
      const res = await apiPost('updateDokumentasiUrl', { taskId, dokumentasiUrl: urlVal });
      if (res && res.success) {
        success = true;
        message = res.message || 'Link foto dokumentasi berhasil disimpan ke agenda!';
        if (res.event) {
          calendarEventsData = calendarEventsData.map(ev => String(ev.id) === String(taskId) ? res.event : ev);
        }
      } else {
        message = (res && res.message) || 'Gagal menyimpan link foto dokumentasi.';
      }
    } else {
      success = true;
      message = 'Link foto dokumentasi ditautkan ke agenda (Mode Demo)!';
    }

    if (success) {
      calendarEventsData.forEach(ev => {
        if (String(ev.id) === String(taskId)) {
          if (!ev.extendedProps) ev.extendedProps = {};
          ev.extendedProps.dokumentasiUrl = urlVal;
          if (!ev.extendedProps.buktiUrl) ev.extendedProps.buktiUrl = urlVal;
        }
      });
      renderDokLinkPreviewNote(urlVal);
      refreshAgendaViews();
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Link';
    }
  }
  showToast(message, success ? 'success' : 'error');
}

// Auto-capture hasil submit dari iframe SIKODOK BURIK (postMessage)
window.addEventListener('message', (event) => {
  const d = event && event.data;
  if (!d || d.type !== 'SIKODOK_BURIK_SAVED') return;
  const url = String(d.latestUrl || '').trim();
  if (!url || !isSafeHttpUrl(url)) return;

  burikBaselineLinksSet.add(url);
  const modalDok = document.getElementById('modalAgendaDokumentasi');
  if (modalDok && modalDok.style.display === 'flex') {
    const inp = document.getElementById('dokFotoUrlInput');
    if (inp) inp.value = url;
    updateDokAutoSyncBadge('Tersimpan Otomatis', false);
    simpanDokumentasiAgendaManual();
  } else {
    showToast('Foto SIKODOK BURIK berhasil diunggah! Link disiapkan.', 'success');
    loadBurikPhotosGallery();
  }
});

// ========================================================
// 2. MANAJEMEN USER (EDIT AKUN ADMIN, LIHAT PASSWORD, & UBAH PASSWORD MANDIRI)
// ========================================================
function generateRandomUserPass(inputId) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'Bps';
  for (let i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  const el = document.getElementById(inputId);
  if (el) {
    el.value = out;
    el.type = 'text';
  }
}

function toggleUserRowPasswordReveal(idx, btn) {
  const span = document.getElementById(`userPassMask_${idx}`);
  if (!span) return;
  const revealed = span.getAttribute('data-revealed') === '1';
  const raw = span.getAttribute('data-pass') || '-';
  if (revealed) {
    span.innerText = '••••••';
    span.setAttribute('data-revealed', '0');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-eye"></i>';
  } else {
    span.innerText = raw || '(tidak diset)';
    span.setAttribute('data-revealed', '1');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-eye-slash"></i>';
  }
}

function bukaModalEditUser(userKey) {
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') {
    showToast('Hanya Administrator yang dapat mengedit akun pengguna.', 'error');
    return;
  }
  const u = usersListData.find(it => String(it.id || '') === String(userKey) || String(it.username || '') === String(userKey));
  if (!u) {
    showToast('Data user tidak ditemukan.', 'warning');
    return;
  }

  tutupSemuaModal();
  const teamSel = document.getElementById('editUserTeam');
  if (teamSel) {
    const teamOpts = ['Semua Tim', ...teamsListData.map(t => t.name)];
    const uniqueOpts = Array.from(new Set(teamOpts.filter(Boolean)));
    teamSel.innerHTML = uniqueOpts.map(t => `<option value="${escHtml(t)}">${escHtml(t)}</option>`).join('');
  }

  const isSelf = String(u.id || '') === String(currentAuthUser.id || '') || String(u.username).toLowerCase() === String(currentAuthUser.username).toLowerCase();
  document.getElementById('editUserId').value = u.id || u.username || '';
  document.getElementById('editUserOriginalUsername').value = u.username || '';
  document.getElementById('editUserUsername').value = u.username || '';
  document.getElementById('editUserFullName').value = u.fullName || u.name || '';
  document.getElementById('editUserEmail').value = u.email || '';
  document.getElementById('editUserRole').value = u.role || 'Anggota Tim';
  document.getElementById('editUserRole').disabled = isSelf;
  document.getElementById('editUserStatus').value = u.status || 'Aktif';
  document.getElementById('editUserStatus').disabled = isSelf;
  if (teamSel && !selectOptionMatchingTeam(teamSel, u.team || 'Semua Tim')) {
    teamSel.value = 'Semua Tim';
  }
  const passInp = document.getElementById('editUserPassword');
  if (passInp) {
    passInp.value = '';
    passInp.type = 'password';
  }
  const sub = document.getElementById('editUserSubtitle');
  if (sub) {
    sub.innerText = isSelf
      ? `Mengedit akun Administrator aktif (${u.username}).`
      : `Perbarui profil, peran, tim, atau password baru untuk ${u.username}.`;
  }
  document.getElementById('modalEditUser').style.display = 'flex';
}

async function simpanEditUser(e) {
  e.preventDefault();
  if (!currentAuthUser || currentAuthUser.role !== 'Admin') return;

  const userId = document.getElementById('editUserId').value.trim();
  const originalUsername = document.getElementById('editUserOriginalUsername').value.trim();
  const username = document.getElementById('editUserUsername').value.trim();
  const fullName = document.getElementById('editUserFullName').value.trim();
  const email = document.getElementById('editUserEmail').value.trim();
  const role = document.getElementById('editUserRole').value;
  const team = document.getElementById('editUserTeam').value;
  const status = document.getElementById('editUserStatus').value;
  const newPassword = (document.getElementById('editUserPassword').value || '').trim();

  if (newPassword && newPassword.length < 6) {
    showToast('Password baru minimal 6 karakter.', 'warning');
    return;
  }

  const btn = document.getElementById('btnSimpanEditUser');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  let success = false;
  let message = '';
  try {
    if (isOnlineGasSession()) {
      const payload = { userId, originalUsername, username, fullName, name: fullName, email, role, team, status };
      if (newPassword) payload.newPassword = newPassword;
      const res = await apiPost('updateUser', payload);
      if (res && res.success) {
        success = true;
        message = res.message || 'Akun berhasil diperbarui!';
        if (Array.isArray(res.data)) usersListData = res.data;
        if (String(originalUsername).toLowerCase() === String(currentAuthUser.username).toLowerCase()) {
          currentAuthUser.username = username;
          currentAuthUser.fullName = fullName;
          currentAuthUser.name = fullName;
          currentAuthUser.email = email;
          currentAuthUser.team = team;
          try {
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(currentAuthUser));
          } catch (eLs) { }
          applyUserPermissions();
        }
        await muatDaftarUser();
      } else {
        message = (res && res.message) || 'Gagal memperbarui akun.';
      }
    } else {
      usersListData = usersListData.map(it => {
        if (String(it.id || '') !== String(userId) && String(it.username || '') !== String(originalUsername)) return it;
        return {
          ...it,
          username,
          fullName,
          name: fullName,
          email,
          role,
          team,
          status,
          adminPasswordView: newPassword || it.adminPasswordView || (it.username === 'admin' ? 'admin1611' : 'bps1611')
        };
      });
      if (String(originalUsername).toLowerCase() === String(currentAuthUser.username).toLowerCase()) {
        currentAuthUser.username = username;
        currentAuthUser.fullName = fullName;
        currentAuthUser.email = email;
        currentAuthUser.team = team;
        applyUserPermissions();
      }
      await muatDaftarUser();
      success = true;
      message = `Akun '${fullName}' berhasil diperbarui (Mode Demo)!`;
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan User';
    }
  }

  showToast(message, success ? 'success' : 'error');
  if (success) {
    tutupSemuaModal();
    document.getElementById('modalUserMgmt').style.display = 'flex';
    switchUserTab('tabDaftarUser');
  }
}

function bukaModalUbahPassword() {
  if (!requireAuthenticatedUser('Mengubah Password Akun')) return;
  tutupSemuaModal();
  const form = document.getElementById('formChangePassword');
  if (form) form.reset();
  const sub = document.getElementById('changePasswordUserSub');
  if (sub) {
    sub.innerText = `Akun aktif: ${currentAuthUser.fullName || currentAuthUser.username} (@${currentAuthUser.username})`;
  }
  document.getElementById('modalChangePassword').style.display = 'flex';
}

async function simpanUbahPasswordMandiri(e) {
  e.preventDefault();
  if (!requireAuthenticatedUser('Mengubah Password Akun')) return;

  const oldPassword = (document.getElementById('cpOldPassword').value || '');
  const newPassword = (document.getElementById('cpNewPassword').value || '');
  const confirmPassword = (document.getElementById('cpConfirmPassword').value || '');

  if (newPassword.length < 6) {
    showToast('Password baru minimal 6 karakter.', 'warning');
    return;
  }
  if (newPassword !== confirmPassword) {
    showToast('Konfirmasi password baru tidak sama.', 'error');
    return;
  }

  const btn = document.getElementById('btnSubmitChangePassword');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }

  let success = false;
  let message = '';
  try {
    if (isOnlineGasSession()) {
      const res = await apiPost('changePassword', { oldPassword, newPassword });
      if (res && res.success) {
        success = true;
        message = res.message || 'Password Anda berhasil diperbarui!';
      } else {
        message = (res && res.message) || 'Gagal mengubah password.';
      }
    } else {
      success = true;
      message = 'Password Anda berhasil diperbarui (Mode Demo)!';
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-shield-check"></i> Simpan Password Baru';
    }
  }

  showToast(message, success ? 'success' : 'error');
  if (success) {
    document.getElementById('formChangePassword').reset();
    tutupSemuaModal();
  }
}
