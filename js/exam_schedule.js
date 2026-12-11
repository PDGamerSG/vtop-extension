/**
 * VTop+ — Exam Schedule Beautifier
 * Parses the VTOP exam schedule table and renders a clean, table-based view.
 */

(() => {
	const MARKER_ID = "vit-ext-exam-schedule";
	const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
	const seatText = cell => (cell?.textContent.trim() || "").replace(/^[-—]+$/, "");

	// ── 1. Parse the existing exam schedule table ──────────────────────
	const parseExamSchedule = () => {
		const container = document.getElementById("fixedTableContainer");
		if (!container) return null;

		const table = container.querySelector("table.customTable");
		if (!table) return null;

		const rows = Array.from(table.querySelectorAll("tr"));
		const sections = {}; // { "FAT": [...], "CAT1": [...], "CAT2": [...] }
		let currentSection = null;

		for (const row of rows) {
			// Section header row
			const panelHead = row.querySelector("td.panelHead-secondary");
			if (panelHead) {
				currentSection = panelHead.textContent.trim();
				sections[currentSection] = [];
				continue;
			}

			// Skip table header rows
			if (row.classList.contains("tableHeader")) continue;

			// Data row
			if (!currentSection) continue;
			const cells = Array.from(row.querySelectorAll("td"));
			if (cells.length < 10) continue;

			const sNo = cells[0]?.textContent?.trim();
			if (!sNo || isNaN(parseInt(sNo))) continue; // skip non-data rows

			const entry = {
				sNo:          parseInt(sNo),
				courseCode:   cells[1]?.textContent?.trim() || "",
				courseTitle:  cells[2]?.textContent?.trim() || "",
				courseType:   cells[3]?.textContent?.trim() || "",
				classId:      cells[4]?.textContent?.trim() || "",
				slot:         cells[5]?.textContent?.trim() || "",
				examDate:     cells[6]?.textContent?.trim() || "",
				examSession:  cells[7]?.textContent?.trim() || "",
				reportTime:   cells[8]?.textContent?.trim() || "",
				examTime:     cells[9]?.textContent?.trim() || "",
				venue:        seatText(cells[10]),
				seatLocation: seatText(cells[11]),
				seatNo:       seatText(cells[12]),
			};
			sections[currentSection].push(entry);
		}

		return sections;
	};

	// ── 2. Parse date string to Date object ──────────────────────────────
	const parseDate = (dateStr) => {
		const value = VTopExamSort.dateValue(dateStr);
		return value === null ? null : new Date(value);
	};

	// ── 3. Format countdown to a date ───────────────────────────────────
	const getCountdown = (dateStr) => {
		const d = parseDate(dateStr);
		if (!d) return null;
		const now = new Date();
		now.setHours(0, 0, 0, 0);
		d.setHours(0, 0, 0, 0);
		const diff = Math.round((d - now) / (1000 * 60 * 60 * 24));
		if (diff < 0) return null;
		if (diff === 0) return "Today";
		if (diff === 1) return "Tomorrow";
		return `${diff} days`;
	};

	// ── 4. Session label ─────────────────────────────────────────────────
	const sessionLabel = (s) => {
		if (!s) return "";
		if (s.startsWith("FN")) return "Forenoon";
		if (s.startsWith("AN")) return "Afternoon";
		return s;
	};

	// ── 5. Check if all exams in a section are past ─────────────────────
	const isSectionDone = (exams) => {
		const now = new Date(); now.setHours(0, 0, 0, 0);
		const withDate = exams.filter(e => e.examDate);
		if (withDate.length === 0) return false;
		return withDate.every(e => {
			const d = parseDate(e.examDate);
			return d && d < now;
		});
	};

	// ── 6. Render the beautified table view ──────────────────────────────
	const renderExamSchedule = (sections) => {
		const wrapper = document.createElement("div");
		wrapper.id = MARKER_ID;
		wrapper.dataset.vtopUi = "";

		const style = document.createElement("style");
		style.textContent = `
			#${MARKER_ID} {
				font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
				margin: 16px 0 24px;
			}
			/* Filter tabs */
			#${MARKER_ID} .es-tabs {
				display: flex;
				align-items: center;
				gap: 4px;
				margin-bottom: 16px;
				flex-wrap: wrap;
				border-bottom: 1px solid #e2e8f0;
				padding-bottom: 0;
			}
			#${MARKER_ID} .es-tab {
				display: inline-flex;
				align-items: center;
				gap: 6px;
				padding: 7px 14px;
				font-size: 13px;
				font-weight: 500;
				color: #64748b;
				cursor: pointer;
				border: none;
				background: transparent;
				border-bottom: 2px solid transparent;
				margin-bottom: -1px;
				transition: color 0.15s, border-color 0.15s;
				white-space: nowrap;
			}
			#${MARKER_ID} .es-tab:hover { color: #0f172a; }
			#${MARKER_ID} .es-tab.active { color: #0f172a; font-weight: 600; border-bottom-color: #3b82f6; }
			#${MARKER_ID} .es-tab.active.fat-tab { border-bottom-color: #ef4444; }
			#${MARKER_ID} .es-tab.active.cat2-tab { border-bottom-color: #f97316; }
			#${MARKER_ID} .es-tab.active.cat1-tab { border-bottom-color: #3b82f6; }
			#${MARKER_ID} .es-tab-count {
				display: inline-flex;
				align-items: center;
				justify-content: center;
				min-width: 18px;
				height: 18px;
				padding: 0 5px;
				font-size: 10px;
				font-weight: 700;
				border-radius: 9px;
				background: #f1f5f9;
				color: #64748b;
			}
			#${MARKER_ID} .es-tab.fat-tab .es-tab-count { background: #fef2f2; color: #b91c1c; }
			#${MARKER_ID} .es-tab.cat2-tab .es-tab-count { background: #fff7ed; color: #c2410c; }
			#${MARKER_ID} .es-tab.cat1-tab .es-tab-count { background: #eff6ff; color: #1d4ed8; }
			#${MARKER_ID} .es-tab-done {
				font-size: 10px;
				color: #22c55e;
			}
			/* Table wrapper */
			#${MARKER_ID} .es-table-wrap {
				border-radius: 8px;
				border: 1px solid #e2e8f0;
				overflow: hidden;
			}
			#${MARKER_ID} .es-scroll-inner {
				overflow-x: auto;
				-webkit-overflow-scrolling: touch;
			}
			#${MARKER_ID} .es-table {
				width: 100%;
				border-collapse: collapse;
				font-size: 13px;
			}
			#${MARKER_ID} .es-table thead th {
				background: #f8fafc;
				color: #64748b;
				font-size: 11px;
				font-weight: 600;
				letter-spacing: 0.04em;
				text-transform: uppercase;
				padding: 9px 12px;
				text-align: left;
				border-bottom: 1px solid #e2e8f0;
				white-space: nowrap;
			}
			#${MARKER_ID} .es-sort { display: inline-flex; align-items: center; gap: 6px; font: inherit; text-transform: inherit; letter-spacing: inherit; border: 0; background: transparent; color: inherit; cursor: pointer; padding: 4px 0; }
			#${MARKER_ID} .es-sort:focus-visible, #${MARKER_ID} .es-reset-sort:focus-visible { outline: 2px solid #3b82f6; outline-offset: 3px; }
			#${MARKER_ID} th[aria-sort=ascending], #${MARKER_ID} th[aria-sort=descending] { color: #1d4ed8; }
			#${MARKER_ID} .es-reset-sort { border: 0; background: transparent; padding: 4px; color: #1d4ed8; font: inherit; font-size: 12px; cursor: pointer; }
			html[data-vtop-dark=true] #${MARKER_ID} .es-table thead th { background: var(--vtop-raised, #222327) !important; color: #b1bfd1 !important; }
			html[data-vtop-dark=true] #${MARKER_ID} th[aria-sort=ascending], html[data-vtop-dark=true] #${MARKER_ID} th[aria-sort=descending], html[data-vtop-dark=true] #${MARKER_ID} .es-reset-sort { color: #93b8ff !important; }
			#${MARKER_ID} .es-table tbody tr {
				border-bottom: 1px solid #f1f5f9;
				transition: background 0.1s;
			}
			#${MARKER_ID} .es-table tbody tr:last-child { border-bottom: none; }
			#${MARKER_ID} .es-table tbody tr:hover { background: #f8fafc; }
			#${MARKER_ID} .es-table tbody tr.past-row { opacity: 0.5; }
			#${MARKER_ID} .es-table td {
				padding: 9px 12px;
				color: #334155;
				vertical-align: middle;
			}
			#${MARKER_ID} .es-table .col-no { color: #94a3b8; font-size: 12px; width: 32px; }
			#${MARKER_ID} .es-table .col-code { font-weight: 600; color: #0f172a; white-space: nowrap; font-size: 12px; }
			#${MARKER_ID} .es-table .col-title { min-width: 160px; }
			#${MARKER_ID} .es-type-badge {
				display: inline-block;
				padding: 2px 6px;
				border-radius: 4px;
				font-size: 10px;
				font-weight: 700;
				letter-spacing: 0.03em;
				white-space: nowrap;
			}
			#${MARKER_ID} .es-type-badge.th { background: #e0f2fe; color: #0369a1; }
			#${MARKER_ID} .es-type-badge.ss { background: #f0fdf4; color: #15803d; }
			#${MARKER_ID} .es-type-badge.oc { background: #faf5ff; color: #7c3aed; }
			#${MARKER_ID} .es-type-badge.lo { background: #fef2f2; color: #b91c1c; }
			#${MARKER_ID} .es-exam-badge {
				display: inline-block;
				padding: 2px 7px;
				border-radius: 4px;
				font-size: 10px;
				font-weight: 700;
				letter-spacing: 0.03em;
			}
			#${MARKER_ID} .es-exam-badge.fat { background: #fef2f2; color: #b91c1c; }
			#${MARKER_ID} .es-exam-badge.cat2 { background: #fff7ed; color: #c2410c; }
			#${MARKER_ID} .es-exam-badge.cat1 { background: #eff6ff; color: #1d4ed8; }
			#${MARKER_ID} .es-date-cell { white-space: nowrap; }
			#${MARKER_ID} .es-countdown {
				display: inline-block;
				margin-left: 5px;
				font-size: 10px;
				font-weight: 600;
				padding: 1px 6px;
				border-radius: 8px;
				white-space: nowrap;
			}
			#${MARKER_ID} .es-countdown.today { background: #fef9c3; color: #854d0e; }
			#${MARKER_ID} .es-countdown.tomorrow { background: #fef2f2; color: #b91c1c; }
			#${MARKER_ID} .es-countdown.soon { background: #fff7ed; color: #c2410c; }
			#${MARKER_ID} .es-countdown.upcoming { background: #eff6ff; color: #1e40af; }
			#${MARKER_ID} .es-seat-info {
				font-size: 11px;
				color: #475569;
				white-space: nowrap;
			}
			#${MARKER_ID} .es-empty {
				text-align: center;
				padding: 24px;
				color: #94a3b8;
				font-size: 13px;
			}
			#${MARKER_ID} .es-section { min-width: 0; max-width: 100%; margin-bottom: 20px; }
			#${MARKER_ID} .es-section:last-child { margin-bottom: 0; }
			#${MARKER_ID} .es-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
			#${MARKER_ID} .es-section-title { display: flex; align-items: center; gap: 8px; margin: 0; }
			#${MARKER_ID} .es-section-title .es-exam-badge { font-size: 12px; }
			#${MARKER_ID} .es-section-done { font-size: 11px; font-weight: 500; color: #15803d; }
			html[data-vtop-dark=true] #${MARKER_ID} .es-section-done { color: #86efac !important; }
		`;
		wrapper.appendChild(style);

		// Build tabs: All | FAT | CAT2 | CAT1
		const TAB_ORDER = ["All", "FAT", "CAT2", "CAT1"];
		const tabBar = document.createElement("div");
		tabBar.className = "es-tabs";

		const tableContainer = document.createElement("div");
		tableContainer.id = MARKER_ID + "-body";

		// ── makeRow defined FIRST (before renderTable uses it) ──────────
		const makeRow = (exam) => {
			const now = new Date(); now.setHours(0, 0, 0, 0);
			const examDateObj = parseDate(exam.examDate);
			const isPast = examDateObj && examDateObj < now;
			const tr = document.createElement("tr");
			if (isPast) tr.classList.add("past-row");

			let cdHtml = "";
			if (!isPast && exam.examDate) {
				const cd = getCountdown(exam.examDate);
				if (cd) {
					const cls = cd === "Today" ? "today" : cd === "Tomorrow" ? "tomorrow" : parseInt(cd) <= 7 ? "soon" : "upcoming";
					cdHtml = `<span class="es-countdown ${cls}">${cd}</span>`;
				}
			}

			const typeClass = (exam.courseType || "").toLowerCase().replace(/[^a-z]/g, "");
			const seatParts = [exam.venue, exam.seatLocation, exam.seatNo ? "#" + exam.seatNo : null].filter(Boolean);
			const seatHtml = seatParts.length ? `<span class="es-seat-info">${escapeHTML(seatParts.join(" · "))}</span>` : `<span style="color:#cbd5e1">—</span>`;

			tr.innerHTML = `
				<td class="col-no">${exam.sNo}</td>
				<td class="col-code">${escapeHTML(exam.courseCode)}</td>
				<td class="col-title">${escapeHTML(exam.courseTitle)}</td>
				<td><span class="es-type-badge ${typeClass}">${escapeHTML(exam.courseType || "—")}</span></td>
				<td style="white-space:nowrap;font-size:12px;color:#64748b">${escapeHTML(exam.slot || "—")}</td>
				<td class="es-date-cell">${escapeHTML(exam.examDate) || "<span style='color:#cbd5e1'>—</span>"}${cdHtml}</td>
				<td style="white-space:nowrap;font-size:12px">${escapeHTML(sessionLabel(exam.examSession) || "—")}</td>
				<td style="white-space:nowrap;font-size:12px">${escapeHTML(exam.examTime || "—")}</td>
				<td>${seatHtml}</td>
			`;
			return tr;
		};

		const columns = [
			["sNo", "#", "col-no"], ["courseCode", "Course Code"], ["courseTitle", "Course Title"],
			["courseType", "Type"], ["slot", "Slot"], ["examDate", "Date"],
			["examSession", "Session"], ["examTime", "Time"], ["venueSeat", "Venue / Seat"],
		];
		const sortStates = new Map();
		const sectionOrder = ["FAT", "CAT2", "CAT1"];
		const orderedKeys = [...sectionOrder.filter(key => sections[key]), ...Object.keys(sections).filter(key => !sectionOrder.includes(key))];
		const renderSection = (section) => {
			const { key: sortKey = null, direction: sortDirection = "asc" } = sortStates.get(section) || {};
			const group = document.createElement("section"); group.className = "es-section"; group.dataset.section = section;
			group.setAttribute("aria-label", `${section} exam schedule`);
			const heading = document.createElement("div"); heading.className = "es-section-heading";
			const title = document.createElement("h3"); title.className = "es-section-title";
			const badge = document.createElement("span"); badge.className = `es-exam-badge ${section.toLowerCase().replace(/[^a-z0-9]/g, "")}`; badge.textContent = section;
			title.appendChild(badge);
			if (isSectionDone(sections[section])) {
				const done = document.createElement("span"); done.className = "es-section-done"; done.textContent = "✓ Done"; title.appendChild(done);
			}
			const resetSort = document.createElement("button"); resetSort.type = "button"; resetSort.className = "es-reset-sort"; resetSort.textContent = "Reset order";
			resetSort.setAttribute("aria-label", `Reset ${section} order`); resetSort.hidden = !sortKey;
			heading.append(title, resetSort); group.appendChild(heading);
			const wrap = document.createElement("div"); wrap.className = "es-table-wrap";
			const table = document.createElement("table"); table.className = "es-table";
			table.setAttribute("aria-label", `${section} exams`);
			const thead = document.createElement("thead"), header = document.createElement("tr");
			for (const [key, label, className] of columns) {
				const th = document.createElement("th"); th.scope = "col";
				if (className) th.className = className;
				th.setAttribute("aria-sort", sortKey === key ? sortDirection === "asc" ? "ascending" : "descending" : "none");
				const button = document.createElement("button"); button.type = "button"; button.className = "es-sort"; button.dataset.sort = key;
				button.setAttribute("aria-label", `Sort ${section} by ${label === "#" ? "number" : label}, ${sortKey === key && sortDirection === "asc" ? "descending" : "ascending"}`);
				button.appendChild(document.createTextNode(label));
				const arrow = document.createElement("span"); arrow.setAttribute("aria-hidden", "true");
				arrow.textContent = sortKey !== key ? "↕" : sortDirection === "asc" ? "↑" : "↓";
				button.appendChild(arrow); th.appendChild(button); header.appendChild(th);
			}
			thead.appendChild(header); table.appendChild(thead);
			const tbody = document.createElement("tbody");
			const exams = sortKey ? VTopExamSort.sortExams(sections[section], sortKey, sortDirection) : sections[section];
			for (const exam of exams) tbody.appendChild(makeRow(exam));
			if (!exams.length) {
				const row = document.createElement("tr"), cell = document.createElement("td"); cell.colSpan = columns.length; cell.className = "es-empty"; cell.textContent = "No exams found";
				row.appendChild(cell); tbody.appendChild(row);
			}
			table.appendChild(tbody);
			const scroll = document.createElement("div"); scroll.className = "es-scroll-inner"; scroll.appendChild(table);
			wrap.appendChild(scroll); group.appendChild(wrap);
			return group;
		};
		const renderTable = (tabKey) => {
			const keys = tabKey === "All" ? orderedKeys : [tabKey];
			tableContainer.replaceChildren(...keys.map(renderSection));
		};
		tableContainer.addEventListener("click", event => {
			const button = event.target.closest("button[data-sort], .es-reset-sort"); if (!button) return;
			event.preventDefault(); event.stopPropagation();
			const group = button.closest(".es-section"), section = group.dataset.section;
			const key = button.dataset.sort;
			if (key) {
				const current = sortStates.get(section);
				sortStates.set(section, { key, direction: current?.key === key && current.direction === "asc" ? "desc" : "asc" });
			} else sortStates.delete(section);
			const replacement = renderSection(section);
			group.replaceWith(replacement);
			replacement.querySelector(key ? `button[data-sort="${key}"]` : "button[data-sort]")?.focus({ preventScroll: true });
		});

		// Build tab buttons — type="button" REQUIRED to prevent form submission
		for (const tabKey of TAB_ORDER) {
			if (tabKey !== "All" && !sections[tabKey]) continue;

			const btn = document.createElement("button");
			btn.type = "button"; // prevent <form> submit on click
			const tabClass = tabKey === "FAT" ? "fat-tab" : tabKey === "CAT2" ? "cat2-tab" : tabKey === "CAT1" ? "cat1-tab" : "";
			btn.className = `es-tab${tabClass ? " " + tabClass : ""}${tabKey === "All" ? " active" : ""}`;
			btn.dataset.tab = tabKey;
			btn.setAttribute("aria-pressed", String(tabKey === "All"));

			const count = tabKey === "All"
				? Object.values(sections).reduce((s, a) => s + a.length, 0)
				: (sections[tabKey] || []).length;
			const isDone = tabKey !== "All" && sections[tabKey] && isSectionDone(sections[tabKey]);
			btn.innerHTML = `${escapeHTML(tabKey)}<span class="es-tab-count">${count}</span>${isDone ? '<span class="es-tab-done">✓</span>' : ""}`;
			tabBar.appendChild(btn);
		}

		// Single delegated click handler on the tab bar
		tabBar.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			const btn = e.target.closest(".es-tab");
			if (!btn) return;
			const tabKey = btn.dataset.tab;
			if (!tabKey) return;
			tabBar.querySelectorAll(".es-tab").forEach(b => { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); });
			btn.classList.add("active");
			btn.setAttribute("aria-pressed", "true");
			renderTable(tabKey);
		});

		wrapper.appendChild(tabBar);
		renderTable("All");
		wrapper.appendChild(tableContainer);

		return wrapper;
	};

	// ── 7. Main entry point ──────────────────────────────────────────────
	const beautifyExamSchedule = () => {
		if (document.getElementById(MARKER_ID)) return;

		const container = document.getElementById("fixedTableContainer");
		if (!container) return;

		const sections = parseExamSchedule();
		if (!sections || Object.keys(sections).length === 0) return;

		// Remove "Exam Reporting Time" notice from the VTOP DOM
		document.querySelectorAll(".ps-4 span, .form-group span").forEach(span => {
			if (span.textContent.includes("Exam Reporting Time") || span.textContent.includes("Reporting Time")) {
				const parent = span.closest(".ps-4") || span.closest(".form-group") || span.parentElement;
				if (parent) parent.style.display = "none";
			}
		});

		const newView = renderExamSchedule(sections);

		// Insert above the original table container
		container.parentElement.insertBefore(newView, container);

		// Hide the original ugly table (but keep the semester selector form intact)
		container.style.display = "none";
	};

	let renderTimer = null;
	let resetPending = false;
	const scheduleRender = (reset = false) => {
		resetPending ||= reset;
		if (renderTimer) return;
		renderTimer = setTimeout(() => {
			renderTimer = null;
			if (resetPending) document.getElementById(MARKER_ID)?.remove();
			resetPending = false;
			try { beautifyExamSchedule(); }
			catch (error) { console.warn("VTop+: Could not render exam schedule", error); }
		}, 0);
	};
	chrome.runtime.onMessage.addListener(request => {
		if (request.message === "exam_schedule") scheduleRender();
	});
	VTopDOM.watch("#fixedTableContainer", () => scheduleRender(true));
	VTopDOM.watch("#examSchedule", () => {
		const form = document.getElementById("examSchedule");
		if (!form || form.dataset.vitHooked) return;
		form.dataset.vitHooked = "1";
		form.addEventListener("submit", () => {
			document.getElementById(MARKER_ID)?.remove();
			const source = document.getElementById("fixedTableContainer");
			if (source) source.style.display = "";
		});
	});
})();
