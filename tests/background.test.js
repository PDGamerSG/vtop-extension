const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const source = readFileSync(require.resolve("../service_worker/background.js"), "utf8");

function background(firefox) {
  const messages = [];
  let requestCompleted;
  const chrome = {
    runtime: { id: "vtopplus-test", onMessage: { addListener() {} } },
    tabs: {
      query: (_query, callback) => callback([{ id: 9, url: "https://example.org/" }]),
      sendMessage: async (tabId, message) => { messages.push({ tabId, ...message }); },
    },
    downloads: { onDeterminingFilename: { addListener() {} } },
    webRequest: { onCompleted: { addListener: listener => { requestCompleted = listener; } } },
    alarms: { create() {}, onAlarm: { addListener() {} } },
  };
  runInNewContext(source, {
    chrome, ...(firefox ? { browser: chrome } : {}),
    URL, console, Map, setTimeout: callback => queueMicrotask(callback),
  });
  return { messages, completed: details => requestCompleted(details) };
}

for (const firefox of [false, true]) {
  test(`${firefox ? "Firefox" : "Chrome"} routes completed requests to their VTOP tab even when another tab is active`, async () => {
    const page = background(firefox);
    await page.completed({ url: "https://vtopcc.vit.ac.in/vtop/goHomePage", tabId: 42 });
    await page.completed({ url: "https://vtop.vit.ac.in/vtop/processViewStudentAttendance", tabId: 43 });
    assert.deepEqual(page.messages, [
      { tabId: 42, message: "vtopcc_nav_bar" },
      { tabId: 42, message: "dashboard" },
      { tabId: 43, message: "view_attendance" },
    ]);
  });

  test(`${firefox ? "Firefox" : "Chrome"} leaves Marks View responses to VTOP`, async () => {
    const page = background(firefox);
    await page.completed({ url: "https://vtop.vit.ac.in/vtop/doStudentMarkView", tabId: 43 });
    assert.deepEqual(page.messages, []);
  });
}

test("requests without a source tab do not update unrelated tabs", async () => {
  const page = background(true);
  await page.completed({ url: "https://vtopcc.vit.ac.in/vtop/goHomePage", tabId: -1 });
  assert.deepEqual(page.messages, []);
});
