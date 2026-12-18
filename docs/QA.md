# VTop+ 1.3.6 verification

Checked on 2026-12-18.

- All 28 unit tests passed. The complete isolated Firefox regression suite passed after installing the release build.
- Sixteen synthetic IPRTT images matched exactly, including rotated characters, crossing lines, noise, Arial, and Verdana. The suite also checks image refresh, manual corrections, an empty success status, and that no login is submitted.
- In Ego Lite, the installed Chrome build read a live IPRTT CAPTCHA correctly, with no success message. This verifies the displayed image against the filled text. It does not establish perfect recognition for every future image.
- Live Marks View previously displayed all ten course tables without the extension warning. Totals matched the displayed assessments and aligned beneath their tables. The browser fixtures check scrolling, semester changes, pending scores, genuine zeroes, existing totals, both themes, and preservation of the original rows.
- Chrome and Firefox archives are checked against the source files and manifests. The local OCR dependencies include their Apache license texts. No live CAPTCHA images, credentials, or student grades are included in the repository or release archives.

## VTop+ 1.3.5 verification

Checked on 2026-11-24 in Firefox 160.0.1 using an isolated headless profile and a local VTOP fixture proxy. The complete feature harness passed after installing the freshly built Firefox package.

- The current `dist/firefox` build installed as `vtopplus@example.com` through Firefox WebDriver BiDi. The Vellore and Chennai content scripts injected their nav bars, theme toggle, GPA shortcut, and campus routing correctly.
- Dark and light theme toggles changed the page background between the black surface and native light surface, with one shared DarkReader override in dark mode and none in light mode.
- GPA Calculator opened in a new tab beside the originating VTOP tab, imported the fixture's 9.17 CGPA and 97 registered credits, and retained the saved privacy state after reload. Popup CGPA sync used Firefox runtime messaging and extension storage.
- A forced Grade History HTTP 500 retained the last saved CGPA but now reports `Saved Grade History · Synced <date> · Could not load Grade History. Try again.` instead of falsely reporting a fresh sync.
- Chennai's native Marks route and shared theme initialized after the fixture's home request. Extension installation and background messaging completed without errors.
- The harness also verified course-year and semester persistence, the 50-row materials default, real bulk PDF downloads, compact horizontal and vertical timetable layouts, full-grid PNG export, independent FAT/CAT1/CAT2 sorting and reset controls, mobile containment, marks warnings in both themes, assignment upload/preview columns, and the single Chennai toolbar.
- The focused automated suite has 24 passing tests, including regressions for stale Grade History popup data, tab-specific background updates, Firefox downloads, and the VTOPCC toolbar guard. JavaScript syntax checks, manifest reference checks, both browser builds, both archives, and `git diff --check` also passed.
- A final Ego Lite smoke check opened the live VTOP landing page successfully. The isolated Firefox feature run used fixture responses because no authenticated account was available there.

The Firefox browser pass used local fixture responses because an authenticated VTOP account was not available in the isolated profile. It confirms extension installation, content-script execution, storage, messaging, navigation, theme behavior, and Grade History error handling; live VTOP server data still requires a signed-in manual check.

## 1.3.4 verification

Checked on 2026-11-16 in Ego Lite with the installed unpacked extension and the live Fall Semester 2026-27 timetable and exam schedule.

- The nine-column horizontal timetable fits at 1366 px and 1024 px without horizontal scrolling. At 1366 px, its grid is 1264 px wide instead of the previous 1386 px. Narrow day/lunch columns and compact spacing reduce its height; course names, codes, venues and all 25 course placements remain present.
- Vertical and horizontal layouts contain the same course data. The saved horizontal choice restores on reopening. A full horizontal PNG was downloaded and visually inspected. At 390 px, scrolling remains inside the timetable and the document stays 390 px wide.
- All view shows three separate tables: FAT (8 rows), CAT2 (7 rows), and CAT1 (7 rows). Each has its own headers, arrows and reset button. Date ascending/descending, all nine sortable columns, section-only reset, independent orders across tab switches, Enter activation and retained focus passed live browser assertions.
- Repeated sorting instructions and the timetable orientation hint are removed. Reset order appears beside the relevant section heading after sorting. Desktop light/dark and 390 px exam screenshots were visually checked.
- All ten existing tests, JavaScript syntax checks, manifest paths/order, Chrome/Firefox build/source and archive comparisons, installed-file comparisons, and whitespace checks passed. Version 1.3.4 was reloaded in Ego.

