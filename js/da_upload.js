

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
const DA_DETAIL_ENDPOINT = "/vtop/examinations/processDigitalAssignment";
let da_upload = true;
let daPageRun = 0;

const parseVtopDate = (value) => {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text || /^[\-\u2013\u2014]$/.test(text)) return null;

  const match = text.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s](\d{4})(?:\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?/i);
  if (!match) {
    const parsed = Date.parse(text);
    return Number.isNaN(parsed) ? null : parsed;
  }

  const months = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
    apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
    aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9,
    october: 9, nov: 10, november: 10, dec: 11, december: 11,
  };
  const month = months[match[2].toLowerCase()];
  if (month === undefined) return null;

  let hour = Number(match[4] || 0);
  const minute = Number(match[5] || 0);
  if (match[6]) {
    const meridiem = match[6].toUpperCase();
    if (meridiem === "PM" && hour < 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
  }
  const parsed = new Date(Number(match[3]), month, Number(match[1]), hour, minute).getTime();
  return Number.isNaN(parsed) ? null : parsed;
};

const getDaAuth = () => {
  const authInput = document.getElementById("authorizedID");
  if (authInput?.value || authInput?.defaultValue) return (authInput.value || authInput.defaultValue).trim();
  const header = document.querySelector(".navbar-text.text-light.small.fw-bold, .VTopHeaderStyle");
  return (header?.innerText || "").replace("(STUDENT)", "").trim();
};

const getDaCsrf = () => {
  const csrf = Array.from(document.getElementsByName("_csrf"))
    .map(input => input.value || input.defaultValue)
    .find(Boolean);
  return csrf || "";
};

// Shared scripts and fonts can finish loading on any semester page. Only
// the assignment dashboard has this column, so never fall back to another table.
const getDaMainTable = () => Array.from(document.querySelectorAll("table.customTable"))
  .find(table => Array.from(table.querySelector("tr.tableHeader")?.cells || [])
    .some(cell => /\bdashboard\b/i.test(cell.textContent)));

const headerIndex = (header, pattern, fallback) => {
  const index = Array.from(header?.cells || []).findIndex(cell => pattern.test(cell.textContent || ""));
  return index >= 0 ? index : fallback;
};

const setDaHeaderCell = (header, key, label, width, beforeCell = null) => {
  const existing = Array.from(header.cells).find(cell => cell.dataset.vitDaColumn === key);
  if (existing) return existing;
  const cell = document.createElement("td");
  if (beforeCell && beforeCell.parentElement === header) header.insertBefore(cell, beforeCell);
  else header.appendChild(cell);
  cell.dataset.vitDaColumn = key;
  cell.dataset.vitSortKey = key;
  cell.dataset.vitSortSortable = "true";
  cell.textContent = label;
  cell.style.width = width;
  cell.style.verticalAlign = "middle";
  return cell;
};

const setDaBodyCell = (row, key, width, beforeCell = null) => {
  const existing = Array.from(row.cells).find(cell => cell.dataset.vitDaColumn === key);
  if (existing) return existing;
  const cell = document.createElement("td");
  if (beforeCell && beforeCell.parentElement === row) row.insertBefore(cell, beforeCell);
  else row.appendChild(cell);
  cell.dataset.vitDaColumn = key;
  cell.dataset.vitSortKey = key;
  cell.style.width = width;
  cell.style.verticalAlign = "middle";
  cell.style.textAlign = "center";
  return cell;
};

const DA_COLUMN_WIDTHS = {
  serial: "4%",
  classNumber: "10%",
  courseCode: "8%",
  courseTitle: "14%",
  courseType: "5%",
  faculty: "8%",
  upcoming: "16%",
  status: "16%",
  dueDate: "15%",
  dashboard: "4%",
};

