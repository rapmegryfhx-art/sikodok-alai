/**
 * =========================================================================
 * SIKODOK ALAI - Google Apps Script Backend REST API (Multi-User & RBAC)
 * BPS Kabupaten Empat Lawang
 * =========================================================================
 * 
 * Mendukung:
 * 1. Manajemen Hak Akses User (Admin, Ketua Tim, Anggota Tim).
 * 2. Autentikasi Login Berbasis Sheet 'Users'.
 * 3. Agenda Berbasis Tim & Agenda Privat (Hanya Admin & Pembuat yang bisa lihat).
 * 4. Kolom Bukti Pekerjaan (BuktiUrl / Link Google Drive).
 * 5. Full CORS Support untuk Website Vercel.
 */

// 1. Handler Permintaan GET
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "";

  if (!action) {
    return createJsonResponse({
      success: true,
      service: "SIKODOK ALAI API",
      version: "2.5 RBAC",
      status: "Online",
      timestamp: new Date().toISOString(),
      institution: "BPS Kabupaten Empat Lawang"
    });
  }

  try {
    var p = e.parameter;
    var result = null;

    switch (action) {
      case "ping":
        result = { success: true, message: "Koneksi API berhasil!", time: new Date().toISOString() };
        break;

      case "login":
        result = loginUser(p.username, p.password);
        break;

      case "getUsers":
        result = getUsers(p.requestUser, p.requestRole);
        break;

      case "getTabHierarchy":
        result = { success: true, data: getTabHierarchy() };
        break;

      case "getLinksBySubTab":
        result = { success: true, data: getLinksBySubTab(p.mainTab, p.subTab) };
        break;

      case "getCalendarEvents":
        result = { 
          success: true, 
          data: getCalendarEvents(p.requestUser, p.requestRole, p.filterTeam) 
        };
        break;

      case "getCurrentUserEmail":
        result = { success: true, email: getCurrentUserEmail() };
        break;

      default:
        result = { success: false, message: "Action GET '" + action + "' tidak dikenali." };
        break;
    }

    return createJsonResponse(result);
  } catch (err) {
    return createJsonResponse({ success: false, message: "Server Error GET: " + err.toString() });
  }
}

// 2. Handler Permintaan POST
function doPost(e) {
  try {
    var reqData = {};
    if (e && e.postData && e.postData.contents) {
      try {
        reqData = JSON.parse(e.postData.contents);
      } catch (errJson) {
        reqData = e.parameter || {};
      }
    } else if (e && e.parameter) {
      reqData = e.parameter;
    }

    var action = reqData.action || (e && e.parameter ? e.parameter.action : "");
    var result = null;

    switch (action) {
      case "ping":
        result = { success: true, message: "Koneksi POST API berhasil!" };
        break;

      case "login":
        result = loginUser(reqData.username, reqData.password);
        break;

      // User Management (Admin Only)
      case "getUsers":
        result = getUsers(reqData.requestUser, reqData.requestRole);
        break;

      case "addUser":
        result = addUser(reqData);
        break;

      case "deleteUser":
        result = deleteUser(reqData.targetUsername, reqData.pin, reqData.requestRole);
        break;

      // Agenda Operations
      case "addAgenda":
        result = addAgendaFromWeb(reqData);
        break;

      case "deleteAgenda":
        result = deleteAgenda(reqData.taskId, reqData.pin, reqData.requestUser, reqData.requestRole);
        break;

      case "updateAgendaStatus":
        result = updateAgendaStatus(reqData.taskId, reqData.newStatus);
        break;

      case "updateBuktiUrl":
        result = updateBuktiUrl(reqData.taskId, reqData.buktiUrl);
        break;

      // Link & Panel Operations
      case "addLink":
        result = addLinkFromWeb(reqData);
        break;

      case "deleteLink":
        result = deleteLinkFromWeb(reqData.mainTab, reqData.subTab, reqData.linkName, reqData.pin);
        break;

      case "addSubTab":
        result = addSubTab(reqData.mainTab, reqData.subTab);
        break;

      case "deleteSubTab":
        result = deleteSubTab(reqData.mainTab, reqData.subTab, reqData.pin);
        break;

      case "deleteMainTab":
        result = deleteMainTab(reqData.mainTab, reqData.pin);
        break;

      default:
        result = { success: false, message: "Action POST '" + action + "' tidak dikenali." };
        break;
    }

    return createJsonResponse(result);
  } catch (err) {
    return createJsonResponse({ success: false, message: "Server Error POST: " + err.toString() });
  }
}

