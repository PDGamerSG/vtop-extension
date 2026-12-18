(() => {
  "use strict";
  let summary = null;
  let hidden = false;
  let scope = null;
  const value = document.getElementById("cgpa-value");
  const credits = document.getElementById("cgpa-credits");
  const status = document.getElementById("cgpa-status");
  const refresh = document.getElementById("refresh-cgpa");
  const toggle = document.getElementById("toggle-cgpa");
  document.getElementById("extension-version").textContent = `v${chrome.runtime.getManifest().version}`;

  const render = () => {
    value.textContent = hidden ? "••••" : summary ? summary.cgpa.toFixed(2) : "—";
    credits.textContent = summary && !hidden ? `${summary.creditsEarned} credits earned · ${summary.creditsRegistered} registered` : "";
    toggle.textContent = hidden ? "Show" : "Hide";
    toggle.setAttribute("aria-label", hidden ? "Show CGPA" : "Hide CGPA");
    toggle.setAttribute("aria-pressed", String(hidden));
  };
  const acceptSummary = (data, { error = "", stale = false } = {}) => {
    summary = data;
    scope = `vtopAcademicSummary:${data.host}:${data.studentId}`;
    render();
    const date = new Date(data.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const source = stale || error ? "Saved Grade History" : "Student Grade History";
    status.textContent = `${source} · Synced ${date}${error ? ` · ${error}` : ""}`;
  };

  const marks = document.getElementById("marks-summary");
  const courses = document.getElementById("marks-courses");
  const showMarks = async tab => {
    // Never display another tab's marks or reuse the Grade History cache.
    const results = await chrome.tabs.sendMessage(tab.id, { message: "get-visible-marks" });
    if (!Array.isArray(results) || !results.length) return;
    for (const { course, title, type, maximum, weight, scored, weighted, classAverage } of results) {
      const section = document.createElement("section");
      const heading = document.createElement("h2");
      heading.textContent = [course, title, type].filter(Boolean).join(" · ");
      const totals = document.createElement("p");
      totals.textContent = `Score ${scored.toFixed(2)}/${maximum.toFixed(2)} · Weighted ${weighted.toFixed(2)}/${weight.toFixed(2)}`;
      const lost = document.createElement("p");
      lost.textContent = `Lost weightage ${(weight - weighted).toFixed(2)}`;
      if (Number.isFinite(classAverage)) lost.textContent += ` · Class average ${classAverage.toFixed(2)}`;
      section.append(heading, totals, lost);
      if (weight === 60 && /theory|lab|online|soft/i.test(type)) {
        const theory = /theory/i.test(type);
        const required = theory ? Math.max(40, (50 - weighted) * 2.5) : Math.max(0, 50 - weighted);
        const estimate = document.createElement("p");
        estimate.textContent = required === 0 ? "Estimated passing threshold met"
          : `Estimated FAT minimum ${required.toFixed(2)}${theory ? " / 100" : ""}`;
        if (required > (theory ? 40 : 0)) estimate.className = "marks-warning";
        section.append(estimate);
      }
      courses.append(section);
    }
    marks.hidden = false;
  };

  const syncSummary = async (force = false) => {
    refresh.disabled = true;
    status.textContent = "Syncing Student Grade History…";
    try {
      const isVTOP = tab => /^https?:\/\/(vtop|vtopcc)\.vit\.ac\.in\//.test(tab.url || "");
      let tabs = (await chrome.tabs.query({ currentWindow: true })).filter(isVTOP);
      const active = tabs.find(tab => tab.active);
      if (active && !force) showMarks(active).catch(error => console.warn("VTop+ could not read visible marks", error));
      if (!tabs.length) tabs = (await chrome.tabs.query({})).filter(isVTOP);
      tabs.sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
      if (tabs.length) {
        const response = await chrome.tabs.sendMessage(tabs[0].id, { message: "get-academic-summary", refresh: force });
        if (response?.summary) acceptSummary(response.summary, response);
        else { summary = null; render(); status.textContent = response?.error || "Open Student Grade History to sync your CGPA."; }
      } else {
        const saved = await chrome.storage.local.get("vtopLastAcademicScope");
        const key = saved.vtopLastAcademicScope;
        const data = key ? (await chrome.storage.local.get(key))[key] : null;
        if (data) { acceptSummary(data); status.textContent += " · Saved, open VTOP to refresh"; }
        else status.textContent = "Sign in to VTOP and open Student Grade History to sync your CGPA.";
      }
    } catch (_) {
      status.textContent = "Reload your VTOP tab, then refresh to sync Grade History.";
    } finally {
      refresh.disabled = false;
    }
  };

  toggle.addEventListener("click", () => {
    hidden = !hidden;
    chrome.storage.sync.set({ vtopHideCGPA: hidden });
    render();
  });
  refresh.addEventListener("click", () => syncSummary(true));
  document.getElementById("open-calculator").addEventListener("click", () => {
    chrome.runtime.sendMessage({ message: "open-gpa-calculator" });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && scope && changes[scope]?.newValue) acceptSummary(changes[scope].newValue);
  });
  chrome.storage.sync.get(["vtopHideCGPA", "vtopDarkMode"], prefs => {
    hidden = Boolean(prefs.vtopHideCGPA);
    document.documentElement.dataset.theme = prefs.vtopDarkMode ? "dark" : "light";
    render();
    syncSummary();
  });
})();
