(() => {
  "use strict";
  const KEY = "vtopGPAPlanner";
  const extension = globalThis.browser ?? chrome;
  const $ = id => document.getElementById(id);
  let state = { mode: "vtop", semesters: [{ gpa: "", credits: "" }], manualCGPA: "", manualCredits: "", target: "9", nextCredits: "" };
  let official = null;
  let officialStatus = "Connecting to VTOP Grade History…";
  let saveTimer = null;
  let importing = false;
  let initialized = false;
  const modeSelect = $("calculation-mode");
  const isSummary = () => state.mode === "summary" || state.mode === "vtop";

  const read = () => {
    state.semesters = [...document.querySelectorAll(".semester-row")].map(row => ({
      gpa: row.querySelector("[data-gpa]").value,
      credits: row.querySelector("[data-credits]").value,
    }));
    if (state.mode === "summary") {
      state.manualCGPA = $("current-cgpa").value;
      state.manualCredits = $("completed-credits").value;
    }
    state.target = $("target-cgpa").value;
    state.nextCredits = $("next-credits").value;
  };
  const saveNow = () => {
    clearTimeout(saveTimer);
    if (!initialized) return;
    extension.storage.local.set({ [KEY]: state }).catch(console.warn);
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
  const renderOfficialStatus = () => {
    const totals = official && state.mode !== "vtop"
      ? ` · ${official.cgpa.toFixed(2)} CGPA · ${official.creditsRegistered} credits registered`
      : "";
    const earned = totals && Number.isFinite(official.creditsEarned) ? ` · ${official.creditsEarned} credits earned` : "";
    $("official-status").textContent = officialStatus + totals + earned;
  };
  const updateMode = () => {
    const summary = isSummary();
    const automatic = state.mode === "vtop";
    $("semester-inputs").hidden = summary;
    $("summary-inputs").hidden = !summary;
    $("summary-inputs").dataset.automatic = String(automatic);
    $("next-credits-field").hidden = state.mode === "equal";
    $("current-cgpa").readOnly = automatic;
    $("completed-credits").readOnly = automatic;
    $("current-cgpa").value = automatic ? (official?.cgpa.toFixed(2) ?? "") : state.manualCGPA;
    $("completed-credits").value = automatic ? (official?.creditsRegistered ?? "") : state.manualCredits;
    $("earned-credits-field").hidden = !automatic;
    $("earned-credits").value = official?.creditsEarned ?? "";
    $("use-official").hidden = !official || automatic;
    renderOfficialStatus();
    document.querySelectorAll(".semester-credits").forEach(field => { field.hidden = state.mode !== "credits"; });
    $("mode-help").textContent = state.mode === "equal"
      ? "Quick estimate: each semester has equal weight. Use credits if semester credit loads differ."
      : automatic ? "Your official CGPA and credit totals load automatically from Grade History."
        : summary ? "Enter your current CGPA and registered credits, or switch to automatic import."
        : "Enter the GPA-counting credits for each semester. Non-graded courses do not count.";
  };
  const calculate = showError => {
    const error = $("calculation-error");
    error.hidden = true;
    try {
      let semesters;
      if (state.mode === "vtop") semesters = [{ gpa: official?.cgpa, credits: official?.creditsRegistered }];
      else if (state.mode === "summary") semesters = [{ gpa: state.manualCGPA, credits: state.manualCredits }];
      else semesters = state.semesters.map(semester => ({ gpa: semester.gpa, credits: state.mode === "equal" ? 1 : semester.credits }));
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
  $("gpa-form").addEventListener("input", event => {
    if (event.target !== modeSelect) { read(); persist(); calculate(false); }
  });
  const changeMode = mode => {
    read();
    modeSelect.value = state.mode = mode;
    updateMode(); persist(); calculate(false);
  };
  modeSelect.addEventListener("change", () => changeMode(modeSelect.value));
  $("gpa-form").addEventListener("submit", event => { event.preventDefault(); read(); persist(); calculate(true); });
  $("use-official").addEventListener("click", () => changeMode("vtop"));

  const sourceId = Number(new URLSearchParams(location.search).get("tab"));
  const linkedToVtop = Number.isInteger(sourceId) && sourceId > 0;
  const isVtopTab = tab => /^https?:\/\/(vtop|vtopcc)\.vit\.ac\.in\/vtop(?:[/?#]|$)/.test(tab?.url || "");
  const tabOrder = (a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || (b.lastAccessed || 0) - (a.lastAccessed || 0);

  const findVtopTabs = async () => {
    if (linkedToVtop) {
      const source = await extension.tabs.get(sourceId).catch(() => null);
      return isVtopTab(source) ? [source] : [];
    }
    const [nearby, all] = await Promise.all([extension.tabs.query({ currentWindow: true }), extension.tabs.query({})]);
    const tabs = [...nearby.sort(tabOrder), ...all.sort(tabOrder)].filter(isVtopTab);
    return tabs.filter((tab, index) => tabs.findIndex(candidate => candidate.id === tab.id) === index);
  };

  const requestGrades = async (force) => {
    let response = { error: linkedToVtop
      ? "Open the calculator again from your signed-in VTOP tab."
      : "Open a signed-in VTOP tab to refresh." };
    for (const tab of await findVtopTabs()) {
      try {
        const result = await extension.tabs.sendMessage(tab.id, { message: "get-academic-summary", refresh: force, maxAge: 15 * 60 * 1000 });
        if (result?.summary || result?.signedIn === true) return result;
        if (result?.error) response = result;
      } catch {
        if (response.signedIn !== false) response = { error: "Could not connect to VTOP. Reload your signed-in VTOP tab, then refresh." };
      }
    }

    if (!linkedToVtop && response.signedIn !== false) {
      const { vtopLastAcademicScope: scope } = await extension.storage.local.get("vtopLastAcademicScope");
      if (scope) return { ...response, summary: (await extension.storage.local.get(scope))[scope], stale: true };
    }
    return response;
  };

  const importGrades = async (force = false) => {
    if (importing) return;
    importing = true;
    $("refresh-grades").disabled = true;
    officialStatus = "Importing from VTOP Grade History…";
    renderOfficialStatus();
    try {
      const response = await requestGrades(force);
      const summary = response.summary;
      official = Number.isFinite(summary?.cgpa) && Number.isFinite(summary.creditsRegistered) ? summary : null;
      if (official) {
        const source = response.stale ? "Saved Grade History" : "Imported from Grade History";
        officialStatus = `${source} · ${official.studentId} · ${new Date(official.updatedAt).toLocaleString()}${response.error ? `. ${response.error}` : ""}`;
      } else {
        officialStatus = response.error || "Open Student Grade History in VTOP, then refresh.";
      }
    } catch {
      official = null;
      officialStatus = "Could not connect to VTOP. Reload your signed-in VTOP tab, then refresh.";
    } finally {
      updateMode();
      calculate(false);
      importing = false;
      $("refresh-grades").disabled = false;
    }
  };
  $("refresh-grades").addEventListener("click", () => importGrades(true));

  (async () => {
    const prefs = await extension.storage.sync.get("vtopDarkMode");
    document.documentElement.dataset.theme = prefs.vtopDarkMode ? "dark" : "light";
    const saved = await extension.storage.local.get(KEY);
    const stored = saved[KEY];
    if (stored && ["vtop", "equal", "credits", "summary"].includes(stored.mode) && Array.isArray(stored.semesters) && stored.semesters.length) {
      const { currentCGPA, completedCredits, ...draft } = stored;
      if (stored.mode !== "vtop") {
        state.manualCGPA = currentCGPA ?? "";
        state.manualCredits = completedCredits ?? "";
      }
      state = { ...state, ...draft };
      if (state.mode === "equal" && state.semesters.every(semester => String(semester.gpa).trim() === "")) state.mode = "vtop";
    }
    modeSelect.value = state.mode;
    $("target-cgpa").value = state.target;
    $("next-credits").value = state.nextCredits;
    renderRows();
    calculate(false);
    initialized = true;
    await importGrades();
  })();
})();
