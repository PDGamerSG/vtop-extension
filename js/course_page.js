let reg_no;
let moduleWise = true;


//sends the message to service worker
const trigger_download = (downloads) => {
  chrome.runtime.sendMessage({ message: "course-page-data", data: downloads });
};

// Download Link — constructs authenticated download URL
const get_link = (link_element, reg_no) => {
  if (!link_element) return null;

  const url = link_element.getAttribute("data-downloadurl");
  if (!url) return null;

  const sanitizedUrl = url.trim().replace(/[^a-zA-Z0-9/_\-.?&=]/g, "");
  const utc = new Date();
  const encodedRegNo = encodeURIComponent(reg_no || "");
  const encodedTime = encodeURIComponent(utc.toUTCString());

  if (window.location.href.indexOf("vtopcc") === -1) {
    const csrf = encodeURIComponent(document.getElementsByName("_csrf")[0]?.defaultValue || "");
    return `https://vtop.vit.ac.in/vtop/${sanitizedUrl}?authorizedID=${encodedRegNo}&_csrf=${csrf}&x=${encodedTime}`;
  } else {
    return `https://vtopcc.vit.ac.in/vtop/${sanitizedUrl}?authorizedID=${encodedRegNo}&x=${encodedTime}`;
  }
};

//Link Details
const get_link_details = (link_element, index) => {

  if (link_element.outerText.indexOf("_") === -1) {
    let table_rows = link_element.parentNode.parentNode.parentNode.children;
    let module = table_rows[3].innerText.trim();
    let module_title = table_rows[4].innerText.trim();
    let topic = table_rows[7].innerText.trim();

    if (!module) topic = topic || "Unnamed";

    // Use topic from the table row as primary source (more reliable than title attribute)
    const materialName = topic || link_element.dataset.vitOriginalTitle || "Unnamed";
    let title = materialName.replace(/[/:*?"<>|]/g, "_").trim() || "Unnamed";

    let folder_title = module + "-" + module_title;
    let data = {
      url: get_link(link_element, reg_no),
      title: title,
      folder_title: folder_title,
    };

    return data;
  } else {
    let data = {
      url: get_link(link_element, reg_no),
      title: (link_element.dataset.vitOriginalTitle || link_element.outerText.trim() || "file").replace(/[/:*?"<>|]/g, "_"),
    };

    return data;
  }
};

//collects the course name, faculty name and slot
let course_details = () => {
  let course_table = document
    .getElementsByTagName("table")[0]
    .querySelectorAll("td");
  let course =
    course_table[8].innerText.trim() + "-" + course_table[9].innerText.trim();
  let faculty_slot =
    course_table[12].innerText.trim() + "-" + course_table[13].innerText.trim();
  return { course, faculty_slot };
};

//Get the individual link beside the individual check box
const checkbox_link = (chk) => {
  if (chk.parentNode === null) return [];

  return Array.from(chk.parentNode.children).filter(function (child) {
    return child !== chk;
  });
};

//Download Files "All" or "Selected"
const download_files = (type) => {
  let all_links = Array.from(document.querySelectorAll(".check-input"));

  all_links = all_links
    .filter((link) => type === "all" || link["checked"])
    .map((link, index) => get_link_details(checkbox_link(link)[0], index));

  const { course, faculty_slot } = course_details();

  return trigger_download({
    link_data: all_links,
    course: course,
    faculty_slot: faculty_slot,
    module_wise: moduleWise,
  });
};

const modify_page = () => {
  // course_details() may throw if the detail table hasn't loaded yet;
  // defer it — it's only needed in ref_material click handlers below.
  let course = "", faculty_slot = "";
  const getCourseInfo = () => {
    try { return course_details(); } catch (e) { return { course: "", faculty_slot: "" }; }
  };

  /* ADD MODULE-WISE TOGGLE SWITCH */
  let targetElement = document.querySelector("#CoursePageLectureDetail > div:nth-child(11) > div.form-group.col-sm-12.row.mb-3");

  if (targetElement) {
    let toggleWrapper = document.createElement("div");
    toggleWrapper.style.display = "flex";
    toggleWrapper.style.alignItems = "center";
    toggleWrapper.style.justifyContent = "flex-end";
    toggleWrapper.style.marginTop = "5px";

    let toggleLabel = document.createElement("label");
    toggleLabel.innerText = "Download Module Wise";
    toggleLabel.style.marginRight = "10px";
    toggleLabel.style.fontSize = "14px";
    toggleLabel.style.color = "#333";
    toggleLabel.style.fontWeight = "bold";

    let toggleCheckbox = document.createElement("input");
    toggleCheckbox.type = "checkbox";
    toggleCheckbox.checked = true;
    toggleCheckbox.style.width = "18px";
    toggleCheckbox.style.height = "18px";
    toggleCheckbox.style.cursor = "pointer";

    toggleWrapper.appendChild(toggleLabel);
    toggleWrapper.appendChild(toggleCheckbox);
    targetElement.insertBefore(toggleWrapper, targetElement.firstChild);

    toggleCheckbox.addEventListener("change", () => {
      moduleWise = toggleCheckbox.checked;
    });
  }

  // Reference material links — redirect downloads through the extension
  let material = Array.from(document.querySelectorAll(".btn-link"));
  let ref_material = material.filter(m => !m.innerHTML.includes("Web Material"));

  ref_material.forEach((elem, index) => {
    elem.addEventListener("click", (event) => {
      event.preventDefault();
      const { course: c, faculty_slot: fs } = getCourseInfo();
      return trigger_download({
        link_data: [get_link_details(elem, index)],
        course: c,
        faculty_slot: fs,
        module_wise: moduleWise,
      });
    });
  });

  // Save original material title before overwriting with index tooltip
  for (let i = 0; i < ref_material.length; i++) {
    ref_material[i].dataset.vitOriginalTitle = ref_material[i].getAttribute("title") || ref_material[i].innerText.trim() || "";
    ref_material[i].setAttribute("title", i + 1);
  }

  /* Download buttons at the bottom of the page */
  let footer = document.getElementsByClassName("form-group col-md-4")[2];
  if (!footer) return;
  footer.className = "form-group col-md-6";

  let download_all_d = document.getElementById("backButton").cloneNode(true);
  download_all_d.removeAttribute("href");
  download_all_d.removeAttribute("onclick");
  download_all_d.innerText = "Download all files";
  download_all_d.style = "padding:3px 16px;font-size:13px; margin-left:5px;";
  download_all_d.onclick = () => download_files("all");
  footer.appendChild(download_all_d);

  let download_selected_d = download_all_d.cloneNode(true);
  download_selected_d.innerText = "Download selected files";
  download_selected_d.onclick = () => download_files("selected");
  footer.appendChild(download_selected_d);
};

// ── Semester Filter for Course Dropdown ──
let lastActiveFilter = "all";
let lastActiveYear = "latest";
let lastSelectedCourse = "";
const COURSE_FILTER_STORAGE_KEY = "vitCourseFilter";
const getCourseFilterStorageKey = () => {
  const student = document.querySelector('input[name="authorizedID"]')?.value || "student";
  return `${COURSE_FILTER_STORAGE_KEY}:${location.hostname}:${student}`;
};

const getAcademicYear = (text) => {
  const match = String(text || "").match(/\b(?:Fall|Winter|Summer|Intersession)\s+Semester\s+(20\d{2})(?:\s*[-–]\s*(\d{2,4}))?/i);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? match[2].slice(-2) : String(start + 1).slice(-2);
  return { key: `${start}-${end}`, start, label: `${start}-${end}` };
};

const saveCourseFilter = () => {
  if (!chrome.storage?.local) return;
  chrome.storage.local.set({
    [getCourseFilterStorageKey()]: { semester: lastActiveFilter, year: lastActiveYear, course: lastSelectedCourse },
  });
};

const addSemesterFilter = () => {
  const FILTER_ID = "vit-ext-semester-filter";
  if (document.getElementById(FILTER_ID)) return;

  const courseSelect = document.getElementById("courseId");
  if (!courseSelect) return;

  const allOptions = Array.from(courseSelect.options);
  const defaultOption = allOptions.find(o => o.value === "");
  const courseOptions = allOptions.filter(o => o.value !== "");
  if (courseOptions.length === 0) return;

  const optionInfo = courseOptions.map(option => ({ option, year: getAcademicYear(option.textContent) }));
  const fallOptions = optionInfo.filter(item => /\bFall\s+Semester\b/i.test(item.option.textContent));
  const winterOptions = optionInfo.filter(item => /\bWinter\s+Semester\b/i.test(item.option.textContent));
  if (fallOptions.length === 0 && winterOptions.length === 0) return;

  const years = Array.from(new Map(
    optionInfo.filter(item => item.year).map(item => [item.year.key, item.year])
  ).values()).sort((a, b) => b.start - a.start);
  const latestYear = years[0]?.key || "all";

  const fieldset = courseSelect.closest("fieldset");
  if (!fieldset) return;
  const legend = fieldset.querySelector("legend");

  const filterBar = document.createElement("div");
  filterBar.id = FILTER_ID;
  filterBar.dataset.vtopUi = "";
  filterBar._vitCourseSelect = courseSelect;
  let userInteracted = false;
  Object.assign(filterBar.style, {
    display: "flex",
    alignItems: "center",
    gap: "12px 20px",
    padding: "8px 12px",
    margin: "8px 0 12px 0",
    borderRadius: "8px",
    flexWrap: "wrap",
  });

  const semesterGroup = document.createElement("div");
  semesterGroup.className = "vit-course-filter-group";
  semesterGroup.setAttribute("role", "group");
  semesterGroup.setAttribute("aria-label", "Semester");
  filterBar.appendChild(semesterGroup);

  const label = document.createElement("span");
  label.textContent = "Semester:";
  Object.assign(label.style, {
    fontSize: "13px",
    fontWeight: "600",
    color: "#64748b",
    margin: "0",
  });
  semesterGroup.appendChild(label);

  const buttons = [];
  let activeKey = lastActiveFilter;
  const BTN_BASE = {
    padding: "5px 14px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "500",
    cursor: "pointer",
    outline: "none",
    border: "1px solid #e2e8f0",
    backgroundColor: "transparent",
    color: "#475569",
    transition: "all 200ms ease",
    lineHeight: "1.4",
    height: "34px",
    letterSpacing: "0.01em",
  };
  const BTN_ACTIVE = {
    backgroundColor: "#3b82f6",
    color: "#ffffff",
    borderColor: "#3b82f6",
    fontWeight: "600",
  };
  const BTN_INACTIVE = {
    backgroundColor: "transparent",
    color: "#475569",
    borderColor: "#e2e8f0",
    fontWeight: "500",
  };

  const setActiveBtn = (key) => {
    activeKey = key;
    lastActiveFilter = key;
    buttons.forEach(({ btn, key: buttonKey }) => {
      Object.assign(btn.style, buttonKey === key ? BTN_ACTIVE : BTN_INACTIVE);
      btn.setAttribute("aria-pressed", String(buttonKey === key));
    });
  };

  const createBtn = (text, key) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = text;
    btn.dataset.semKey = key;
    Object.assign(btn.style, BTN_BASE);
    btn.addEventListener("mouseenter", () => {
      if (activeKey !== key) {
        btn.style.backgroundColor = "#f1f5f9";
        btn.style.borderColor = "#cbd5e1";
      }
    });
    btn.addEventListener("mouseleave", () => {
      if (activeKey !== key) Object.assign(btn.style, BTN_INACTIVE);
    });
    btn.addEventListener("click", () => {
      userInteracted = true;
      filterCourses(key, lastActiveYear);
    });
    semesterGroup.appendChild(btn);
    buttons.push({ btn, key });
  };

  createBtn("All", "all");
  if (fallOptions.length > 0) createBtn("Fall · " + fallOptions.length, "fall");
  if (winterOptions.length > 0) createBtn("Winter · " + winterOptions.length, "winter");

  const yearLabel = document.createElement("label");
  yearLabel.textContent = "Year:";
  yearLabel.htmlFor = "vit-ext-academic-year-filter";
  Object.assign(yearLabel.style, {
    fontSize: "13px",
    fontWeight: "600",
    color: "#64748b",
    margin: "0",
  });

  const yearSelect = document.createElement("select");
  yearSelect.id = "vit-ext-academic-year-filter";
  yearSelect.title = "Filter courses by academic year";
  Object.assign(yearSelect.style, {
    padding: "5px 28px 5px 10px",
    borderRadius: "20px",
    fontSize: "12px",
    cursor: "pointer",
    border: "1px solid #e2e8f0",
    backgroundColor: "transparent",
    color: "#475569",
    lineHeight: "1.4",
    height: "34px",
    width: "auto",
    minWidth: "132px",
    maxWidth: "100%",
    margin: "0",
    flex: "0 1 auto",
    boxSizing: "border-box",
  });
  const allYearsOption = document.createElement("option");
  allYearsOption.value = "all";
  allYearsOption.textContent = "All years";
  yearSelect.appendChild(allYearsOption);
  years.forEach(year => {
    const option = document.createElement("option");
    option.value = year.key;
    option.textContent = year.label;
    yearSelect.appendChild(option);
  });
  const initialYear = lastActiveYear === "latest" ? latestYear : lastActiveYear;
  yearSelect.value = [...yearSelect.options].some(option => option.value === initialYear) ? initialYear : latestYear;
  lastActiveYear = yearSelect.value;
  yearSelect.addEventListener("change", () => {
    userInteracted = true;
    filterCourses(lastActiveFilter, yearSelect.value);
  });
  // Pick the year first; the semester counts then reflect that year.
  const yearGroup = document.createElement("div");
  yearGroup.className = "vit-course-filter-group";
  yearGroup.append(yearLabel, yearSelect);
  filterBar.prepend(yearGroup);
  if (!document.getElementById("vit-ext-course-filter-styles")) {
    const style = document.createElement("style");
    style.id = "vit-ext-course-filter-styles";
    style.textContent = `
      #vit-ext-semester-filter .vit-course-filter-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      #vit-ext-semester-filter label { display: inline-block; flex: 0 0 auto; }
      #vit-ext-semester-filter select { vertical-align: middle; }
      #vit-ext-semester-filter select option { background: #fff; color: #334155; }
      #vit-ext-semester-filter :focus-visible { outline: 2px solid #3b82f6 !important; outline-offset: 3px; }
      html[data-vtop-dark=true] #vit-ext-semester-filter button[aria-pressed=true] { background: #1d4ed8 !important; color: #fff !important; }
      html[data-vtop-dark=true] #vit-ext-semester-filter button[aria-pressed=false] { color: #d5deec !important; border-color: #525966 !important; }
      html[data-vtop-dark=true] #vit-ext-semester-filter select,
      html[data-vtop-dark=true] #vit-ext-semester-filter select option { background: #1c2026 !important; color: #d5deec !important; border-color: #525966 !important; }
      @media (max-width: 600px) {
        #vit-ext-semester-filter { padding: 8px 0 !important; }
        #vit-ext-semester-filter .vit-course-filter-actions { margin-left: 0 !important; }
      }
    `;
    document.head.appendChild(style);
  }

  const badge = document.createElement("span");
  Object.assign(badge.style, {
    fontSize: "11px",
    color: "#94a3b8",
    fontWeight: "500",
  });
  const actions = document.createElement("div");
  actions.className = "vit-course-filter-group vit-course-filter-actions";
  actions.style.marginLeft = "auto";
  actions.appendChild(badge);
  filterBar.appendChild(actions);

  // Hide Detail toggle button — placed to the right of the badge
  const hideDetailBtn = document.createElement("button");
  hideDetailBtn.type = "button";
  hideDetailBtn.id = "vit-ext-hide-detail-btn";
  hideDetailBtn.textContent = "Hide Detail ▲";
  Object.assign(hideDetailBtn.style, {
    padding: "5px 14px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "500",
    cursor: "pointer",
    outline: "none",
    border: "1px solid #e2e8f0",
    backgroundColor: "transparent",
    color: "#475569",
    transition: "all 200ms ease",
    lineHeight: "1.4",
    height: "34px",
    letterSpacing: "0.01em",
  });
  hideDetailBtn.addEventListener("mouseenter", () => {
    hideDetailBtn.style.backgroundColor = "#f1f5f9";
    hideDetailBtn.style.borderColor = "#cbd5e1";
  });
  hideDetailBtn.addEventListener("mouseleave", () => {
    hideDetailBtn.style.backgroundColor = "transparent";
    hideDetailBtn.style.borderColor = "#e2e8f0";
  });

  if (chrome.storage?.sync) {
    chrome.storage.sync.get(["vitDetailHidden"], (result) => {
      if (result.vitDetailHidden) {
        hideDetailBtn.textContent = "Show Detail ▼";
        const fs = document.getElementById("courseAccordion")?.closest("fieldset");
        if (fs) fs.style.display = "none";
      }
    });
  }

  hideDetailBtn.addEventListener("click", () => {
    const detailFieldset = document.getElementById("courseAccordion")?.closest("fieldset");
    if (!detailFieldset) return;
    const nowHidden = detailFieldset.style.display === "none";
    detailFieldset.style.display = nowHidden ? "" : "none";
    hideDetailBtn.textContent = nowHidden ? "Hide Detail ▲" : "Show Detail ▼";
    if (chrome.storage?.sync) chrome.storage.sync.set({ vitDetailHidden: !nowHidden });
  });
  actions.appendChild(hideDetailBtn);

  const filterCourses = (key, yearKey, persist = true) => {
    const selectedValue = courseSelect.value || lastSelectedCourse;
    const selectedYear = yearKey === "latest" ? latestYear : yearKey;

    while (courseSelect.options.length > 0) courseSelect.remove(0);
    if (defaultOption) courseSelect.appendChild(defaultOption.cloneNode(true));

    const filtered = optionInfo.filter(({ option, year }) => {
      const matchesSemester = key === "all"
        || (key === "fall" && /\bFall\s+Semester\b/i.test(option.textContent))
        || (key === "winter" && /\bWinter\s+Semester\b/i.test(option.textContent));
      const matchesYear = selectedYear === "all" || (year && year.key === selectedYear);
      return matchesSemester && matchesYear;
    });
    filtered.forEach(({ option }) => courseSelect.appendChild(option.cloneNode(true)));

    if (selectedValue && [...courseSelect.options].some(option => option.value === selectedValue)) {
      courseSelect.value = selectedValue;
    } else {
      courseSelect.selectedIndex = 0;
    }

    setActiveBtn(key);
    lastSelectedCourse = courseSelect.value;
    lastActiveYear = selectedYear;
    yearSelect.value = selectedYear;
    const yearOptions = optionInfo.filter(({ year }) => selectedYear === "all" || (year && year.key === selectedYear));
    buttons.forEach(({ btn, key: buttonKey }) => {
      if (buttonKey === "all") {
        btn.textContent = "All · " + yearOptions.length;
      } else {
        const semesterName = buttonKey === "fall" ? "Fall" : "Winter";
        const count = yearOptions.filter(({ option }) => new RegExp(`\\b${semesterName}\\s+Semester\\b`, "i").test(option.textContent)).length;
        btn.textContent = `${semesterName} · ${count}`;
      }
    });
    badge.textContent = filtered.length + " courses";
    if (persist) saveCourseFilter();
  };

  if (legend) legend.insertAdjacentElement("afterend", filterBar);
  else fieldset.insertBefore(filterBar, fieldset.firstChild);

  // Newer academic year first, so older Fall/Winter courses are hidden until selected.
  filterCourses(lastActiveFilter, lastActiveYear === "latest" ? latestYear : lastActiveYear, false);

  courseSelect.addEventListener("change", () => {
    userInteracted = true;
    lastSelectedCourse = courseSelect.value;
    saveCourseFilter();
  });

  if (chrome.storage?.local) {
    const storageKey = getCourseFilterStorageKey();
    chrome.storage.local.get([storageKey, COURSE_FILTER_STORAGE_KEY], result => {
      if (!courseSelect.isConnected || userInteracted) return;
      const stored = result?.[storageKey] || result?.[COURSE_FILTER_STORAGE_KEY];
      if (!stored) {
        saveCourseFilter();
        return;
      }
      const storedSemester = ["all", "fall", "winter"].includes(stored.semester) ? stored.semester : "all";
      const storedYear = stored.year === "all" || years.some(year => year.key === stored.year) ? stored.year : latestYear;
      lastSelectedCourse = typeof stored.course === "string" ? stored.course : "";
      const previousValue = courseSelect.value;
      filterCourses(storedSemester, storedYear);
      if (courseSelect.value && courseSelect.value !== previousValue) {
        courseSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }
};

// Keep the Course Materials table useful for large course folders. VTOP creates
// this DataTable after the course detail arrives through AJAX, so this is called
// from the same observer as the semester filters.
const coursePageLengthApplied = new WeakSet();
const applyCourseMaterialsPageLength = () => {
  const lengthSelects = Array.from(document.querySelectorAll(".dataTables_length select, .dt-length select, select[name$='_length']"));
  lengthSelects.forEach(select => {
    if (coursePageLengthApplied.has(select)) return;
    const fieldset = select.closest("fieldset");
    const legend = fieldset?.querySelector("legend")?.textContent || "";
    const wrapper = select.closest(".dataTables_wrapper, .dt-container");
    const context = `${legend} ${wrapper?.parentElement?.textContent || ""}`;
    if (!/Course Materials/i.test(context)) return;

    if (![...select.options].some(option => option.value === "50")) {
      const option = document.createElement("option");
      option.value = "50";
      option.textContent = "50";
      select.appendChild(option);
    }

    coursePageLengthApplied.add(select);
    if (select.value !== "50") {
      select.value = "50";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // Dispatching a native change reaches DataTables in the page's own world.
    // Do this once so a later, explicit user choice is respected.
  });
};

chrome.runtime.onMessage.addListener((request) => {
  if (request.message === "course_page_change") {
    try {
      const loader = setInterval(function () {
        if (document.readyState !== "complete") return;
        clearInterval(loader);
        // gets the registration number
        if (
          document.getElementsByClassName(
            "navbar-text text-light small fw-bold"
          )[0] == undefined
        ) {
          reg_no =
            document
              .getElementsByClassName("VTopHeaderStyle")[0]
              .innerText.replace("(STUDENT)", "")
              .trim() || "";
        } else reg_no = document.getElementsByClassName("navbar-text text-light small fw-bold")[0].innerText.replace("(STUDENT)", "").trim() || "";
        if (!document.getElementsByName("download_all_u").length) {
          modify_page();
        }
      }, 500);
    } catch (error) { }
  }
});

// ── Persistent observer to detect Course Page appearing in the DOM ──
// This fires whenever the #courseId select element appears (initial Course Page load).
// It also re-applies the stored Detail hidden state whenever #courseAccordion is inserted
// (i.e. after the user selects a course and VTOP loads the Detail fieldset via AJAX).
(() => {
  let previousAccordion = null;
  VTopDOM.watch("#courseId, #courseAccordion, .dataTables_length, .dt-length, select[name$='_length']", () => {
    applyCourseMaterialsPageLength();
    const courseSelect = document.getElementById("courseId");
    let filterExists = document.getElementById("vit-ext-semester-filter");
    if (filterExists && filterExists._vitCourseSelect !== courseSelect) {
      filterExists.remove();
      filterExists = null;
    }
    if (courseSelect && !filterExists) {
      addSemesterFilter();
    }

    // Each time #courseAccordion freshly appears, re-apply the persisted hidden state
    const accordion = document.getElementById("courseAccordion");
    if (accordion) {
      if (accordion !== previousAccordion) {
        previousAccordion = accordion;
        chrome.storage.sync.get(["vitDetailHidden"], (result) => {
          if (result.vitDetailHidden) {
            const detailFieldset = accordion.closest("fieldset");
            if (detailFieldset) detailFieldset.style.display = "none";
            const btn = document.getElementById("vit-ext-hide-detail-btn");
            if (btn) btn.textContent = "Show Detail ▼";
          }
        });
      }
    } else {
      // Accordion was removed (course page reset / new course loading) — allow re-trigger
      previousAccordion = null;
    }
  });
})();

// ── Intercept .download-btn[data-fileid] clicks — fetch file ourselves ──
// VTOP uses a form POST to serve these files. Calling suggest() in
// onDeterminingFilename on a POST response causes Chrome to lose the response
// body (→ 0 KB). Instead we intercept the click, fetch the file with the
// correct POST params + credentials, create a blob URL, and trigger a named
// download entirely inside the content script.
(() => {
  if (document._vitDownloadCaptureAdded) return;
  document._vitDownloadCaptureAdded = true;

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("button.download-btn[data-fileid]");
    if (!btn) return;
    // _vitBypass flag lets the fallback re-click bypass our handler
    if (btn._vitBypass) { btn._vitBypass = false; return; }

    e.stopImmediatePropagation();
    e.preventDefault();

    const fileId = btn.dataset.fileid;

    // Navigate from the Download <td> backwards to get the Material Detail <td>.
    // Can't use cells[2] because Course Detail uses rowspan — some rows have fewer <td>s.
    const downloadTd = btn.closest("td");
    const uploadedByTd = downloadTd?.previousElementSibling;
    const materialTd = uploadedByTd?.previousElementSibling;
    // First <span> in the Material Detail cell contains the material title
    const rawName = materialTd?.querySelector("span")?.textContent?.trim() || "";
    const materialName = (rawName || "Material").replace(/[/:*?"<>|\\]/g, "_");

    const authorizedID = document.querySelector('input[name="authorizedID"]')?.value || "";
    const csrf = document.querySelector('input[name="_csrf"]')?.value || "";
    const x = new Date().toUTCString();

    const isVtopcc = window.location.href.includes("vtopcc");
    const base = isVtopcc ? "https://vtopcc.vit.ac.in" : "https://vtop.vit.ac.in";
    const endpoint = `${base}/vtop/content/downloadCourseMaterialFacultyPdf`;

    try {
      const body = new URLSearchParams({ fileId, authorizedID, _csrf: csrf, x });
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        credentials: "include",
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);

      const blob = await resp.blob();
      if (blob.size < 50) throw new Error("Empty response (size=" + blob.size + ")");

      // Derive extension from MIME type or Content-Disposition
      const mime = blob.type.toLowerCase();
      let ext = "";
      if (mime.includes("pdf")) ext = ".pdf";
      else if (mime.includes("presentationml") || mime.includes("powerpoint")) ext = ".pptx";
      else if (mime.includes("wordprocessingml") || mime.includes("msword")) ext = ".docx";
      else if (mime.includes("spreadsheetml") || mime.includes("ms-excel")) ext = ".xlsx";
      else if (mime.includes("zip")) ext = ".zip";
      else {
        const cd = resp.headers.get("content-disposition") || "";
        const cdMatch = cd.match(/filename[^;=\n]*=\s*["']?([^;"'\n]+)["']?/i);
        if (cdMatch) {
          const fn = cdMatch[1].trim();
          const di = fn.lastIndexOf(".");
          if (di > 0 && fn.length - di <= 7) ext = fn.substring(di);
        }
      }

      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = materialName + ext;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
    } catch (err) {
      console.warn("[VTop+] fetch download failed, falling back to VTOP handler:", err);
      // Tell background.js the material name so it can rename on onDeterminingFilename
      if (materialName && materialName !== "Material") {
        chrome.runtime.sendMessage({ message: "set-download-name", name: materialName });
      }
      btn._vitBypass = true;
      btn.click(); // re-dispatch; our handler skips due to _vitBypass
    }
  }, true); // capture phase
})();
