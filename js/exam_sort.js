(function (root) {
  "use strict";
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const missing = value => !String(value ?? "").trim() || /^(?:[-—]+|n\/a)$/i.test(String(value).trim());
  const dateValue = text => {
    const match = String(text || "").trim().match(/^(\d{1,2})[-/ ]([a-z]{3}|\d{1,2})[-/ ](\d{4})$/i);
    if (!match) return null;
    const day = Number(match[1]), year = Number(match[3]);
    const month = /^\d+$/.test(match[2]) ? Number(match[2]) - 1 : months.indexOf(match[2].toLowerCase());
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date.getTime() : null;
  };
  const timeValue = text => {
    const match = String(text || "").trim().match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?/i);
    if (!match) return null;
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    if (minute > 59 || hour > 23 || (match[3] && (hour < 1 || hour > 12))) return null;
    if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === "PM" ? 12 : 0);
    return hour * 60 + minute;
  };
  const sortValue = (entry, key) => {
    const raw = key === "venueSeat" ? [entry.venue, entry.seatLocation, entry.seatNo].filter(value => !missing(value)).join(" ") : entry[key];
    if (missing(raw)) return null;
    if (key === "examDate") return dateValue(raw);
    if (key === "examTime") return timeValue(raw);
    if (key === "sNo") return Number.isFinite(Number(raw)) ? Number(raw) : null;
    if (key === "examSession") return /^(FN|Forenoon)/i.test(raw) ? `0 ${raw}` : /^(AN|Afternoon)/i.test(raw) ? `1 ${raw}` : `2 ${raw}`;
    return String(raw).trim();
  };
  const sortExams = (entries, key, direction = "asc") => entries.map((entry, index) => ({ entry, index, value: sortValue(entry, key) }))
    .sort((a, b) => {
      // Missing dates, times and seats stay last in either direction.
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const comparison = typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : collator.compare(a.value, b.value);
      return (direction === "desc" ? -comparison : comparison) || a.index - b.index;
    }).map(item => item.entry);
  const api = { dateValue, timeValue, sortExams };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VTopExamSort = api;
})(globalThis);
