// The final Grade History summary is the source of truth, rather than the
// dashboard's sometimes older CGPA. Academic data stays in local storage.
(() => {
  "use strict";
  const extension = globalThis.browser ?? chrome;
  const studentId = () => {
    return document.querySelector("#authorizedIDX")?.value?.trim()
      || document.querySelector('input[name="authorizedID"]')?.value?.trim()
      || document.querySelector(".navbar-text, .VTopHeaderStyle, #navbarDropdown")?.textContent.match(/\b\d{2}[A-Z]{2,5}\d{3,6}\b/i)?.[0]
      || "";
  };
  const storageKey = id => `vtopAcademicSummary:${location.hostname}:${id}`;
  const signedOut = () => ({ signedIn: false, summary: null, error: "Sign in to VTOP to sync Grade History." });
  const changedAccount = () => studentId()
    ? { signedIn: true, summary: null, error: "The VTOP account changed. Refresh to import its grades." }
    : signedOut();
  const pendingRefreshes = new Map();
  let lastSignature = "";

  const parseSummary = (tables) => {
    for (const table of [...tables].reverse()) {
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
      if (Number.isFinite(cgpa) && cgpa >= 0 && cgpa <= 10 && Number.isFinite(creditsRegistered) && creditsRegistered >= 0 && Number.isFinite(creditsEarned) && creditsEarned >= 0) {
        return { cgpa, creditsRegistered, creditsEarned };
      }
    }
    return null;
  };

  const saveSummary = async (values, id, refreshed = false) => {
    if (!id || !values || id !== studentId()) return null;
    const summary = { ...values, studentId: id, host: location.hostname, updatedAt: Date.now(), source: "grade-history" };
    const key = storageKey(id);
    const signature = JSON.stringify([key, values]);
    if (refreshed || signature !== lastSignature) {
      lastSignature = signature;
      await extension.storage.local.set({ [key]: summary, vtopLastAcademicScope: key });
    }
    return summary;
  };

  const refreshSummary = async id => {
    const link = [...document.querySelectorAll("a[data-url]")].find(a => /StudentGradeHistory\b/i.test(a.dataset.url));
    // The Vellore route is also available before its menu finishes loading.
    const route = link?.dataset.url || (location.hostname === "vtop.vit.ac.in" ? "examinations/examGradeView/StudentGradeHistory" : "");
    if (!route) throw new Error("Grade History is unavailable on this VTOP page.");
    const endpoint = new URL(route, `${location.origin}/vtop/`);
    if (endpoint.origin !== location.origin) throw new Error("Grade History is unavailable.");
    const csrf = document.querySelector('#menuForm input[name="_csrf"]')?.value
      || document.querySelector('meta[name="_csrf"]')?.content
      || [...document.querySelectorAll('input[name="_csrf"]')].map(input => input.value).find(Boolean);
    const body = new URLSearchParams({ authorizedID: id, verifyMenu: "true", nocache: String(Date.now()) });
    if (location.hostname === "vtopcc.vit.ac.in") body.set("x", new Date().toUTCString());
    if (csrf) body.set("_csrf", csrf);
    const winImage = document.querySelector("#winImage")?.value;
    if (winImage !== undefined) body.set("winImage", winImage);
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "text/html, */*; q=0.01",
      },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 231 || response.status === 401) return null;
    if (!response.ok) throw new Error("Could not load Grade History. Try again.");
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const values = parseSummary(page.querySelectorAll("table"));
    if (!values && page.querySelector('input[type="password"]')) return null;
    if (!values) throw new Error("Open Student Grade History once to sync your CGPA.");
    return saveSummary(values, id, true);
  };

  extension.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.message !== "get-academic-summary") return;
    const id = studentId();
    (async () => {
      if (!id) return signedOut();
      const current = parseSummary(document.querySelectorAll("table"));
      const key = storageKey(id);
      const saved = (await extension.storage.local.get(key))[key];
      if (id !== studentId()) return changedAccount();
      // Opening the planner uses a 15-minute cache. An explicit refresh always
      // fetches again; simply browsing VTOP never starts a background request.
      const maxAge = Number.isFinite(request.maxAge) ? Math.max(0, request.maxAge) : Infinity;
      if (!request.refresh) {
        if (current) return { signedIn: true, summary: await saveSummary(current, id) };
        if (saved && Date.now() - saved.updatedAt < maxAge) return { signedIn: true, summary: saved };
      }
      if (!pendingRefreshes.has(key)) {
        pendingRefreshes.set(key, refreshSummary(id).finally(() => { pendingRefreshes.delete(key); }));
      }
      try {
        const summary = await pendingRefreshes.get(key);
        return summary ? { signedIn: true, summary } : signedOut();
      } catch (error) {
        if (id !== studentId()) return changedAccount();
        const summary = current ? await saveSummary(current, id) : saved || null;
        return { signedIn: true, summary, error: error.message, stale: Boolean(summary) };
      }
    })().then(response => sendResponse(id === studentId() ? response : changedAccount()))
      .catch(error => sendResponse(id === studentId() ? { signedIn: Boolean(id), summary: null, error: error.message } : changedAccount()));
    return true;
  });

  VTopDOM.watch("table", tables => {
    const values = parseSummary(tables);
    if (values) saveSummary(values, studentId()).catch(console.warn);
  });
})();