// Helper untuk output JSON dengan MIME Type JSON
function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// =========================================================================
// SISTEM AUTENTIKASI & MANAJEMEN USER (SHEET: Users)
// =========================================================================

function getUsersSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Users");
  if (!sheet) {
    sheet = ss.insertSheet("Users");
    sheet.appendRow(["Username", "Password", "NamaLengkap", "Email", "Role", "Tim", "Status"]);
    
    // Seed default user awal
    sheet.appendRow(["admin", "admin1611", "Administrator BPS", "admin.1611@bps.go.id", "Admin", "Semua Tim", "Aktif"]);
    sheet.appendRow(["ketua.distribusi", "bps1611", "Ketua Tim Distribusi", "distribusi.1611@bps.go.id", "Ketua Tim", "Tim Distribusi", "Aktif"]);
    sheet.appendRow(["staff.umum", "bps1611", "Pelaksana Subbag Umum", "umum.1611@bps.go.id", "Anggota Tim", "Subbag Umum", "Aktif"]);
    SpreadsheetApp.flush();
  }
  return sheet;
}

// Login verification
function loginUser(username, password) {
  if (!username || !password) {
    return { success: false, message: "Username dan password wajib diisi." };
  }

  var sheet = getUsersSheet();
  var data = sheet.getDataRange().getValues();
  var uClean = String(username).trim().toLowerCase();
  var pClean = String(password).trim();

  for (var i = 1; i < data.length; i++) {
    var rowUser = String(data[i][0]).trim().toLowerCase();
    var rowPass = String(data[i][1]).trim();
    var rowStatus = String(data[i][6] || "Aktif").trim();

    if (rowUser === uClean) {
      if (rowStatus !== "Aktif") {
        return { success: false, message: "Akun Anda berstatus non-aktif. Hubungi Admin." };
      }

      if (rowPass === pClean) {
        return {
          success: true,
          message: "Login berhasil! Selamat datang.",
          user: {
            username: String(data[i][0]),
            fullName: String(data[i][2]),
            email: String(data[i][3]),
            role: String(data[i][4]), // "Admin" | "Ketua Tim" | "Anggota Tim"
            team: String(data[i][5]), // e.g. "Subbag Umum", "Tim Distribusi", "Semua Tim"
            status: rowStatus
          }
        };
      } else {
        return { success: false, message: "Kata sandi salah. Silakan coba lagi." };
      }
    }
  }

  return { success: false, message: "Username '" + username + "' tidak ditemukan." };
}

// Mendapatkan daftar user (Hanya Admin)
function getUsers(requestUser, requestRole) {
  if (requestRole !== "Admin") {
    return { success: false, message: "Hanya Admin yang berwenang melihat daftar user." };
  }

  var sheet = getUsersSheet();
  var data = sheet.getDataRange().getValues();
  var usersList = [];

  for (var i = 1; i < data.length; i++) {
    if (data[i][0]) {
      usersList.push({
        username: String(data[i][0]),
        fullName: String(data[i][2]),
        email: String(data[i][3]),
        role: String(data[i][4]),
        team: String(data[i][5]),
        status: String(data[i][6] || "Aktif")
      });
    }
  }

  return { success: true, data: usersList };
}

