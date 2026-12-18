// Representative VTOP responses for the isolated Firefox smoke test.
const nativeLinks = `
  <a data-url="academics/common/StudentAttendance" href="#attendance">Class Attendance</a>
  <a id="EXM0011" data-url="examinations/StudentMarkView" href="#marks">Marks View</a>
  <a id="ACD0045" data-url="academics/common/StudentCoursePage" href="#course">Course Page</a>
  <a data-url="academics/common/StudentTimeTable" href="#timetable">Time Table</a>
  <a data-url="examinations/StudExamSchedule" href="#exams">Exam Schedule</a>
  <a data-url="examinations/examGradeView/StudentGradeHistory" href="#history">Student Grade History</a>
  <a data-url="library/Library" href="#library">Library</a>`;

const shell = (content, title = "VTOP fixture") => `<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title><style>
    * { box-sizing: border-box; } body { margin: 0; background: white; color: #172033; font: 14px system-ui; }
    nav.navbar { display:flex; align-items:center; background:#214d78; padding:12px; min-width:0; max-width:100%; }
    .navbar-header { min-width:0; max-width:100%; } .collapse.navbar-collapse { min-width:0; max-width:100%; }
    .VTopHeaderStyle { display:none; } #native-links { display:none; }
    #b5-pagewrapper { padding:20px; min-width:0; max-width:100%; } #course-root { min-width:0; max-width:100%; overflow-x:auto; }
    button, select, input { font:inherit; } select { max-width:100%; } button { cursor:pointer; }
    table { border-collapse:collapse; } .dataTables_wrapper { max-width:100%; overflow-x:auto; } fieldset { margin:12px 0; border:1px solid #cbd5e1; min-width:0; }
    legend { font-weight:600; padding:4px; } .card { border:1px solid #cbd5e1; margin:12px 0; }
    .card-header { padding:10px; } .card-body { padding:12px; } [hidden] { display:none !important; }
    .btn-primary { color:white; } #materials-table td { padding:10px; border-bottom:1px solid #ddd; }
  </style><script>
    async function getCourseDetail(select) {
      if (!select.value) return;
      const response = await fetch('/vtop/processViewStudentCourseDetail?course=' + select.value);
      document.querySelector('#course-root').innerHTML = await response.text();
    }
  </script></head><body><nav class="navbar"><div class="navbar-header"></div><div class="collapse navbar-collapse"></div>
  <span class="VTopHeaderStyle">24TEST001 (STUDENT)</span></nav><div id="native-links">${nativeLinks}</div>
  <div id="page-wrapper" hidden></div>
  <main id="b5-pagewrapper"><input type="hidden" id="authorizedIDX" name="authorizedID" value="24TEST001">
  <input type="hidden" id="authorizedID" value="24TEST001"><input type="hidden" name="_csrf" value="fixture-csrf">
  ${content}</main></body></html>`;

const gradeHistory = `<table><tr><th>Credits Registered</th><th>Credits Earned</th><th>CGPA</th></tr>
<tr><td>97</td><td>95</td><td>9.17</td></tr></table>`;

function course(active = "") {
  const options = [
    ["CS101", "Fall Semester 2026-27", "Networks"], ["CS102", "Winter Semester 2026-27", "Programming"],
    ["CS103", "Fall Semester 2025-26", "Systems"], ["CS104", "Winter Semester 2025-26", "Databases"],
  ].map(([id, semester, name]) => `<option value="${id}" data-courseid="${id}"${active === id ? " selected" : ""}>${id} - ${name} - ${semester}</option>`).join("");
  return `<form id="courseForm"><fieldset><legend>Course Selection</legend>
    <select id="courseId" aria-label="Course" onchange="getCourseDetail(this)"><option value="">Choose a course</option>${options}</select></fieldset>
    <fieldset data-detail><legend>Course Details</legend><div id="courseAccordion">
      <table><tbody><tr>${Array.from({ length:14 }, (_, i) => `<td>${i === 8 ? "CS104" : i === 9 ? "Databases" : "fixture"}</td>`).join("")}</tr></tbody></table>
    </div></fieldset><fieldset data-materials><legend>Course Materials</legend>
      <div class="dataTables_wrapper"><div class="dataTables_length"><label>Show <select name="materials_length" aria-label="Materials per page">
        <option value="10">10</option><option value="25">25</option><option value="50">50</option></select> entries</label></div>
        <table id="materials-table"><tbody><tr><td>Reference</td><td>
          <a class="btn-link" data-downloadurl="downloadPdf/reference" title="Reference Notes">Reference_Notes.pdf</a></td></tr>
          <tr><td><span>Faculty Notes</span></td><td>Faculty</td><td><button type="button" class="download-btn" data-fileid="faculty">Download faculty notes</button></td></tr>
        </tbody></table></div></fieldset></form>
    <form id="courseMaterialstudentfileDown" action="/vtop/downloadCourseMaterialFacultyPdf"></form>`;
}