const getDaColumnKey = (cell) => {
  if (cell?.dataset?.vitDaColumn === "upcoming") return "upcoming";
  if (cell?.dataset?.vitDaColumn === "status") return "status";
  if (cell?.dataset?.vitDaColumn === "due-date") return "dueDate";
  const text = cell?.textContent?.replace(/\s+/g, " ").trim().toLowerCase() || "";
  if (/^sl\.?\s*no/.test(text)) return "serial";
  if (/^class\s*nbr|class\s*number/.test(text)) return "classNumber";
  if (/^course\s*code/.test(text)) return "courseCode";
  if (/^course\s*title/.test(text)) return "courseTitle";
  if (/^course\s*type/.test(text)) return "courseType";
  if (/^upcoming\s+dues/.test(text)) return "upcoming";
  if (/^upload\s+status/.test(text)) return "status";
  if (/^due\s+date/.test(text)) return "dueDate";
  if (/^faculty\s*name/.test(text)) return "faculty";
  if (/^dashboard/.test(text)) return "dashboard";
  return null;
};

const applyDaColumnWidths = (table, header, rows) => {
  table.style.tableLayout = "fixed";
  [...header.cells, ...rows.flatMap(row => [...row.cells])].forEach(cell => {
    const key = getDaColumnKey(cell);
    const width = key ? DA_COLUMN_WIDTHS[key] : null;
    if (!width) return;
    cell.style.width = width;
    cell.style.maxWidth = width;
    cell.style.whiteSpace = "normal";
    cell.style.overflowWrap = "anywhere";
    cell.style.wordBreak = "normal";
  });
};

const removeLegacyLastUploadColumn = (table, header) => {
  const legacyCell = Array.from(header.cells).find(cell =>
    cell.dataset.vitDaColumn === "last-upload" || /^last\s+upload$/i.test(cell.textContent.replace(/\s+/g, " ").trim())
  );
  const columnIndex = legacyCell ? Array.from(header.cells).indexOf(legacyCell) : -1;
  legacyCell?.remove();
  table.querySelectorAll("tr.tableContent").forEach(row => {
    if (columnIndex >= 0) row.cells[columnIndex]?.remove();
    else row.querySelector("[data-vit-da-column='last-upload']")?.remove();
  });
};

const getUploadPayload = (assignmentRow) => {
  const button = assignmentRow.querySelector("button#downloadStudentDA, [name='downloadStudentDA']");
  if (!button) return null;
  let code = button.getAttribute("data-code") || "";
  let classid = button.getAttribute("data-classid") || "";
  if (!code || !classid) {
    const match = (button.getAttribute("onclick") || "").match(/'([^']+)'[^']*,'([^']+)'/);
    if (match) {
      code = code || match[1];
      classid = classid || match[2];
    }
  }
  return code && classid ? { code, classid } : null;
};

const parseDaDetail = (html) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const courseRow = doc.querySelector("table.customTable tr.tableContent");
  const courseCode = courseRow?.cells?.[1]?.textContent.trim() || "";
  const courseTitle = courseRow?.cells?.[2]?.textContent.trim() || "";
  const assignments = [];
  const now = Date.now();

  doc.querySelectorAll("table.customTable tr.tableContent").forEach(row => {
    if (row.cells.length < 7) return;
    const dueCell = row.cells[4];
    const dueElement = dueCell.querySelector("span") || dueCell;
    const dueText = dueElement.textContent.trim();
    const dueTime = parseVtopDate(dueText);
    const updatedText = row.cells[6].textContent.replace(/\s+/g, " ").trim();
    const hasUpload = Boolean(updatedText && !/^[\-\u2013\u2014]$/.test(updatedText) && !/^(upload|edit)$/i.test(updatedText));
    const color = (dueElement.style.color || "").toLowerCase();
    const isFuture = color === "green" || color === "rgb(0, 128, 0)" || (dueTime !== null && dueTime >= now);
    const assignment = {
      dueText,
      dueTime,
      isFuture,
      isUploaded: hasUpload,
      uploadText: updatedText,
      uploadPayload: getUploadPayload(row),
      downloadLink: row.cells[5]?.firstElementChild || null,
      courseCode,
      courseTitle,
    };
    assignments.push(assignment);
  });

  const future = assignments.filter(assignment => assignment.isFuture && assignment.dueTime !== null)
    .sort((a, b) => a.dueTime - b.dueTime);
  const unuploadedFuture = future.filter(assignment => !assignment.isUploaded);

  return {
    courseCode,
    courseTitle,
    due: unuploadedFuture[0] || {
      dueText: "Nothing Left.",
      downloadLink: null,
      courseCode,
      courseTitle,
    },
    nextAssignment: future[0] || null,
  };
};

