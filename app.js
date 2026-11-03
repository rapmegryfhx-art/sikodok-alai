/**
 * SIKODOK ALAI - Frontend Web Application Logic (Luxury Emerald Edition)
 * BPS Kabupaten Empat Lawang
 */

// ========================================================
// STATE & CONFIGURATION
// ========================================================
const CONFIG_KEY = 'SIKODOK_GAS_API_URL';
const USER_KEY = 'SIKODOK_USER_PROFILE';

// Default API URL (bisa diubah langsung dari UI)
let gasApiUrl = localStorage.getItem(CONFIG_KEY) || "";
let currentUserProfile = localStorage.getItem(USER_KEY) || "Petugas BPS Empat Lawang";

let hierarchyData = {};
let calendarEventsData = [];
let portalLinksCache = {};

// Default ke November 2026 persis seperti di desain mockup referensi
let currentDateState = new Date(2026, 10, 1);

let currentActiveMainTab = "";
let currentActiveSubTab = "";

let selectedAgendaIdForDelete = null;
let selectedLinkForDeleteObj = null;

// Mock / Sample Data (persis seperti di desain mockup referensi)
const SAMPLE_HIERARCHY = {
  "Subbag Umum": ["Keuangan", "Kepegawaian", "Rumah Tangga"],
  "Tim Distribusi": ["Survei Harga", "Pariwisata"],
  "Tim Produksi": ["Pertanian", "Industri"],
  "Tim Sosial": ["Susenas", "Sakernas"]
};

const SAMPLE_EVENTS = [
  {
    id: "TASK-1003",
    title: "Pemeriksaan Dokumen Survei Harga Pasar",
    start: "2026-11-02",
    backgroundColor: "#059669",
    extendedProps: {
      rawTitle: "Pemeriksaan Dokumen Survei Harga Pasar",
      pic: "distribusi.1611@bps.go.id",
      category: "Statistik",
      status: "Completed",
      repeatLabel: "Rutin Mingguan"
    }
  },
  {
    id: "TASK-1001",
    title: "Rekonsiliasi Laporan Keuangan TW III",
    start: "2026-11-03",
    backgroundColor: "#DC2626",
    extendedProps: {
      rawTitle: "Rekonsiliasi Laporan Keuangan TW III",
      pic: "keuangan.1611@bps.go.id",
      category: "Keuangan",
      status: "Pending",
      repeatLabel: "Sekali saja"
    }
  },
  {
    id: "TASK-1002",
    title: "Input Data Absensi & Kinerja Pegawai",
    start: "2026-11-05",
    backgroundColor: "#D97706",
    extendedProps: {
      rawTitle: "Input Data Absensi & Kinerja Pegawai",
      pic: "kepegawaian.1611@bps.go.id",
      category: "Kepegawaian",
      status: "In Progress",
      repeatLabel: "Rutin Bulanan"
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
      username: "bps1611",
      password: "••• (Tersimpan)"
    },
    {
      name: "SIMASSET BPS",
      url: "https://simasset.bps.go.id",
      description: "Pengelolaan Barang Milik Negara dan Aset BPS Kabupaten Empat Lawang.",
      access: "Umum Pegawai",
      username: "user_1611",
      password: ""
    }
  ],
  "Subbag Umum_Kepegawaian": [
    {
      name: "Simpeg BPS",
      url: "https://simpeg.bps.go.id",
      description: "Sistem Informasi Manajemen Kepegawaian Badan Pusat Statistik.",
      access: "Semua Pegawai",
      username: "nip_pegawai",
      password: ""
    }
  ]
};

// ========================================================
// INITIALIZATION
// ========================================================
window.addEventListener('DOMContentLoaded', () => {
  initUserBadge();
  loadAllData();

  // Setup Keyboard Shortcut ESC untuk tutup modal
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') tutupSemuaModal();
  });
});

function initUserBadge() {
  const badge = document.getElementById('userEmailText');
  const agendaEmail = document.getElementById('agendaEmail');
  if (badge) badge.innerText = currentUserProfile;
  if (agendaEmail) agendaEmail.value = currentUserProfile;
}