No new observers, requests, permissions, or dependencies were added. Sorting rebuilds only the affected exam section. Firefox and Chennai-campus verification remains static. The VTOP login expired after the pause; final installation and package checks did not require signing in again.

## Earlier 1.3.3 verification

Checked on 2026-11-15 in Ego Lite after reloading the existing unpacked extension as 1.3.3.

- Page background is `#101113`; navigation, menus, cards and headers are `#18191c`; selected controls and numeric cells use neutral `#222327` backgrounds.
- Blue navigation and CGPA values, teal menu headings and event months, amber labels, and red/coral headings, dates, icons and warnings retain their colors. Desktop dashboard/menu and 390 px dashboard screenshots were visually checked; the mobile document remains 390 px wide.
- Light mode removes the override and restores the native white page. Returning to dark mode restores black surfaces with exactly one override. Dark mode was left enabled.
- All ten existing tests, JavaScript syntax, manifest references/order, Chrome/Firefox build comparisons, archives, installed theme/manifest comparisons, and whitespace checks passed.

This is a palette-only correction with no new observers, requests, permissions, or runtime dependencies. Firefox and Chennai-campus verification remains static.

## Earlier 1.3.2 verification

Checked on 2026-11-15 in Ego Lite with the installed unpacked extension and the signed-in VTOP Vellore dashboard.

- Restored blue navigation, menu links and credit values; teal category headings, active states and controls; amber event labels; and red/coral dashboard headings, dates and academic warnings.
- Dashboard surfaces are navy (`#111827` page, `#1b2535` cards), with distinct blue headers. Credit values have blue backgrounds; non-graded values retain their red background.
- Light mode removes the shared override and restores the native colors. Returning to dark mode leaves one override and restores the colored indicators. The original dark preference was retained.
- Desktop and 390 px dashboard/menu layouts were visually checked; the mobile layout retains the wrapping and table scrolling fixes.
- The ten existing tests, JavaScript syntax checks, manifest paths/order, Chrome/Firefox builds, build/source comparisons, and whitespace checks passed. The installed theme and manifest match the Chrome build.

No new observers, requests, permissions, or runtime dependencies were added. Firefox and Chennai-campus verification remains static.

## Earlier 1.3.1 verification

Checked on 2026-11-15 using the installed unpacked extension in Ego Lite and the signed-in VTOP Vellore session.

- Reproduced the mixed menu/dashboard colors. Menu links and decorative icons now use neutral text; an expanded navigation item uses a subtle blue background and underline. Hover and keyboard focus remain distinct.
- Dashboard cards use `#18191c` surfaces and `#34363c` borders. Event dates/headings and CGPA cells no longer inherit unrelated VTOP red, yellow, or blue utility colors. Low-attendance warnings remain red (`#ffb0ba`).
- The Class Messages empty response renders as one compact status instead of a nested page with green/red headings and extra stylesheet imports.
- Repeated light/dark toggles restore the native light palette, remove all dark overrides in light mode, and leave exactly one shared override in dark mode. The original dark preference was restored.
- More Pins matches the shared surface, text, input, and border palette. The Academics menu fits a 390 px viewport without document overflow; the mobile navigation icon stays visible. The dashboard course heading wraps, and its wide table scrolls inside the card instead of clipping.
- Live Course Page, Fall 2026-27 timetable, and Exam Schedule loaded successfully. Course controls remain 34 px high and use the shared selection colors. Dashboard-only layout rules do not match these pages. Live exam date and course-code sorting were checked.
- Both manifests load the theme helper between DarkReader and the navbar scripts. All ten existing calculation/sorting tests, JavaScript syntax checks, Chrome/Firefox builds, and whitespace checks passed. Live Firefox and Chennai-campus sessions were not tested.

The theme fix adds no dependencies, observers, polling, permissions, or network requests. It replaces the two delayed campus overrides with one DarkReader override stylesheet.

## Earlier 1.3.0 verification

Checked on 2026-11-15 in Ego Lite. The installed unpacked extension was updated and reloaded as **1.3.0**, with its content scripts and extension pages running normally.

## Browser checks

