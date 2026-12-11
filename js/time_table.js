/**
 * VIT Extension — Timetable Beautifier
 * Parses the raw VTOP timetable grid and renders a clean, compact weekly view.
 */

(() => {
	// Prevent double-injection
	if (document.getElementById("vit-ext-timetable")) return;

	// ── 1. Parse the registration table for course details ──────────────
	const registrationBody = () => [...document.querySelectorAll("table")]
		.filter(table => table.id !== "timeTableStyle" && !table.closest("[data-vtop-ui]"))
		.find(table => [...table.rows].some(row => row.cells.length >= 9 && /^[A-Z]\w{2,}\s*-\s*\S/i.test(row.cells[2]?.textContent.trim() || "")))?.tBodies[0];

	const parseCourseDetails = () => {
		const courses = {}; // keyed by course code, e.g. "ISWE205L"
		const tbody = registrationBody();
		if (!tbody) return courses;

		const rows = tbody.querySelectorAll("tr");
		for (const row of rows) {
			const cells = row.children;
			if (cells.length < 9) continue;

			// Column 2 = Course (code + title), Column 7 = Slot/Venue, Column 8 = Faculty
			const courseCell = cells[2]?.innerText?.trim() || "";
			const slotVenueCell = cells[7]?.innerText?.trim() || "";

			if (!courseCell || !slotVenueCell) continue;

			// Parse "ISWE205L - Computer Networks" from the course cell
			const match = courseCell.match(/^(\S+)\s*-\s*(.+)/);
			if (!match) continue;

			const code = match[1].trim();
			const title = match[2].split("\n")[0].trim(); // grab first line only

			// Parse slot/venue: "A1+TA1 - \nSJT109" or "L37+L38 - \nSJTG18"
			const svParts = slotVenueCell.replace(/[\r\n]+/g, " ").split("-");
			const slotStr = (svParts[0] || "").trim();
			const venue = svParts.slice(1).join("-").trim();

			courses[code] = { code, title, venue, slots: slotStr };
		}
		return courses;
	};

	// ── 2. Parse the #timeTableStyle grid for slot placements ───────────
	const parseGrid = (courseMap) => {
		const ttTable = document.getElementById("timeTableStyle");
		if (!ttTable) return null;

		const allRows = ttTable.querySelectorAll("tr");

		// The first 4 rows are headers (Theory start/end, Lab start/end)
		// Then pairs of rows per day: (THEORY row, LAB row)
		// Day rows have the day name in the first cell with rowspan=2

		const dayOrder = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
		// Map to store: { dayName: { theory: [cells], lab: [cells] } }
		const dayData = {};

		let currentDay = null;
		let rowType = null; // "theory" or "lab"

		for (let r = 0; r < allRows.length; r++) {
			const row = allRows[r];
			const cells = Array.from(row.children);
			if (cells.length < 3) continue;

			// Check if first cell is a day name
			const firstText = cells[0]?.innerText?.trim().toUpperCase();
			const secondText = cells[1]?.innerText?.trim().toUpperCase();

			if (dayOrder.includes(firstText)) {
				currentDay = firstText;
				rowType = secondText === "THEORY" ? "theory" : "lab";
				// The actual slot cells start at index 2
				dayData[currentDay] = dayData[currentDay] || { theory: [], lab: [] };
				dayData[currentDay][rowType] = cells.slice(2);
			} else if (firstText === "THEORY" || firstText === "LAB") {
				rowType = firstText.toLowerCase();
				if (currentDay) {
					dayData[currentDay] = dayData[currentDay] || { theory: [], lab: [] };
					dayData[currentDay][rowType] = cells.slice(1);
				}
			}
		}

		// Now extract course info from pink cells
		// Each cell with bgcolor="#FC6C85" contains text like "A1-ISWE205L-TH-SJT109-ALL"
		const schedule = {}; // { "MON": { theory: [...], lab: [...] } }

		for (const day of dayOrder) {
			if (!dayData[day]) continue;
			schedule[day] = { theory: [], lab: [] };

			for (const type of ["theory", "lab"]) {
				const cells = dayData[day][type] || [];
				for (const cell of cells) {
					const bg = (cell.getAttribute("bgcolor") || "").toUpperCase();
					const text = cell.innerText?.trim() || "";

					if (bg === "#FC6C85" && text && text !== "-") {
						// Parse: "A1-ISWE205L-TH-SJT109-ALL"
						const parts = text.split("-");
						const slot = parts[0]?.trim() || "";
						const code = parts[1]?.trim() || "";
						const classType = parts[2]?.trim() || ""; // TH, LO, SS
						const venue = parts.slice(3, -1).join("-").trim() || parts[3]?.trim() || "";

						const courseInfo = courseMap[code];
						const title = courseInfo?.title || code;

						schedule[day][type].push({
							slot, code, classType, venue, title,
							isLab: type === "lab" || classType === "LO",
						});
					} else {
						// Empty or non-assigned slot
						schedule[day][type].push(null);
					}
				}
			}
		}
		return schedule;
	};

	// ── 3. Time row definitions ─────────────────────────────────────────
	// Theory slots are 1-hour each; lab slots come in PAIRS of consecutive
	// 50-min slots forming one ~100-min session.
	// Each row has a type:
	//   "theory" → check daySchedule.theory[idx]
	//   "lab"    → check daySchedule.lab[idxA] OR daySchedule.lab[idxB] (pair = one session)
	//   "lunch"  → separator
	//
	// Theory column indices → actual times:
	//   0=08:00-08:50  1=09:00-09:50  2=10:00-10:50  3=11:00-11:50  4=12:00-12:50
	//   5=(padding)    6=(lunch)
	//   7=14:00-14:50  8=15:00-15:50  9=16:00-16:50  10=17:00-17:50  11=18:00-18:50
	//   12=18:51-19:00 (transition)   13=19:01-19:50
	//
	// Lab column indices → actual times:
	//   0=08:00-08:50  1=08:51-09:40  2=09:51-10:40  3=10:41-11:30
	//   4=11:40-12:30  5=12:31-13:20  6=(lunch)
	//   7=14:00-14:50  8=14:51-15:40  9=15:51-16:40  10=16:41-17:30
	//   11=17:40-18:30 12=18:31-19:20 13=(padding)
	//
	// Lab pairs (each pair = one lab session):
	//   AM:  [0,1]=08:00-09:40  [2,3]=09:51-11:30  [4,5]=11:40-13:20
	//   PM:  [7,8]=14:00-15:40  [9,10]=15:51-17:30  [11,12]=17:40-19:20

	const ALL_TIME_ROWS = [
		// ── Morning slots ──
		{ label: "8:00–8:50",   type: "theory", idx: 0 },
		{ label: "8:00–9:40",   type: "lab",    idxA: 0, idxB: 1 },
		{ label: "9:00–9:50",   type: "theory", idx: 1 },
		{ label: "9:51–11:30",  type: "lab",    idxA: 2, idxB: 3 },
		{ label: "10:00–10:50", type: "theory", idx: 2 },
		{ label: "11:00–11:50", type: "theory", idx: 3 },
		{ label: "11:40–13:20", type: "lab",    idxA: 4, idxB: 5 },
		{ label: "12:00–12:50", type: "theory", idx: 4 },
		// ── Lunch ──
		{ label: "Lunch",       type: "lunch" },
		// ── Afternoon slots ──
		{ label: "14:00–14:50", type: "theory", idx: 7 },
		{ label: "14:00–15:40", type: "lab",    idxA: 7, idxB: 8 },
		{ label: "15:00–15:50", type: "theory", idx: 8 },
		{ label: "15:51–17:30", type: "lab",    idxA: 9, idxB: 10 },
		{ label: "16:00–16:50", type: "theory", idx: 9 },
		{ label: "17:00–17:50", type: "theory", idx: 10 },
		{ label: "17:40–19:20", type: "lab",    idxA: 11, idxB: 12 },
		{ label: "18:00–18:50", type: "theory", idx: 11 },
		{ label: "19:01–19:50", type: "theory", idx: 13 },
	];

	const palette = (dark) => dark
		? { page: "#161a20", surface: "#1c222b", text: "#e5edf7", muted: "#b1bfd1", border: "#394454", theory: "#182e43", lab: "#3b242b", soft: "#1c342b", empty: "#161a20" }
		: { page: "#ffffff", surface: "#f1f5f9", text: "#1e293b", muted: "#52647a", border: "#dce4ee", theory: "#eff6ff", lab: "#fff1f2", soft: "#f0fdf4", empty: "#ffffff" };

	// Draw directly from the displayed schedule model. No DOM screenshot library,
	// remote fonts, or image processing runs until the user requests a PNG.
	const timetableImage = async (model, layout, subtitle) => {
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("Image export is unavailable in this browser.");
		const colors = palette(document.documentElement.dataset.vtopDark === "true");
		const widths = model[0].map((cell, index) => index === 0 ? 116 : cell.kind === "lunch" ? 76 : 184);
		const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
		const wrap = (text, width, size, weight) => {
			ctx.font = `${weight} ${size}px ${font}`;
			const lines = [];
			let line = "";
			for (const word of String(text).split(/\s+/).filter(Boolean)) {
				if (line && ctx.measureText(`${line} ${word}`).width > width) { lines.push(line); line = ""; }
				let rest = word;
				while (ctx.measureText(rest).width > width && rest.length > 1) {
					let split = rest.length - 1;
					while (split > 1 && ctx.measureText(rest.slice(0, split)).width > width) split--;
					lines.push(rest.slice(0, split)); rest = rest.slice(split);
				}
				line = line ? `${line} ${rest}` : rest;
			}
			if (line) lines.push(line);
			return lines;
		};
		const rows = model.map(row => row.map((cell, index) => ({
			...cell, titleLines: wrap(cell.title, widths[index] - 22, 13, 600),
			metaLines: wrap(cell.meta || "", widths[index] - 22, 11, 400),
		})));
		const heights = rows.map(row => Math.max(56, ...row.map(cell => 22 + cell.titleLines.length * 18 + cell.metaLines.length * 15 + (cell.badge ? 20 : 0))));
		const width = widths.reduce((sum, value) => sum + value, 48);
		const height = heights.reduce((sum, value) => sum + value, 136);
		const scale = Math.min(2, 6000 / width, Math.sqrt(12000000 / (width * height)));
		canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
		ctx.scale(scale, scale);
		ctx.fillStyle = colors.page; ctx.fillRect(0, 0, width, height);
		ctx.fillStyle = colors.text; ctx.font = `700 23px ${font}`; ctx.fillText("Weekly Schedule", 24, 38);
		ctx.fillStyle = colors.muted; ctx.font = `400 12px ${font}`;
		ctx.fillText(`VTop+ · ${layout === "horizontal" ? "Horizontal" : "Vertical"} view${subtitle ? ` · ${subtitle}` : ""}`, 24, 62);
		let y = 82;
		for (let r = 0; r < rows.length; r++) {
			let x = 24;
			for (let c = 0; c < rows[r].length; c++) {
				const cell = rows[r][c];
				ctx.fillStyle = cell.kind === "header" || cell.kind === "label" || cell.kind === "lunch"
					? colors.surface : colors[cell.kind] || colors.empty;
				ctx.fillRect(x, y, widths[c], heights[r]);
				ctx.strokeStyle = colors.border; ctx.lineWidth = 1; ctx.strokeRect(x, y, widths[c], heights[r]);
				let textY = y + 24;
				ctx.fillStyle = colors.text; ctx.font = `600 13px ${font}`;
				for (const line of cell.titleLines) { ctx.fillText(line, x + 11, textY); textY += 18; }
				ctx.fillStyle = colors.muted; ctx.font = `400 11px ${font}`;
				for (const line of cell.metaLines) { ctx.fillText(line, x + 11, textY); textY += 15; }
				if (cell.badge) { ctx.font = `600 10px ${font}`; ctx.fillText(cell.badge, x + 11, textY + 3); }
				x += widths[c];
			}
			y += heights[r];
		}
		ctx.fillStyle = colors.muted; ctx.font = `400 11px ${font}`;
		ctx.fillText("Theory · Lab · Soft skill   |   Generated by VTop+", 24, y + 28);
		try {
			return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not create the timetable image.")), "image/png"));
		} finally { canvas.width = canvas.height = 1; }
	};

	const renderTimetable = (schedule) => {
		const dayLabels = { MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday" };
		const activeDays = Object.keys(dayLabels).filter(day => ["MON", "TUE", "WED", "THU", "FRI"].includes(day) ||
			Object.values(schedule[day] || {}).some(slots => slots.some(Boolean)));
		const getCourse = (row, day) => {
			const ds = schedule[day];
			if (!ds) return null;
			return row.type === "theory" ? ds.theory[row.idx] || null : row.type === "lab" ? ds.lab[row.idxA] || ds.lab[row.idxB] || null : null;
		};
		const visibleRows = ALL_TIME_ROWS.filter(row => row.type === "lunch" || activeDays.some(day => getCourse(row, day)));
		const morning = activeDays.some(day => (schedule[day]?.theory || []).slice(0, 5).some(Boolean) || (schedule[day]?.lab || []).slice(0, 6).some(Boolean));
		const evening = activeDays.some(day => (schedule[day]?.theory || []).slice(7).some(Boolean) || (schedule[day]?.lab || []).slice(7).some(Boolean));
		const scheduleType = morning && evening ? "Full Day" : morning ? "Morning Batch" : evening ? "Evening Batch" : "";
		const cellFor = (row, day) => {
			if (row.type === "lunch") return { title: "", kind: "lunch" };
			const course = getCourse(row, day);
			if (!course) return { title: "—", kind: "empty" };
			return { title: course.title, meta: [course.code, course.venue].filter(Boolean).join(" · "),
				badge: course.isLab ? "LAB" : course.classType === "SS" ? "SOFT SKILL" : "THEORY",
				kind: course.isLab ? "lab" : course.classType === "SS" ? "soft" : "theory" };
		};
		const modelFor = (layout) => layout === "horizontal"
			? [[{ title: "Day", kind: "header" }, ...visibleRows.map(row => ({ title: row.label, kind: row.type === "lunch" ? "lunch" : "header" }))],
				...activeDays.map(day => [{ title: dayLabels[day], kind: "label" }, ...visibleRows.map(row => cellFor(row, day))])]
			: [[{ title: "Time", kind: "header" }, ...activeDays.map(day => ({ title: dayLabels[day], kind: "header" }))],
				...visibleRows.map(row => [{ title: row.label, kind: row.type === "lunch" ? "lunch" : "label" }, ...activeDays.map(day => cellFor(row, day))])];

		const container = document.createElement("section");
		container.id = "vit-ext-timetable"; container.dataset.vtopUi = "";
		const style = document.createElement("style");
		style.textContent = `
			#vit-ext-timetable { --tt-bg: #fff; --tt-surface: #f1f5f9; --tt-text: #1e293b; --tt-muted: #52647a; --tt-border: #dce4ee; --tt-theory: #eff6ff; --tt-lab: #fff1f2; --tt-soft: #f0fdf4; min-width: 0; max-width: 100%; margin: 20px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: var(--tt-text); }
			#vit-ext-timetable .tt-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
			#vit-ext-timetable .tt-title { font-size: 18px; font-weight: 600; margin: 0; }
			#vit-ext-timetable .tt-batch { font-size: 12px; font-weight: 400; color: var(--tt-muted); margin-left: 8px; }
			#vit-ext-timetable .tt-actions, #vit-ext-timetable .tt-layout { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
			#vit-ext-timetable button { border: 1px solid var(--tt-border); border-radius: 6px; background: var(--tt-bg); color: var(--tt-text); padding: 7px 12px; min-height: 34px; font-family: inherit; font-size: 12px; font-weight: 500; line-height: 1.4; cursor: pointer; }
			#vit-ext-timetable button[aria-pressed=true] { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
			#vit-ext-timetable button:disabled { opacity: .6; cursor: wait; }
			#vit-ext-timetable button:focus-visible, #vit-ext-timetable .tt-scroll:focus-visible { outline: 2px solid #3b82f6; outline-offset: 3px; }
			#vit-ext-timetable .tt-scroll { max-width: 100%; overflow-x: auto; border: 1px solid var(--tt-border); border-radius: 8px; }
			#vit-ext-timetable .tt-table { width: 100%; table-layout: fixed; border-collapse: collapse; background: var(--tt-bg); }
			#vit-ext-timetable .tt-table th, #vit-ext-timetable .tt-table td { padding: 10px 8px; border: 1px solid var(--tt-border); text-align: center; vertical-align: middle; font-size: 11px; overflow-wrap: anywhere; }
			#vit-ext-timetable .tt-table th { font-weight: 600; background: var(--tt-surface); color: var(--tt-muted); }
			#vit-ext-timetable .tt-table .tt-theory { background: var(--tt-theory); }
			#vit-ext-timetable .tt-table .tt-lab { background: var(--tt-lab); }
			#vit-ext-timetable .tt-table .tt-soft { background: var(--tt-soft); }
			#vit-ext-timetable .tt-table .tt-lunch { background: var(--tt-surface); color: var(--tt-muted); font-style: italic; }
			#vit-ext-timetable .tt-empty { color: var(--tt-muted); }
			#vit-ext-timetable .course-name { font-size: 12px; font-weight: 600; line-height: 1.4; }
			#vit-ext-timetable .course-venue { font-size: 10px; color: var(--tt-muted); margin-top: 4px; }
			#vit-ext-timetable .course-type { display: inline-block; margin-top: 5px; font-size: 9px; font-weight: 600; color: var(--tt-muted); }
			#vit-ext-timetable[data-layout=horizontal] .tt-table th, #vit-ext-timetable[data-layout=horizontal] .tt-table td { padding: 6px 5px; }
			#vit-ext-timetable[data-layout=horizontal] .course-name { font-size: 11px; line-height: 1.3; }
			#vit-ext-timetable[data-layout=horizontal] thead .course-name { font-size: 10px; }
			#vit-ext-timetable[data-layout=horizontal] .tt-lunch .course-name { white-space: nowrap; }
			#vit-ext-timetable[data-layout=horizontal] .course-venue { font-size: 9px; margin-top: 2px; }
			#vit-ext-timetable[data-layout=horizontal] .course-type { font-size: 8px; margin-top: 3px; }
			#vit-ext-timetable .tt-status { margin-top: 8px; color: var(--tt-muted); font-size: 12px; }
			#vit-ext-timetable .tt-status:empty { display: none; }
			html[data-vtop-dark=true] #vit-ext-timetable { --tt-bg: #161a20; --tt-surface: #1c222b; --tt-text: #e5edf7; --tt-muted: #b1bfd1; --tt-border: #394454; --tt-theory: #182e43; --tt-lab: #3b242b; --tt-soft: #1c342b; }
			html[data-vtop-dark=true] #vit-ext-timetable .tt-table th { background: var(--tt-surface) !important; color: var(--tt-muted) !important; border-color: var(--tt-border) !important; }
			html[data-vtop-dark=true] #vit-ext-timetable .tt-table td { color: var(--tt-text) !important; border-color: var(--tt-border) !important; }
		`;
		container.appendChild(style);
		const toolbar = document.createElement("div"); toolbar.className = "tt-toolbar";
		const title = document.createElement("h2"); title.className = "tt-title"; title.textContent = "Weekly Schedule";
		if (scheduleType) { const batch = document.createElement("span"); batch.className = "tt-batch"; batch.textContent = scheduleType; title.appendChild(batch); }
		const actions = document.createElement("div"); actions.className = "tt-actions";
		const toggle = document.createElement("div"); toggle.className = "tt-layout";
		toggle.setAttribute("role", "group"); toggle.setAttribute("aria-label", "Timetable orientation");
		const buttons = ["vertical", "horizontal"].map(value => {
			const button = document.createElement("button"); button.type = "button"; button.dataset.layout = value;
			button.textContent = value === "vertical" ? "Vertical" : "Horizontal";
			button.title = value === "vertical" ? "Days across, times down" : "Times across, days down";
			toggle.appendChild(button); return button;
		});
		const download = document.createElement("button"); download.type = "button"; download.textContent = "Download PNG";
		actions.append(toggle, download); toolbar.append(title, actions); container.appendChild(toolbar);
		const scroll = document.createElement("div"); scroll.className = "tt-scroll"; scroll.tabIndex = 0;
		scroll.setAttribute("role", "region"); scroll.setAttribute("aria-label", "Weekly timetable; scroll horizontally to see all columns");
		container.appendChild(scroll);
		const status = document.createElement("p"); status.className = "tt-status"; status.setAttribute("role", "status"); container.appendChild(status);
		let layout = "vertical", userChanged = false, model;
		const showLayout = (value) => {
			layout = value; model = modelFor(value); container.dataset.layout = value;
			buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.layout === value)));
			const table = document.createElement("table"); table.className = "tt-table";
			const columnWidths = model[0].map((cell, index) => index === 0 ? 76 : cell.kind === "lunch" ? 48 : 112);
			table.style.minWidth = `${value === "horizontal" ? Math.min(960, columnWidths.reduce((sum, width) => sum + width, 0)) : 100 + activeDays.length * 130}px`;
			if (value === "horizontal") {
				const colgroup = document.createElement("colgroup");
				model[0].forEach((cell, index) => {
					const col = document.createElement("col");
					if (index === 0 || cell.kind === "lunch") col.style.width = `${columnWidths[index]}px`;
					colgroup.appendChild(col);
				});
				table.appendChild(colgroup);
			}
			const head = document.createElement("thead"), body = document.createElement("tbody");
			model.forEach((row, r) => {
				const tr = document.createElement("tr");
				row.forEach((cell, c) => {
					const td = document.createElement(r === 0 || c === 0 ? "th" : "td");
					if (td.tagName === "TH") td.scope = r === 0 ? "col" : "row";
					td.className = `tt-${cell.kind}`;
					const name = document.createElement("div"); name.className = "course-name"; name.textContent = cell.title; td.appendChild(name);
					if (cell.meta) { const meta = document.createElement("div"); meta.className = "course-venue"; meta.textContent = cell.meta; td.appendChild(meta); }
					if (cell.badge) { const badge = document.createElement("span"); badge.className = "course-type"; badge.textContent = cell.badge; td.appendChild(badge); }
					tr.appendChild(td);
				});
				(r === 0 ? head : body).appendChild(tr);
			});
			table.append(head, body); scroll.replaceChildren(table);
			status.textContent = "";
		};
		const layoutKey = `vtopTimetableLayout:${location.hostname}`;
		toggle.addEventListener("click", event => {
			const button = event.target.closest("button[data-layout]"); if (!button) return;
			userChanged = true; showLayout(button.dataset.layout);
			chrome.storage.local.set({ [layoutKey]: layout }).catch(console.warn);
		});
		download.addEventListener("click", async () => {
			download.disabled = true; download.textContent = "Creating PNG…"; status.textContent = "Preparing the full timetable image…";
			try {
				await new Promise(resolve => requestAnimationFrame(resolve));
				const semester = document.querySelector("#semesterSubId option:checked, #semesterId option:checked")?.textContent.trim() || "";
				const blob = await timetableImage(model, layout, /select|choose/i.test(semester) ? "" : semester);
				const url = URL.createObjectURL(blob);
				const link = document.createElement("a"); link.href = url; link.download = `VTOP-timetable-${layout}.png`;
				container.appendChild(link); link.click(); link.remove();
				setTimeout(() => URL.revokeObjectURL(url), 30000);
				status.textContent = "Timetable PNG created.";
			} catch (error) { status.textContent = error.message || "Could not export the timetable. Please try again."; }
			finally { download.disabled = false; download.textContent = "Download PNG"; }
		});
		showLayout(layout);
		chrome.storage.local.get(layoutKey).then(saved => {
			if (!userChanged && saved[layoutKey] === "horizontal" && container.isConnected) showLayout("horizontal");
		}).catch(console.warn);
		return container;
	};

	// ── 5. Clean up the registration table (L T P J C → Credits) ─────
	const cleanupRegistrationTable = () => {
		const tbody = registrationBody();
		if (!tbody) return;

		const rows = tbody.querySelectorAll("tr");
		for (const row of rows) {
			const cells = row.children;
			if (cells.length < 5) continue;

			const cell = cells[3]; // L T P J C column (index 3)
			const text = cell.innerText?.trim() || "";

			// Check if this is the header row
			if (cell.tagName === "TH") {
				// Replace "L T P J C" header with "Credits"
				if (text.includes("L") && text.includes("C")) {
					cell.textContent = "Credits";
					cell.style.width = "5%";
				}
			} else {
				// Data row: "3 0 0 0 3.0" → keep last value "3.0"
				const parts = text.split(/\s+/);
				if (parts.length >= 2) {
					const credit = parts[parts.length - 1];
					const p = cell.querySelector("p");
					if (p) {
						p.textContent = credit;
					} else {
						cell.textContent = credit;
					}
				}
			}
		}
	};

	// ── 6. Main entry point ─────────────────────────────────────────────
	const beautifyTimetable = () => {
		const ttTable = document.getElementById("timeTableStyle");
		if (!ttTable) return;

		// Already injected?
		const previous = document.getElementById("vit-ext-timetable");
		if (previous?._vtopSource === ttTable) return;
		previous?.remove();

		// Clean up the registration table
		cleanupRegistrationTable();

		const courseMap = parseCourseDetails();
		const schedule = parseGrid(courseMap);
		if (!schedule) return;

		const newView = renderTimetable(schedule);
		newView._vtopSource = ttTable;

		// Insert above the original timetable container
		const ttContainer = ttTable.closest(".table-responsive") || ttTable.closest("#ttview") || ttTable.parentElement;
		ttContainer.parentElement.insertBefore(newView, ttContainer);

		// Hide original grid (user can still scroll down to see it)
		ttContainer.style.display = "none";
	};

	let renderTimer = null;
	const scheduleRender = () => {
		if (renderTimer) return;
		renderTimer = setTimeout(() => {
			renderTimer = null;
			try { beautifyTimetable(); }
			catch (error) { console.warn("VTop+: Could not render timetable", error); }
		}, 0);
	};
	chrome.runtime.onMessage.addListener(request => {
		if (request.message === "time_table") scheduleRender();
	});
	VTopDOM.watch("#timeTableStyle", () => {
		const view = document.getElementById("vit-ext-timetable");
		if (view) view._vtopSource = null;
		scheduleRender();
	});
})();
