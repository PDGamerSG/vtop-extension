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

const popup = response => {
  const ids = [
    "cgpa-value", "cgpa-credits", "cgpa-status", "refresh-cgpa", "toggle-cgpa",
    "extension-version", "open-calculator",
  ];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const document = {
    documentElement: { dataset: {} },
    getElementById: id => elements[id],
  };
  const chrome = {
    runtime: { getManifest: () => ({ version: "1.3.5" }), sendMessage: async () => {} },
    tabs: {
      query: async () => [{ id: 7, active: true, url: "https://vtop.vit.ac.in/vtop/" }],
      sendMessage: async () => response,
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
  return { elements };
};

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