const createMainViewButton = (payload, authId, csrf) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-sm btn-link view-pdf-btn-main";
  button.innerHTML = '<i class="bi bi-eye-fill"></i> View';
  button.title = "View uploaded document";
  button.style.cssText = "color:#0ea5e9;text-decoration:none;font-weight:600;display:block;margin:0 auto;transition:transform .2s,color .2s";
  button.addEventListener("mouseenter", () => {
    button.style.transform = "scale(1.05)";
    button.style.color = "#0284c7";
  });
  button.addEventListener("mouseleave", () => {
    button.style.transform = "scale(1)";
    button.style.color = "#0ea5e9";
  });
  button.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();
    const original = button.innerHTML;
    button.innerHTML = '<i class="bi bi-hourglass-split"></i> Wait...';
    button.disabled = true;
    try {
      const formData = new URLSearchParams({
        authorizedID: authId,
        code1: payload.code,
        classId1: payload.classid,
      });
      if (csrf) formData.append("_csrf", csrf);
      const response = await fetch("examinations/downloadSTudentDA/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: formData,
      });
      if (!response.ok) throw new Error(`Download failed (${response.status})`);
      let blob = await response.blob();
      if (blob.type === "application/octet-stream" || !blob.type) blob = new Blob([blob], { type: "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);
      if (typeof openPdfViewer === "function") openPdfViewer(blobUrl);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (error) {
      console.error("Error viewing document:", error);
      alert("Unable to view this document. Please try again.");
    } finally {
      button.innerHTML = original;
      button.disabled = false;
    }
  });
  return button;
};

const renderDaResult = (row, cells, result, authId, csrf, now) => {
  const dueCell = cells.due;
  const statusCell = cells.status;
  const dueDateCell = cells.dueDate;
  dueCell.replaceChildren();
  statusCell.replaceChildren();
  dueDateCell.replaceChildren();

  const dueTime = parseVtopDate(result.due.dueText);
  const daysLeft = dueTime === null ? null : Math.ceil((dueTime - now) / 86400000);
  dueCell.style.background = dueTime === null ? "transparent" : (daysLeft <= 3 ? "rgb(238, 75, 43, .6)" : "rgb(170, 255, 0, .6)");
  const dueText = document.createElement("span");
  dueText.textContent = result.due.dueText;
  dueCell.appendChild(dueText);
  if (daysLeft !== null && result.due.dueText !== "Nothing Left.") {
    const daysText = document.createElement("small");
    daysText.textContent = ` (${daysLeft} days left)`;
    dueCell.appendChild(document.createElement("br"));
    dueCell.appendChild(daysText);
  }
  if (result.due.downloadLink?.nodeName) dueCell.appendChild(result.due.downloadLink.cloneNode(true));

  const next = result.nextAssignment;
  if (next) {
    statusCell.style.background = next.isUploaded ? "rgb(170, 255, 0, .6)" : "rgb(238, 75, 43, .6)";
    const status = document.createElement("span");
    status.textContent = next.isUploaded ? `${next.uploadText} (Uploaded)` : `${next.dueText} (Not Uploaded)`;
    statusCell.appendChild(status);
    if (next.isUploaded && next.uploadPayload) statusCell.appendChild(createMainViewButton(next.uploadPayload, authId, csrf));
  } else {
    statusCell.style.background = "transparent";
    statusCell.textContent = "-";
  }

  const nextDueText = next
    ? `${next.dueText}${next.isUploaded ? " (Uploaded)" : ""}`
    : "Nothing Left.";
  dueDateCell.textContent = nextDueText;
  dueDateCell.title = next
    ? `Due date: ${next.dueText}${next.isUploaded ? " (Uploaded)" : ""}`
    : "No upcoming due date";
};

