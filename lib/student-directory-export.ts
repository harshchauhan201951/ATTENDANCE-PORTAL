import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import { downloadPdfPagesAsImages } from "./academy-report-export";

type DirectoryStudent = {
  id: number;
  student_username: string;
  student_name: string | null;
  roll_number: string | null;
  school_name: string | null;
  admission_date: string | null;
  admission_history?: Array<{ date: string; type: string }> | null;
  is_active: boolean;
  class_name: string | null;
  section: string | null;
  date_of_birth: string | null;
  father_name: string | null;
  mother_name: string | null;
  student_mobile: string | null;
  father_mobile: string | null;
  mother_mobile: string | null;
  father_phone: string | null;
  mother_phone: string | null;
  address: string | null;
  city: string | null;
  gender: string | null;
  blood_group: string | null;
  email: string | null;
  notes: string | null;
};

function admissionEntries(student: DirectoryStudent) {
  const current = String(student.admission_date || "").slice(0, 10);
  const history = (student.admission_history || [])
    .filter((entry) => entry?.date)
    .map((entry) => ({ date: entry.date.slice(0, 10), type: entry.type || "Admission" }));
  const currentEntry = history.find((entry) => entry.date === current);
  const entries = history.filter((entry) => entry.date !== current).sort((a, b) => a.date.localeCompare(b.date));
  if (current) entries.push(currentEntry || { date: current, type: entries.length ? "Re-admission" : "Initial admission" });
  return entries.map((entry, index) => ({
    ...entry,
    type: entry.type === "Initial admission" ? "First admission" : entry.type,
    status: index === entries.length - 1 ? (student.is_active ? "ACTIVE" : "DEACTIVATED") : "DONE",
  }));
}

function profileFields(student: DirectoryStudent): Array<[string, string]> {
  const value = (input: string | null | undefined) => String(input || "").trim() || "—";
  return [
    ["Student ID", value(student.student_username)], ["Username", value(student.student_username)],
    ["Academy roll number", value(student.roll_number)], ["Account status", student.is_active ? "ACTIVE" : "DEACTIVATED"],
    ["Class", value(student.class_name)], ["Section", value(student.section)],
    ["School", value(student.school_name)], ["Date of birth", value(student.date_of_birth)],
    ["Gender", value(student.gender)], ["Blood group", value(student.blood_group)],
    ["Father's name", value(student.father_name)], ["Mother's name", value(student.mother_name)],
    ["Student mobile", value(student.student_mobile)], ["Father mobile", value(student.father_mobile || student.father_phone)],
    ["Mother mobile", value(student.mother_mobile || student.mother_phone)], ["Email", value(student.email)],
    ["Address", value(student.address)], ["City", value(student.city)], ["Notes", value(student.notes)],
  ];
}

export function downloadStudentDirectoryExcel(students: DirectoryStudent[]) {
  const rows = students.map((student) => Object.fromEntries([
    ...profileFields(student),
    ["Admission history", admissionEntries(student).map((entry) => `${entry.date} · ${entry.type} · ${entry.status}`).join("\n") || "—"],
  ]));
  const history = students.flatMap((student) => admissionEntries(student).map((entry) => ({
    "Student ID": student.student_username, "Student name": student.student_name || "", Date: entry.date, Event: entry.type, Status: entry.status,
  })));
  const workbook = XLSX.utils.book_new();
  const profilesSheet = XLSX.utils.json_to_sheet(rows);
  profilesSheet["!cols"] = profileFields(students[0]).map(([label]) => ({ wch: label === "Address" || label === "Notes" ? 35 : 22 })).concat({ wch: 48 });
  XLSX.utils.book_append_sheet(workbook, profilesSheet, "Students");
  const historySheet = XLSX.utils.json_to_sheet(history);
  historySheet["!cols"] = [16, 28, 16, 22, 18].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, historySheet, "Admission history");
  XLSX.writeFile(workbook, "RACER_ACADEMY_STUDENTS.xlsx");
}

function buildStudentDirectoryPdf(students: DirectoryStudent[]) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = 0;
  const header = () => {
    pdf.setFillColor(17, 44, 81); pdf.rect(0, 0, 210, 27, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(17);
    pdf.text("RACER ACADEMY", 14, 12);
    pdf.setFontSize(9); pdf.text("STUDENT DIRECTORY  |  OFFICIAL RECORD", 14, 20);
    y = 35;
  };
  const nextPage = () => { pdf.addPage(); header(); };
  header();
  students.forEach((student, index) => {
    if (index) nextPage();
    pdf.setTextColor(17, 44, 81); pdf.setFont("helvetica", "bold"); pdf.setFontSize(13);
    const nameLines = pdf.splitTextToSize(student.student_name || student.student_username, 180) as string[];
    pdf.text(nameLines, 14, y); y += nameLines.length * 6 + 4;
    const field = (label: string, content: string) => {
      pdf.setFontSize(9);
      const lines = pdf.splitTextToSize(content, 119) as string[];
      for (let offset = 0; offset < lines.length;) {
        if (y > 277) nextPage();
        const count = Math.min(lines.length - offset, Math.max(1, Math.floor((280 - y) / 4.5)));
        pdf.setFont("helvetica", "bold"); pdf.setTextColor(65, 84, 112);
        if (!offset) pdf.text(label, 14, y);
        pdf.setFont("helvetica", "normal"); pdf.setTextColor(24, 37, 57);
        pdf.text(lines.slice(offset, offset + count), 77, y, { lineHeightFactor: 1.4 });
        y += count * 4.5 + 2; offset += count;
      }
    };
    profileFields(student).forEach(([label, content]) => field(label, content));
    if (y > 265) nextPage();
    y += 3; pdf.setFillColor(232, 239, 249); pdf.rect(14, y - 4, 182, 8, "F");
    pdf.setFont("helvetica", "bold"); pdf.setTextColor(17, 44, 81); pdf.text("Admission history", 17, y + 1); y += 10;
    const entries = admissionEntries(student);
    if (!entries.length) field("History", "Not recorded");
    entries.forEach((entry) => field(entry.date, `${entry.type} · ${entry.status}`));
  });
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setDrawColor(220, 228, 239); pdf.line(14, 286, 196, 286);
    pdf.setFontSize(8); pdf.setFont("helvetica", "normal"); pdf.setTextColor(90, 105, 125);
    pdf.text(`RACER ACADEMY  |  Page ${page} of ${pages}`, 14, 292);
  }
  return pdf;
}

export async function downloadStudentDirectoryReport(students: DirectoryStudent[], images = false) {
  const pdf = buildStudentDirectoryPdf(students);
  const name = "RACER_ACADEMY_STUDENTS.pdf";
  if (images) await downloadPdfPagesAsImages(pdf, name);
  else pdf.save(name);
}
