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

const courseDownloadApi = globalThis.VTopCourseDownloads || {
  selectedEntries: entries => entries.filter(entry => entry.selected).map(entry => entry.link).filter(Boolean),
};

const MATERIAL_CHECKBOX_ATTRIBUTE = "data-vit-course-material-checkbox";
const loadingCourseForms = new WeakSet();

const getMaterialCheckboxes = () => Array.from(document.querySelectorAll(`input[${MATERIAL_CHECKBOX_ATTRIBUTE}]`));

const getCourseMaterialsFieldset = (scope = document) => Array.from(scope.querySelectorAll("fieldset")).find(fieldset =>
  /^Course Materials$/i.test(fieldset.querySelector("legend")?.textContent.trim() || "")
);

const setBulkDownloadStatus = (status, message, isError = false) => {
  if (!status?.isConnected) return;
  status.textContent = message;
  status.style.color = isError ? "#b91c1c" : "#64748b";
};

const updateMaterialSelectionControls = () => {
  const checkboxes = getMaterialCheckboxes();
  const selectedCount = checkboxes.filter(checkbox => checkbox.checked).length;
  const courseSelect = document.getElementById("courseId");
  const hasCourse = !courseSelect || (
    isRegisteredCourseOption(courseSelect.selectedOptions[0]) && !loadingCourseForms.has(courseSelect.form)
  );
  const master = document.getElementById("vit-course-material-select-all");
  const count = document.getElementById("vit-course-material-selection-count");
  const downloadSelected = document.getElementById("vit-course-download-selected");
  if (master) {
    master.checked = checkboxes.length > 0 && selectedCount === checkboxes.length;
    master.indeterminate = selectedCount > 0 && selectedCount < checkboxes.length;
    master.disabled = !hasCourse || checkboxes.length === 0;
  }
  if (count) count.textContent = `${selectedCount} selected`;
  if (downloadSelected) downloadSelected.disabled = !hasCourse || selectedCount === 0;
};

const addMaterialCheckbox = (element, kind) => {
  if (!element || element.dataset.vitMaterialEnhanced === "true") return;

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "check-input";
  checkbox.setAttribute(MATERIAL_CHECKBOX_ATTRIBUTE, "");
  checkbox.setAttribute("aria-label", `Select ${element.dataset.vitOriginalTitle || element.textContent.trim() || "course material"}`);
  checkbox.style.cssText = "width:16px;height:16px;margin-right:6px;vertical-align:middle;cursor:pointer;accent-color:#2563eb;";
  checkbox._vitMaterialElement = element;
  checkbox._vitMaterialKind = kind;
  checkbox.addEventListener("change", updateMaterialSelectionControls);

  element.parentNode?.insertBefore(checkbox, element);
  element.dataset.vitMaterialEnhanced = "true";
};

const enhanceMaterialSelection = () => {
  const referenceMaterials = Array.from(document.querySelectorAll(".btn-link"))
    .filter(material => !material.innerHTML.includes("Web Material"));
  referenceMaterials.forEach(material => addMaterialCheckbox(material, "reference"));

  document.querySelectorAll("button.download-btn[data-fileid]").forEach(button => {
    addMaterialCheckbox(button, "faculty");
  });

  updateMaterialSelectionControls();
};

const getSelectedMaterialEntries = () => {
  const entries = getMaterialCheckboxes().map(checkbox => ({
    selected: checkbox.checked,
    link: {
      element: checkbox._vitMaterialElement,
      kind: checkbox._vitMaterialKind,
    },
  }));
  return courseDownloadApi.selectedEntries(entries);
};

