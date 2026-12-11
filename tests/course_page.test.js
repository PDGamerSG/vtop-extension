const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(require.resolve("../js/course_page.js"), "utf8");

function openCoursePage(existingPopup) {
  const captureListeners = new Map();
  let popup = existingPopup;
  const document = {
    addEventListener(type, listener, options) {
      if (options === true || options?.capture) captureListeners.set(type, listener);
    },
    getElementById: id => id === "popup" ? popup : null,
    createElement: () => ({ style: {} }),
    body: { appendChild: element => { popup = element; } },
  };
  const chrome = { runtime: { onMessage: { addListener() {} } } };
  runInNewContext(source, { chrome, document, VTopDOM: { watch() {} } });

  return {
    chooseCourse(courseId) {
      const target = {
        matches: selector => selector === "select#courseId",
        getAttribute: name => name === "onchange" ? "getCourseDetail(this)" : null,
        selectedOptions: [{ dataset: { courseid: courseId } }],
      };
      captureListeners.get("change")?.({ target });
      return popup;
    },
  };
}

test("the native course change can find a loading popup before its handler runs", () => {
  const page = openCoursePage();
  const popup = page.chooseCourse("VL_ISWE416L_00100");
  assert.equal(popup?.id, "popup");
  assert.equal(popup.style.display, "none");
  assert.equal(page.chooseCourse("VL_ISWE302P_00100"), popup);
});

test("a course change preserves VTOP's existing loading popup", () => {
  const nativePopup = { id: "popup" };
  assert.equal(openCoursePage(nativePopup).chooseCourse("VL_ISWE416L_00100"), nativePopup);
});

test("clearing the selection does not create a loading popup", () => {
  assert.equal(openCoursePage().chooseCourse(""), undefined);
});
