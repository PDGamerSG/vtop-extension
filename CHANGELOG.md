# Changelog

All notable changes to VTop+ are documented here.

---

## [1.3.6] - 2026-12-18

### Added
- Local CAPTCHA autofill for the IPRTT login page, including refreshed images, tilted characters, noise cleanup, and editable results. Images stay on the device and login is never submitted automatically.
- Per-course totals directly below the last assessment in Marks View, with column alignment while scrolling and a popup summary for lost weightage and passing estimates.

### Fixed
- Preserve VTOP's original marks tables and event handlers when displaying totals.
- Read the visible marks container when VTOP also keeps a hidden page container.
- Restrict assignment columns to the assignment dashboard.
- Preserve manual CAPTCHA corrections, discard results from replaced images, and remove the CAPTCHA autofill success message.

### Validation
- 28 unit tests and the Firefox browser regression suite passed.
- All 16 synthetic CAPTCHA cases with tilt, lines, noise, and two fonts matched exactly. The live IPRTT image also matched in Ego Lite. Future images can still require manual correction.
- Both browser packages include the local OCR engine, weights, and third-party licenses.

---

## [1.3.5] - 2026-11-24

### Fixed
- Firefox popup sync now labels cached Grade History data as saved and includes the refresh error instead of reporting a failed request as freshly synced.
- Chrome and Firefox builds share the same popup status behavior and are covered by the browser verification pass.
- Firefox course-material downloads preserve PDF filenames and the background request router updates the tab that initiated each VTOP request.
- The Vellore toolbar no longer initializes on VTOPCC pages, leaving the Chennai-specific toolbar as the only campus toolbar.
- Remove the stale captcha weights resource declaration; the solver already ships its weights in the injected bitmap module.

---

## [1.3.4] - 2026-11-16

### Fixed
- Compact horizontal timetable spacing and narrower day/lunch columns fit more of the week on laptop screens; scrolling stays inside the timetable on smaller screens. Vertical layout and full PNG export are preserved.
- FAT, CAT2, and CAT1 each have their own sortable table and reset control. Sorting one section leaves the other sections in place, and each section retains its order when switching tabs.
- Remove the repeated sorting instructions and timetable orientation hint; column arrows show the active direction and Reset order appears beside the section title after sorting.

---

## [1.3.3] - 2026-11-15

### Fixed
- Restore black and charcoal backgrounds for the page, navigation, cards, headers, menus, inputs, and selected controls while keeping the blue, teal, amber, and red text and icons.

---

## [1.3.2] - 2026-11-15

### Fixed
- Restore VTOP's blue navigation and credit values, teal controls, amber event labels, and red headings, dates, and status indicators in dark mode.
- Replace the monochrome surfaces with a consistent navy palette and distinct blue card headers while retaining the layout, focus, and mobile fixes.
- Preserve the native light-mode colors when dark mode is disabled.

---

## [1.3.1] - 2026-11-15

### Fixed
- Shared neutral dark palette for navigation, mega menus, dashboard cards, event dates, CGPA values, and course/timetable controls, with consistent hover and keyboard-focus states.
- DarkReader applies the palette once without tinting or reconverting the dark overrides; light mode removes the overrides immediately.
- Dashboard layout rules stay within the dashboard instead of changing cards and menus on other pages.
- Class Messages uses a compact empty state and avoids importing page-level scripts and styles into the dashboard.
- Mobile navigation icon remains visible in dark mode; the dashboard course heading wraps and the table scrolls within its card.

---

## [1.3.0] - 2026-11-15

### Added
- Automatic GPA-calculator import from the official Grade History CGPA and registered-credit summary, with a 15-minute cache, refresh, and saved-data fallback.
- Saved horizontal and vertical timetable layouts, plus complete PNG export in either layout and theme without an image-capture dependency.
- Sortable exam headers for all displayed columns, with ascending/descending order, chronological dates and times, natural slot/seat order, and keyboard controls.

