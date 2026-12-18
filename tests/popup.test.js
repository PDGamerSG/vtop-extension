const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(require.resolve("../js/popup.js"), "utf8");

class Element {
  constructor() {
    this.textContent = "";
    this.disabled = false;
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.children = [];
  }

  append(...children) {
    this.children.push(...children);
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  click() {
    return this.listeners.get("click")?.({ target: this });
  }
}

const popup = (response, active = true, marks = []) => {
  const messages = [];
  const ids = [
    "cgpa-value", "cgpa-credits", "cgpa-status", "refresh-cgpa", "toggle-cgpa",
    "extension-version", "open-calculator", "marks-summary", "marks-courses",
  ];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const document = {
    documentElement: { dataset: {} },
    createElement: () => new Element(),
    getElementById: id => elements[id],
  };
  const chrome = {
    runtime: { getManifest: () => ({ version: "1.3.5" }), sendMessage: async () => {} },
    tabs: {
      query: async () => [{ id: 7, active, url: "https://vtop.vit.ac.in/vtop/" }],
      sendMessage: async (_id, { message }) => {
        messages.push(message);
        return message === "get-visible-marks" ? marks : response;
      },
    },
    storage: {
      sync: {
        get: (_keys, callback) => queueMicrotask(() => callback({})),
        set: async () => {},
      },
      local: { get: async () => ({}) },
      onChanged: { addListener: () => {} },
    },
  };
  runInNewContext(source, { chrome, document, console, Date, Promise, queueMicrotask, setTimeout });
  return { elements, messages };
};

test("popup only requests marks for an active VTOP tab and never on CGPA refresh", async () => {
  for (const active of [true, false]) {
    const { elements, messages } = popup({}, active);
    await new Promise(resolve => setImmediate(resolve));
    await elements["refresh-cgpa"].click();
    assert.equal(messages.filter(message => message === "get-visible-marks").length, active ? 1 : 0);
    assert.equal(messages.filter(message => message === "get-academic-summary").length, 2);
  }
});

test("marks popup keeps course totals separate and estimates only for 60% weightage", async () => {
  const theory = { course: "CS101", title: "Networks", type: "Theory", maximum: 100, scored: 50, weight: 60, weighted: 30 };
  const { elements } = popup({}, true, [
    theory,
    { ...theory, course: "CS102", scored: 60, weighted: 36, classAverage: 51 },
    { ...theory, course: "CS103", type: "Lab", scored: 90, weighted: 54 },
    { ...theory, course: "CS104", weight: 100, weighted: 50 },
  ]);
  await new Promise(resolve => setImmediate(resolve));
  const sections = elements["marks-courses"].children.map(section =>
    section.children.map(child => child.textContent).join("\n"));
  assert.equal(sections.length, 4);
  assert.match(sections[0], /CS101 .*\nScore 50\.00\/100\.00 · Weighted 30\.00\/60\.00/);
  assert.match(sections[0], /FAT minimum 50\.00 \/ 100/);
  assert.doesNotMatch(sections[0], /Class average/);
  assert.match(sections[1], /Class average 51\.00/);
  assert.match(sections[1], /FAT minimum 40\.00 \/ 100/);
  assert.match(sections[2], /Estimated passing threshold met/);
  assert.doesNotMatch(sections[3], /Estimated/);
});

test("popup labels stale Grade History data when refresh fails", async () => {
  const { elements } = popup({
    summary: {
      host: "vtop.vit.ac.in",
      studentId: "24TEST001",
      cgpa: 9.17,
      creditsEarned: 95,
      creditsRegistered: 97,
      updatedAt: Date.now(),
    },
    stale: true,
    error: "Could not load Grade History. Try again.",
  });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.match(elements["cgpa-status"].textContent, /Saved Grade History/);
  assert.match(elements["cgpa-status"].textContent, /Could not load Grade History/);
  assert.equal(elements["cgpa-value"].textContent, "9.17");
});
