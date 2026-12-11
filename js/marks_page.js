let modify_marks_page = () => {
    if (!document.getElementById("vit-ext-mark-status-styles")) {
        const style = document.createElement("style");
        style.id = "vit-ext-mark-status-styles";
        style.textContent = `
            html body tr.vtop-mark-warning > td { background: #ffc7c7 !important; color: #7f1d1d !important; }
            html body tr.vtop-mark-success > td { background: #ddf5c4 !important; color: #285116 !important; }
            html[data-vtop-dark="true"] body tr.vtop-mark-warning > td { background: #702b32 !important; color: #ffe1e4 !important; }
            html[data-vtop-dark="true"] body tr.vtop-mark-success > td { background: #24462d !important; color: #d9f8dd !important; }
        `;
        document.head.appendChild(style);
    }
    let tables = document.querySelectorAll(".customTable-level1 > tbody"); // select all Tables
    let subject_header = Array.from(document.querySelectorAll(".tableContent"));
    let i = 0;
    for (let j = 0; j < tables.length; j++) {
        if (tables[j].dataset.vtopMarksProcessed) { i += 2; continue; }
        let other = false, colspan = 8;
        // To get the subject code
        let sub_header_row = subject_header[i].getElementsByTagName("td");
        let sub_type = sub_header_row[4].innerHTML;
        i += 2;
        let tot_max_marks = 0,
            tot_weightage_percent = 0,
            tot_scored = 0,
            tot_weightage_equi = 0,
            tot_class_avg = 0;

        let table_marks = tables[j].querySelectorAll(".tableContent-level1"); // select rows excluding header
        table_marks = Array.from(table_marks);

        for (let k = 0; k < table_marks.length; k++) {
            if (table_marks[k].style.background != '') {
                other = true;
                colspan = 11;
                continue;
            }

            let content = table_marks[k].innerHTML.split("<td>");

            //Removing the tabs and other tags
            let max_marks = content[3].replace(/[^0-9.]+/g, "");
            let weightage_percent = content[4].replace(/[^0-9.]+/g, "");
            let scored = content[6].replace(/[^0-9.]+/g, "");
            let weightage_equi = content[7].replace(/[^0-9.]+/g, "");
            let class_avg = (content[8] || "").replace(/[^0-9.]+/g, "");

            //converting string to float
            tot_max_marks += parseFloat(max_marks) || 0;
            tot_weightage_percent += parseFloat(weightage_percent) || 0;
            tot_scored += parseFloat(scored) || 0;
            tot_weightage_equi += parseFloat(weightage_equi) || 0;
            tot_class_avg += parseFloat(class_avg) || 0;
        };

        //Add the row to display totals
        if (!other) {
            tables[j].innerHTML += `
        <tr class="tableHeader-level1">
            <td style="text-align:left;"></td>
            <td style="text-align:left;"><b>Total:</b></td>
            <td style="text-align:left;">${tot_max_marks.toFixed(2)}</td>
            <td style="text-align:left;">${tot_weightage_percent.toFixed(2)}</td>
            <td style="text-align:left;"></td>
            <td style="text-align:left;"><b>${tot_scored.toFixed(2)}</b></td>
            <td style="text-align:left;"><b>${tot_weightage_equi.toFixed(2)}</b></td>
            <td style="text-align:left;"><b>Lost Weightage Marks: ${(tot_weightage_percent - tot_weightage_equi).toFixed(2)}</b></td>
        </tr>
        `;
        } else {
            tables[j].innerHTML += `
        <tr class="tableHeader-level1">
            <td style="text-align:left;"></td>
            <td style="text-align:left;"><b>Total:</b></td>
            <td style="text-align:left;">${tot_max_marks.toFixed(2)}</td>
            <td style="text-align:left;">${tot_weightage_percent.toFixed(2)}</td>
            <td style="text-align:left;"></td>
            <td style="text-align:left;"><b>${tot_scored.toFixed(2)}</b></td>
            <td style="text-align:left;"><b>${tot_weightage_equi.toFixed(2)}</b></td>
            <td style="text-align:left;">${tot_class_avg.toFixed(2)}</td>
            <td style="text-align:left;"> </td>
            <td style="text-align:left;"><b>Lost Weightage Marks:</b></td>
            <td style="text-align:left;">${(tot_weightage_percent - tot_weightage_equi).toFixed(2)}</td>
        </tr>
        `;
        }

        //FAT passing marks
        let pass_marks;

        //Theory Subjects
        if (sub_type.includes("Theory") && tot_weightage_percent == 60) {
            if (tot_weightage_equi >= 34) {
                pass_marks = 40;
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-success">
                    <td colspan="${colspan}" style="text-align:center">You need only ${pass_marks} marks out of 100 in FAT to pass theory component 🥳</td>
                </tr>
                `;
            }
            else {
                pass_marks = ((34 - tot_weightage_equi) * 2.5) + 40;
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-warning">
                    <td colspan="${colspan}" style="text-align:center"><b>Minimum marks required to clear this component is : ${pass_marks.toFixed(2)} in FAT</b></td>
                </tr>
                `;
            }
        }

        //Labs
        else if ((sub_type.includes("Lab") || sub_type.includes("Online")) && tot_weightage_percent == 60) {
            if (tot_weightage_equi >= 50) {
                pass_marks = "You have fulfilled the criteria of passing the Lab Component 🥳";
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-success">
                    <td colspan="${colspan}" style="text-align:center">${pass_marks}</td>
                </tr>
                `;
            }
            else {
                pass_marks = 50 - tot_weightage_equi;
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-warning">
                    <td colspan="${colspan}" style="text-align:center"><b>Minimum marks required to clear this component is : ${pass_marks.toFixed(2)} in FAT</b></td>
                </tr>
                `;
            }
        }

        //STS
        else if (sub_type.includes("Soft") && tot_weightage_percent == 60) {
            if (tot_weightage_equi >= 50) {
                pass_marks = "You have fulfilled the criteria of passing the STS 🥳";
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-success">
                    <td colspan="${colspan}" style="text-align:center">${pass_marks}</td>
                </tr>
                `;
            }
            else {
                pass_marks = 50 - tot_weightage_equi;
                tables[j].innerHTML += `
                <tr class="tableContent-level1 vtop-mark-warning">
                    <td colspan="${colspan}" style="text-align:center"><b>Minimum marks required to clear STS is : ${pass_marks.toFixed(2)} marks</b></td>
                </tr>
                `;
            }
        }
        tables[j].dataset.vtopMarksProcessed = "true";
    };
};
chrome.runtime.onMessage.addListener((request) => {
    if (request.message === "mark_view_page") {
        try {
            modify_marks_page();
        } catch (error) {
            // console.log(error);
        }
    }
});