// Mendaftarkan user baru (Admin Only)
function addUser(formObj) {
  if (formObj.requestRole !== "Admin") {
    return { success: false, message: "Hanya Admin yang berwenang mendaftarkan user baru." };
  }

  var sheet = getUsersSheet();
  var data = sheet.getDataRange().getValues();
  var targetUser = String(formObj.username || "").trim().toLowerCase();

  if (!targetUser || !formObj.password || !formObj.fullName) {
    return { success: false, message: "Semua kolom wajib diisi lengkap." };
  }

  // Cek duplikasi username
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toLowerCase() === targetUser) {
      return { success: false, message: "Username '" + targetUser + "' sudah digunakan. Pilih username lain." };
    }
  }

  sheet.appendRow([
    formObj.username.trim(),
    formObj.password.trim(),
    formObj.fullName.trim(),
    formObj.email ? formObj.email.trim() : (targetUser + "@bps.go.id"),
    formObj.role || "Anggota Tim",
    formObj.team || "Umum",
    "Aktif"
  ]);

  SpreadsheetApp.flush();
  return { success: true, message: "User baru '" + formObj.username + "' berhasil didaftarkan!" };
}

// Hapus User (Admin Only + PIN 1611)
function deleteUser(targetUsername, pin, requestRole) {
  if (requestRole !== "Admin") {
    return { success: false, message: "Hanya Admin yang berhak menghapus user." };
  }
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "PIN konfirmasi salah! Masukkan angka 1611." };
  }
  if (String(targetUsername).trim().toLowerCase() === "admin") {
    return { success: false, message: "Akun Super Admin utama tidak boleh dihapus!" };
  }

  var sheet = getUsersSheet();
  var data = sheet.getDataRange().getValues();
  var deleted = false;

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toLowerCase() === String(targetUsername).trim().toLowerCase()) {
      sheet.deleteRow(i + 1);
      deleted = true;
      break;
    }
  }

  SpreadsheetApp.flush();
  if (deleted) {
    return { success: true, message: "User '" + targetUsername + "' berhasil dihapus!" };
  }
  return { success: false, message: "User tidak ditemukan." };
}

// =========================================================================
// SISTEM KALENDER & AGENDA (SHEET: Agenda)
// =========================================================================

function getAgendaSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Agenda");
  if (!sheet) {
    sheet = ss.insertSheet("Agenda");
    sheet.appendRow(["ID", "Nama Pekerjaan", "PIC Email", "Deadline", "Kategori", "Status", "Pengulangan", "Tim", "Sifat", "CreatedBy", "BuktiUrl"]);
  }
  return sheet;
}

