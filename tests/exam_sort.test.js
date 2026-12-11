const { test } = require("node:test");
const assert = require("node:assert/strict");
const { sortExams, dateValue, timeValue } = require("../js/exam_sort.js");

test("exam dates sort chronologically across months and years, with missing dates last", () => {
  const exams = ["03-Jan-2027", "", "22-Nov-2026", "31-Feb-2026", "01-Dec-2026"].map(examDate => ({ examDate }));
  assert.deepEqual(sortExams(exams, "examDate").map(e => e.examDate), ["22-Nov-2026", "01-Dec-2026", "03-Jan-2027", "", "31-Feb-2026"]);
  assert.deepEqual(sortExams(exams, "examDate", "desc").map(e => e.examDate), ["03-Jan-2027", "01-Dec-2026", "22-Nov-2026", "", "31-Feb-2026"]);
  assert.equal(exams[0].examDate, "03-Jan-2027");
});

test("course codes, slots, and seats use natural order", () => {
  assert.deepEqual(sortExams([{ slot: "A10" }, { slot: "A2" }, { slot: "A1" }], "slot").map(e => e.slot), ["A1", "A2", "A10"]);
  assert.deepEqual(sortExams([{ venue: "SJT", seatNo: "10" }, { venue: "SJT", seatNo: "2" }, {}], "venueSeat").map(e => e.seatNo), ["2", "10", undefined]);
});

test("times and sessions sort by their actual start time", () => {
  const exams = ["2:00 PM - 5:00 PM", "09:00 - 12:00", "12:00 PM", "12:00 AM", "-"].map(examTime => ({ examTime }));
  assert.deepEqual(sortExams(exams, "examTime").map(e => e.examTime), ["12:00 AM", "09:00 - 12:00", "12:00 PM", "2:00 PM - 5:00 PM", "-"]);
  assert.deepEqual(sortExams([{ examSession: "AN1" }, { examSession: "FN2" }, { examSession: "FN1" }], "examSession").map(e => e.examSession), ["FN1", "FN2", "AN1"]);
});

test("equal values keep their source order and invalid dates are rejected", () => {
  const exams = [{ courseTitle: "Math", id: 1 }, { courseTitle: "math", id: 2 }];
  assert.deepEqual(sortExams(exams, "courseTitle", "desc").map(e => e.id), [1, 2]);
  assert.equal(dateValue("29-Feb-2025"), null);
  assert.notEqual(dateValue("29-feb-2024"), null);
  assert.equal(timeValue("24:00"), null);
});