// ========================================================
// NAVIGATION: SIDEBAR & HERO ROUTING
// ========================================================
function navTo(target) {
  // Update sidebar button states
  document.querySelectorAll('.sidebar-menu .nav-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));

  if (target === 'beranda') {
    const btn = document.getElementById('sidebarBtnBeranda');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewBeranda');
    if (view) view.classList.add('active');
    renderCalendarGrid();
  } else if (target === 'agenda') {
    const btn = document.getElementById('sidebarBtnAgenda');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewAgenda');
    if (view) view.classList.add('active');
    renderDaftarAgenda();
  } else if (target === 'direktori') {
    const btn = document.getElementById('sidebarBtnDirektori');
    if (btn) btn.classList.add('active');
    const view = document.getElementById('viewDirektori');
    if (view) view.classList.add('active');
  }
}

function gantiTabUtama(tabName) {
  navTo(tabName === 'kalender' ? 'beranda' : tabName);
}

// Notification Popover Toggle
function toggleNotifDropdown(event) {
  if (event) event.stopPropagation();
  const pop = document.getElementById('notifDropdownPopover');
  if (pop) pop.classList.toggle('show');
}

function bukaModalBantuan() {
  tutupSemuaModal();
  document.getElementById('modalBantuan').style.display = 'flex';
}

function konfirmasiKeluar() {
  if (confirm('Apakah Anda ingin keluar dari sesi kerja SIKODOK ALAI?')) {
    showToast('Berhasil keluar. Sesi kerja diatur ulang.', 'info');
  }
}

// ========================================================
// API ENGINE & DATA SYNC
// ========================================================
async function apiGet(action, params = {}) {
  if (!gasApiUrl) return null;

  try {
    const urlObj = new URL(gasApiUrl);
    urlObj.searchParams.set('action', action);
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
    return data;
  } catch (err) {
    console.warn(`[SIKODOK API GET ${action} Failed]`, err);
    return null;
  }
}

async function apiPost(action, payload = {}) {
  if (!gasApiUrl) {
    return { success: false, message: "URL Google Apps Script belum diatur di Pengaturan." };
  }

  try {
    const bodyData = { action, ...payload };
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
    return data;
  } catch (err) {
    console.warn(`[SIKODOK API POST ${action} Failed]`, err);
    return { success: false, message: "Gagal terhubung ke Google Apps Script: " + err.toString() };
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
    const res = await apiGet('getCalendarEvents');
    if (res && res.success && Array.isArray(res.data)) {
      calendarEventsData = res.data;
      loaded = true;
    }
  }

  if (!loaded) {
    calendarEventsData = calendarEventsData.length > 0 ? calendarEventsData : SAMPLE_EVENTS;
  }

  renderCalendarGrid();
  renderDaftarAgenda();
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

  const bAgenda = document.getElementById('sidebarBadgeAgenda');
  const bLink = document.getElementById('sidebarBadgeLink');
  const notifB = document.getElementById('notifBadge');

  if (bAgenda) bAgenda.innerText = total;
  if (bLink) bLink.innerText = totalLink;
  if (notifB) notifB.innerText = pending + inProgress || total;
}

function filterAgendaByStatus(status) {
  navTo('agenda');
  const sel = document.getElementById('filterDaftarStatus');
  if (sel) {
    sel.value = status;
    renderDaftarAgenda();
  }
}

// ========================================================
// CALENDAR ENGINE (EXACT MATCH MOCKUP)
// ========================================================
function renderCalendarGrid() {
  const year = currentDateState.getFullYear();
  const month = currentDateState.getMonth();

  const monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni", 
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  
  const titleDisplay = document.getElementById('monthTitleDisplay');
  if (titleDisplay) {
    titleDisplay.innerText = `${monthNames[month]} ${year}`;
  }

  const grid = document.getElementById('gridKalender');
  if (!grid) return;
  grid.innerHTML = '';

  const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Minggu
  const lastDay = new Date(year, month + 1, 0).getDate();
  const prevLastDay = new Date(year, month, 0).getDate();

  const today = new Date();
  const filterCatEl = document.getElementById('filterKalenderKategori');
  const filterCat = filterCatEl ? filterCatEl.value : 'ALL';

  // Hari di bulan sebelumnya
  for (let x = firstDayIndex; x > 0; x--) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `
      <div class="day-num">${prevLastDay - x + 1}</div>
    `;
    grid.appendChild(cell);
  }

  // Hari di bulan aktif
  for (let i = 1; i <= lastDay; i++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell';

    const isToday = (i === today.getDate() && month === today.getMonth() && year === today.getFullYear());
    if (isToday) cell.classList.add('is-today');

    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

    let dayEvents = calendarEventsData.filter(e => e.start === dateStr);
    if (filterCat !== 'ALL') {
      dayEvents = dayEvents.filter(e => e.extendedProps && e.extendedProps.category === filterCat);
    }

    let eventsHtml = '';
    dayEvents.forEach(ev => {
      const st = (ev.extendedProps && ev.extendedProps.status) || 'Pending';
      let badgeClass = 'red';
      let icon = '<i class="fa-solid fa-clock-rotate-left"></i>';

      if (st === 'In Progress') {
        badgeClass = 'yellow';
        icon = '<i class="fa-solid fa-users-gear"></i>';
      } else if (st === 'Completed') {
        badgeClass = 'green';
        icon = '<i class="fa-regular fa-file-lines"></i>';
      }

      eventsHtml += `
        <div class="event-badge-pill ${badgeClass}" onclick="bukaDetailAgenda('${ev.id}')" title="${ev.title} (${st})">
          ${icon} <span>${ev.title}</span>
        </div>
      `;
    });

    cell.innerHTML = `
      <div class="day-num">${i}</div>
      ${eventsHtml}
    `;

    grid.appendChild(cell);
  }

  // Hari di bulan berikutnya agar grid rata 7 kolom
  const totalCells = firstDayIndex + lastDay;
  const nextDays = (7 - (totalCells % 7)) % 7;
  for (let j = 1; j <= nextDays; j++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `
      <div class="day-num">${j}</div>
    `;
    grid.appendChild(cell);
  }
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
// DAFTAR AGENDA (TABLE VIEW)
// ========================================================
function renderDaftarAgenda() {
  const tbody = document.getElementById('tbodyAgenda');
  const emptyState = document.getElementById('emptyStateAgenda');
  const searchInput = document.getElementById('inputSearchAgenda');
  const search = (searchInput ? searchInput.value : '').toLowerCase().trim();
  const filterStatus = document.getElementById('filterDaftarStatus') ? document.getElementById('filterDaftarStatus').value : 'ALL';
  const filterCat = document.getElementById('filterDaftarKategori') ? document.getElementById('filterDaftarKategori').value : 'ALL';

  if (!tbody) return;

  let filtered = calendarEventsData.filter(e => {
    const title = (e.title || '').toLowerCase();
    const pic = (e.extendedProps && e.extendedProps.pic ? e.extendedProps.pic : '').toLowerCase();
    const cat = (e.extendedProps && e.extendedProps.category ? e.extendedProps.category : '').toLowerCase();
    const status = (e.extendedProps && e.extendedProps.status ? e.extendedProps.status : 'Pending');

    const matchesSearch = !search || title.includes(search) || pic.includes(search) || cat.includes(search);
    const matchesStatus = (filterStatus === 'ALL') || (status === filterStatus);
    const matchesCat = (filterCat === 'ALL') || (e.extendedProps && e.extendedProps.category === filterCat);

    return matchesSearch && matchesStatus && matchesCat;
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
    let chipClass = 'pending';
    let icon = '🔴';
    if (st === 'In Progress') { chipClass = 'progress'; icon = '🟡'; }
    else if (st === 'Completed') { chipClass = 'completed'; icon = '🟢'; }

    html += `
      <tr>
        <td style="font-weight: 700; color: var(--text-secondary); text-align: center;">${idx + 1}</td>
        <td>
          <strong style="color: var(--text-primary); cursor: pointer;" onclick="bukaDetailAgenda('${ev.id}')">${ev.title}</strong>
        </td>
        <td><span class="meta-tag" style="background:#f1f5f9; border: 1px solid #e2e8f0; color:#334155; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">${props.category || 'Umum'}</span></td>
        <td style="font-weight: 600;"><i class="fa-regular fa-clock" style="color: var(--text-muted); margin-right: 4px;"></i> ${ev.start}</td>
        <td>${props.pic || '-'}</td>
        <td style="font-size: 12px; color: var(--text-secondary);">${props.repeatLabel || 'Sekali saja'}</td>
        <td>
          <span class="status-chip ${chipClass}">
            ${icon} ${st}
          </span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 6px; justify-content: center;">
            <button class="btn btn-outline" style="padding: 6px 10px; font-size: 12px;" onclick="bukaDetailAgenda('${ev.id}')" title="Detail & Ubah Status">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button class="btn btn-rose" style="padding: 6px 10px; font-size: 12px;" onclick="bukaModalKonfirmasiHapusAgenda('${ev.id}', '${ev.title.replace(/'/g, "\\'")}')" title="Hapus Agenda">
              <i class="fa-solid fa-trash-can"></i>
            </button>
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

  // Tombol Tambah Sub-Tab Cepat
  const addSubBtn = document.createElement('button');
  addSubBtn.className = 'sub-pill-btn sub-pill-add';
  addSubBtn.innerHTML = '<i class="fa-solid fa-plus"></i> <span>Sub-Tab</span>';
  addSubBtn.title = `Tambah Sub-Tab baru ke ${currentActiveMainTab}`;
  addSubBtn.onclick = () => bukaModalTambahSubTabCepat();
  subContainer.appendChild(addSubBtn);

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

  if (!filtered || filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-regular fa-folder-open"></i>
        <h4>Belum ada link di ${currentActiveSubTab || 'kategori ini'}</h4>
        <p>Klik tombol di bawah untuk mendaftarkan tautan atau aplikasi kerja baru.</p>
        <button class="btn btn-emerald" onclick="bukaModalTambahLinkCepat()">+ Tambah Link Sekarang</button>
      </div>
    `;
    return;
  }

  let html = '';
  filtered.forEach(link => {
    const hasCreds = Boolean(link.username || link.password);
    const validUrl = formatUrl(link.url);
    const escapedName = (link.name || '').replace(/'/g, "\\'");

    html += `
      <div class="link-card">
        <div>
          <div class="card-top">
            <div class="app-icon-circle">
              <i class="fa-solid fa-globe"></i>
            </div>
            <span class="access-tag"><i class="fa-solid fa-shield-halved"></i> ${link.access || 'Umum'}</span>
          </div>

          <h3 class="link-card-title">${link.name}</h3>
          <p class="link-card-desc">${link.description || 'Tidak ada deskripsi tersedia.'}</p>

          ${hasCreds ? `
            <div class="credentials-container">
              ${link.username ? `
                <div class="cred-row">
                  <span>User: <strong>${link.username}</strong></span>
                  <button class="btn-copy-cred" onclick="salinTeks('${link.username}')"><i class="fa-regular fa-copy"></i> Salin</button>
                </div>
              ` : ''}
              ${link.password ? `
                <div class="cred-row">
                  <span>Pass: <strong>${link.password}</strong></span>
                  <button class="btn-copy-cred" onclick="salinTeks('${link.password}')"><i class="fa-regular fa-copy"></i> Salin</button>
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>

        <div class="card-actions">
          <a href="${validUrl}" target="_blank" rel="noopener noreferrer" class="btn-open">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> Buka Aplikasi
          </a>
          <button type="button" class="btn-del-card" onclick="bukaModalKonfirmasiHapusLinkCard('${currentActiveMainTab}', '${currentActiveSubTab}', '${escapedName}')" title="Hapus Link Ini">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </div>
    `;
  });

  // Kartu Tambah Link Cepat (Dashed Card) di akhir barisan
  if (!search) {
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

  if (currentActiveMainTab && currentActiveSubTab) {
    showToast(`Tambah link baru untuk: ${currentActiveMainTab} > ${currentActiveSubTab}`, 'info');
  }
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
function bukaModalTambahAgenda() {
  tutupSemuaModal();
  const dInput = document.getElementById('agendaDeadline');
  if (dInput) dInput.valueAsDate = new Date();
  document.getElementById('modalAgenda').style.display = 'flex';
}

async function simpanAgenda(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSimpanAgendaSubmit');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  const formObj = {
    taskName: document.getElementById('agendaTaskName').value,
    emailRecipient: document.getElementById('agendaEmail').value,
    deadline: document.getElementById('agendaDeadline').value,
    category: document.getElementById('agendaCategory').value,
    status: document.getElementById('agendaStatus').value,
    repeat: document.getElementById('agendaRepeat').value
  };

  let success = false;
  let message = "";

  if (gasApiUrl) {
    const res = await apiPost('addAgenda', formObj);
    if (res && res.success) {
      success = true;
      message = res.message || "Agenda berhasil disimpan!";
      await loadCalendarEvents();
    } else {
      message = (res && res.message) ? res.message : "Gagal menyimpan ke server.";
    }
  } else {
    // Mode demo lokal
    const newId = "TASK-" + new Date().getTime();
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
        repeatLabel: formObj.repeat === "monthly" ? "Rutin Bulanan" : (formObj.repeat === "weekly" ? "Rutin Mingguan" : "Sekali saja")
      }
    });
    renderCalendarGrid();
    renderDaftarAgenda();
    updateStatsOverview();
    success = true;
    message = "Agenda berhasil ditambahkan!";
  }

  btn.disabled = false;
  btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Agenda';

  showToast(message, success ? 'success' : 'error');

  if (success) {
    tutupSemuaModal();
    document.getElementById('formAgenda').reset();
    document.getElementById('agendaEmail').value = currentUserProfile;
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
  const container = document.getElementById('detailAgendaContent');

  container.innerHTML = `
    <div style="background: #f8fafc; padding: 16px; border-radius: var(--radius-md); border: 1px solid var(--border-light); margin-bottom: 20px;">
      <div style="margin-bottom: 8px;"><strong>ID:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${ev.id}</code></div>
      <div style="margin-bottom: 8px; font-size: 16px;"><strong>Judul:</strong> <span style="color: #01281a; font-weight: 700;">${props.rawTitle || ev.title}</span></div>
      <div style="margin-bottom: 8px;"><strong>Kategori:</strong> <span class="meta-tag" style="background:#e0f2fe; color:#0369a1; padding: 3px 8px; border-radius: 4px; font-weight:700;">${props.category || '-'}</span></div>
      <div style="margin-bottom: 8px;"><strong>Tanggal Deadline:</strong> <i class="fa-regular fa-calendar"></i> ${ev.start}</div>
      <div style="margin-bottom: 8px;"><strong>Penanggung Jawab:</strong> ${props.pic || '-'}</div>
      <div><strong>Pengulangan:</strong> ${props.repeatLabel || 'Sekali saja'}</div>
    </div>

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
  `;

  tutupSemuaModal();
  document.getElementById('modalDetailAgenda').style.display = 'flex';
}

async function simpanPerubahanStatus(taskId) {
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
    renderCalendarGrid();
    renderDaftarAgenda();
    updateStatsOverview();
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
    renderCalendarGrid();
    renderDaftarAgenda();
    updateStatsOverview();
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
// KELOLA PANEL MODAL
// ========================================================
function bukaModalKelolaPanel() {
  tutupSemuaModal();
  populatePanelDropdowns();
  document.getElementById('modalKelolaPanel').style.display = 'flex';
}

function switchPanelTab(tabId, evt) {
  document.querySelectorAll('.panel-subtab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.panel-tab-content').forEach(c => c.classList.remove('active'));

  if (evt) evt.currentTarget.classList.add('active');
  document.getElementById(tabId).classList.add('active');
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

// Kelola Panel: Tambah Link Baru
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
      username: formObj.username,
      password: formObj.password
    });
    tutupSemuaModal();
    renderPortalCards(SAMPLE_LINKS[key]);
    showToast('Link berhasil disimpan!', 'success');
  }
}

// Kelola Panel: Hapus Link Terdaftar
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

// Kelola Panel: Tambah Sub-Tab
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

// Kelola Panel: Hapus Sub-Tab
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

// Kelola Panel: Hapus Kategori Utama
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
// PENGATURAN API MODAL & PROFILE
// ========================================================
function bukaModalConfig() {
  tutupSemuaModal();
  document.getElementById('inputGasApiUrl').value = gasApiUrl;
  document.getElementById('modalConfig').style.display = 'flex';
}

function simpanConfigApi() {
  const url = document.getElementById('inputGasApiUrl').value.trim();
  gasApiUrl = url;
  localStorage.setItem(CONFIG_KEY, url);
  tutupSemuaModal();
  showToast('Pengaturan API disimpan! Memuat ulang data...', 'success');
  loadAllData();
}

async function ujiKoneksiApi() {
  const testUrl = document.getElementById('inputGasApiUrl').value.trim();
  if (!testUrl) {
    showToast('Masukkan URL Web App terlebih dahulu!', 'warning');
    return;
  }

  showToast('Menguji koneksi ke Google Cloud...', 'info');

  try {
    const urlObj = new URL(testUrl);
    urlObj.searchParams.set('action', 'ping');

    const res = await fetch(urlObj.toString(), { method: 'GET', redirect: 'follow' });
    const data = await res.json();

    if (data && data.success) {
      showToast('Koneksi Sukses! Backend Google Apps Script aktif.', 'success');
    } else {
      showToast('Respon diterima namun format tidak sesuai.', 'warning');
    }
  } catch (err) {
    showToast('Gagal terhubung. Pastikan Web App diset ke "Anyone".', 'error');
  }
}

function bukaModalUbahUser() {
  tutupSemuaModal();
  document.getElementById('inputUserProfile').value = currentUserProfile;
  document.getElementById('modalUser').style.display = 'flex';
}

function simpanUserProfile() {
  const name = document.getElementById('inputUserProfile').value.trim();
  if (name) {
    currentUserProfile = name;
    localStorage.setItem(USER_KEY, name);
    initUserBadge();
    tutupSemuaModal();
    showToast('Profil user diperbarui!', 'success');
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