// Mengambil Agenda dengan Filter Tim & Privasi Individu
function getCalendarEvents(requestUser, requestRole, filterTeam) {
  var events = [];
  var addedKeys = {};
  var sheet = getAgendaSheet();
  var data = sheet.getDataRange().getValues();
  var currentYear = new Date().getFullYear();

  var reqUserClean = String(requestUser || "").trim().toLowerCase();
  var isAdmin = (requestRole === "Admin");
  var filterTeamClean = String(filterTeam || "ALL").trim();

  for (var j = 1; j < data.length; j++) {
    if (data[j][0]) {
      var taskId = String(data[j][0]);
      var taskName = String(data[j][1]);
      var pic = String(data[j][2]);
      var dateVal = data[j][3];
      var category = String(data[j][4]);
      var status = String(data[j][5]);
      var repeat = String(data[j][6] || "").toLowerCase().trim();
      var eventTeam = String(data[j][7] || "Semua Tim").trim();
      var sifat = String(data[j][8] || "Publik").trim(); // "Publik" | "Privat"
      var createdBy = String(data[j][9] || "").trim().toLowerCase();
      var buktiUrl = String(data[j][10] || "").trim();

      // Aturan Privasi Individu:
      // Jika Privat, HANYA Admin dan Pembuat (CreatedBy / PIC) yang berhak melihat!
      if (sifat.toLowerCase() === "privat") {
        if (!isAdmin && createdBy !== reqUserClean && pic.toLowerCase() !== reqUserClean) {
          continue; // Lewati, anggota lain tidak boleh melihat agenda privat orang lain
        }
      }

      // Filter Tim
      if (filterTeamClean !== "ALL" && filterTeamClean !== "") {
        if (eventTeam !== filterTeamClean && eventTeam !== "Semua Tim" && eventTeam !== "Umum") {
          continue;
        }
      }

      var baseDate = dateVal instanceof Date ? dateVal : new Date(dateVal);
      if (isNaN(baseDate.getTime())) continue;

      var startYear = baseDate.getFullYear();
      var startMonth = baseDate.getMonth();
      var startDay = baseDate.getDate();

      // Extended Props lengkap
      var extProps = {
        rawTitle: taskName,
        pic: pic,
        category: category,
        status: status,
        repeatLabel: repeat === "monthly" ? "Rutin Bulanan" : (repeat === "weekly" ? "Rutin Mingguan" : "Sekali saja"),
        team: eventTeam,
        sifat: sifat,
        createdBy: createdBy,
        buktiUrl: buktiUrl
      };

      // 6a. Rutin Bulanan
      if (repeat === "monthly") {
        var targetYear = (startYear >= currentYear) ? startYear : currentYear;
        var sMonth = (startYear === targetYear) ? startMonth : 0;

        for (var m = sMonth; m <= 11; m++) {
          var d = new Date(targetYear, m, startDay);
          if (d.getMonth() !== m) d = new Date(targetYear, m + 1, 0);

          var formattedDate = Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
          var key = taskId + "_" + formattedDate;

          if (!addedKeys[key]) {
            addedKeys[key] = true;
            events.push({
              id: taskId,
              title: taskName,
              start: formattedDate,
              backgroundColor: status === "Completed" ? "#059669" : (status === "In Progress" ? "#D97706" : "#DC2626"),
              extendedProps: extProps
            });
          }
        }
      } 
      // 6b. Rutin Mingguan
      else if (repeat === "weekly") {
        var currDate = new Date(baseDate.getTime());
        var limitDate = new Date(currentYear + 1, 11, 31);
        while (currDate <= limitDate) {
          var formattedDate = Utilities.formatDate(currDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
          var key = taskId + "_" + formattedDate;

          if (!addedKeys[key]) {
            addedKeys[key] = true;
            events.push({
              id: taskId,
              title: taskName,
              start: formattedDate,
              backgroundColor: status === "Completed" ? "#059669" : (status === "In Progress" ? "#D97706" : "#DC2626"),
              extendedProps: extProps
            });
          }
          currDate.setDate(currDate.getDate() + 7);
        }
      } 
      // 6c. Sekali Saja
      else {
        var formattedDate = Utilities.formatDate(baseDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
        var key = taskId + "_" + formattedDate;

        if (!addedKeys[key]) {
          addedKeys[key] = true;
          events.push({
            id: taskId,
            title: taskName,
            start: formattedDate,
            backgroundColor: status === "Completed" ? "#059669" : (status === "In Progress" ? "#D97706" : "#DC2626"),
            extendedProps: extProps
          });
        }
      }
    }
  }

  return events;
}

// Tambah Agenda dari Web
function addAgendaFromWeb(formObj) {
  try {
    var sheet = getAgendaSheet();
    var newId = "TASK-" + new Date().getTime();

    sheet.appendRow([
      newId,
      formObj.taskName,
      formObj.emailRecipient || formObj.pic || "-",
      formObj.deadline,
      formObj.category || "Agenda Utama",
      formObj.status || "Pending",
      formObj.repeat || "none",
      formObj.team || "Semua Tim",
      formObj.sifat || (formObj.isPrivate ? "Privat" : "Publik"),
      formObj.createdBy || "-",
      formObj.buktiUrl || ""
    ]);

    // Sinkron ke Google Calendar jika publik
    try {
      if (formObj.sifat !== "Privat") {
        var cal = CalendarApp.getDefaultCalendar();
        cal.createAllDayEvent(formObj.taskName, new Date(formObj.deadline), {
          description: "PIC: " + (formObj.emailRecipient || "-") + " | Tim: " + (formObj.team || "-") + "\n[Status: " + formObj.status + "]"
        });
      }
    } catch (errCal) {}

    SpreadsheetApp.flush();
    return { success: true, message: "Agenda berhasil dijadwalkan!", id: newId };
  } catch (e) {
    return { success: false, message: "Gagal menyimpan agenda: " + e.toString() };
  }
}

// Hapus Agenda dengan PIN 1611 (Hanya Admin / Pembuat)
function deleteAgenda(taskId, pin, requestUser, requestRole) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "PIN konfirmasi salah! Masukkan angka 1611." };
  }

  try {
    var sheet = getAgendaSheet();
    var data = sheet.getDataRange().getValues();
    var found = false;

    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(taskId)) {
        var eventCreator = String(data[i][9] || "").trim().toLowerCase();
        var reqUserClean = String(requestUser || "").trim().toLowerCase();

        // Validasi hak hapus: Admin atau Pembuat asli
        if (requestRole !== "Admin" && eventCreator && eventCreator !== reqUserClean) {
          return { success: false, message: "Anda tidak berhak menghapus agenda milik pegawai lain." };
        }

        sheet.deleteRow(i + 1);
        found = true;
        break;
      }
    }

    SpreadsheetApp.flush();
    return { success: true, message: found ? "Agenda berhasil dihapus!" : "Agenda berhasil diproses." };
  } catch (err) {
    return { success: false, message: "Gagal menghapus agenda: " + err.toString() };
  }
}

