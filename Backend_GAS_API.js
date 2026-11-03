/**
 * =========================================================================
 * SIKODOK ALAI - Google Apps Script Backend REST API (Vercel Edition)
 * BPS Kabupaten Empat Lawang
 * =========================================================================
 * 
 * Script ini berfungsi sebagai REST API untuk Website SIKODOK ALAI di Vercel.
 * Melayani permintaan GET dan POST dari frontend eksternal dengan format JSON.
 */

// 1. Handler Permintaan GET (Pengambilan Data & Web Fallback)
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "";

  // Jika diakses tanpa parameter action, berikan status API atau fallback HTML
  if (!action) {
    return createJsonResponse({
      success: true,
      service: "SIKODOK ALAI API",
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

      case "getTabHierarchy":
        result = { success: true, data: getTabHierarchy() };
        break;

      case "getLinksBySubTab":
        result = { success: true, data: getLinksBySubTab(p.mainTab, p.subTab) };
        break;

      case "getCalendarEvents":
        result = { success: true, data: getCalendarEvents() };
        break;

      case "getCurrentUserEmail":
        result = { success: true, email: getCurrentUserEmail() };
        break;

      // Fallback action mutations via GET jika dibutuhkan
      case "updateAgendaStatus":
        result = updateAgendaStatus(p.taskId, p.newStatus);
        break;

      case "deleteAgenda":
        result = deleteAgenda(p.taskId, p.pin);
        break;

      case "deleteLink":
        result = deleteLinkFromWeb(p.mainTab, p.subTab, p.linkName, p.pin);
        break;

      case "deleteSubTab":
        result = deleteSubTab(p.mainTab, p.subTab, p.pin);
        break;

      case "deleteMainTab":
        result = deleteMainTab(p.mainTab, p.pin);
        break;

      default:
        result = { success: false, message: "Action GET '" + action + "' tidak dikenali." };
        break;
    }

    return createJsonResponse(result);
  } catch (err) {
    return createJsonResponse({ success: false, message: "Server Error: " + err.toString() });
  }
}

// 2. Handler Permintaan POST (Penambahan, Update, & Penghapusan Data)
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

      case "addAgenda":
        result = addAgendaFromWeb(reqData);
        break;

      case "deleteAgenda":
        result = deleteAgenda(reqData.taskId, reqData.pin);
        break;

      case "updateAgendaStatus":
        result = updateAgendaStatus(reqData.taskId, reqData.newStatus);
        break;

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

// Helper untuk membuat output JSON terstandarisasi dengan Header CORS
function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// =========================================================================
// LOGIKA DATABASE GOOGLE SHEETS
// =========================================================================

// 3. Mendapatkan Email User Aktif
function getCurrentUserEmail() {
  try {
    var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
    return email || "User BPS Empat Lawang";
  } catch (e) {
    return "User Aktif";
  }
}

// 4. Mendapatkan Hierarki Tab Utama & Sub-Tab dari Google Sheets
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
        if (!hierarchy[mainTab]) {
          hierarchy[mainTab] = [];
        }
        if (hierarchy[mainTab].indexOf(subTab) === -1) {
          hierarchy[mainTab].push(subTab);
        }
      }
    }
  } else {
    sheet = ss.insertSheet("Hierarchy");
    sheet.appendRow(["MainTab", "SubTab"]);
    sheet.appendRow(["Subbag Umum", "Keuangan"]);
    sheet.appendRow(["Subbag Umum", "Kepegawaian"]);
    sheet.appendRow(["Subbag Umum", "Umum"]);
    sheet.appendRow(["Tim Distribusi", "Kategori A"]);
    sheet.appendRow(["Tim Distribusi", "Kategori B"]);
    hierarchy = {
      "Subbag Umum": ["Keuangan", "Kepegawaian", "Umum"],
      "Tim Distribusi": ["Kategori A", "Kategori B"]
    };
  }
  return hierarchy;
}

