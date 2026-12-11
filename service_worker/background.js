if (typeof importScripts === "function") importScripts("../js/course_download.js");

const IS_FIREFOX = typeof browser !== "undefined" && browser.runtime?.id;

let course = "";
let faculty_slot = "";
let module_wise = true;
let data = {};
let pendingDownloadName = null;
const pendingCourseDownloadNames = new Map();

chrome.runtime.onMessage.addListener((request, sender) => {
  if (request.message === "open-gpa-calculator") {
    (async () => {
      const extension = globalThis.browser ?? chrome;
      const source = sender.tab || (await extension.tabs.query({ active: true, currentWindow: true }))[0];
      const url = new URL(extension.runtime.getURL("html/gpa.html"));
      if (source?.id && /^https?:\/\/(vtop|vtopcc)\.vit\.ac\.in\//.test(source.url || "")) url.searchParams.set("tab", source.id);
      await extension.tabs.create({ url: url.href, ...(source?.id ? { windowId: source.windowId, openerTabId: source.id } : {}) });
    })().catch(console.warn);
  }
  if (request.message === "table_name" || request.message === "fac_upload_name") {
    // File naming preference (unused in current flow but kept for future use)
  }
  if (request.message === "set-download-name") {
    pendingDownloadName = request.name;
  }
  if (request.message === "course-page-data") {
    data = request.data;
  }
  if (request.message === "assignment-page-data") {
    data = request.data;
  }
});

/* Update the tab that made the request, including tabs in the background. */
const returnMessage = (message, tabId) => {
  if (!Number.isInteger(tabId) || tabId < 0) return;
  chrome.tabs.sendMessage(tabId, { message }).catch(() => { });
};

// Trigger download from course_page
const trigger_download = (request) => {
  course = request.data.course;
  faculty_slot = request.data.faculty_slot;
  module_wise = request.data.module_wise;
  const isBulk = request.data.bulk === true || request.data.link_data.length > 1;
  request.data.link_data.forEach((link) => {
    if (!link.url) return;
    const options = globalThis.VTopCourseDownloads.downloadOptions({
      url: link.url,
      title: link.title,
      bulk: isBulk,
      isFirefox: IS_FIREFOX,
    });
    const extension = globalThis.browser ?? chrome;
    const rememberName = downloadId => {
      if (!downloadId || IS_FIREFOX || !link.title) return;
      pendingCourseDownloadNames.set(downloadId, link.title);
    };
    try {
      // Firefox exposes downloads.download as a Promise API. Chrome's callback
      // API is retained for its filename-determining flow, while modern
      // Promise-returning implementations are accepted in both browsers.
      const result = IS_FIREFOX
        ? extension.downloads.download(options)
        : extension.downloads.download(options, downloadId => {
          if (chrome.runtime.lastError) return;
          rememberName(downloadId);
        });
      if (result?.then) result.then(rememberName).catch(console.warn);
    } catch (error) {
      console.warn("VTop+: Could not start download", error);
    }
  });
};

// Change File Name for the file (Chrome only — Firefox doesn't support onDeterminingFilename)
if (!IS_FIREFOX) chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (
    item.url.includes("vtop.vit.ac.in") ||
    item.url.includes("vtopcc.vit.ac.in")
  ) {
    let view;
    let fileUrlLower = item.url.toLowerCase();
    if (fileUrlLower.includes("examinations")) {
      view = "Assignment";
    } else if (fileUrlLower.includes("coursesyllabusdownload")) {
      view = "Syllabus";
    } else if (fileUrlLower.includes("downloadpdf") || fileUrlLower.includes("facultypdf") || fileUrlLower.includes("downloadcoursemat")) {
      view = "Course";
    } else {
      view = "Unknown";
    }

    if (view == "Course") {
      // Derive extension: only trust the filename's extension if it looks like a real one (≤6 chars).
      // Otherwise fall back to MIME type (item.mime is always available in onDeterminingFilename).
      const lastDot = item.filename.lastIndexOf(".");
      const rawExt = lastDot > 0 ? item.filename.substring(lastDot) : "";
      let fileExt;
      if (rawExt.length >= 2 && rawExt.length <= 7) {
        fileExt = rawExt; // e.g. ".pdf", ".pptx", ".docx"
      } else {
        const mime = (item.mime || "").toLowerCase();
        if (mime.includes("pdf"))                                          fileExt = ".pdf";
        else if (mime.includes("presentationml") || mime.includes("powerpoint")) fileExt = ".pptx";
        else if (mime.includes("wordprocessingml") || mime.includes("msword"))   fileExt = ".docx";
        else if (mime.includes("spreadsheetml") || mime.includes("ms-excel"))    fileExt = ".xlsx";
        else if (mime.includes("zip"))                                     fileExt = ".zip";
        else                                                               fileExt = "";
      }
      // Strip extension from base name before running the date-pattern regex
      const nameNoExt = rawExt.length >= 2 && rawExt.length <= 7
        ? item.filename.slice(0, lastDot)
        : item.filename;

      const ld = pendingCourseDownloadNames.get(item.id) || (data && data.link_data && data.link_data.length === 1 ? data.link_data[0] : null);
      if (ld) {
        const filename = (ld.title || "file") + fileExt;
        suggest({ filename: filename });
        pendingCourseDownloadNames.delete(item.id);
      } else {
        // VTOP server filename format: SEMESTER_COURSEID_TYPE_YYYY-MM-DD_MaterialName
        const dateMatch = nameNoExt.match(/_\d{4}-\d{2}-\d{2}_(.+)$/);
        const derivedName = pendingDownloadName || (dateMatch ? dateMatch[1] : null);
        suggest({ filename: derivedName ? derivedName.replace(/[/:*?"<>|\\]/g, "_") + fileExt : item.filename });
        pendingDownloadName = null;
        pendingCourseDownloadNames.delete(item.id);
      }
      course = "";
      faculty_slot = "";
    }else if (view == "Assignment") {
      let file_extension = item.filename.replace(/([^_]*_){8}/, "").split(".");
      file_extension = "." + file_extension[file_extension.length - 1];
      let file_name = course;
      if (item.url.includes("doDownloadQuestion")) file_name += " QP ";
      else if (item.url.includes("downloadSTudentDA")) file_name += " Submission ";
      else {
        suggest({ filename: item.filename });
        return;
      }
      file_name += item.filename.slice(-5, -4);
      suggest({ filename: file_name + file_extension });
    } else if (view == "Syllabus") {
      let file_extension = item.filename.replace(/([^_]*_){8}/, "").split(".");
      file_extension = "." + file_extension[file_extension.length - 1];
      let syllabus_course = item.filename.split("_")[1];
      suggest({ filename: syllabus_course + file_extension });
    }
  }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Fires after the completion of a request */
chrome.webRequest.onCompleted.addListener(
  async (details) => {
    let link = details["url"];
    const notify = message => returnMessage(message, details.tabId);
    if (link.indexOf("doStudentMarkView") !== -1) {
      notify("mark_view_page");
    } else if (
      link.indexOf("processViewStudentAttendance") !== -1 ||
      link.indexOf("processBackAttendanceDetails") !== -1
    ) {
      notify("view_attendance");
    } else if (link.indexOf("menu.js") !== -1 || link.indexOf("home") !== -1) {
      if (link.indexOf("menu.js") !== -1) await sleep(500);
      notify("nav_bar_change");
      if (link.indexOf("home") !== -1) {
        await sleep(500);
        notify("dashboard");
      }
    } else if (link.indexOf("processViewStudentCourseDetail") !== -1) {
      notify("course_page_change");
    } else if (
      link.indexOf("doDigitalAssignment") !== -1 ||
      link.indexOf("sweetalert.min.js") != -1 ||
      link.indexOf("glyphicons-halflings-regular.woff2") != -1
    ) {
      await sleep(300);
      notify("da_upload");
    } else if (link.indexOf("vtopcc.vit.ac.in/vtop/vtopLogin") !== -1) {
      notify("vtopcc_captcha");
    } else if (
      link.indexOf("vtop/doLogin") !== -1 ||
      link.indexOf("goHomePage") !== -1
    ) {
      notify("vtopcc_nav_bar");
      notify("dashboard");
    } else if (link.indexOf("processViewTimeTable") !== -1) {
      notify("time_table");
    } else if (link.indexOf("processStudExamSchedule") !== -1) {
      // Form submitted — results loaded
      await sleep(400);
      notify("exam_schedule");
    } else if (link.indexOf("StudExamSchedule") !== -1 && link.indexOf("process") === -1) {
      // Initial page navigation to exam schedule
      await sleep(800);
      notify("exam_schedule");
    }
  },
  {
    urls: ["*://vtop.vit.ac.in/*", "*://vtopcc.vit.ac.in/vtop/*"],
  }
);

// Fires the msg from script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  try {
    if (request.message === "course-page-data" && request.data && request.data.link_data) {
      trigger_download(request);
    }
  } catch (e) { }
});

// Keep service worker alive (Chrome only — Firefox has persistent background)
if (!IS_FIREFOX) {
  chrome.alarms.create({ periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener(() => { });
}
