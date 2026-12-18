# VTop+

VTop+ is a powerful, open-source browser extension designed to enhance the VTOP experience for VIT students. It revamps the interface, adds missing features, and provides a customizable, modern, and dark-mode-ready environment.

## ✨ Key Features

- **IPRTT CAPTCHA autofill**: Reads the six-character image on the IPRTT login page locally, including after an image refresh. You can correct the result before signing in. OCR can misread distorted characters. It never submits the login form or sends images to an external OCR service.

- **Revamped Homepage & UI**: A cleaner, user-friendly dashboard layout with a modern aesthetic. 
- **Dark Mode**: Blue navigation, teal controls, amber event labels, and red headings and warnings on black and charcoal surfaces, with readable hover and keyboard-focus states.
- **Hide CGPA**: Added a privacy toggle feature to hide your CGPA from the dashboard.
- **Official CGPA in the Popup**: Syncs the final CGPA Details table from Student Grade History, with earned and registered credits and a privacy toggle.
- **GPA Calculator**: Automatically shows your official CGPA, registered credits, and earned credits from Grade History. Set a target and next-semester credits to calculate the required GPA. Manual scenarios and planning inputs are saved locally.
- **Saved Course Page Filters**: VTop+ remembers your academic year, semester, and detail visibility. Choose a subject each time you open Course Page. Course materials open with 50 rows by default.
- **Customizable Pins**: Search VTOP's available navigation destinations and pin or unpin them in the bar. The GPA Calculator is included as a default shortcut.
- **Marks totals**: A Total row appears directly below each course’s last assessment in Marks View. The VTop+ popup also shows lost weightage and estimated passing marks for visible results.
- **Class Messages on Dashboard**: Important class announcements are now directly visible on the improved homepage layout.
- **Timetable Layouts & PNG Export**: Switch between vertical and compact horizontal weekly views, remember the choice, and download the complete timetable as a PNG in the current theme. Horizontal view fits laptop screens, with scrolling contained inside the timetable on smaller screens.
- **Sortable Exam Schedule**: CAT1, CAT2, and FAT each have their own sortable table and reset control, including in All. Each section retains its own sort while switching tabs. Click a heading again to reverse; dates and times sort chronologically, slots and seats sort naturally, and missing values stay last.
- **DA (Digital Assignment) Upload Improvements**:
  - View the exact **Upload Status** right on the page.
  - Preview uploaded assignments directly without needing to download them first.
- **Quick Logout**: An accessible logout button directly in the navigation bar.

## 🚀 Installation

Download the Chrome or Firefox ZIP from the [latest GitHub release](https://github.com/PDGamerSG/vtop-extension/releases/latest) and unzip it.

- **Chrome or Edge:** Open `chrome://extensions/` or `edge://extensions/`, enable **Developer mode**, and click **Load unpacked**. Select the extracted folder containing `manifest.json`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json` from the extracted folder. Firefox 109 or newer is supported. Temporary add-ons need to be loaded again after restarting Firefox.

To build from source, clone the repository and run `node build.js`. Use `dist/chrome` or `dist/firefox` in place of the extracted folder. After updating an unpacked build, reload the extension and your VTOP tabs.

In **Examinations → Marks View**, select a semester. VTop+ displays **Total so far** under each course’s assessment table once the displayed assessments have numeric scores. At 100% weightage the row reads **Total**. The totals align with **Max. Mark**, **Weightage %**, **Scored Mark** and **Weightage Mark** as you scroll. VTop+ leaves VTOP’s tables intact and skips the extra row for pending scores or an existing total.

Open **VTop+ → Marks summary** in the browser toolbar for passing estimates. The summary uses only the active tab and is never saved. If VTOP asks you to disable extensions, disable VTop+ in your browser's extension manager and reload VTOP. The popup cannot retrieve blocked marks.

Open **GPA Calculator** from VTOP’s shortcut bar to import your current CGPA and both credit totals automatically. Imports use a 15-minute cache. **Refresh from VTOP** fetches again. Add your target and planned next-semester credits. Saved Grade History data is labeled when the calculator uses it.

Open the extension popup while signed into VTOP to sync your CGPA, or visit **Examinations → Grade History** once. Use **Refresh from VTOP** to fetch the latest Grade History summary. The value is taken from the final **CGPA Details** table rather than the dashboard. GPA data and calculator inputs are stored on the device; pin and appearance preferences use browser extension sync storage.

The calculator's equal-weight mode is an estimate when semesters have different credit loads. Choose the credits mode for credit-weighted results. Enter each semester's GPA (SGPA), not a sequence of cumulative CGPAs.

Run calculation and sorting checks with `node --test tests/*.test.js`. Build either browser alone with `node build.js chrome` or `node build.js firefox`.

The Firefox build is tested from an isolated headless Firefox profile with local VTOP fixtures. It uses Firefox's WebExtension compatibility APIs and does not require your normal Firefox profile or saved login.

## 👨‍💻 Developer

Developed with ❤️ by **Pallab Das**. 

Let's connect!
- [GitHub: @PDGamerSG](https://github.com/PDGamerSG)

## 📝 License

This project is open source. (Add details about licensing if applicable).