const downloadSelectedMaterials = async () => {
  const status = document.getElementById("vit-course-material-status");
  const courseSelect = document.getElementById("courseId");
  const activeCourse = courseSelect?.selectedOptions[0];
  const isCurrentCourse = () => status?.isConnected && (!courseSelect || (
    courseSelect.isConnected && courseSelect.selectedOptions[0] === activeCourse
  ));
  const selectedMaterials = getSelectedMaterialEntries();
  if (selectedMaterials.length === 0) {
    setBulkDownloadStatus(status, "Select at least one course material first.", true);
    return;
  }

  const referenceLinks = selectedMaterials
    .filter(material => material.kind === "reference")
    .map((material, index) => get_link_details(material.element, index))
    .filter(link => link.url);
  const facultyButtons = selectedMaterials
    .filter(material => material.kind === "faculty")
    .map(material => material.element)
    .filter(Boolean);
  const materialCount = referenceLinks.length + facultyButtons.length;
  if (materialCount === 0) {
    setBulkDownloadStatus(status, "The selected materials have no downloadable files.", true);
    return;
  }

  if (referenceLinks.length > 0) {
    let course = "";
    let faculty_slot = "";
    try {
      ({ course, faculty_slot } = course_details());
    } catch (error) {
      console.warn("[VTop+] Could not read legacy course details", error);
    }
    trigger_download({
      link_data: referenceLinks,
      course,
      faculty_slot,
      module_wise: moduleWise,
      bulk: selectedMaterials.length > 1,
    });
  }

  let failedFacultyDownloads = 0;
  for (let index = 0; index < facultyButtons.length; index += 1) {
    if (!isCurrentCourse()) return;
    setBulkDownloadStatus(status, `Downloading ${index + 1} of ${materialCount} materials…`);
    const downloaded = await downloadCourseMaterial(facultyButtons[index]);
    if (!downloaded) failedFacultyDownloads += 1;
  }

  if (!isCurrentCourse()) return;
  if (failedFacultyDownloads > 0) {
    setBulkDownloadStatus(status, `${materialCount - failedFacultyDownloads} downloaded; ${failedFacultyDownloads} failed.`, true);
  } else {
    setBulkDownloadStatus(status, `${materialCount} material${materialCount === 1 ? "" : "s"} queued for download.`);
  }
};

const addMaterialSelectionControls = (footer) => {
  if (!footer || document.getElementById("vit-course-download-controls")) return;

  const controls = document.createElement("div");
  controls.id = "vit-course-download-controls";
  controls.dataset.vtopUi = "";
  controls.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 2px;";

  const masterLabel = document.createElement("label");
  masterLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;cursor:pointer;";
  const master = document.createElement("input");
  master.type = "checkbox";
  master.id = "vit-course-material-select-all";
  master.setAttribute("aria-label", "Select all course materials");
  master.style.cssText = "width:16px;height:16px;cursor:pointer;accent-color:#2563eb;";
  master.addEventListener("change", () => {
    getMaterialCheckboxes().forEach(checkbox => { checkbox.checked = master.checked; });
    updateMaterialSelectionControls();
  });
  masterLabel.append(master, document.createTextNode("Select all materials"));

  const count = document.createElement("span");
  count.id = "vit-course-material-selection-count";
  count.style.cssText = "font-size:12px;color:#64748b;";

  const status = document.createElement("span");
  status.id = "vit-course-material-status";
  status.setAttribute("role", "status");
  status.style.cssText = "font-size:12px;";

  const downloadSelected = document.createElement("button");
  downloadSelected.type = "button";
  downloadSelected.id = "vit-course-download-selected";
  downloadSelected.className = "btn btn-primary";
  downloadSelected.textContent = "Download selected files";
  downloadSelected.style.cssText = "padding:3px 16px;font-size:13px;margin-left:5px;";
  downloadSelected.addEventListener("click", downloadSelectedMaterials);

  controls.append(masterLabel, count, downloadSelected, status);
  const legend = footer.querySelector("legend");
  if (legend) legend.insertAdjacentElement("afterend", controls);
  else footer.prepend(controls);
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

  if (targetElement && !targetElement.querySelector("[data-vit-module-toggle]")) {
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
    toggleCheckbox.setAttribute("data-vit-module-toggle", "");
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
    if (elem.dataset.vitDownloadHandler === "true") return;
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
    elem.dataset.vitDownloadHandler = "true";
  });

  // Save original material title before overwriting with index tooltip
  for (let i = 0; i < ref_material.length; i++) {
    if (!ref_material[i].dataset.vitOriginalTitle) {
      ref_material[i].dataset.vitOriginalTitle = ref_material[i].getAttribute("title") || ref_material[i].innerText.trim() || "";
    }
    ref_material[i].setAttribute("title", i + 1);
  }
  enhanceMaterialSelection();

  /* Add selection and bulk-download controls to the current materials layout. */
  let footer = document.getElementsByClassName("form-group col-md-4")[2];
  const materialsFieldset = getCourseMaterialsFieldset();
  const controlHost = materialsFieldset || footer;
  if (!controlHost) return;
  if (footer) footer.className = "form-group col-md-6";
  addMaterialSelectionControls(controlHost);
  updateMaterialSelectionControls();
};

