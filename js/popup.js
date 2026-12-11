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

  const syncSummary = async (force = false) => {
    refresh.disabled = true;
    status.textContent = "Syncing Student Grade History…";
    try {
      const isVTOP = tab => /^https?:\/\/(vtop|vtopcc)\.vit\.ac\.in\//.test(tab.url || "");
      let tabs = (await chrome.tabs.query({ currentWindow: true })).filter(isVTOP);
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
