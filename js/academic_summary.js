// The final Grade History summary is the source of truth, rather than the
// dashboard's sometimes older CGPA. Academic data stays in local storage.
(() => {
  "use strict";
  const studentId = () => {
    const value = document.querySelector('input[name="authorizedID"]')?.value;
    if (value) return value.trim();
    return document.querySelector(".navbar-text, .VTopHeaderStyle, #navbarDropdown")?.textContent.match(/\b\d{2}[A-Z]{2,5}\d{3,6}\b/i)?.[0] || "";
  };
  const storageKey = () => `vtopAcademicSummary:${location.hostname}:${studentId()}`;
  let lastSignature = "";
  let pendingRefresh = null;

  const parseSummary = (doc) => {
    for (const table of [...doc.querySelectorAll("table")].reverse()) {
      const rows = [...table.rows];
      const headerIndex = rows.findIndex(row => {
        const labels = [...row.cells].map(cell => cell.textContent.trim().toLowerCase());
        return labels.includes("cgpa") && labels.includes("credits registered") && labels.includes("credits earned");
      });
      if (headerIndex < 0) continue;
      const labels = [...rows[headerIndex].cells].map(cell => cell.textContent.trim().toLowerCase());
      const row = rows[headerIndex + 1];
      if (!row) continue;
      const read = (label) => {
        const text = row.cells[labels.indexOf(label)]?.textContent.trim();
        return text && /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
      };
      const cgpa = read("cgpa");
      const creditsRegistered = read("credits registered");
      const creditsEarned = read("credits earned");
      if (Number.isFinite(cgpa) && cgpa <= 10 && Number.isFinite(creditsRegistered) && Number.isFinite(creditsEarned)) {
        return { cgpa, creditsRegistered, creditsEarned };
      }
    }
    return null;
  };

  const saveSummary = async (values) => {
    const id = studentId();
    if (!id || !values) return null;
    const summary = { ...values, studentId: id, host: location.hostname, updatedAt: Date.now(), source: "grade-history" };
    const key = storageKey();
    const signature = JSON.stringify([key, values]);
    if (signature !== lastSignature) {
      lastSignature = signature;
      await chrome.storage.local.set({ [key]: summary, vtopLastAcademicScope: key });
    }
    return summary;
  };

  const refreshSummary = async () => {
    const current = parseSummary(document);
    if (current) return saveSummary(current);
    const link = [...document.querySelectorAll("a[data-url]")].find(a => /StudentGradeHistory\b/i.test(a.dataset.url));
    if (!link || !studentId()) throw new Error("Sign in to VTOP to sync Grade History.");
    const endpoint = new URL(link.dataset.url, `${location.origin}/vtop/`);
    if (endpoint.origin !== location.origin) throw new Error("Grade History is unavailable.");
    const csrf = [...document.querySelectorAll('input[name="_csrf"]')].map(input => input.value).find(Boolean);
    const body = new URLSearchParams({ authorizedID: studentId(), x: new Date().toUTCString() });
    if (csrf) body.set("_csrf", csrf);
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest" },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Could not load Grade History. Try again.");
    const values = parseSummary(new DOMParser().parseFromString(await response.text(), "text/html"));
    if (!values) throw new Error("Open Student Grade History once to sync your CGPA.");
    return saveSummary(values);
  };

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.message !== "get-academic-summary") return;
    (async () => {
      if (!studentId()) return { error: "Sign in to VTOP to sync your CGPA." };
      const key = storageKey();
      const saved = (await chrome.storage.local.get(key))[key];
      if (saved && !request.refresh) return { summary: saved };
      if (!pendingRefresh) pendingRefresh = refreshSummary().finally(() => { pendingRefresh = null; });
      return { summary: await pendingRefresh };
    })().then(sendResponse).catch(error => sendResponse({ error: error.message }));
    return true;
  });

  let debounce;
  new MutationObserver(() => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const values = parseSummary(document);
      if (values) saveSummary(values).catch(console.warn);
    }, 300);
  }).observe(document.body, { childList: true, subtree: true });
  const values = parseSummary(document);
  if (values) saveSummary(values).catch(console.warn);
})();
