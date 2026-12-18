// Keep all of VTOP's marks markup intact. Only summarize visible marks.
(() => {
  "use strict";

  // The hidden legacy wrapper can precede the active semester view.
  const selector = ":is(#b5-pagewrapper, #page-wrapper) table.customTable-level1";
  const blocked = () => /unauthorized\s+browser\s+extension\s+detected/i.test(document.body.innerText);
  const visible = element => element?.getClientRects().length > 0
    && getComputedStyle(element).visibility === "visible";
  const number = cell => {
    if (!visible(cell)) return NaN;
    const text = cell.innerText.trim();
    return /^\d+(?:\.\d+)?%?$/.test(text) ? parseFloat(text) : NaN;
  };

  const summarize = table => {
    if (table.tFoot) return null;
    const subject = table.closest("tr.tableContent")?.previousElementSibling;
    if (!subject?.matches("tr.tableContent") || subject.cells.length < 5 || !visible(subject)) return null;
    const header = subject.closest("table").querySelector("tr.tableHeader");
    const labels = Array.from(header?.cells || [], cell => cell.innerText.trim().toLowerCase());
    const field = (name, fallback) => {
      const index = labels.indexOf(name);
      const cell = subject.cells[index < 0 ? fallback : index];
      return visible(cell) ? cell.innerText.trim() : "";
    };
    const type = field("course type", 4);
    const course = field("course code", 1);
    const title = field("course title", 2);
    // Some VTOP tables have a Remark column where others show Class Average.
    const columns = Array.from(table.querySelector("tr.tableHeader-level1")?.cells || [],
      cell => cell.innerText.trim().replace(/\s+/g, " "));
    const indices = [/^max(?:imum)?\.? marks?$/i, /^weightage\s*%$/i, /^scored marks?$/i, /^weightage marks?$/i]
      .map(pattern => columns.findIndex(label => pattern.test(label)));
    const titleIndex = columns.findIndex(label => /^marks? title$/i.test(label));
    if (indices.includes(-1) || titleIndex < 0) return null;
    const averageIndex = columns.findIndex(label => /^class\s*(average|avg)\.?$/i.test(label));
    let maximum = 0, weight = 0, scored = 0, weighted = 0;
    let classAverage = averageIndex < 0 ? null : 0;
    for (const row of table.rows) {
      if (/^(grand\s+)?total\s*:?$/i.test(row.cells[titleIndex]?.textContent.trim())) return null;
      if (!row.matches(".tableContent-level1")) continue;
      // Only skip section headings. A highlighted assessment still counts.
      if (row.cells.length === 1 && row.cells[0].colSpan > 1) continue;
      if (!visible(row)) return null;
      const [max, percent, score, equivalent] = indices.map(index => number(row.cells[index]));
      // A missing score is not a zero. Avoid presenting partial results as totals.
      if (![max, percent, score, equivalent].every(Number.isFinite)) return null;
      maximum += max;
      weight += percent;
      scored += score;
      weighted += equivalent;
      if (averageIndex >= 0) classAverage += number(row.cells[averageIndex]);
    }
    if (!maximum || !weight) return null;
    const summary = { course, title, type, maximum, weight, scored, weighted,
      classAverage: Number.isFinite(classAverage) ? classAverage : null };
    return { table, columns, indices, titleIndex, averageIndex, summary };
  };

  const readMarks = () => {
    const tables = [...document.querySelectorAll(selector)].filter(visible);
    if (!tables.length || blocked()) return [];
    return tables.map(summarize).filter(Boolean);
  };

  // VTOP owns the entire results subtree. Reserve space with a margin and
  // lay out the extension's read-only totals against the original columns.
  const layer = document.createElement("div");
  layer.dataset.vtopUi = "marks-totals";
  const style = document.createElement("style");
  style.textContent = `
    @media screen {
      ${selector} { margin-bottom: 36px !important; }
    }
    [data-vtop-ui="marks-totals"] {
      position: fixed; inset: 0; pointer-events: none; z-index: 1; overflow: hidden;
    }
    [data-vtop-ui="marks-totals"] table {
      position: absolute; top: 0; left: 0; display: block; border: 0; margin: 0; padding: 0;
      color: var(--vtop-text, #183552); background: var(--vtop-raised, #edf4fc);
      font: 600 14px/1.2 system-ui, sans-serif; font-variant-numeric: tabular-nums;
    }
    [data-vtop-ui="marks-totals"] tbody { display: block; }
    [data-vtop-ui="marks-totals"] tr { display: grid; height: 35px; }
    [data-vtop-ui="marks-totals"] :is(th,td) {
      display: flex; align-items: center; box-sizing: border-box;
      border: 1px solid var(--vtop-border, #c6d6e6); border-top: 0; border-left: 0;
      padding: 0 5px; min-width: 0; overflow: hidden; font: inherit; text-align: left;
    }
    [data-vtop-ui="marks-totals"] td:first-child { border-left: 1px solid var(--vtop-border, #c6d6e6); }
    [data-vtop-ui="marks-totals"] :is(th,.weighted) { color: var(--vtop-accent, #174ea6); font-weight: 700; }
    @media print { [data-vtop-ui="marks-totals"] { display:none; } }
  `;

  const createTotal = ({ table, columns, indices, titleIndex, averageIndex, summary }) => {
    const { course, type, maximum, weight, scored, weighted, classAverage } = summary;
    const values = columns.map(() => "");
    values[titleIndex] = weight.toFixed(2) === "100.00" ? "Total" : "Total so far";
    [maximum, weight, scored, weighted].forEach((value, i) => {
      values[indices[i]] = value.toFixed(2);
    });
    if (classAverage !== null) values[averageIndex] = classAverage.toFixed(2);
    const total = document.createElement("table");
    total.setAttribute("aria-label", `VTop+ totals for ${course} ${type}`);
    const row = total.createTBody().insertRow();
    values.forEach((value, i) => {
      const cell = document.createElement(i === titleIndex ? "th" : "td");
      if (i === titleIndex) cell.scope = "row";
      if (i === indices[3]) cell.className = "weighted";
      if (value) cell.setAttribute("aria-label", `${columns[i]} ${value}`);
      cell.textContent = value;
      row.append(cell);
    });
    layer.append(total);
    return { table, total, row, header: table.querySelector("tr.tableHeader-level1") };
  };

  let entries = [];
  let frame = 0;
  const layout = () => {
    frame = 0;
    if (!entries.length) return;
    const { table } = entries[0];
    const wrapper = table.closest("#b5-pagewrapper, #page-wrapper");
    const container = table.closest("#fixedTableContainer");
    // Clip to both scrollports so a row never floats over the toolbar.
    let top = 0, left = 0, right = innerWidth, bottom = innerHeight;
    for (const el of [wrapper, container]) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      top = Math.max(top, rect.top + el.clientTop);
      left = Math.max(left, rect.left + el.clientLeft);
      right = Math.min(right, rect.left + el.clientLeft + el.clientWidth);
      bottom = Math.min(bottom, rect.top + el.clientTop + el.clientHeight);
    }
    const positions = entries.map(({ table, header }) => {
      const rect = table.getBoundingClientRect();
      const widths = [...header.cells].map(cell => cell.getBoundingClientRect().width);
      return { rect, widths };
    });
    layer.style.clipPath = `inset(${top}px ${innerWidth-right}px ${innerHeight-bottom}px ${left}px)`;
    entries.forEach(({ total, row }, i) => {
      const { rect, widths } = positions[i];
      total.style.transform = `translate(${rect.left}px, ${rect.bottom}px)`;
      row.style.gridTemplateColumns = widths.map(width => `${width}px`).join(" ");
    });
  };
  const scheduleLayout = () => {
    if (!frame) frame = requestAnimationFrame(layout);
  };
  const sizes = new ResizeObserver(scheduleLayout);
  const refresh = () => {
    const results = readMarks();
    sizes.disconnect();
    document.removeEventListener("scroll", scheduleLayout, true);
    window.removeEventListener("resize", scheduleLayout);
    layer.replaceChildren();
    entries = results.map(createTotal);
    if (!entries.length) {
      layer.remove();
      style.remove();
      return;
    }
    if (!layer.isConnected) {
      document.head.append(style);
      document.body.append(layer);
    }
    entries.forEach(({ table }) => sizes.observe(table));
    sizes.observe(results[0].table.closest("#b5-pagewrapper, #page-wrapper"));
    document.addEventListener("scroll", scheduleLayout, { capture: true, passive: true });
    window.addEventListener("resize", scheduleLayout);
    scheduleLayout();
  };
  // A semester can be revealed without inserting a table. Also clear our
  // totals if VTOP displays a warning outside the content wrappers.
  const visibility = new MutationObserver(records => {
    if (records.some(record => record.type === "attributes"
      || record.target.closest?.('[role="alert"]')
      || [...record.addedNodes, ...record.removedNodes].some(node =>
        node.matches?.('[role="alert"]') || node.querySelector?.('[role="alert"]')))) refresh();
  });
  VTopDOM.watch("table.customTable-level1", () => {
    visibility.disconnect();
    refresh();
    if (!document.querySelector(selector)) return;
    visibility.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  });

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request.message !== "get-visible-marks") return;
    sendResponse(readMarks().map(result => result.summary));
  });
})();
