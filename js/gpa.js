(() => {
  "use strict";
  const KEY = "vtopGPAPlanner";
  const $ = id => document.getElementById(id);
  let state = { mode: "equal", semesters: [{ gpa: "", credits: "" }], currentCGPA: "", completedCredits: "", target: "9", nextCredits: "" };
  let official = null;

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
  const persist = () => chrome.storage.local.set({ [KEY]: state });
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
    const summary = state.mode === "summary";
    $("semester-inputs").hidden = summary;
    $("summary-inputs").hidden = !summary;
    $("next-credits-field").hidden = state.mode === "equal";
    document.querySelectorAll(".semester-credits").forEach(field => { field.hidden = state.mode !== "credits"; });
    $("mode-help").textContent = state.mode === "equal"
      ? "Quick estimate: each semester has equal weight. Use credits if semester credit loads differ."
      : summary ? "Use the CGPA and Credits Registered from the final CGPA Details table in Student Grade History."
        : "Enter the GPA-counting credits for each semester. Non-graded courses do not count.";
  };
  const calculate = showError => {
    const error = $("calculation-error");
    error.hidden = true;
    try {
      const semesters = state.mode === "summary"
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
        error.textContent = state.mode === "summary"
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
  $("calculation-mode").addEventListener("change", () => { read(); updateMode(); persist(); calculate(false); });
  $("gpa-form").addEventListener("submit", event => { event.preventDefault(); read(); persist(); calculate(true); });
  $("use-official").addEventListener("click", () => {
    if (!official) return;
    $("current-cgpa").value = official.cgpa;
    $("completed-credits").value = official.creditsRegistered;
    read(); persist(); calculate(false);
  });

  (async () => {
    const prefs = await chrome.storage.sync.get("vtopDarkMode");
    document.documentElement.dataset.theme = prefs.vtopDarkMode ? "dark" : "light";
    const saved = await chrome.storage.local.get([KEY, "vtopLastAcademicScope"]);
    const stored = saved[KEY];
    if (stored && ["equal", "credits", "summary"].includes(stored.mode) && Array.isArray(stored.semesters) && stored.semesters.length) {
      state = { ...state, ...stored };
    }
    $("calculation-mode").value = state.mode;
    $("current-cgpa").value = state.currentCGPA;
    $("completed-credits").value = state.completedCredits;
    $("target-cgpa").value = state.target;
    $("next-credits").value = state.nextCredits;
    renderRows();
    calculate(false);
    if (saved.vtopLastAcademicScope) {
      official = (await chrome.storage.local.get(saved.vtopLastAcademicScope))[saved.vtopLastAcademicScope];
      if (official) {
        $("use-official").disabled = false;
        $("official-status").textContent = `Available from Student Grade History · ${official.studentId} · ${new Date(official.updatedAt).toLocaleDateString()}`;
      }
    }
  })();
})();
