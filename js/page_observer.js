// Share one observer for AJAX page content. Ignore navbar updates and our own
// rendered controls, and run each interested feature once per update burst.
(() => {
  "use strict";
  const ROOTS = "#page-wrapper, #b5-pagewrapper";
  const OWN_UI = "[data-vtop-ui]";
  const watchers = [];

  const queue = (watcher, elements) => {
    elements.forEach(element => watcher.elements.add(element));
    if (watcher.timer) return;
    watcher.timer = setTimeout(() => {
      watcher.timer = null;
      const changed = [...watcher.elements].filter(element => element.isConnected);
      watcher.elements.clear();
      try { watcher.callback(changed); }
      catch (error) { console.warn("VTop+: Could not update page controls", error); }
    }, 80);
  };

  const collect = (element, selector, matches) => {
    if (element.matches(selector)) matches.add(element);
    element.querySelectorAll(selector).forEach(match => matches.add(match));
  };

  new MutationObserver(records => {
    const relevant = records.filter(record => {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (!target || target.closest(OWN_UI)) return false;
      if (target.closest(ROOTS)) return true;
      return [...record.addedNodes].some(node => node.nodeType === 1 &&
        (node.matches(ROOTS) || node.querySelector(ROOTS)));
    });
    if (!relevant.length) return;
    for (const watcher of watchers) {
      const matches = new Set();
      let removed = false;
      for (const record of relevant) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const parent = target?.closest(watcher.selector);
        if (parent) matches.add(parent);
        record.addedNodes.forEach(node => {
          if (node.nodeType === 1 && !node.matches(OWN_UI)) collect(node, watcher.selector, matches);
        });
        record.removedNodes.forEach(node => {
          if (node.nodeType === 1 && (node.matches(watcher.selector) || node.querySelector(watcher.selector))) removed = true;
        });
      }
      if (matches.size || removed) queue(watcher, matches);
    }
  }).observe(document.body, { childList: true, subtree: true });

  globalThis.VTopDOM = {
    watch(selector, callback) {
      const watcher = { selector, callback, elements: new Set(), timer: null };
      watchers.push(watcher);
      queue(watcher, document.querySelectorAll(selector));
    },
  };
})();