### Fixed
- Course Page year dropdown and semester buttons share a consistent height and wrap in separate labeled groups on small screens.
- Timetable venue names retain hyphens and active weekend classes remain visible.
- Calculator import keeps the originating VTOP tab and prefers the current browser window when opened directly.

### Performance
- One shared observer replaces seven observers across grades, timetable, course controls, exams, dashboard, and assignment details; checks are limited to changed page sections.
- Repeated updates are coalesced, extension-rendered controls are ignored, calculator writes are debounced, and PNG rendering runs only on demand.

---

## [1.2.0] - 2026-11-15

### Added
- Extension popup displays the official CGPA and credit totals from the final Student Grade History summary, with refresh and hide controls.
- GPA target calculator with equal-semester, credit-weighted, and current-CGPA modes, local autosave, official CGPA import, and unreachable-target feedback.
- Searchable pin selection for available VTOP pages; saved pins appear in the navigation bar on both campus variants.
- Academic-year selection before the Fall/Winter filters; year, semester, and selected course persist across navigation and reloads.

### Fixed
- Marks warnings keep their red background and readable text in both themes; repeated enhancement no longer adds duplicate totals.
- Course materials default to 50 entries, while honoring subsequent page-size choices.
- Campus-specific dark-mode initialization avoids two scripts overwriting each other's theme styles.
- Popup CGPA sync prefers VTOP in the current browser window.

### Merged
- Preserved the other working folder's assignment due-date, upload-status, preview, column-layout, and saved sorting improvements.
- Preserved its dark footer fix and extended its year-filter and materials-pagination changes.

---

## Previous changes

### Added
- **Exam Schedule Beautifier** — new `js/exam_schedule.js` renders the exam schedule as a clean, filterable table instead of the raw VTOP table
  - Filter tabs: All / FAT / CAT2 / CAT1; tabs marked ✓ Done when all exams are past
  - Countdown badges in the Date column (Today / Tomorrow / N days / past rows faded)
  - Horizontally scrollable on mobile
- **Pin Teacher on Course Page** — 📌 teacher filter bar below the semester selector (`js/course_page.js`)
  - Pinned teachers persisted via `chrome.storage.sync`
  - Chips to toggle filter on/off; × to unpin
- **Timetable Evening Batch Support** (`js/time_table.js`)
  - Fixed lab slot index 12 (6:31–7:20) that was previously unset
  - Auto-detects and labels Morning Batch / Evening Batch / Full Day
  - Mobile-responsive horizontal scroll

### Changed
- **Dark Mode** — overhauled to a 100xdevs-inspired neutral dark theme (`js/navbar.js`, `js/navbarcc.js`)
  - Replaced blue-tinted navy palette with pure neutral dark (`#0d0d0d` background, `#161616` cards)
  - Buttons styled as flat/ghost (no raised button appearance)
  - DarkReader settings: `contrast: 90, sepia: 10`
- **VIT Logo** — removed from navbar; logo-to-homepage wiring removed (`js/navbar.js`)
- **Exam Schedule** — changed from card grid to compact table layout; removed "Report 30 minutes before" notice
- **Download Naming** (`js/course_page.js`, `service_worker/background.js`)
  - Downloads now use the original material title as the filename
  - Folder: `VIT Downloads/<Module Title>/<MaterialName>.<ext>`
- **Mobile Responsiveness** — navbar scrolls horizontally on small screens; sign-out always visible (`js/navbar.js`, `js/navbarcc.js`)
- **Home Navigation** — clicking the VIT logo previously navigated home; home button has been removed in favour of the logo (feature removed in this update)

### Manifest
- Added `js/exam_schedule.js` to content scripts (`manifest.json`)

---

## Notes
- CSP compliance maintained throughout: all navigation uses `dispatchEvent(MouseEvent)`, no `javascript:` href injection.
- Pinned teachers stored under `chrome.storage.sync` key `vtopPinnedTeachers`.