// ── Semester Filter for Course Dropdown ──
let lastActiveFilter = "all";
let lastActiveYear = "latest";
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
    [getCourseFilterStorageKey()]: { semester: lastActiveFilter, year: lastActiveYear },
  });
};

// VTOP's blockGUI uses this element before submitting the native course request.
document.addEventListener("change", ({ target }) => {
  if (!target.matches?.("select#courseId") || !target.getAttribute("onchange")?.includes("getCourseDetail(")) return;
  if (!target.selectedOptions[0]?.dataset.courseid || document.getElementById("popup")) return;

  const popup = document.createElement("div");
  popup.id = "popup";
  popup.style.display = "none";
  popup.textContent = "Loading course…";
  document.body.appendChild(popup);
}, true);

const isRegisteredCourseOption = option => Boolean(option?.dataset.courseid || option?.value);

const hideClearedCoursePanels = (courseSelect) => {
  if (isRegisteredCourseOption(courseSelect.selectedOptions[0]) || !courseSelect.form) return;
  const materials = getCourseMaterialsFieldset(courseSelect.form);
  const details = courseSelect.form.querySelector("#courseAccordion")?.closest("fieldset");
  // The blank option sends no request, so VTOP leaves the last course's panels in place.
  if (materials) materials.hidden = true;
  if (details) details.hidden = true;
};

