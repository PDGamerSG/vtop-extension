const { test } = require("node:test");
const assert = require("node:assert/strict");
const downloads = require("../js/course_download.js");

test("selected entries include only checked materials and ignore missing links", () => {
  const entries = [
    { selected: true, link: { id: "one" } },
    { selected: false, link: { id: "two" } },
    { selected: true, link: null },
  ];

  assert.deepEqual(downloads.selectedEntries(entries), [{ id: "one" }]);
});

test("bulk downloads do not open a save dialog for every file", () => {
  assert.deepEqual(
    downloads.downloadOptions({ url: "https://vtop.example/file", title: "notes.pdf", bulk: true }),
    { url: "https://vtop.example/file", conflictAction: "uniquify", saveAs: false }
  );
  assert.deepEqual(
    downloads.downloadOptions({ url: "https://vtop.example/file", title: "notes.pdf", bulk: false, isFirefox: true }),
    { url: "https://vtop.example/file", conflictAction: "uniquify", saveAs: true, filename: "notes.pdf" }
  );
  assert.equal(
    downloads.downloadOptions({ url: "https://vtop.example/downloadPdf/file", title: "Reference Notes", bulk: true, isFirefox: true }).filename,
    "Reference Notes.pdf"
  );
  assert.equal(downloads.downloadOptions({ url: "", bulk: true }), null);
});
