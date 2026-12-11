const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { setImmediate } = require("node:timers/promises");
const { runInNewContext } = require("node:vm");

const source = readFileSync(require.resolve("../js/academic_summary.js"), "utf8");
const defaultRoute = "examinations/examGradeView/StudentGradeHistory";
const summaryKey = id => `vtopAcademicSummary:vtop.vit.ac.in:${id}`;

const gradeTable = (cgpa, registered, earned) => [{
  rows: [["Credits Earned", "CGPA", "Credits Registered"], [earned, cgpa, registered]].map(row => ({
    cells: row.map(value => ({ textContent: String(value) })),
  })),
}];

function gradeHistory({ tables = [], route = defaultRoute, fetch, id = "STUDENT-A" }) {
  const storage = {};
  const requests = [];
  let messageHandler;
  let currentStudent = id;
  const inputs = { 'input[name="_csrf"]': [{ value: "test-token" }] };
  const document = {
    getElementById(key) { return this.querySelector(`#${key}`); },
    querySelector(selector) {
      if (selector.includes("#authorizedIDX")) return currentStudent ? { value: currentStudent } : null;
      if (selector === "#winImage") return { value: "test-window" };
      return inputs[selector]?.[0] || null;
    },
    querySelectorAll(selector) {
      if (selector === "table") return tables;
      if (selector === "a[data-url]" && route) return [{ dataset: { url: route } }];
      return inputs[selector] || [];
    },
  };
  const chrome = {
    runtime: { onMessage: { addListener(callback) { messageHandler = callback; } } },
    storage: { local: {
      async get(key) { return { [key]: storage[key] }; },
      async set(entries) { Object.assign(storage, entries); },
    } },
  };
  class DOMParser {
    parseFromString(marker) {
      const values = marker.split("/");
      return { querySelectorAll: () => gradeTable(...values), querySelector: () => null };
    }
  }
  runInNewContext(source, {
    AbortSignal, chrome, document, DOMParser, URL, URLSearchParams,
    location: new URL("https://vtop.vit.ac.in/vtop/content"),
    VTopDOM: { watch() {} },
    fetch(url, options) {
      requests.push({ url, options });
      return fetch?.(url, options) ?? Promise.resolve({ ok: true, status: 200, text: async () => "8.45/100/95" });
    },
  });
  return {
    send: request => new Promise(resolve => messageHandler({ message: "get-academic-summary", ...request }, {}, resolve)),
    setStudent: value => { currentStudent = value; },
    requests,
    storage,
  };
}

test("automatic import uses the same fields as VTOP's Grade History menu request", async () => {
  const page = gradeHistory({});
  const result = await page.send({});
  assert.equal(result.signedIn, true);
  assert.equal(result.summary.cgpa, 8.45);
  assert.equal(result.summary.creditsEarned, 95);
  assert.equal(page.requests.length, 1);
  const { url, options } = page.requests[0];
  assert.equal(url.pathname, `/vtop/${defaultRoute}`);
  assert.equal(options.method, "POST");
  assert.equal(options.credentials, "same-origin");
  assert.equal(options.headers["X-Requested-With"], "XMLHttpRequest");
  assert.match(options.headers.Accept, /text\/html/);
  assert.equal(options.body.get("authorizedID"), "STUDENT-A");
  assert.equal(options.body.get("verifyMenu"), "true");
  assert.equal(options.body.get("winImage"), "test-window");
  assert.equal(options.body.get("_csrf"), "test-token");
  assert.match(options.body.get("nocache"), /^\d{13}$/);
});

test("an authenticated Vellore page can import before the menu has loaded", async () => {
  const page = gradeHistory({ route: null });
  assert.equal((await page.send({})).summary.cgpa, 8.45);
  assert.equal(page.requests[0].url.pathname, `/vtop/${defaultRoute}`);

  page.setStudent("");
  const result = await page.send({ refresh: true });
  assert.equal(result.signedIn, false);
  assert.equal(result.summary, null);
  assert.equal(page.requests.length, 1);
});

test("an explicit refresh uses the server and falls back to visible Grade History when unavailable", async () => {
  const page = gradeHistory({ tables: gradeTable(8.4, 99, 93), fetch: () => ({ ok: false, status: 503 }) });
  const result = await page.send({ refresh: true });
  assert.equal(page.requests.length, 1);
  assert.equal(result.signedIn, true);
  assert.equal(result.stale, true);
  assert.equal(result.summary.cgpa, 8.4);
});

test("when the account changes, an in-flight import can only belong to its original account", async () => {
  const pending = new Map();
  const page = gradeHistory({ fetch: (_, { body }) => new Promise(resolve => pending.set(body.get("authorizedID"), resolve)) });
  const first = page.send({});
  await setImmediate();
  page.setStudent("STUDENT-B");
  const second = page.send({});
  await setImmediate();

  assert.deepEqual([...pending.keys()], ["STUDENT-A", "STUDENT-B"]);
  pending.get("STUDENT-A")({ ok: true, status: 200, text: async () => "6.0/82/80" });
  assert.equal((await first).summary, null);
  pending.get("STUDENT-B")({ ok: true, status: 200, text: async () => "8.5/105/101" });
  assert.equal((await second).summary.cgpa, 8.5);
  assert.equal(page.storage[summaryKey("STUDENT-B")].cgpa, 8.5);
  assert.equal(page.storage[summaryKey("STUDENT-A")], undefined);
});

test("VTOP session-expiry responses never expose the saved account's grades", async () => {
  const page = gradeHistory({ fetch: () => ({ ok: true, status: 231, text: async () => "8.45/100/95" }) });
  page.storage[summaryKey("STUDENT-A")] = { cgpa: 8.1, updatedAt: 0 };
  const result = await page.send({ refresh: true });
  assert.equal(result.signedIn, false);
  assert.equal(result.summary, null);
});