// Update Status Agenda
function updateAgendaStatus(taskId, newStatus) {
  try {
    var sheet = getAgendaSheet();
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(taskId)) {
        sheet.getRange(i + 1, 6).setValue(newStatus);
        break;
      }
    }
    SpreadsheetApp.flush();
    return { success: true, message: "Status agenda diperbarui menjadi: " + newStatus };
  } catch (e) {
    return { success: false, message: "Gagal memperbarui status: " + e.toString() };
  }
}

// Update Link Bukti Dukung Agenda (Kolom BuktiUrl)
function updateBuktiUrl(taskId, buktiUrl) {
  try {
    var sheet = getAgendaSheet();
    var data = sheet.getDataRange().getValues();
    var found = false;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(taskId)) {
        sheet.getRange(i + 1, 11).setValue(buktiUrl); // Kolom 11 = BuktiUrl
        found = true;
        break;
      }
    }
    SpreadsheetApp.flush();
    return { success: true, message: found ? "Link bukti dukung berhasil disimpan ke Spreadsheet!" : "Agenda diproses." };
  } catch (e) {
    return { success: false, message: "Gagal menyimpan link bukti: " + e.toString() };
  }
}

// =========================================================================
// SISTEM DIREKTORI LINK & TAB HIERARKI
// =========================================================================

function getTabHierarchy() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Hierarchy") || ss.getSheetByName("Config");
  var hierarchy = {};

  if (sheet) {
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      var mainTab = String(data[i][0] || "").trim();
      var subTab = String(data[i][1] || "").trim();
      if (mainTab && subTab) {
        if (!hierarchy[mainTab]) hierarchy[mainTab] = [];
        if (hierarchy[mainTab].indexOf(subTab) === -1) hierarchy[mainTab].push(subTab);
      }
    }
  } else {
    sheet = ss.insertSheet("Hierarchy");
    sheet.appendRow(["MainTab", "SubTab"]);
    sheet.appendRow(["Subbag Umum", "Keuangan"]);
    sheet.appendRow(["Subbag Umum", "Kepegawaian"]);
    sheet.appendRow(["Tim Distribusi", "Kategori A"]);
    hierarchy = {
      "Subbag Umum": ["Keuangan", "Kepegawaian"],
      "Tim Distribusi": ["Kategori A"]
    };
  }
  return hierarchy;
}

function getLinksBySubTab(mainTab, subTab) {
  if (!mainTab || !subTab) return [];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(mainTab + "_" + subTab);
  var links = [];

  if (sheet) {
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      if (data[i][0]) {
        var rawUrl = String(data[i][1] || "").trim();
        if (rawUrl && !rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
          rawUrl = "https://" + rawUrl;
        }

        links.push({
          name: String(data[i][0]),
          url: rawUrl,
          description: data[i][2] || "",
          access: data[i][3] || "Umum",
          username: data[i][4] || "",
          password: data[i][5] || ""
        });
      }
    }
  }
  return links;
}

