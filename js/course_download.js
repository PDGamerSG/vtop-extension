(() => {
  "use strict";

  const selectedEntries = entries => entries
    .filter(entry => entry.selected)
    .map(entry => entry.link)
    .filter(Boolean);

  const downloadOptions = ({ url, title, bulk = false, isFirefox = false }) => {
    if (!url) return null;

    const options = {
      url,
      conflictAction: "uniquify",
      saveAs: !bulk,
    };
    if (isFirefox && title) {
      // Firefox has no onDeterminingFilename hook. Preserve VTOP's material
      // title and add the extension implied by its PDF download route.
      const hasExtension = /\.[a-z0-9]{2,7}$/i.test(title);
      options.filename = !hasExtension && /downloadpdf/i.test(url) ? `${title}.pdf` : title;
    }
    return options;
  };

  const api = { selectedEntries, downloadOptions };
  globalThis.VTopCourseDownloads = api;
  if (typeof module !== "undefined") module.exports = api;
})();
