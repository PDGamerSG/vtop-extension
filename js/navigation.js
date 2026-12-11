// Shared by both campus navbars. Pin choices survive reloads and SPA navigation.
globalThis.VTopNavigation = (() => {
  "use strict";
  const GPA_URL = "vtop-plus:gpa";
  const routeIds = new Map();
  const navigate = (url) => {
    if (url === GPA_URL) {
      chrome.runtime.sendMessage({ message: "open-gpa-calculator" });
      return;
    }
    const target = document.getElementById(routeIds.get(url) || "")
      || [...document.querySelectorAll("a")].find(a => !a.closest("#vtop-navbar, #vtop-navbar-cc")
        && (a.dataset.url === url || (a.getAttribute("onclick") || "").includes(url)));
    if (target) target.click();
  };

  const installPins = (bar, defaults) => {
    if (document.getElementById("vtop-more-pins-menu")) document.getElementById("vtop-more-pins-menu").remove();
    const key = `vtopPinnedShortcuts:${location.hostname}`;
    const catalog = new Map();
    defaults.forEach(item => { if (item.id) routeIds.set(item.url, item.id); });
    defaults.filter(item => item.url).forEach(item => catalog.set(item.url, item.label));
    catalog.set(GPA_URL, "GPA Calculator");
    document.querySelectorAll("a[data-url]").forEach(link => {
      const url = link.dataset.url;
      const label = (link.querySelector("span")?.textContent || link.textContent).replace(/\s+/g, " ").trim();
      if (url && label && !/logout|sign\s*out/i.test(label) && !catalog.has(url)) catalog.set(url, label);
    });
    let selected = [...defaults.filter(item => item.url).map(item => item.url), GPA_URL];
    const pinned = document.createElement("div");
    pinned.id = "vtop-pinned-links";
    pinned.style.cssText = "display:flex;align-items:center;gap:4px;";
    bar.appendChild(pinned);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "vtop-more-pins-btn";
    toggle.textContent = "More Pins";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "vtop-more-pins-menu");
    toggle.style.cssText = "background:transparent;border:1px solid currentColor;border-radius:6px;white-space:nowrap;color:#e8e8e8;padding:5px 10px;font:inherit;cursor:pointer;";
    bar.appendChild(toggle);

    const panel = document.createElement("div");
    panel.id = "vtop-more-pins-menu";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Pin shortcuts to the navigation bar");
    panel.hidden = true;
    panel.innerHTML = `<div class="vtop-pin-heading"><strong>Pin shortcuts</strong><button type="button" aria-label="Close pin options">×</button></div>
      <input type="search" placeholder="Find a VTOP page…" aria-label="Find a shortcut">
      <p class="vtop-pin-status" role="status">Saved automatically</p><div class="vtop-pin-list"></div>`;
    document.body.appendChild(panel);
    if (!document.getElementById("vtop-pin-styles")) {
      const style = document.createElement("style");
      style.id = "vtop-pin-styles";
      style.textContent = `
        #vtop-more-pins-menu { position:fixed;z-index:999999;width:340px;max-width:calc(100vw - 24px);max-height:70vh;overflow:auto;padding:16px;background:#fff;color:#243247;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 8px 30px #0003;font:14px system-ui; }
        #vtop-more-pins-menu[hidden] { display:none !important; }
        #vtop-more-pins-menu .vtop-pin-heading { display:flex;justify-content:space-between;align-items:center;margin-bottom:12px; }
        #vtop-more-pins-menu button { background:transparent;border:0;color:inherit;cursor:pointer;padding:6px; }
        #vtop-more-pins-menu input[type=search] { width:100%;padding:8px;border:1px solid #94a3b8;border-radius:5px; }
        #vtop-more-pins-menu .vtop-pin-status { margin:8px 0;font-size:12px;color:#52647a; }
        #vtop-more-pins-menu .vtop-pin-row { display:flex;align-items:center;gap:8px;border-top:1px solid #e2e8f0; }
        #vtop-more-pins-menu .vtop-pin-row[hidden] { display:none !important; }
        #vtop-more-pins-menu label { display:flex;align-items:center;gap:10px;flex:1;cursor:pointer;padding:10px 0; }
        #vtop-more-pins-menu input[type=checkbox] { accent-color:#2563eb;width:16px;height:16px;flex-shrink:0; }
        #vtop-more-pins-menu :focus-visible, #vtop-navbar button:focus-visible, #vtop-navbar-cc button:focus-visible { outline:2px solid #60a5fa !important;outline-offset:2px; }
        html[data-vtop-dark=true] #vtop-more-pins-menu { background:#1c1c1c;color:#e8e8e8;border-color:#454545; }
        html[data-vtop-dark=true] #vtop-more-pins-menu .vtop-pin-status { color:#b6c5d8; }
      `;
      document.head.appendChild(style);
    }

    const list = panel.querySelector(".vtop-pin-list");
    const search = panel.querySelector("input[type=search]");
    const checkboxes = new Map();
    const renderBar = () => {
      pinned.replaceChildren();
      selected.filter(url => catalog.has(url)).forEach(url => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-primary border-primary shadow-none vtop-nav-btn";
        button.dataset.vtopUrl = url;
        button.textContent = catalog.get(url);
        button.style.cssText = "background:transparent;border-style:none;white-space:nowrap;height:32px;";
        button.addEventListener("click", () => navigate(url));
        pinned.appendChild(button);
      });
      checkboxes.forEach((checkbox, url) => { checkbox.checked = selected.includes(url); });
      panel.querySelector(".vtop-pin-status").textContent = `${selected.filter(url => catalog.has(url)).length} pinned · Saved automatically`;
    };
    [...catalog.entries()].sort((a, b) => a[1].localeCompare(b[1])).forEach(([url, label]) => {
      const row = document.createElement("div");
      row.className = "vtop-pin-row";
      row.dataset.search = label.toLowerCase();
      const field = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = url;
      checkbox.addEventListener("change", () => {
        selected = checkbox.checked ? [...selected.filter(value => value !== url), url] : selected.filter(value => value !== url);
        renderBar();
        chrome.storage.sync.set({ [key]: selected });
      });
      checkboxes.set(url, checkbox);
      field.append(checkbox, document.createTextNode(label));
      const open = document.createElement("button");
      open.type = "button";
      open.textContent = "↗";
      open.setAttribute("aria-label", `Open ${label}`);
      open.addEventListener("click", () => { closePanel(); navigate(url); });
      row.append(field, open);
      list.appendChild(row);
    });
    search.addEventListener("input", () => {
      const query = search.value.trim().toLowerCase();
      [...list.children].forEach(row => { row.hidden = !row.dataset.search.includes(query); });
    });
    const closePanel = (focus = false) => {
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (focus) toggle.focus();
    };
    toggle.addEventListener("click", () => {
      if (!panel.hidden) return closePanel();
      const rect = toggle.getBoundingClientRect();
      panel.style.top = `${rect.bottom + 6}px`;
      panel.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - 352))}px`;
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      search.focus();
    });
    panel.querySelector(".vtop-pin-heading button").addEventListener("click", () => closePanel(true));
    document.addEventListener("click", event => { if (!panel.contains(event.target) && !toggle.contains(event.target)) closePanel(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && !panel.hidden) closePanel(true); });
    renderBar();
    chrome.storage.sync.get(key, result => {
      if (Array.isArray(result[key])) selected = [...new Set(result[key].filter(url => typeof url === "string"))];
      renderBar();
    });
  };
  return { installPins, navigate };
})();