const courseData = [
  ["CS101", "Computer Networks", "SJT-109"], ["CS102", "Programming Languages", "SJT-110"],
  ["CS103", "Operating Systems", "SJT-111"], ["CS104", "Database Systems", "TT-G01"],
  ["CS105", "Networks Laboratory", "SJT-G18"], ["STS101", "Soft Skills", "SJT-112"],
];
function timetable() {
  const registration = `<table><tbody><tr>${["#", "Class", "Course", "L T P J C", "Type", "Category", "Status", "Slot / Venue", "Faculty"].map(x=>`<th>${x}</th>`).join("")}</tr>`
    + courseData.map(([code,title,venue],i)=>`<tr><td>${i+1}</td><td>C${i}</td><td>${code} - ${title}</td><td>3 0 0 0 3.0</td><td>TH</td><td>Core</td><td>Registered</td><td>A1 - ${venue}</td><td>Faculty</td></tr>`).join("") + "</tbody></table>";
  const assigned = (code, type) => {
    const course = courseData.find(c=>c[0]===code);
    return `<td bgcolor="#FC6C85">A1-${code}-${type}-${course[2]}-ALL</td>`;
  };
  const slot = (code, type) => code ? assigned(code,type) : "<td>-</td>";
  const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const grid = days.map((day,i)=>{
    const theory = Array(14).fill(null); const lab = Array(14).fill(null);
    theory[i % 5] = courseData[i % 4][0]; theory[7+(i%3)] = "STS101";
    if (i < 5) { lab[2] = lab[3] = "CS105"; }
    return `<tr><td rowspan="2">${day}</td><td>THEORY</td>${theory.map(c=>slot(c,c==="STS101"?"SS":"TH")).join("")}</tr>
      <tr><td>LAB</td>${lab.map(c=>slot(c,"LO")).join("")}</tr>`;
  }).join("");
  return `<select id="semesterSubId"><option>Fall Semester 2026-27</option></select>${registration}<div class="table-responsive"><table id="timeTableStyle"><tbody>${grid}</tbody></table></div>`;
}