const fetchDaDetail = async (classId, authId, csrf) => {
  const formData = new URLSearchParams({
    authorizedID: authId,
    x: new Date().toUTCString(),
    classId,
  });
  if (csrf) formData.append("_csrf", csrf);
  const response = await fetch(DA_DETAIL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: formData,
  });
  if (!response.ok) throw new Error(`Course details failed (${response.status})`);
  return parseDaDetail(await response.text());
};

const da_page = async () => {
  const runId = ++daPageRun;
  da_upload = false;
  try {
    const table = getDaMainTable();
    const header = table?.querySelector("tr.tableHeader");
    if (!table || !header) return;

    removeLegacyLastUploadColumn(table, header);

    const authId = getDaAuth();
    const csrf = getDaCsrf();
    const classIndex = headerIndex(header, /class\s*(nbr|number)/i, 1);
    const dashboardIndex = headerIndex(header, /dashboard/i, header.cells.length - 1);
    const courseTypeIndex = headerIndex(header, /course\s*type/i, 4);
    const dashboardHeader = header.cells[dashboardIndex];
    const courseTypeHeader = header.cells[courseTypeIndex];
    const dueHeader = setDaHeaderCell(header, "upcoming", "Upcoming Dues", "16%", courseTypeHeader);
    const statusHeader = setDaHeaderCell(header, "status", "Upload Status", "16%", courseTypeHeader);
    const dueDateHeader = setDaHeaderCell(header, "due-date", "Due Date", "15%", courseTypeHeader);
    [dueHeader, statusHeader, dueDateHeader].forEach(cell => {
      cell.dataset.vitSortSortable = "true";
      cell.style.cursor = "pointer";
    });
    if (dashboardHeader) dashboardHeader.dataset.vitSortSortable = "false";

    const courseRows = Array.from(table.querySelectorAll("tr.tableContent")).map(row => {
      const dashboardCell = row.cells[dashboardIndex];
      const courseTypeCell = row.cells[courseTypeIndex];
      const cells = {
        due: setDaBodyCell(row, "upcoming", "16%", courseTypeCell),
        status: setDaBodyCell(row, "status", "16%", courseTypeCell),
        dueDate: setDaBodyCell(row, "due-date", "15%", courseTypeCell),
      };
      const classId = row.cells[classIndex]?.textContent.trim() || "";
      cells.due.innerHTML = '<span aria-live="polite">Loading...</span>';
      cells.status.innerHTML = '<span aria-live="polite">Loading...</span>';
      cells.dueDate.innerHTML = '<span aria-live="polite">Loading...</span>';
      return { row, cells, classId, dashboardCell: row.cells[dashboardIndex] };
    }).filter(course => course.classId && course.dashboardCell);
    applyDaColumnWidths(table, header, courseRows.map(course => course.row));

    const results = await Promise.all(courseRows.map(async course => {
      try {
        return { course, result: await fetchDaDetail(course.classId, authId, csrf) };
      } catch (error) {
        console.error("Unable to load assignment details:", course.classId, error);
        return { course, error };
      }
    }));
    if (runId !== daPageRun) return;

    const now = Date.now();
    results.forEach(({ course, result }) => {
      if (result) renderDaResult(course.row, course.cells, result, authId, csrf, now);
      else {
        course.cells.due.textContent = "Unavailable";
        course.cells.status.textContent = "-";
        course.cells.dueDate.textContent = "Unavailable";
      }
    });
    sort();
  } catch (error) {
    console.error("Unable to prepare Assignment Upload:", error);
  } finally {
    da_upload = true;
  }
};


const DA_SORT_STORAGE_KEY = "vitDaSortStates";
let daSortState = { column: null, direction: "ascending" };

const getDaSortScope = () => {
  const semester = document.getElementById("semesterSubId")?.value || "default";
  return `${window.location.origin}:${window.location.pathname}:${semester}`;
};

const saveDaSortState = () => {
  if (!chrome.storage?.local) return;
  chrome.storage.local.get([DA_SORT_STORAGE_KEY], result => {
    const states = result?.[DA_SORT_STORAGE_KEY] || {};
    states[getDaSortScope()] = daSortState;
    chrome.storage.local.set({ [DA_SORT_STORAGE_KEY]: states });
  });
};