// 5. Mendapatkan Daftar Link berdasarkan Main Tab & Sub-Tab
function getLinksBySubTab(mainTab, subTab) {
  if (!mainTab || !subTab) return [];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = mainTab + "_" + subTab;
  var sheet = ss.getSheetByName(sheetName);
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

// 6. Mendapatkan Daftar Event Agenda Kalender (Dengan Rekursif Bulanan & Mingguan)
function getCalendarEvents() {
  var events = [];
  var addedKeys = {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Agenda");

  if (sheet) {
    var data = sheet.getDataRange().getValues();
    var currentYear = new Date().getFullYear();

    for (var j = 1; j < data.length; j++) {
      if (data[j][0]) {
        var taskId = String(data[j][0]);
        var taskName = String(data[j][1]);
        var pic = String(data[j][2]);
        var dateVal = data[j][3];
        var category = String(data[j][4]);
        var status = String(data[j][5]);
        var repeat = String(data[j][6] || "").toLowerCase().trim();

        var baseDate = dateVal instanceof Date ? dateVal : new Date(dateVal);
        if (isNaN(baseDate.getTime())) continue;

        var startYear = baseDate.getFullYear();
        var startMonth = baseDate.getMonth();
        var startDay = baseDate.getDate();

        // 6a. Pengulangan Bulanan (monthly)
        if (repeat === "monthly") {
          var targetYear = (startYear >= currentYear) ? startYear : currentYear;
          var sMonth = (startYear === targetYear) ? startMonth : 0;

          for (var m = sMonth; m <= 11; m++) {
            var d = new Date(targetYear, m, startDay);
            if (d.getMonth() !== m) {
              d = new Date(targetYear, m + 1, 0); // Penyesuaian akhir bulan
            }
            var formattedDate = Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
            var key = taskId + "_" + formattedDate;

            if (!addedKeys[key]) {
              addedKeys[key] = true;
              events.push({
                id: taskId,
                title: taskName,
                start: formattedDate,
                backgroundColor: status === "Completed" ? "#10B981" : (status === "In Progress" ? "#F59E0B" : "#EF4444"),
                extendedProps: {
                  rawTitle: taskName,
                  pic: pic,
                  category: category,
                  status: status,
                  repeatLabel: "Rutin Bulanan"
                }
              });
            }
          }
        } 
        // 6b. Pengulangan Mingguan (weekly)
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
                backgroundColor: status === "Completed" ? "#10B981" : (status === "In Progress" ? "#F59E0B" : "#EF4444"),
                extendedProps: {
                  rawTitle: taskName,
                  pic: pic,
                  category: category,
                  status: status,
                  repeatLabel: "Rutin Mingguan"
                }
              });
            }
            currDate.setDate(currDate.getDate() + 7);
          }
        } 
        // 6c. Sekali saja (none)
        else {
          var formattedDate = Utilities.formatDate(baseDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
          var key = taskId + "_" + formattedDate;

          if (!addedKeys[key]) {
            addedKeys[key] = true;
            events.push({
              id: taskId,
              title: taskName,
              start: formattedDate,
              backgroundColor: status === "Completed" ? "#10B981" : (status === "In Progress" ? "#F59E0B" : "#EF4444"),
              extendedProps: {
                rawTitle: taskName,
                pic: pic,
                category: category,
                status: status,
                repeatLabel: "Sekali saja"
              }
            });
          }
        }
      }
    }
  }

  // Ambil juga agenda dari Google Calendar default jika ada
  try {
    var calEvents = CalendarApp.getDefaultCalendar().getEvents(new Date(2025, 0, 1), new Date(2030, 11, 31));
    for (var k = 0; k < calEvents.length; k++) {
      var ev = calEvents[k];
      var desc = ev.getDescription() || "";
      var cStatus = "Pending";
      
      if (desc.indexOf("[Status: Completed]") !== -1) cStatus = "Completed";
      else if (desc.indexOf("[Status: In Progress]") !== -1) cStatus = "In Progress";

      var calDateStr = Utilities.formatDate(ev.getStartTime(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      var calKey = "CAL_" + ev.getId() + "_" + calDateStr;

      if (!addedKeys[calKey]) {
        addedKeys[calKey] = true;
        events.push({
          id: ev.getId(),
          title: ev.getTitle(),
          start: calDateStr,
          backgroundColor: cStatus === "Completed" ? "#10B981" : (cStatus === "In Progress" ? "#F59E0B" : "#EF4444"),
          extendedProps: {
            rawTitle: ev.getTitle(),
            status: cStatus,
            category: "Agenda Utama",
            pic: ev.getCreators() ? ev.getCreators().join(", ") : "-",
            repeatLabel: "Sekali saja"
          }
        });
      }
    }
  } catch (eCal) {}

  return events;
}

// 7. Tambah Agenda Baru
function addAgendaFromWeb(formObj) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Agenda");
    if (!sheet) {
      sheet = ss.insertSheet("Agenda");
      sheet.appendRow(["ID", "Nama Pekerjaan", "PIC Email", "Deadline", "Kategori", "Status", "Pengulangan"]);
    }

    var newId = "TASK-" + new Date().getTime();
    sheet.appendRow([
      newId,
      formObj.taskName,
      formObj.emailRecipient,
      formObj.deadline,
      formObj.category,
      formObj.status,
      formObj.repeat
    ]);

    try {
      var cal = CalendarApp.getDefaultCalendar();
      cal.createAllDayEvent(formObj.taskName, new Date(formObj.deadline), {
        description: "PIC: " + formObj.emailRecipient + "\n[Status: " + formObj.status + "]"
      });
    } catch (errCal) {}

    SpreadsheetApp.flush();
    return { success: true, message: "Agenda berhasil ditambahkan!", id: newId };
  } catch (e) {
    return { success: false, message: "Gagal menyimpan agenda: " + e.toString() };
  }
}