const examEntries = {
  FAT: [
    [1,"CS101","Networks","TH","C1","A10","03-Jan-2027","FN","08:00","09:00 AM","SJT","A","2"],
    [2,"CS102","Programming","TH","C2","A2","22-Nov-2026","AN","13:00","02:00 PM","TT","B","10"],
    [3,"CS103","Systems","LO","C3","A1","01-Dec-2026","FN","08:00","10:00 AM","SJT","A","1"],
    [4,"CS104","Databases","SS","C4","B2","","","","","","",""],
  ],
  CAT2: [[1,"CS104","Databases","TH","C4","B1","02-Dec-2026","FN","08:00","09:00 AM","SJT","C","3"],
    [2,"CS101","Networks","TH","C1","A1","01-Dec-2026","AN","13:00","02:00 PM","TT","A","2"]],
  CAT1: [[1,"CS102","Programming","TH","C2","A1","15-Nov-2026","AN","13:00","02:00 PM","SJT","D","3"]],
};
function exams() {
  return `<form id="examSchedule"><select id="semesterSubId"><option>Fall Semester 2026-27</option></select></form>
  <div id="fixedTableContainer"><table class="customTable"><tbody>${Object.entries(examEntries).map(([section,rows]) =>
    `<tr><td class="panelHead-secondary" colspan="13">${section}</td></tr><tr class="tableHeader">${Array(13).fill('<td>Header</td>').join("")}</tr>`
    + rows.map(row=>`<tr>${row.map(value=>`<td>${value}</td>`).join("")}</tr>`).join("")).join("")}</tbody></table></div>`;
}
const marks = `<style>
  .customTable { width:100% }
  .customTable-level1 { width:80%; margin:auto; min-width:820px }
  .customTable td { padding:5px; border:1px solid #c6d6e6 }
  .tableHeader { background:#2e7396; color:white; text-align:center }
  .tableHeader-level1 { background:#e6ebf2; text-align:center }
</style><h2>Marks View</h2><select id="semesterSubId"><option>Fall</option></select>
<table class="customTable"><tbody>
<tr class="tableHeader"><td>Sl.No.</td><td>ClassNbr</td><td>Course Code</td><td>Course Title</td><td>Course Type</td></tr>
<tr class="tableContent"><td>1</td><td>C1</td><td>STS101</td><td>Soft Skills</td><td>Soft Skill</td></tr>
<tr class="tableContent"><td colspan="5"><table class="customTable-level1"><tbody>
  <tr class="tableHeader-level1"><td>Sl.No.</td><td>Mark Title</td><td>Max. Mark</td><td>Weightage %</td><td>Status</td><td>Scored Mark</td><td>Weightage Mark</td><td>Remark</td></tr>
  <tr class="tableContent-level1"><td>1</td><td>Assessment</td><td>100</td><td>60</td><td>Present</td><td>71.67</td><td>43</td><td>40</td></tr>
</tbody></table></td></tr></tbody></table>`;
const dashboard = `<div class="card"><div class="card-header">CGPA and CREDIT Status</div><div class="card-body">Dashboard CGPA 9.16</div></div>`;
const assignments = `<select id="semesterSubId"><option value="fall">Fall</option></select><table class="customTable"><tbody>
<tr class="tableHeader">${["Sl.No.","Class Nbr","Course Code","Course Title","Course Type","Faculty Name","Dashboard"].map(t=>`<td>${t}</td>`).join("")}</tr>
<tr class="tableContent"><td>1</td><td>C1</td><td>CS101</td><td>Networks</td><td>TH</td><td>Faculty</td><td>Dashboard</td></tr></tbody></table>`;
const assignmentDetails = `<table class="customTable"><tbody>
<tr class="tableContent"><td>1</td><td>CS101</td><td>Networks</td></tr>
<tr class="tableContent"><td>1</td><td>Assignment 1</td><td>10</td><td>10</td><td><span style="color:green">01-Dec-2030</span></td><td>Question</td><td>Uploaded <button type="button" id="downloadStudentDA" data-code="A1" data-classid="C1">Download</button></td></tr>
<tr class="tableContent"><td>2</td><td>Assignment 2</td><td>10</td><td>10</td><td><span style="color:green">10-Dec-2030</span></td><td>Question</td><td>-</td></tr>
</tbody></table><form id="downloadStudentDAForm" action="/vtop/examinations/downloadSTudentDA/"><input name="authorizedID" value="24TEST001"><input name="code1" id="code1"><input name="classId1" id="classId1"></form>`;

function pdf() {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const stream='BT /F1 18 Tf 30 110 Td (VTop+ Firefox QA) Tj ET';
  objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  let result='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((object,i)=>{offsets.push(Buffer.byteLength(result));result+=`${i+1} 0 obj\n${object}\nendobj\n`;});
  const offset=Buffer.byteLength(result);
  result+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  return Buffer.from(result);
}
module.exports = { shell, gradeHistory, course, timetable, exams, marks, dashboard, assignments, assignmentDetails, pdf, examEntries };