const readDaSortState = (callback) => {
  if (!chrome.storage?.local) {
    callback(null);
    return;
  }
  chrome.storage.local.get([DA_SORT_STORAGE_KEY], result => {
    callback(result?.[DA_SORT_STORAGE_KEY]?.[getDaSortScope()] || null);
  });
};

const getSortValue = (cell, column) => {
  const text = cell?.textContent?.trim().toLowerCase() || "";
  const key = cell?.dataset?.vitSortKey || "";
  if (column === 0) return Number.parseInt(text, 10) || 0;
  if (key === "upcoming") {
    const days = Number.parseInt(text.match(/\(([-\d]+)\s+days?\s+left\)/i)?.[1], 10);
    return Number.isNaN(days) ? -1 : days;
  }
  if (key === "due-date" || key === "dueDate") return parseVtopDate(text) ?? -Infinity;
  return text;
};

const sort_table = (column, direction = "ascending") => {
  const table = getDaMainTable()?.tBodies?.[0];
  if (!table) return;
  const rows = Array.from(table.rows);
  const headerRow = rows.find(row => row.classList.contains("tableHeader") || row.querySelector("th"));
  const dataRows = (headerRow ? rows.filter(row => row !== headerRow) : rows)
    .filter(row => row.classList.contains("tableContent"));
  const multiplier = direction === "descending" ? -1 : 1;

  dataRows.sort((left, right) => {
    const leftValue = getSortValue(left.cells[column], column);
    const rightValue = getSortValue(right.cells[column], column);
    if (leftValue === rightValue) return 0;
    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return (leftValue - rightValue) * multiplier;
    }
    return String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true }) * multiplier;
  });
  dataRows.forEach(row => table.appendChild(row));
};

const sort = () => {
  const header = getDaMainTable()?.querySelector("tr.tableHeader");
  if (!header) return;
  const headers = Array.from(header.cells);
  headers.forEach((cell, index) => {
    if (cell.dataset.vitSortSortable === "false" || cell.dataset.vitSortBound === "true") return;
    cell.dataset.vitSortBound = "true";
    cell.style.cursor = cell.dataset.vitSortSortable === "true" ? "pointer" : "default";
    cell.addEventListener("click", () => {
      const direction = daSortState.column === index && daSortState.direction === "ascending"
        ? "descending"
        : "ascending";
      daSortState = { column: index, direction };
      sort_table(index, direction);
      saveDaSortState();
    });
  });

  readDaSortState(storedState => {
    if (!storedState || !Number.isInteger(storedState.column)) return;
    if (storedState.column < 0 || storedState.column >= headers.length) return;
    if (headers[storedState.column].dataset.vitSortSortable === "false") return;
    daSortState = {
      column: storedState.column,
      direction: storedState.direction === "descending" ? "descending" : "ascending",
    };
    sort_table(daSortState.column, daSortState.direction);
  });
};

let openPdfViewer = (blobUrl) => {
  // VTOP CSP severely restricts blob: and data: in <object> / <embed> tags.
  // We bypass this entirely by opening the Blob URL in a native new browser tab.
  let pdfWindow = window.open(blobUrl, "_blank");
  if (!pdfWindow) {
    // If popups are blocked by the browser, we instruct the background worker to open it
    let a = document.createElement("a");
    a.href = blobUrl;
    a.target = "_blank";
    a.click();
  }
};