- **Automatic import:** A representative Grade History response supplies 9.17 CGPA and 97 registered credits without typing either value. A 9.20 target with 25 next-semester credits produces **9.32**. Reload preserves the target and reuses the cached import (one request across both loads). A failed refresh retains and labels saved Grade History data; refreshing does not overwrite a manual scenario.
- **Timetable:** Vertical and horizontal views preserve every course, lab pairing, venue, and active Saturday. Reopening the timetable restores the layout. Real PNG downloads were saved and visually inspected in horizontal/dark and vertical/light modes; the export includes the full grid beyond the browser viewport. Hyphenated venues remain intact.
- **Exams:** Date sorts in both directions across CAT/FAT sections and across year boundaries; missing dates remain last. FAT filtering retains the active sort. Slot order is A1, A2, A10. Times use their start time. All other headers respond, Enter activates a focused sort, focus is retained, and Reset order restores section groups.
- **Course controls:** All desktop controls measure 34 px high and have the same vertical center. At 390 px, the labeled groups wrap without filter overflow. Year, semester, and course restore after the page fragment is replaced. Materials default to 50; an explicit change to 25 survives unrelated updates.
- The calculator opens beside its originating VTOP tab and also finds VTOP in the current window when opened directly. Assignment-preview controls still appear when their data rows arrive after the form. Timetable content also refreshes when VTOP updates the existing grid in place.
- Both themes and mobile controls were visually inspected. Test-only preferences and data were restored afterward.

## Performance check

A controlled probe applied the same 50 unrelated body updates with the original installed 1.2.0 scripts and with 1.3.0. The original feature observers made **451 document-wide lookups** (including a complete table scan); the updated feature observer made **0**. This measures unnecessary observer work, not an end-to-end page-load speedup. Live VTOP server response time and DarkReader work are outside this measurement.

No new runtime dependencies or permissions were added. Content scripts excluding unchanged DarkReader grew by about 14 KB of source (about 5 KB compressed), including the shared observer, sorting helper, and export code. Grade requests are coalesced and cached for 15 minutes, planner saves are debounced by 250 ms, and image generation happens only after Download PNG is clicked.

## Automated checks

```sh
node --test tests/*.test.js
node build.js
git diff --check
```

Ten tests cover GPA calculations, invalid inputs, impossible targets, chronological exam dates/times, missing values, natural slot/seat order, and stable ties. JavaScript syntax and content-script paths/order in both manifests are checked. Firefox is built and checked statically; no live Firefox session was used.

## Live-data limitation

During 1.3.0 testing, VTOP's own Grade History, Grades, Timetable, Course Page, and Exam Schedule menu requests returned **HTTP 404**, including navigation through the native sidebar. Therefore fresh live data could not be verified. The new installed scripts were exercised with representative VTOP DOM fragments and a Grade History response in the signed-in page's isolated extension context. Those checks establish UI behavior, parsing, caching, messaging, sorting, and downloads; a successful fresh server import still needs confirmation when VTOP responds normally.

## Earlier 1.2.0 verification

Checked on 2026-11-15 using Ego Lite and the signed-in VTOP Vellore session.

### Browser checks

- The popup matches the official CGPA in the final Student Grade History table, which can differ from the dashboard value. Refresh from another VTOP page fetches the same official summary.
- CGPA hide/show masks the value and credit totals. GitHub is the only social link.
- The year filter narrows Fall/Winter counts to the chosen year. The selected year, semester, and course restore when Course Page is reopened and its script initializes again.
- A real course-material table initially displays **50 rows**. Choosing 10 displays 10 rows and survives subsequent DOM updates.
- More Pins discovers **116 destinations** for this account, supports search, saves selected shortcuts, and navigates through the original VTOP links.
- The STS warning stays red and readable in light and dark mode. Re-running the marks enhancement leaves one warning and one totals row per component.
- Calculator checks cover equal-weight semesters, different credit loads, official-CGPA import, invalid inputs, unreachable targets, and saved inputs after reload.
- The calculator fits a **375 px** viewport without horizontal overflow; its dark and light layouts were visually inspected.
- The merged assignment page has consistent 10-column headers and rows, no duplicate columns on repeat enhancement, and saved sort state. A future-assignment fixture verifies that an uploaded next assignment is distinguished from the next outstanding due date, with its preview payload preserved.
