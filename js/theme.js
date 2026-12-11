// Keep VTOP's blue, teal, amber and red accents readable on black/charcoal surfaces.
// Supplying CSS through DarkReader's fixes
// keeps it out of the color-conversion pass and at the end of the cascade.
globalThis.VTopTheme = (() => {
  "use strict";
  const dashboard = "#b5-pagewrapper:has(#vit-ext-dashboard-done)";
  const css = `
    html[data-vtop-dark=true] {
      color-scheme: dark;
      --vtop-page: #101113;
      --vtop-surface: #18191c;
      --vtop-raised: #222327;
      --vtop-hover: #292b30;
      --vtop-border: #34363c;
      --vtop-text: #e2e8f0;
      --vtop-heading: #f1f5f9;
      --vtop-muted: #acbad0;
      --vtop-accent: #93c5fd;
      --vtop-accent-bg: var(--vtop-raised);
      --vtop-teal: #6ee7da;
      --vtop-teal-bg: var(--vtop-raised);
      --vtop-amber: #f6cc7b;
      --vtop-danger: #fda4af;
      --vtop-danger-bg: var(--vtop-raised);
      --bs-body-bg: var(--vtop-page);
      --bs-body-color: var(--vtop-text);
      --bs-border-color: var(--vtop-border);
      --bs-secondary-color: var(--vtop-muted);
      --bs-tertiary-bg: var(--vtop-raised);
    }
    html[data-vtop-dark=true], html[data-vtop-dark=true] body {
      background: var(--vtop-page) !important;
      color: var(--vtop-text) !important;
    }
    html[data-vtop-dark=true] :is(#page-holder, #vtop-body-content, #page-wrapper, #b5-pagewrapper, #outer-wrap, #inner-wrap) {
      background-color: var(--vtop-page) !important;
      color: var(--vtop-text);
    }
    html[data-vtop-dark=true] :is(nav.navbar, .navbar, .footercolor) {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] :is(.navbar-text, .navbar-brand) {
      color: var(--vtop-heading) !important;
    }
    html[data-vtop-dark=true] .VTopHeaderStyle { color: var(--vtop-accent) !important; }
    html[data-vtop-dark=true] .navbar-toggler {
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] .navbar-toggler-icon {
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Cpath stroke='%23e4e4e7' stroke-linecap='round' stroke-width='2' d='M4 7h22M4 15h22M4 23h22'/%3E%3C/svg%3E") !important;
    }
    html[data-vtop-dark=true] :is(#vtop-navbar, #vtop-navbar-cc) :is(.vtop-nav-btn, #vtop-more-pins-btn) {
      background: transparent !important;
      color: var(--vtop-accent) !important;
      border: 1px solid transparent !important;
      border-radius: 6px;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] :is(#vtop-navbar, #vtop-navbar-cc) :is(.vtop-nav-btn, #vtop-more-pins-btn):hover {
      background: var(--vtop-hover) !important;
      color: var(--vtop-heading) !important;
    }
    html[data-vtop-dark=true] #vtop-more-pins-btn[aria-expanded=true] {
      background: var(--vtop-hover) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] :is(#top-hmenu-bar .hmenuItem, #top-hmenu-bar > div > .navbar-brand) {
      background: transparent !important;
      color: var(--vtop-accent) !important;
      border: 0 !important;
      border-bottom: 2px solid transparent !important;
      border-radius: 4px 4px 0 0;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] #top-hmenu-bar .hmenuItem :is(span, i) { color: inherit !important; }
    html[data-vtop-dark=true] #top-hmenu-bar .hmenuItem:hover {
      background: var(--vtop-hover) !important;
      color: var(--vtop-heading) !important;
    }
    html[data-vtop-dark=true] #top-hmenu-bar .hmenuItem[aria-expanded=true] {
      background: var(--vtop-teal-bg) !important;
      color: var(--vtop-teal) !important;
      border-bottom-color: var(--vtop-teal) !important;
    }
    html[data-vtop-dark=true] :is(.hmenuitem, .hmenubox, .dropdown-menu, .offcanvas, .modal-content) {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
      box-shadow: 0 12px 28px #0004 !important;
    }
    html[data-vtop-dark=true] #top-hmenu-bar .hmenuitem {
      border: 1px solid var(--vtop-border) !important;
      border-radius: 0 0 8px 8px;
    }
    html[data-vtop-dark=true] .hmenuitem :is(.card, .card-body, .list-group) {
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] .hmenuitem .list-group-item {
      background: transparent !important;
      color: var(--vtop-accent) !important;
      border-color: var(--vtop-border) !important;
      font-size: 14px !important;
    }
    html[data-vtop-dark=true] .hmenuitem .list-group-item :is(span, i) { color: inherit !important; }
    html[data-vtop-dark=true] .hmenuitem .list-group-item i { opacity: .85; }
    html[data-vtop-dark=true] .hmenuitem .card-title i { color: var(--vtop-danger) !important; }
    html[data-vtop-dark=true] .hmenuitem a.list-group-item {
      border-radius: 4px;
      padding: 8px 12px;
      font-weight: 400 !important;
    }
    html[data-vtop-dark=true] .hmenuitem a.list-group-item .fw-bold { font-weight: 500 !important; }
    html[data-vtop-dark=true] .hmenuitem a.list-group-item:hover {
      background: var(--vtop-accent-bg) !important;
      color: var(--vtop-teal) !important;
    }
    html[data-vtop-dark=true] .hmenuitem .card-title {
      color: var(--vtop-teal) !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      letter-spacing: .03em;
    }
    html[data-vtop-dark=true] .dropdown-item { color: var(--vtop-text) !important; }
    html[data-vtop-dark=true] .dropdown-item:is(:hover, :focus) { background: var(--vtop-hover) !important; }
    html[data-vtop-dark=true] :is(.card, .panel, .panel-body) {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] :is(.card-header, .panel-heading, .modal-header, .modal-footer) {
      background: var(--vtop-surface) !important;
      color: var(--vtop-heading) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] ${dashboard} :is(.card, .card-header) {
      background: var(--vtop-surface) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] ${dashboard} .card-header {
      background: var(--vtop-surface) !important;
    }
    html[data-vtop-dark=true] ${dashboard} :is(.border-bottom, .border-top) {
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] :is(.form-control, .form-select, select, input[type=text], input[type=password], input[type=search], textarea) {
      background: var(--vtop-raised) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
      box-shadow: none;
    }
    html[data-vtop-dark=true] fieldset { border-color: var(--vtop-border) !important; }
    html[data-vtop-dark=true] .accordion-button {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] .accordion-button:not(.collapsed) {
      background: var(--vtop-accent-bg) !important;
      color: var(--vtop-accent) !important;
    }
    html[data-vtop-dark=true] #vit-ext-semester-filter :is(label, .vit-course-filter-group > span, .vit-course-filter-actions) { color: var(--vtop-muted) !important; }
    html[data-vtop-dark=true] :is(#vit-ext-semester-filter, #vit-ext-timetable) button {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] :is(#vit-ext-semester-filter, #vit-ext-timetable) button:hover { background: var(--vtop-hover) !important; }
    html[data-vtop-dark=true] :is(#vit-ext-semester-filter, #vit-ext-timetable) button[aria-pressed=true] {
      background: var(--vtop-accent-bg) !important;
      color: var(--vtop-accent) !important;
      border-color: var(--vtop-accent) !important;
    }
    html[data-vtop-dark=true] #vit-ext-semester-filter :is(select, option) {
      background: var(--vtop-raised) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] :is(.table, .customTable, .customTable-level1) {
      --bs-table-bg: transparent;
      --bs-table-color: var(--vtop-text);
      --bs-table-striped-bg: #ffffff03;
      --bs-table-striped-color: var(--vtop-text);
      --bs-table-hover-bg: var(--vtop-hover);
      --bs-table-hover-color: var(--vtop-text);
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] :is(.table, .customTable, .customTable-level1) :is(thead th, .tableHeader, .tableHeader-level1) {
      background-color: var(--vtop-raised) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] ${dashboard} :is(.card-header, h5),
    html[data-vtop-dark=true] ${dashboard} .card-header .fontcolor3,
    html[data-vtop-dark=true] ${dashboard} .fontcolor3 { color: var(--vtop-danger) !important; }
    html[data-vtop-dark=true] ${dashboard} :is(.fontcolor1, .primaryColor1) { color: var(--vtop-accent) !important; }
    html[data-vtop-dark=true] ${dashboard} .fontcolor5 { color: var(--vtop-amber) !important; }
    html[data-vtop-dark=true] ${dashboard} .subtitle { color: var(--vtop-teal) !important; }
    html[data-vtop-dark=true] ${dashboard} :is(.text-secondary, .text-muted) {
      color: var(--vtop-muted) !important;
    }
    html[data-vtop-dark=true] ${dashboard} :is(.list-group-item, .list-group) {
      background: transparent !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] ${dashboard} :is(.list-group-item, .card-body) { color: var(--vtop-text) !important; }
    html[data-vtop-dark=true] ${dashboard} .card-header button {
      background: var(--vtop-teal-bg) !important;
      color: var(--vtop-teal) !important;
      border-color: #2b7075 !important;
    }
    html[data-vtop-dark=true] ${dashboard} .card-header button:hover { background: var(--vtop-hover) !important; }
    html[data-vtop-dark=true] ${dashboard} .card-header .badge {
      background: var(--vtop-danger-bg) !important;
      color: var(--vtop-danger) !important;
      border: 1px solid #794357;
      font-variant-numeric: tabular-nums;
    }
    html[data-vtop-dark=true] ${dashboard} .list-group-item a { color: var(--vtop-text) !important; }
    html[data-vtop-dark=true] ${dashboard} .list-group-item a:hover { color: var(--vtop-teal) !important; }
    html[data-vtop-dark=true] ${dashboard} .list-group-item i { color: var(--vtop-amber) !important; }
    html[data-vtop-dark=true] ${dashboard} #edu-status .list-group-item { align-items: center !important; padding: 6px 0 !important; }
    html[data-vtop-dark=true] ${dashboard} #edu-status [class*=bg-] {
      background: var(--vtop-accent-bg) !important;
      color: var(--vtop-accent) !important;
      border-radius: 4px;
      font-variant-numeric: tabular-nums;
    }
    html[data-vtop-dark=true] ${dashboard} #edu-status .bg-danger {
      background: var(--vtop-danger-bg) !important;
      color: var(--vtop-danger) !important;
    }
    html[data-vtop-dark=true] ${dashboard} #events-info-content .card {
      background: transparent !important;
      border: 0 !important;
      box-shadow: none !important;
    }
    html[data-vtop-dark=true] ${dashboard} #events-info-content .h5 { color: var(--vtop-danger) !important; }
    html[data-vtop-dark=true] ${dashboard} #events-info-content .card-body.text-secondary { color: var(--vtop-muted) !important; }
    html[data-vtop-dark=true] ${dashboard} #course-data .card-header [class*=bg-] {
      background: transparent !important;
      color: var(--vtop-amber) !important;
    }
    html[data-vtop-dark=true] ${dashboard} #course-data td.text-primary { color: var(--vtop-accent) !important; }
    html[data-vtop-dark=true] ${dashboard} .text-danger { color: var(--vtop-danger) !important; }
    html[data-vtop-dark=true] ${dashboard} .table th { color: var(--vtop-muted) !important; }
    html[data-vtop-dark=true] #vit-ext-class-messages :is(.vtop-message-empty, .vtop-message-meta) { color: var(--vtop-muted) !important; }
    html[data-vtop-dark=true] #vit-ext-class-messages .vtop-message-course { color: var(--vtop-accent) !important; }
    html[data-vtop-dark=true] #vit-ext-class-messages .vtop-message-text { color: var(--vtop-text) !important; }
    html[data-vtop-dark=true] #vit-ext-class-messages .vtop-message { border-color: var(--vtop-border) !important; }
    html[data-vtop-dark=true] #vtop-more-pins-menu {
      background: var(--vtop-surface) !important;
      color: var(--vtop-text) !important;
      border-color: var(--vtop-border) !important;
    }
    html[data-vtop-dark=true] #vtop-more-pins-menu :is(.vtop-pin-row, input) { border-color: var(--vtop-border) !important; }
    html[data-vtop-dark=true] #vtop-more-pins-menu .vtop-pin-status { color: var(--vtop-muted) !important; }
    html[data-vtop-dark=true] :is(#top-hmenu-bar, .navbar, #vtop-more-pins-menu) :is(a, button, input):focus-visible {
      outline: 2px solid var(--vtop-accent) !important;
      outline-offset: -2px !important;
    }
    html[data-vtop-dark=true] .footercolor {
      background-image: none !important;
      border-top: 1px solid var(--vtop-border) !important;
    }
  `;

  const setDark = enabled => {
    document.documentElement.dataset.vtopDark = String(Boolean(enabled));
    if (enabled) {
      DarkReader.enable({
        brightness: 100,
        contrast: 100,
        sepia: 0,
        darkSchemeBackgroundColor: "#101113",
        darkSchemeTextColor: "#e2e8f0",
      }, { css });
    } else {
      DarkReader.disable();
    }
  };
  return { setDark };
})();