// 8. Hapus Agenda dengan Konfirmasi PIN 1611
function deleteAgenda(taskId, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "Kode konfirmasi PIN salah! Masukkan angka 1611." };
  }

  try {
    try {
      var event = CalendarApp.getDefaultCalendar().getEventById(taskId);
      if (event) {
        event.deleteEvent();
      }
    } catch (e) {}

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Agenda");
    var found = false;

    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(taskId)) {
          sheet.deleteRow(i + 1);
          found = true;
          break;
        }
      }
    }
    SpreadsheetApp.flush();
    return { success: true, message: found ? "Agenda berhasil dihapus!" : "Agenda berhasil diproses." };
  } catch (err) {
    return { success: false, message: "Gagal menghapus agenda: " + err.toString() };
  }
}

// 9. Update Status Agenda
function updateAgendaStatus(taskId, newStatus) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Agenda");
    var found = false;

    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(taskId)) {
          sheet.getRange(i + 1, 6).setValue(newStatus);
          found = true;
          break;
        }
      }
    }
    SpreadsheetApp.flush();
    return { success: true, message: "Status agenda berhasil diperbarui menjadi: " + newStatus };
  } catch (e) {
    return { success: false, message: "Gagal memperbarui status: " + e.toString() };
  }
}

// 10. Tambah Link Aplikasi Baru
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

// 11. Hapus Link Aplikasi (Dengan Konfirmasi PIN 1611)
function deleteLinkFromWeb(mainTab, subTab, linkName, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "Kode konfirmasi PIN salah! Masukkan angka 1611." };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetName = mainTab + "_" + subTab;
    var sheet = ss.getSheetByName(sheetName);

    if (sheet) {
      var data = sheet.getDataRange().getValues();
      var deleted = false;
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]).trim() === String(linkName).trim()) {
          sheet.deleteRow(i + 1);
          deleted = true;
          break;
        }
      }
      SpreadsheetApp.flush();
      if (deleted) {
        return { success: true, message: "Link '" + linkName + "' berhasil dihapus!" };
      }
      return { success: false, message: "Link tidak ditemukan di sheet." };
    }
    return { success: false, message: "Sub-tab / sheet tidak ditemukan!" };
  } catch (e) {
    return { success: false, message: "Gagal menghapus link: " + e.toString() };
  }
}

// 12. Tambah Sub-Tab Baru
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
    return { success: true, message: "Sub-Tab '" + subTab + "' di bawah '" + mainTab + "' berhasil dibuat!" };
  } catch (e) {
    return { success: false, message: "Gagal membuat Sub-Tab: " + e.toString() };
  }
}

// 13. Hapus Sub-Tab (Dengan Konfirmasi PIN 1611)
function deleteSubTab(mainTab, subTab, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "Kode konfirmasi PIN salah! Masukkan angka 1611." };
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
    if (targetSheet) {
      ss.deleteSheet(targetSheet);
    }

    SpreadsheetApp.flush();
    return { success: true, message: "Sub-Tab '" + subTab + "' beserta seluruh datanya berhasil dihapus!" };
  } catch (e) {
    return { success: false, message: "Gagal menghapus Sub-Tab: " + e.toString() };
  }
}

// 14. Hapus Kategori Utama Beserta Seluruh Sub-Tab di Dalamnya (Dengan Konfirmasi PIN 1611)
function deleteMainTab(mainTab, pin) {
  if (String(pin).trim() !== "1611") {
    return { success: false, message: "Kode konfirmasi PIN salah! Masukkan angka 1611." };
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Hierarchy") || ss.getSheetByName("Config");
    if (sheet) {
      var data = sheet.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]).trim() === String(mainTab).trim()) {
          var subTab = data[i][1];
          var targetSheet = ss.getSheetByName(mainTab + "_" + subTab);
          if (targetSheet) {
            ss.deleteSheet(targetSheet);
          }
          sheet.deleteRow(i + 1);
        }
      }
    }

    SpreadsheetApp.flush();
    return { success: true, message: "Kategori Utama '" + mainTab + "' dan seluruh sub-tab di dalamnya berhasil dihapus!" };
  } catch (e) {
    return { success: false, message: "Gagal menghapus Kategori Utama: " + e.toString() };
  }
}