const addSemesterFilter = (courseSelect, startFresh) => {
  const FILTER_ID = "vit-ext-semester-filter";

  const allOptions = Array.from(courseSelect.options);
  const defaultOption = allOptions.find(option => !isRegisteredCourseOption(option));
  const courseOptions = allOptions.filter(isRegisteredCourseOption);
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
  let filterChanged = false;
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
      filterChanged = true;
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
    filterChanged = true;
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
    const selection = courseSelect.selectedOptions[0];
    const selectedYear = yearKey === "all" || years.some(year => year.key === yearKey) ? yearKey : latestYear;

    const filtered = optionInfo.filter(({ option, year }) => {
      const matchesSemester = key === "all"
        || (key === "fall" && /\bFall\s+Semester\b/i.test(option.textContent))
        || (key === "winter" && /\bWinter\s+Semester\b/i.test(option.textContent));
      const matchesYear = selectedYear === "all" || (year && year.key === selectedYear);
      return matchesSemester && matchesYear;
    });
    const visibleOptions = filtered.map(({ option }) => option);
    // VTOP keeps showing this course until another registration is requested.
    if (courseOptions.includes(selection) && !visibleOptions.includes(selection)) visibleOptions.unshift(selection);
    if (defaultOption) visibleOptions.unshift(defaultOption);
    courseSelect.replaceChildren(...visibleOptions);
    courseSelect.selectedIndex = visibleOptions.indexOf(selection || defaultOption);

    setActiveBtn(key);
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

  if (startFresh) courseSelect.selectedIndex = defaultOption?.index ?? -1;
  filterCourses(lastActiveFilter, lastActiveYear, false);
  hideClearedCoursePanels(courseSelect);
  updateMaterialSelectionControls();

  courseSelect.addEventListener("change", () => {
    hideClearedCoursePanels(courseSelect);
    if (isRegisteredCourseOption(courseSelect.selectedOptions[0]) && courseSelect.form && courseSelect.getAttribute("onchange")?.includes("getCourseDetail(")) {
      loadingCourseForms.add(courseSelect.form);
      const materials = getCourseMaterialsFieldset(courseSelect.form);
      if (materials) materials.inert = true;
    }
    getMaterialCheckboxes().forEach(checkbox => { checkbox.checked = false; });
    updateMaterialSelectionControls();
    setBulkDownloadStatus(document.getElementById("vit-course-material-status"), "");
  }, { capture: true });

  if (chrome.storage?.local) {
    const storageKey = getCourseFilterStorageKey();
    chrome.storage.local.get([storageKey, COURSE_FILTER_STORAGE_KEY], result => {
      if (!courseSelect.isConnected || filterChanged) return;
      const stored = result?.[storageKey] || result?.[COURSE_FILTER_STORAGE_KEY];
      if (!stored) return;
      const storedSemester = ["all", "fall", "winter"].includes(stored.semester) ? stored.semester : "all";
      filterCourses(storedSemester, stored.year, false);
      if (!result?.[storageKey] || Object.hasOwn(stored, "course")) saveCourseFilter();
    });
  }
  return true;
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
        modify_page();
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
  let previousCourseView = null;
  VTopDOM.watch("#courseId, #courseAccordion, .dataTables_length, .dt-length, select[name$='_length'], .btn-link, button.download-btn[data-fileid]", () => {
    applyCourseMaterialsPageLength();
    const courseSelect = document.getElementById("courseId");
    if (courseSelect || document.getElementById("CoursePageLectureDetail")) modify_page();
    let filterExists = document.getElementById("vit-ext-semester-filter");
    if (filterExists && filterExists._vitCourseSelect !== courseSelect) {
      filterExists.remove();
      filterExists = null;
    }
    if (!courseSelect) {
      previousCourseView = null;
    } else if (!filterExists) {
      const courseView = courseSelect.form?.id || "";
      if (addSemesterFilter(courseSelect, previousCourseView !== courseView)) previousCourseView = courseView;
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
const getFacultyMaterialName = (btn) => {
  const downloadTd = btn.closest("td");
  const uploadedByTd = downloadTd?.previousElementSibling;
  const materialTd = uploadedByTd?.previousElementSibling;
  const rawName = materialTd?.querySelector("span")?.textContent?.trim() || "";
  return (rawName || "Material").replace(/[/:*?"<>|\\]/g, "_");
};

const fetchCourseMaterial = async (btn) => {
  const fileId = btn.dataset.fileid;
  const materialName = getFacultyMaterialName(btn);
  const authorizedID = document.querySelector('input[name="authorizedID"]')?.value || "";
  const csrf = document.querySelector('input[name="_csrf"]')?.value || "";
  const form = document.getElementById("courseMaterialstudentfileDown");
  const endpoint = new URL(
    form?.getAttribute("action") || "/vtop/downloadCourseMaterialFacultyPdf",
    window.location.href,
  ).href;

  const body = new URLSearchParams({ fileId, authorizedID, _csrf: csrf });
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    credentials: "include",
  });
  if (!resp.ok) throw new Error("HTTP " + resp.status);

  const blob = await resp.blob();
  if (blob.size < 50) throw new Error("Empty response (size=" + blob.size + ")");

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
  const anchor = document.createElement("a");
  anchor.href = objUrl;
  anchor.download = materialName + ext;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
};

const downloadCourseMaterial = async (btn) => {
  try {
    await fetchCourseMaterial(btn);
    return true;
  } catch (err) {
    if (!btn.isConnected) return false;
    console.warn("[VTop+] fetch download failed, falling back to VTOP handler:", err);
    const materialName = getFacultyMaterialName(btn);
    if (materialName && materialName !== "Material") {
      chrome.runtime.sendMessage({ message: "set-download-name", name: materialName });
    }
    btn._vitBypass = true;
    btn.click();
    return true;
  }
};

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

    await downloadCourseMaterial(btn);
  }, true); // capture phase
})();
