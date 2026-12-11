(() => {
  "use strict";
  const KEY = "vtopGPAPlanner";
  const $ = id => document.getElementById(id);
  let state = { mode: "vtop", semesters: [{ gpa: "", credits: "" }], currentCGPA: "", completedCredits: "", target: "9", nextCredits: "" };
  let official = null;
  let saveTimer = null;
  let importing = false;
  const isSummary = () => state.mode === "summary" || state.mode === "vtop";

  const read = () => {
    state.mode = $("calculation-mode").value;
    state.semesters = [...document.querySelectorAll(".semester-row")].map(row => ({
      gpa: row.querySelector("[data-gpa]").value,
      credits: row.querySelector("[data-credits]").value,
    }));
    state.currentCGPA = $("current-cgpa").value;
    state.completedCredits = $("completed-credits").value;
    state.target = $("target-cgpa").value;
    state.nextCredits = $("next-credits").value;
  };
  const saveNow = () => {
    clearTimeout(saveTimer);
    chrome.storage.local.set({ [KEY]: state }).catch(console.warn);
  };
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 250);
  };
  window.addEventListener("pagehide", saveNow);
  const renderRows = () => {
    $("semester-rows").replaceChildren();
    state.semesters.forEach((semester, index) => {
      const row = document.createElement("div");
      row.className = "semester-row";
      row.innerHTML = `<label class="field-label" for="semester-gpa-${index}">Semester ${index + 1} GPA<input id="semester-gpa-${index}" data-gpa type="number" min="0" max="10" step="0.01" inputmode="decimal" placeholder="0–10"></label>
        <label class="field-label semester-credits" for="semester-credits-${index}">Credits<input id="semester-credits-${index}" data-credits type="number" min="0.01" max="1000" step="0.5" inputmode="decimal" placeholder="e.g. 24"></label>
        <button class="remove-semester text-button" type="button" aria-label="Remove semester ${index + 1}">×</button>`;
      row.querySelector("[data-gpa]").value = semester.gpa;
      row.querySelector("[data-credits]").value = semester.credits;
      const remove = row.querySelector("button");
      remove.disabled = state.semesters.length === 1;
      remove.addEventListener("click", () => {
        read();
        state.semesters.splice(index, 1);
        renderRows();
        persist();
        calculate(false);
        document.querySelector("[data-gpa]").focus();
      });
      $("semester-rows").appendChild(row);
    });
    updateMode();
  };
  const updateMode = () => {
    const summary = isSummary();
    $("semester-inputs").hidden = summary;
    $("summary-inputs").hidden = !summary;
    $("next-credits-field").hidden = state.mode === "equal";
    $("current-cgpa").readOnly = state.mode === "vtop";
    $("completed-credits").readOnly = state.mode === "vtop";
    $("use-official").hidden = !official || state.mode === "vtop";
    document.querySelectorAll(".semester-credits").forEach(field => { field.hidden = state.mode !== "credits"; });
    $("mode-help").textContent = state.mode === "equal"
      ? "Quick estimate: each semester has equal weight. Use credits if semester credit loads differ."
      : state.mode === "vtop" ? "Your official CGPA and registered credits are imported automatically from Grade History."
        : summary ? "Enter your current CGPA and registered credits, or switch to automatic import."
        : "Enter the GPA-counting credits for each semester. Non-graded courses do not count.";
  };
  const calculate = showError => {
    const error = $("calculation-error");
    error.hidden = true;
    try {
      const semesters = isSummary()
        ? [{ gpa: state.currentCGPA, credits: state.completedCredits }]
        : state.semesters.map(semester => ({ gpa: semester.gpa, credits: state.mode === "equal" ? 1 : semester.credits }));
      const plan = VTopGPA.calculatePlan({ semesters, target: state.target, nextCredits: state.mode === "equal" ? 1 : state.nextCredits });
      $("plan-result").dataset.status = plan.status;
      $("result-details").hidden = false;
      $("current-result").textContent = plan.currentCGPA.toFixed(2);
      $("maximum-result").textContent = plan.maxCGPA.toFixed(2);
      $("result-label").textContent = plan.status === "unreachable" ? "TARGET NEEDS MORE TIME" : "GPA NEEDED NEXT SEMESTER";
      $("required-gpa").textContent = plan.status === "unreachable" ? "Above 10" : plan.recommendedGPA.toFixed(2);
      $("result-message").textContent = plan.status === "unreachable"
        ? `A ${Number(state.target).toFixed(2)} CGPA is beyond reach next semester. A perfect 10 would bring you to ${plan.maxCGPA.toFixed(2)}.`
        : plan.status === "already-secured"
          ? "Your target is already secured mathematically, even with a 0 next semester. Course pass requirements still apply."
          : `Aim for at least ${plan.recommendedGPA.toFixed(2)} next semester to reach an overall CGPA of ${Number(state.target).toFixed(2)}.`;
    } catch (issue) {
      $("plan-result").dataset.status = "empty";
      $("required-gpa").textContent = "—";
      $("result-label").textContent = "YOUR NEXT SEMESTER";
      $("result-message").textContent = "Complete your grades and target to see your plan.";
      $("result-details").hidden = true;
      if (showError) {
        error.textContent = isSummary()
          ? issue.message.replace("Semester 1 GPA", "Current CGPA").replace("Semester 1 credits", "Completed credits")
          : issue.message;
        error.hidden = false;
      }
    }
  };

  $("add-semester").addEventListener("click", () => {
    read();
    state.semesters.push({ gpa: "", credits: "" });
    renderRows();
    persist();
    calculate(false);
    [...document.querySelectorAll("[data-gpa]")].at(-1).focus();
  });
  $("gpa-form").addEventListener("input", () => { read(); persist(); calculate(false); });
  $("calculation-mode").addEventListener("change", () => {
    read();
    if (state.mode === "vtop") applyOfficial();
    updateMode(); persist(); calculate(false);
  });
  $("gpa-form").addEventListener("submit", event => { event.preventDefault(); read(); persist(); calculate(true); });
  const applyOfficial = () => {
    if (!official || state.mode !== "vtop") return;
    $("current-cgpa").value = official.cgpa;
    $("completed-credits").value = official.creditsRegistered;
    read(); persist(); calculate(false);
  };
  $("use-official").addEventListener("click", () => {
    $("calculation-mode").value = state.mode = "vtop";
    applyOfficial(); updateMode();
  });

  const findVtopTab = async () => {
    const valid = tab => /^https?:\/\/(vtop|vtopcc)\.vit\.ac\.in\/vtop(?:\/|$)/.test(tab?.url || "");
    const sourceId = Number(new URLSearchParams(location.search).get("tab"));
    if (Number.isInteger(sourceId) && sourceId > 0) {
      try { const source = await chrome.tabs.get(sourceId); if (valid(source)) return source; }
      catch { /* The originating VTOP tab may have been closed. */ }
    }
    const nearby = (await chrome.tabs.query({ currentWindow: true })).filter(valid);
    const tabs = nearby.length ? nearby : (await chrome.tabs.query({})).filter(valid);
    return tabs.sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
  };

  const importGrades = async (force = false) => {
    if (importing) return;
    importing = true;
    $("refresh-grades").disabled = true;
    $("official-status").textContent = "Importing from VTOP Grade History…";
    try {
      const tab = await findVtopTab();
      let response;
      if (tab) {
        response = await chrome.tabs.sendMessage(tab.id, { message: "get-academic-summary", refresh: force, maxAge: 15 * 60 * 1000 });
      } else {
        const scope = (await chrome.storage.local.get("vtopLastAcademicScope")).vtopLastAcademicScope;
        response = { summary: scope ? (await chrome.storage.local.get(scope))[scope] : null, stale: true,
          error: "Open a signed-in VTOP tab to refresh." };
      }
      official = response?.summary || null;
      if (official) {
        applyOfficial(); updateMode();
        const source = response.stale ? "Saved Grade History" : "Imported from Grade History";
        $("official-status").textContent = `${source} · ${official.studentId} · ${official.cgpa.toFixed(2)} CGPA · ${official.creditsRegistered} credits · ${new Date(official.updatedAt).toLocaleString()}${response.error ? `. ${response.error}` : ""}`;
      } else {
        $("official-status").textContent = response?.error || "Open Student Grade History in VTOP, then refresh. Manual modes are also available.";
      }
    } catch {
      $("official-status").textContent = "Could not connect to VTOP. Reload your signed-in VTOP tab, then refresh, or choose a manual mode.";
    } finally {
      importing = false;
      $("refresh-grades").disabled = false;
    }
  };
  $("refresh-grades").addEventListener("click", () => importGrades(true));

  (async () => {
    const prefs = await chrome.storage.sync.get("vtopDarkMode");
    document.documentElement.dataset.theme = prefs.vtopDarkMode ? "dark" : "light";
    const saved = await chrome.storage.local.get(KEY);
    const stored = saved[KEY];
    if (stored && ["vtop", "equal", "credits", "summary"].includes(stored.mode) && Array.isArray(stored.semesters) && stored.semesters.length) {
      state = { ...state, ...stored };
      if (state.mode === "equal" && state.semesters.every(semester => String(semester.gpa).trim() === "")) state.mode = "vtop";
    }
    // Automatic values always come from the selected VTOP account's cache or
    // fresh response; a planner draft must not supply another account's grades.
    if (state.mode === "vtop") { state.currentCGPA = ""; state.completedCredits = ""; }
    $("calculation-mode").value = state.mode;
    $("current-cgpa").value = state.currentCGPA;
    $("completed-credits").value = state.completedCredits;
    $("target-cgpa").value = state.target;
    $("next-credits").value = state.nextCredits;
    renderRows();
    calculate(false);
    await importGrades();
  })();
})();
