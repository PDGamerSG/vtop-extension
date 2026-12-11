(function (root) {
  "use strict";

  const numberInRange = (value, label, min, max) => {
    if (value === null || value === undefined || String(value).trim() === "") {
      throw new Error(`Enter ${label}.`);
    }
    const number = Number(value);
    if (!Number.isFinite(number) || number < min || number > max) {
      throw new Error(`${label} must be between ${min} and ${max}.`);
    }
    return number;
  };

  const calculatePlan = ({ semesters, target, nextCredits }) => {
    if (!Array.isArray(semesters) || !semesters.length) throw new Error("Add at least one completed semester.");
    const targetCGPA = numberInRange(target, "your target CGPA", 0, 10);
    const upcomingCredits = numberInRange(nextCredits, "next semester credits", 0.01, 1000);
    let totalCredits = 0;
    let points = 0;
    semesters.forEach((semester, index) => {
      const gpa = numberInRange(semester.gpa, `Semester ${index + 1} GPA`, 0, 10);
      const credits = numberInRange(semester.credits, `Semester ${index + 1} credits`, 0.01, 1000);
      totalCredits += credits;
      points += gpa * credits;
    });
    const requiredGPA = (targetCGPA * (totalCredits + upcomingCredits) - points) / upcomingCredits;
    return {
      currentCGPA: points / totalCredits,
      totalCredits,
      requiredGPA,
      // Round up so the displayed recommendation actually meets the target.
      recommendedGPA: Math.max(0, Math.ceil((requiredGPA - 1e-9) * 100) / 100),
      maxCGPA: (points + 10 * upcomingCredits) / (totalCredits + upcomingCredits),
      status: requiredGPA > 10 + 1e-9 ? "unreachable" : requiredGPA <= 0 ? "already-secured" : "reachable",
    };
  };

  const api = { calculatePlan };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VTopGPA = api;
})(globalThis);