let da_detail_page = () => {
  let rows = document.querySelectorAll(".tableContent");
  let csrfInput = document.getElementsByName("_csrf")[0];
  let csrf = csrfInput ? (csrfInput.value || csrfInput.defaultValue) : "";
  let authInput = document.getElementById("authorizedID");
  let authId = authInput ? (authInput.value || authInput.defaultValue) : "";

  rows.forEach((row, index) => {
    let studentDaBtn = row.querySelector("button#downloadStudentDA");

    if (studentDaBtn) {
      let container = studentDaBtn.parentElement;
      if (container.querySelector(".view-pdf-btn")) return;

      container.style.display = "flex";
      container.style.justifyContent = "center";
      container.style.alignItems = "center";
      container.style.gap = "15px";

      let viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "btn btn-link bi bi-eye-fill view-pdf-btn";
      viewBtn.title = "View Document Without Downloading";
      viewBtn.style.color = "#0ea5e9";
      viewBtn.style.fontSize = "1.2rem";
      viewBtn.style.padding = "0";
      viewBtn.style.transition = "transform 0.2s, color 0.2s";
      viewBtn.onmouseover = () => {
        viewBtn.style.transform = "scale(1.15)";
        viewBtn.style.color = "#0284c7";
      };
      viewBtn.onmouseout = () => {
        viewBtn.style.transform = "scale(1)";
        viewBtn.style.color = "#0ea5e9";
      };

      let code = studentDaBtn.getAttribute("data-code") || "";
      let classid = studentDaBtn.getAttribute("data-classid") || "";

      // Fallback: Extract from onclick="downloadDA('code', 'classid')"
      if (!code || !classid) {
        let onclickStr = studentDaBtn.getAttribute("onclick") || "";
        let match = onclickStr.match(/'([^']+)'.*?,'([^']+)'/);
        if (match) {
          code = match[1];
          classid = match[2];
        }
      }

      viewBtn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        let originalClass = viewBtn.className;
        viewBtn.className = "btn btn-link bi bi-hourglass-split view-pdf-btn";
        viewBtn.style.pointerEvents = "none";

        try {
          let daForm = document.getElementById("downloadStudentDAForm");
          let actionUrl = daForm && daForm.getAttribute("action") ? daForm.getAttribute("action") : "examinations/downloadSTudentDA/";
          let formData = new URLSearchParams();

          if (daForm) {
            // Write exact variables to the form temporarily
            let formCode1 = document.getElementById("code1");
            let formClassId1 = document.getElementById("classId1");
            if (formCode1) formCode1.value = code;
            if (formClassId1) formClassId1.value = classid;

            // Reconstruct the exact payload VTOP would send
            let fd = new FormData(daForm);
            for (let [k, v] of fd.entries()) {
              formData.append(k, v);
            }
          } else {
            // Fallback
            formData.append("authorizedID", authId);
            formData.append("code1", code);
            formData.append("classId1", classid);
            if (csrf) formData.append("_csrf", csrf);
          }

          let res = await fetch(actionUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            },
            body: formData,
          });

          if (res.ok) {
            let blob = await res.blob();
            if (blob.type === "application/octet-stream" || !blob.type) {
              blob = new Blob([blob], { type: "application/pdf" });
            }

            let blobUrl = URL.createObjectURL(blob);
            openPdfViewer(blobUrl);

            // Clean up the blob URL from memory after sufficient time
            // since the new tab needs a moment to load it.
            setTimeout(() => {
              URL.revokeObjectURL(blobUrl);
            }, 5000);
          } else {
            console.error("Fetch failed. Status:", res.status, "Params:", { code, classid, authId, actionUrl });
            alert("Failed to fetch document! Please try refreshing the page.");
          }
        } catch (error) {
          console.error("Error viewing document:", error);
          alert("Error viewing document. Please try again.");
        } finally {
          viewBtn.className = originalClass;
          viewBtn.style.pointerEvents = "auto";
        }
      };

      container.insertBefore(viewBtn, studentDaBtn);
    }
  });
};

chrome.runtime.onMessage.addListener((request) => {
  if (request.message === "da_upload") {
    try {
      if (da_upload && document.getElementById("semesterSubId")) {
        da_page();
      }
    } catch (error) {
      // console.log(error);
    }
  }
});

// A MutationObserver to handle dynamically loaded DA Detail Pages
// because the navigation inside DA happens via AJAX without a full page reload or extension message.
VTopDOM.watch("#downloadStudentDAForm, button#downloadStudentDA", () => {
  if (document.getElementById("downloadStudentDAForm")) {
    da_detail_page();
  }
});
