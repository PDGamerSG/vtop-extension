const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const modelPath = path.join(__dirname, "../js/gpa_model.js");
const model = fs.existsSync(modelPath) ? require(modelPath) : {};

test("semester GPAs predict the next GPA needed for a target CGPA", () => {
  assert.equal(typeof model.calculatePlan, "function", "GPA planner is available");
  const plan = model.calculatePlan({ semesters: [{ gpa: 8, credits: 1 }, { gpa: 9, credits: 1 }], target: 9, nextCredits: 1 });
  assert.equal(plan.currentCGPA, 8.5);
  assert.equal(plan.requiredGPA, 10);
  assert.equal(plan.status, "reachable");
});

test("unequal semester credits determine the actual overall CGPA", () => {
  const plan = model.calculatePlan({ semesters: [{ gpa: 8, credits: 20 }, { gpa: 9, credits: 10 }], target: 8.6, nextCredits: 20 });
  assert.ok(Math.abs(plan.currentCGPA - 25 / 3) < 1e-10);
  assert.equal(plan.requiredGPA, 9);
  assert.equal(plan.totalCredits, 30);
});

test("official CGPA and registered credits can be used as the starting point", () => {
  const plan = model.calculatePlan({ semesters: [{ gpa: 9.17, credits: 97 }], target: 9.2, nextCredits: 25 });
  assert.equal(plan.recommendedGPA, 9.32);
  assert.ok(plan.requiredGPA < plan.recommendedGPA);
});

test("targets beyond a perfect next semester report the maximum possible CGPA", () => {
  const plan = model.calculatePlan({ semesters: [{ gpa: 7, credits: 100 }], target: 9, nextCredits: 20 });
  assert.equal(plan.status, "unreachable");
  assert.equal(plan.maxCGPA, 7.5);
});

test("zero next-semester GPA can already satisfy a low target", () => {
  const plan = model.calculatePlan({ semesters: [{ gpa: 10, credits: 100 }], target: 8, nextCredits: 20 });
  assert.equal(plan.status, "already-secured");
  assert.equal(plan.recommendedGPA, 0);
});

test("invalid or incomplete grades and credits are rejected", () => {
  for (const gpa of ["", " ", null, undefined, -1, 10.1, NaN, Infinity]) {
    assert.throws(() => model.calculatePlan({ semesters: [{ gpa, credits: 20 }], target: 9, nextCredits: 20 }));
  }
  for (const credits of ["", 0, -1, NaN, Infinity]) {
    assert.throws(() => model.calculatePlan({ semesters: [{ gpa: 8, credits }], target: 9, nextCredits: 20 }));
  }
  assert.throws(() => model.calculatePlan({ semesters: [], target: 9, nextCredits: 20 }));
  assert.throws(() => model.calculatePlan({ semesters: [{ gpa: 8, credits: 20 }], target: 11, nextCredits: 20 }));
  assert.throws(() => model.calculatePlan({ semesters: [{ gpa: 8, credits: 20 }], target: 9, nextCredits: 0 }));
});
