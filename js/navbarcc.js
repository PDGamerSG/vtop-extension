// ============================================================
// VTop+ Navbar for VTOPCC + Dark Mode toggle
// ============================================================

let isDarkModeActiveCC = false;

const applyDarkModeCC = () => {
  isDarkModeActiveCC = true;
  document.documentElement.dataset.vtopDark = "true";
  DarkReader.enable({
    brightness: 100,
    contrast: 90,
    sepia: 10
  });
  setTimeout(() => {
    let el = document.getElementById("vit-ext-dark-override");
    if (!el) {
      el = document.createElement("style");
      el.id = "vit-ext-dark-override";
      document.head.appendChild(el);
    }
    el.textContent = `
      /* 100xdevs-style neutral dark */
      body, html { background: #0d0d0d !important; color: #e8e8e8 !important; }
      nav.navbar, .navbar { background: #111111 !important; border-bottom: 1px solid rgba(255,255,255,0.06) !important; box-shadow: none !important; }
      .card { background: #161616 !important; border-color: rgba(255,255,255,0.08) !important; box-shadow: none !important; }
      .card-header { background: #1c1c1c !important; border-color: rgba(255,255,255,0.06) !important; }
      thead th { background: #1c1c1c !important; color: #777 !important; border-color: rgba(255,255,255,0.05) !important; }
      tbody tr:nth-child(even) { background-color: #141414 !important; }
      tbody tr:nth-child(odd) { background-color: #111111 !important; }
      tbody td { color: #ccc !important; border-color: rgba(255,255,255,0.04) !important; }
      .form-control, select, .form-select { background: #1c1c1c !important; color: #e8e8e8 !important; border-color: rgba(255,255,255,0.12) !important; }
      .btn-primary { background: transparent !important; border: 1px solid rgba(255,255,255,0.2) !important; color: #e8e8e8 !important; box-shadow: none !important; }
      .btn-primary:hover { background: rgba(255,255,255,0.06) !important; }
      .btn { box-shadow: none !important; }
    `;
  }, 150);
};

const removeDarkModeCC = () => {
  isDarkModeActiveCC = false;
  document.documentElement.dataset.vtopDark = "false";
  DarkReader.disable();
  const el = document.getElementById("vit-ext-dark-override");
  if (el) el.remove();
};

const toggleDarkModeCC = () => {
  if (isDarkModeActiveCC) {
    removeDarkModeCC();
    chrome.storage.sync.set({ vtopDarkMode: false });
    updateDarkToggleIconCC(false);
  } else {
    applyDarkModeCC();
    chrome.storage.sync.set({ vtopDarkMode: true });
    updateDarkToggleIconCC(true);
  }
};

const updateDarkToggleIconCC = (isDark) => {
  const btn = document.getElementById("vtop-dark-toggle-cc");
  if (btn) {
    btn.title = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";
    btn.innerHTML = isDark
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e8e8e8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="position:relative; top:1px;"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="#e8e8e8" stroke="none" style="position:relative; top:1px;"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  }
};

// Apply dark mode on load if preference is set
chrome.storage.sync.get(["vtopDarkMode"], (result) => {
  if (result.vtopDarkMode && window.location.hostname === "vtopcc.vit.ac.in") {
    applyDarkModeCC();
  }
});

// ---- VTOPCC Navbar ----

let nav_barcc = () => {
  if (document.URL.match("vtopcc") != null) {
    // Avoid duplicates
    if (document.getElementById("vtop-navbar-cc")) return;

    const isDark = isDarkModeActiveCC;

    const navItems = [
      { label: "Marks View", url: "examinations/StudentMarkView", id: "EXM0011" },
      { label: "Class Attendance", url: "academics/common/StudentAttendance", id: "ACD0042" },
      { label: "Course Page", url: "academics/common/StudentCoursePage", id: "ACD0045" },
      { label: "DA Upload", url: "examinations/StudentDA", id: "EXM0017" },
      { label: "Time Table", url: "academics/common/StudentTimeTable", id: "ACD0034" },
      { label: "Academic Calendar", url: "academics/common/CalendarPreview", id: "ACD0128" },
    ];

    const span = document.createElement("div");
    span.id = "vtop-navbar-cc";
    span.className = "navbar-brand";
    span.style.paddingTop = "20px";
    span.style.display = "flex";
    span.style.alignItems = "center";
    span.style.overflowX = "auto";
    span.style.webkitOverflowScrolling = "touch";
    span.style.scrollbarWidth = "none";

    VTopNavigation.installPins(span, navItems);

    // Dark mode toggle button
    const darkToggleBtn = document.createElement("button");
    darkToggleBtn.id = "vtop-dark-toggle-cc";
    darkToggleBtn.type = "button";
    darkToggleBtn.title = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";
    Object.assign(darkToggleBtn.style, {
      background: "transparent",
      border: "none",
      boxShadow: "none",
      whiteSpace: "nowrap",
      padding: "4px 8px",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      cursor: "pointer",
      outline: "none",
      transition: "all 0.2s ease",
      marginLeft: "15px",
      height: "32px",
    });

    darkToggleBtn.innerHTML = isDark
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e8e8e8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="position:relative; top:1px;"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="#e8e8e8" stroke="none" style="position:relative; top:1px;"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';

    span.appendChild(darkToggleBtn);

    document.getElementsByClassName("navbar-header")[0].insertAdjacentElement("beforeend", span);

    // Attach dark mode toggle handler
    darkToggleBtn.addEventListener("click", toggleDarkModeCC);
  }
};

chrome.runtime.onMessage.addListener((request) => {
  if (request.message === "vtopcc_nav_bar") {
    try {
      nav_barcc();
    } catch (error) { }
  }
});