function addLinkFromWeb(formObj) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetName = formObj.targetMainTab + "_" + formObj.targetSubTab;
    var sheet = ss.getSheetByName(sheetName);
    
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(["Nama Aplikasi", "URL", "Deskripsi", "Akses", "Username", "Password"]);
    }

    var cleanUrl = String(formObj.url || "").trim();
    if (cleanUrl && !cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
      cleanUrl = "https://" + cleanUrl;
    }

    sheet.appendRow([
      formObj.linkName,
      cleanUrl,
      formObj.description || "",
      formObj.allowedEmails || "Umum",
      formObj.username || "",
      formObj.password || ""
    ]);

    SpreadsheetApp.flush();
    return { success: true, message: "Link aplikasi '" + formObj.linkName + "' berhasil disimpan!" };
  } catch (e) {
    return { success: false, message: "Gagal menyimpan link: " + e.toString() };
  }
}

function deleteLinkFromWeb(mainTab, subTab, linkName, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "PIN konfirmasi salah! Masukkan angka 1611." };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(mainTab + "_" + subTab);
    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]).trim() === String(linkName).trim()) {
          sheet.deleteRow(i + 1);
          SpreadsheetApp.flush();
          return { success: true, message: "Link '" + linkName + "' berhasil dihapus!" };
        }
      }
    }
    return { success: false, message: "Link tidak ditemukan." };
  } catch (e) {
    return { success: false, message: "Gagal menghapus link: " + e.toString() };
  }
}

function addSubTab(mainTab, subTab) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Hierarchy") || ss.getSheetByName("Config");
    if (!sheet) {
      sheet = ss.insertSheet("Hierarchy");
      sheet.appendRow(["MainTab", "SubTab"]);
    }
    sheet.appendRow([mainTab, subTab]);

    var sheetName = mainTab + "_" + subTab;
    if (!ss.getSheetByName(sheetName)) {
      var newSheet = ss.insertSheet(sheetName);
      newSheet.appendRow(["Nama Aplikasi", "URL", "Deskripsi", "Akses", "Username", "Password"]);
    }

    SpreadsheetApp.flush();
    return { success: true, message: "Sub-Tab '" + subTab + "' berhasil dibuat!" };
  } catch (e) {
    return { success: false, message: "Gagal membuat Sub-Tab: " + e.toString() };
  }
}

function deleteSubTab(mainTab, subTab, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "PIN konfirmasi salah! Masukkan angka 1611." };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Hierarchy") || ss.getSheetByName("Config");
    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]).trim() === String(mainTab).trim() && String(data[i][1]).trim() === String(subTab).trim()) {
          sheet.deleteRow(i + 1);
        }
      }
    }

    var targetSheet = ss.getSheetByName(mainTab + "_" + subTab);
    if (targetSheet) ss.deleteSheet(targetSheet);

    SpreadsheetApp.flush();
    return { success: true, message: "Sub-Tab '" + subTab + "' berhasil dihapus!" };
  } catch (e) {
    return { success: false, message: "Gagal menghapus Sub-Tab: " + e.toString() };
  }
}

function deleteMainTab(mainTab, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "PIN konfirmasi salah! Masukkan angka 1611." };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Hierarchy") || ss.getSheetByName("Config");
    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]).trim() === String(mainTab).trim()) {
          var targetSheet = ss.getSheetByName(mainTab + "_" + data[i][1]);
          if (targetSheet) ss.deleteSheet(targetSheet);
          sheet.deleteRow(i + 1);
        }
      }
    }

    SpreadsheetApp.flush();
    return { success: true, message: "Kategori Utama '" + mainTab + "' berhasil dihapus!" };
  } catch (e) {
    return { success: false, message: "Gagal menghapus Kategori Utama: " + e.toString() };
  }
}

function getCurrentUserEmail() {
  try {
    return Session.getActiveUser().getEmail() || "User BPS";
  } catch (e) {
    return "User Aktif";
  }
}
