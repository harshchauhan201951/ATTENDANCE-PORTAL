"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import { supabase } from "../../../../lib/supabase";
import { isStudentEligibleForDate, type AdmissionHistoryEntry } from "../../../../lib/admission-date";
import { downloadPdfFile } from "../../../../lib/download-pdf";
import { downloadPdfPagesAsImages } from "../../../../lib/academy-report-export";
import { getTeacherFeePdfLocks, useHindiPdfFont } from "../../../../lib/teacher-fee-pdf-lock";

type Student = { id: number; student_name: string | null; student_username: string | null; class_name: string | null; is_active: boolean | null; admission_date?: string | null; admission_history?: AdmissionHistoryEntry[] | null };
type OfflineTest = { id: number; title: string; description: string | null; class_name: string | null; target_classes: string[] | null; scheduled_date: string | null; created_at: string | null; created_by: number | null };
type Result = { id: number; student_id: number; total_marks: number | null; obtained_marks: number | null; percentage: number | null; submitted_at: string | null };

const PREFIX = "[OFFLINE TEST] ";
const cleanFilePart = (value: string) => value.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "") || "Student";
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function TeacherOfflineTestsPage() {
  const router = useRouter();
  const [students, setStudents] = useState<Student[]>([]);
  const [tests, setTests] = useState<OfflineTest[]>([]);
  const [date, setDate] = useState(today);
  const [totalMarks, setTotalMarks] = useState("");
  const [marksByStudent, setMarksByStudent] = useState<Record<number, string>>({});
  const [attendanceByStudent, setAttendanceByStudent] = useState<Record<number, string>>({});
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [selectedTestId, setSelectedTestId] = useState<number | null>(null);
  const [editingTestId, setEditingTestId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingTestId, setDeletingTestId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacherId") || localStorage.getItem("teacher_id"));
    const [studentsResponse, testsResponse, assignedResponse] = await Promise.all([
      supabase.from("students").select("id,student_name,student_username,class_name,is_active,admission_date,admission_history").order("student_name"),
      supabase.from("quiz_tests").select("id,title,description,class_name,target_classes,scheduled_date,created_at,created_by").like("title", `${PREFIX}%`).order("created_at", { ascending: false }),
      Number.isInteger(teacherId) && teacherId > 1
        ? supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: teacherId })
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (studentsResponse.error) setMessage(`Could not load students: ${studentsResponse.error.message}`);
    else if (assignedResponse.error) setMessage(`Could not check your student list: ${assignedResponse.error.message}`);
    else {
      const assignedIds = assignedResponse.data === null ? null : new Set((assignedResponse.data || []).map((row: { student_id: number }) => Number(row.student_id)));
      const roster = (studentsResponse.data || []) as Student[];
      setStudents(assignedIds ? roster.filter((student) => assignedIds.has(Number(student.id))) : roster);
    }
    if (testsResponse.error) setMessage(`Could not load offline tests: ${testsResponse.error.message}`);
    else setTests((testsResponse.data || []) as OfflineTest[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    // Loading remote student and test records is the initial page synchronization.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  }, [loadWorkspace]);

  const classStudents = useMemo(() => students
    .filter((student) => isStudentEligibleForDate(student.admission_date, student.admission_history, date, student.is_active))
    .sort((a, b) => String(a.class_name || "").localeCompare(String(b.class_name || ""), undefined, { numeric: true, sensitivity: "base" }) || String(a.student_name || "").localeCompare(String(b.student_name || ""), undefined, { sensitivity: "base" })), [students, date]);
  const rows = useMemo(() => classStudents.map((student) => {
    const attendanceStatus = attendanceByStudent[student.id] || "";
    return {
      student,
      attendanceStatus,
      marks: marksByStudent[student.id] ?? (attendanceStatus === "absent" ? "0" : ""),
    };
  }), [classStudents, marksByStudent, attendanceByStudent]);
  const enteredCount = rows.filter((row) => row.marks.trim() !== "").length;
  const enteredSum = rows.reduce((sum, row) => sum + (row.marks.trim() === "" ? 0 : Number(row.marks)), 0);
  const average = enteredCount ? enteredSum / enteredCount : 0;
  const absentCount = rows.filter((row) => row.attendanceStatus === "absent").length;
  const nextTestNumber = useMemo(() => Math.max(tests.length, ...tests.map((test) => Number(test.title.match(/Offline Quiz Test\s*(\d+)/i)?.[1] || 0))) + 1, [tests]);
  const nextTestTitle = `Offline Quiz Test ${nextTestNumber}`;

  useEffect(() => {
    let current = true;
    const studentIds = classStudents.map((student) => Number(student.id));
    setAttendanceByStudent({});
    if (!date || studentIds.length === 0) {
      setAttendanceLoading(false);
      return () => { current = false; };
    }

    setAttendanceLoading(true);
    void (async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("student_id,status")
        .eq("attendance_date", date)
        .in("student_id", studentIds);
      if (!current) return;
      if (error) {
        setMessage(`Could not load attendance for ${date}: ${error.message}`);
        setAttendanceByStudent({});
      } else {
        setAttendanceByStudent(Object.fromEntries((data || []).map((record) => [Number(record.student_id), String(record.status || "").toLowerCase()])));
      }
      setAttendanceLoading(false);
    })();

    return () => { current = false; };
  }, [classStudents, date]);

  async function showTest(test: OfflineTest) {
    setSelectedTestId(test.id);
    setMessage("");
    const { data, error } = await supabase.from("quiz_results").select("id,student_id,total_marks,obtained_marks,percentage,submitted_at").eq("quiz_id", test.id).order("obtained_marks", { ascending: false });
    if (error) {
      setMessage(`Could not load marks: ${error.message}`);
      setResults([]);
      return [] as Result[];
    }
    const loadedResults = (data || []) as Result[];
    setResults(loadedResults);
    return loadedResults;
  }

  async function editOfflineTest(test: OfflineTest) {
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacherId") || localStorage.getItem("teacher_id"));
    if (teacherId !== 1 && Number(test.created_by) !== teacherId) {
      setMessage("You can only edit offline tests you created.");
      return;
    }
    const loadedResults = await showTest(test);
    const savedMarks = Object.fromEntries(loadedResults.map((result) => [result.student_id, String(result.obtained_marks ?? "")]));
    const savedTotal = loadedResults[0]?.total_marks ?? Number(test.description?.match(/total marks\s+([\d.]+)/i)?.[1] || "");
    setMarksByStudent(savedMarks);
    setTotalMarks(savedTotal ? String(savedTotal) : "");
    setDate(test.scheduled_date || today());
    setEditingTestId(test.id);
    setMessage(`Editing ${test.title.slice(PREFIX.length)}. Changes will update the saved test.`);
    window.setTimeout(() => document.getElementById("offline-test-entry")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function cancelEdit() {
    setEditingTestId(null);
    setMarksByStudent({});
    setTotalMarks("");
    setDate(today());
    setMessage("");
  }

  async function deleteOfflineTest(test: OfflineTest) {
    const testName = test.title.slice(PREFIX.length);
    if (!window.confirm(`Delete ${testName}? Its saved marks and result records for all students will also be deleted.`)) return;
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacherId") || localStorage.getItem("teacher_id"));
    if (!Number.isFinite(teacherId) || teacherId <= 0) {
      setMessage("Teacher account ID was not found. Please sign in again.");
      return;
    }

    setDeletingTestId(test.id);
    setMessage("");
    try {
      const response = await fetch("/api/teacher/offline-tests/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId, quizId: test.id }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || "Unable to delete the offline test.");

      setTests((current) => current.filter((item) => item.id !== test.id));
      if (selectedTestId === test.id) {
        setSelectedTestId(null);
        setResults([]);
      }
      if (editingTestId === test.id) {
        setEditingTestId(null);
        setMarksByStudent({});
      }
      setMessage(`Deleted ${testName} and its ${Number(payload.deletedResults || 0)} saved student result(s).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to delete the offline test.");
    } finally {
      setDeletingTestId(null);
    }
  }

  async function saveTest() {
    setMessage("");
    const existingTest = tests.find((test) => test.id === editingTestId);
    const cleanTitle = existingTest?.title.slice(PREFIX.length) || nextTestTitle;
    const maximum = totalMarks.trim() === "" ? 100 : Number(totalMarks);
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacherId") || localStorage.getItem("teacher_id"));
    if (!Number.isFinite(teacherId) || teacherId <= 0) return setMessage("Teacher account ID was not found. Please sign in again.");
    if (!rows.length) return setMessage("There are no active students in your roster.");
    if (!Number.isFinite(maximum) || maximum <= 0) return setMessage("Enter a valid total mark greater than zero.");
    const incomplete = rows.filter((row) => row.marks.trim() === "");
    if (incomplete.length) return setMessage(`Enter marks for all ${rows.length} students. Use 0 for an absent student.`);
    const invalid = rows.find((row) => !Number.isFinite(Number(row.marks)) || Number(row.marks) < 0 || Number(row.marks) > maximum);
    if (invalid) return setMessage(`Marks for ${invalid.student.student_name || invalid.student.student_username || "a student"} must be between 0 and ${maximum}.`);

    setSaving(true);
    const targetClasses = Array.from(new Set(rows.map(({ student }) => String(student.class_name || "").trim().toUpperCase()).filter(Boolean)));
    const normalizedClass = targetClasses[0] || null;
    const quizValues = {
      title: `${PREFIX}${cleanTitle}`,
      description: `Offline class test · total marks ${maximum}`,
      class_name: normalizedClass,
      class_names: targetClasses,
      target_classes: targetClasses,
      subject: "Others",
      scheduled_date: date || today(),
      scheduled_time: "05:00:00",
      access_mode: "any_time",
      // The live quiz_tests constraint accepts 30 minutes; 1 is below its minimum.
      duration_minutes: 30,
      marks_per_question: maximum,
      negative_marks: 0,
      pass_percentage: 0,
      is_published: false,
      created_by: teacherId,
    };
    let quizId = editingTestId;
    if (editingTestId) {
      const { data: updatedQuiz, error: updateError } = await supabase.from("quiz_tests").update(quizValues).eq("id", editingTestId).select("id").maybeSingle();
      if (updateError || !updatedQuiz) {
        setMessage(updateError?.message || "Could not update the saved offline test.");
        setSaving(false);
        return;
      }
      quizId = Number(updatedQuiz.id);
    } else {
      const { data: newQuiz, error: quizError } = await supabase.from("quiz_tests").insert(quizValues).select("id").single();
      if (quizError || !newQuiz) {
        setMessage(quizError?.message || "Could not create the offline test.");
        setSaving(false);
        return;
      }
      quizId = Number(newQuiz.id);
    }

    const outcomes = await Promise.all(rows.map(async ({ student, marks }) => {
      try {
        const response = await fetch("/api/quiz-tests/assignment-marks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacherId, quizId, studentId: student.id, obtainedMarks: Number(marks), totalMarks: maximum }),
        });
        const payload = await response.json();
        return { student, ok: response.ok && payload.success, error: payload.error as string | undefined };
      } catch {
        return { student, ok: false, error: "Network error" };
      }
    }));
    const failed = outcomes.filter((outcome) => !outcome.ok);
    setSaving(false);
    if (failed.length) {
      setMessage(`Saved ${outcomes.length - failed.length} of ${outcomes.length}. ${failed[0].student.student_name || "A student"}: ${failed[0].error || "save failed"}. Open this test below to review saved marks.`);
    } else {
      try {
        const noticeResponse = await fetch("/api/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentIds: rows.map(({ student }) => Number(student.id)),
            category: "quiz",
            title: "📊 Offline Test Result Published",
            message: `${cleanTitle} का result RACER ACADEMY portal पर publish कर दिया गया है। अपना score देखने के लिए Quiz Results खोलें।`,
            url: "/student/quiz-tests/results",
            notificationKey: `offline-test-result:${quizId}:${Date.now()}`,
            metadata: { source: "offline_test_result_published", quizId, scheduledDate: date || today() },
          }),
        });
        if (!noticeResponse.ok) console.error("Offline quiz result notification failed:", await noticeResponse.json().catch(() => null));
      } catch (noticeError) {
        console.error("Offline quiz result notification request failed:", noticeError);
      }
      setMarksByStudent({});
      setEditingTestId(null);
      setMessage(`${editingTestId ? "Updated" : "Saved"} ${cleanTitle} for ${rows.length} students. Class average: ${average.toFixed(2)} / ${maximum}.`);
    }
    await loadWorkspace();
    const updated = { id: quizId, title: `${PREFIX}${cleanTitle}`, description: `Offline class test · total marks ${maximum}`, class_name: normalizedClass, target_classes: targetClasses, scheduled_date: date || today(), created_at: existingTest?.created_at || new Date().toISOString(), created_by: existingTest?.created_by || teacherId };
    await showTest(updated);
  }

  const resultStudentIds = results.map((result) => result.student_id);
  const resultStudents = students.filter((student) => resultStudentIds.includes(student.id));
  const resultMap = new Map(results.map((result) => [result.student_id, result]));
  const resultAverage = results.length ? results.reduce((sum, result) => sum + Number(result.obtained_marks || 0), 0) / results.length : 0;
  const selectedTest = tests.find((test) => test.id === selectedTestId);
  const selectedMaximum = results[0]?.total_marks || Number(selectedTest?.description?.match(/total marks\s+([\d.]+)/i)?.[1] || selectedTest?.description) || 0;
  const sortedResultStudents = useMemo(() => [...resultStudents].sort((a, b) => String(a.class_name || "").localeCompare(String(b.class_name || ""), undefined, { numeric: true }) || String(a.student_name || "").localeCompare(String(b.student_name || ""))), [resultStudents]);

  function studentExportRow(student: Student) {
    const result = resultMap.get(student.id);
    return {
      "Student Name": student.student_name || "Unnamed student",
      "Class": student.class_name || "—",
      "Student UID": student.student_username || `SDUID-${student.id}`,
      "Student Record ID": student.id,
      "Test": selectedTest?.title.slice(PREFIX.length) || "Offline Quiz Test",
      "Test Date": selectedTest?.scheduled_date || "",
      "Total Marks": result?.total_marks ?? selectedMaximum,
      "Obtained Marks": result?.obtained_marks ?? "",
      "Percentage": result?.percentage == null ? "" : `${Number(result.percentage).toFixed(2)}%`,
    };
  }

  function downloadStudentExcel(student: Student) {
    if (!selectedTestId || !resultMap.has(student.id)) return;
    const sheet = XLSX.utils.json_to_sheet([studentExportRow(student)]);
    sheet["!cols"] = [{ wch: 25 }, { wch: 12 }, { wch: 20 }, { wch: 18 }, { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 14 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Student Result");
    const uid = cleanFilePart(student.student_username || `SDUID-${student.id}`);
    XLSX.writeFile(workbook, `RACER_ACADEMY_${cleanFilePart(selectedTest?.title || "OfflineQuiz")}_${uid}_RESULT.xlsx`);
  }

  async function downloadStudentPdf(student: Student) {
    if (!selectedTestId || !resultMap.has(student.id)) return;
    const record = studentExportRow(student);
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const feeLock = (await getTeacherFeePdfLocks(supabase, [Number(student.id)])).get(Number(student.id));
    pdf.setFillColor(8, 92, 106);
    pdf.rect(0, 0, 210, 38, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("RACER ACADEMY", 15, 17);
    pdf.setFontSize(10);
    pdf.text("OFFLINE QUIZ TEST · INDIVIDUAL RESULT", 15, 28);
    pdf.setTextColor(25, 45, 65);
    pdf.setFontSize(13);
    pdf.text(String(record["Test"]), 15, 54);
    if (feeLock?.locked) {
      await useHindiPdfFont(pdf);
      pdf.setFont("NotoHindi", "normal"); pdf.setFontSize(13); pdf.setTextColor(180, 55, 64);
      pdf.text(feeLock.message, 17, 76, { maxWidth: 175 });
      const uid = cleanFilePart(student.student_username || `SDUID-${student.id}`);
      downloadPdfFile(pdf, `RACER_ACADEMY_${cleanFilePart(selectedTest?.title || "OfflineQuiz")}_${uid}_RESULT.pdf`);
      return;
    }
    pdf.setFontSize(10);
    const details: [string, string][] = [
      ["Student", String(record["Student Name"])], ["Class", String(record.Class)],
      ["Student UID", String(record["Student UID"])], ["Student record ID", String(record["Student Record ID"])],
      ["Test date", String(record["Test Date"] || "—")], ["Total marks", String(record["Total Marks"])],
      ["Obtained marks", String(record["Obtained Marks"])], ["Percentage", String(record.Percentage || "—")],
    ];
    let y = 72;
    for (const [label, value] of details) {
      pdf.setFont("helvetica", "bold");
      pdf.text(`${label}:`, 17, y);
      pdf.setFont("helvetica", "normal");
      pdf.text(value, 68, y);
      y += 12;
    }
    const uid = cleanFilePart(student.student_username || `SDUID-${student.id}`);
    downloadPdfFile(pdf, `RACER_ACADEMY_${cleanFilePart(selectedTest?.title || "OfflineQuiz")}_${uid}_RESULT.pdf`);
  }

  function downloadOverallExcel() {
    if (!selectedTestId) return;
    const sheet = XLSX.utils.json_to_sheet(sortedResultStudents.map(studentExportRow));
    sheet["!cols"] = [{ wch: 25 }, { wch: 12 }, { wch: 20 }, { wch: 18 }, { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 14 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "All Student Results");
    XLSX.writeFile(workbook, `RACER_ACADEMY_${cleanFilePart(selectedTest?.title || "OfflineQuiz")}_OVERALL.xlsx`);
  }

  async function downloadOverallPdf(asImages = false) {
    if (!selectedTestId || !results.length) return;
    const feeLocks = await getTeacherFeePdfLocks(supabase, sortedResultStudents.map((student) => Number(student.id)));
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    if (Array.from(feeLocks.values()).some((lock) => lock.locked)) await useHindiPdfFont(pdf);
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    let y = 42;
    const header = (continued = false) => {
      pdf.setFillColor(8, 92, 106);
      pdf.rect(0, 0, pageWidth, continued ? 25 : 35, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(continued ? 11 : 16);
      pdf.text(continued ? "RACER ACADEMY · OFFLINE QUIZ TEST (CONTINUED)" : "RACER ACADEMY · OFFLINE QUIZ TEST RESULTS", 14, 15);
      if (!continued) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9);
        pdf.text(`${selectedTest?.title.slice(PREFIX.length)} · ${selectedTest?.scheduled_date || ""} · ${sortedResultStudents.length} students`, 14, 26);
      }
      y = continued ? 33 : 43;
      pdf.setFillColor(232, 241, 248);
      pdf.rect(12, y - 5, pageWidth - 24, 9, "F");
      pdf.setTextColor(30, 55, 78);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text("#", 15, y);
      pdf.text("STUDENT NAME", 24, y);
      pdf.text("CLASS", 100, y);
      pdf.text("STUDENT UID", 125, y);
      pdf.text("TOTAL", 190, y, { align: "right" });
      pdf.text("OBTAINED", 220, y, { align: "right" });
      pdf.text("PERCENT", 255, y, { align: "right" });
      y += 8;
    };
    header();
    sortedResultStudents.forEach((student, index) => {
      if (y > pageHeight - 18) {
        pdf.addPage();
        header(true);
      }
      const result = resultMap.get(student.id);
      const feeLock = feeLocks.get(Number(student.id));
      pdf.setFont("helvetica", index % 2 ? "normal" : "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(35, 50, 68);
      pdf.text(String(index + 1), 15, y);
      pdf.text(String(student.student_name || "Unnamed student").slice(0, 38), 24, y);
      pdf.text(String(student.class_name || "—").slice(0, 12), 100, y);
      pdf.text(String(student.student_username || `SDUID-${student.id}`).slice(0, 25), 125, y);
      if (feeLock?.locked) {
        pdf.setFont("NotoHindi", "normal"); pdf.setFontSize(8); pdf.setTextColor(180, 55, 64);
        pdf.text("फीस के कारण लॉक", 190, y, { maxWidth: 70 });
      } else {
        pdf.text(String(result?.total_marks ?? selectedMaximum), 190, y, { align: "right" });
        pdf.text(String(result?.obtained_marks ?? "—"), 220, y, { align: "right" });
        pdf.text(result?.percentage == null ? "—" : `${Number(result.percentage).toFixed(1)}%`, 255, y, { align: "right" });
      }
      y += 7;
    });
    const name = cleanFilePart(selectedTest?.title || "OfflineQuiz");
    const fileName = `RACER_ACADEMY_${name}_OVERALL.pdf`;
    if (asImages) await downloadPdfPagesAsImages(pdf, fileName);
    else downloadPdfFile(pdf, fileName);
  }

  return (
    <main className="min-h-screen min-w-0 overflow-x-hidden bg-[#f5f7fc] text-slate-900">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-5 pb-28 sm:px-6 sm:py-8 sm:pb-8">
        <header className="mb-6 flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div>
            <button onClick={() => router.push("/teacher/quiz-tests")} className="mb-2 text-xs font-bold text-indigo-600 hover:text-indigo-800">← Quiz Management</button>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-700">Teacher tools</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Offline Tests</h1>
            <p className="mt-1 text-sm text-slate-500">Enter marks for the complete student list, including each student’s class and UID. Scores are saved as Quiz marks.</p>
          </div>
          <div className="hidden rounded-2xl border border-cyan-100 bg-white px-4 py-3 text-right shadow-sm sm:block"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Students in roster</p><p className="text-xl font-black text-cyan-700">{classStudents.length}</p></div>
        </header>

        <div className="grid min-w-0 grid-cols-1 gap-5">
          <section id="offline-test-entry" className="scroll-mt-24 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h2 className="text-lg font-black">{editingTestId ? "Edit saved test marks" : "Enter class marks"}</h2><p className="text-xs text-slate-500">Students admitted and active on the selected test date are listed.</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black ${editingTestId ? "bg-amber-50 text-amber-700" : "bg-cyan-50 text-cyan-700"}`}>{editingTestId ? "EDITING SAVED TEST" : "NEW TEST"}</span></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="text-xs font-bold text-slate-600">Test name<div className="mt-1.5 flex h-11 items-center rounded-xl border border-cyan-200 bg-cyan-50 px-3 text-sm font-black text-cyan-800">{editingTestId ? tests.find((test) => test.id === editingTestId)?.title.slice(PREFIX.length) : nextTestTitle}<span className="ml-2 text-[10px] font-semibold text-cyan-700">{editingTestId ? "Saved test" : "Auto numbered"}</span></div></div>
              <label className="text-xs font-bold text-slate-600">Test date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium outline-none focus:border-cyan-400" /></label>
              <label className="text-xs font-bold text-slate-600">Total marks <span className="font-medium text-slate-400">(optional)</span><input type="number" min="0.01" step="0.01" value={totalMarks} onChange={(event) => setTotalMarks(event.target.value)} placeholder="Leave blank for 100" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium outline-none focus:border-cyan-400" /></label>
            </div>

            {rows.length ? <>
              <div className="mt-5 grid min-w-0 grid-cols-3 gap-1.5 sm:gap-2">
                <div className="min-w-0 rounded-xl bg-slate-50 p-2 sm:p-3"><p className="break-words text-[9px] font-bold uppercase text-slate-500 sm:text-[10px]">Roster students</p><p className="mt-1 text-base font-black sm:text-lg">{rows.length}</p></div>
                <div className="min-w-0 rounded-xl bg-cyan-50 p-2 sm:p-3"><p className="break-words text-[9px] font-bold uppercase text-cyan-700 sm:text-[10px]">Marks entered</p><p className="mt-1 text-base font-black text-cyan-800 sm:text-lg">{enteredCount}/{rows.length}</p></div>
                <div className="min-w-0 rounded-xl bg-indigo-50 p-2 sm:p-3"><p className="break-words text-[9px] font-bold uppercase text-indigo-700 sm:text-[10px]">Current average</p><p className="mt-1 whitespace-nowrap text-sm font-black text-indigo-800 sm:text-lg">{average.toFixed(2)} / {Number(totalMarks) || 100}</p></div>
              </div>
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                {attendanceLoading ? `Loading attendance for ${date}…` : absentCount ? `${absentCount} student${absentCount === 1 ? " is" : "s are"} marked absent on ${date}; their marks are set to 0.` : `Attendance checked for ${date}.`}
              </p>
              <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 sm:block">
                <div className="grid grid-cols-[42px_minmax(220px,1.6fr)_minmax(95px,.7fr)_minmax(135px,1fr)_minmax(115px,.75fr)_minmax(145px,1fr)] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-500"><span>#</span><span>Student name</span><span>Class</span><span>Student UID</span><span className="text-right">Total marks</span><span className="text-right">Obtained marks</span></div>
                <div className="divide-y divide-slate-100">{rows.map((row, index) => <div key={row.student.id} className="grid grid-cols-[42px_minmax(220px,1.6fr)_minmax(95px,.7fr)_minmax(135px,1fr)_minmax(115px,.75fr)_minmax(145px,1fr)] items-center gap-2 px-3 py-2"><span className="text-xs font-bold text-slate-400">{index + 1}</span><span className="min-w-0 truncate text-sm font-bold text-slate-800">{row.student.student_name || "Unnamed student"}{row.attendanceStatus === "absent" ? <small className="ml-2 rounded-full bg-red-50 px-2 py-1 text-[9px] font-black text-red-700">ABSENT · 0</small> : null}</span><span className="truncate rounded-md bg-slate-100 px-1.5 py-1 text-center text-[10px] font-bold text-slate-600">{row.student.class_name || "—"}</span><span className="truncate text-xs font-semibold text-slate-500">{row.student.student_username || `SDUID-${row.student.id}`}</span><span className="text-right text-sm font-bold tabular-nums text-slate-600">{Number(totalMarks) || 100}</span><input aria-label={`Obtained marks for ${row.student.student_name || "student"}`} type="number" min="0" max={Number(totalMarks) || 100} step="0.01" placeholder="Marks" value={row.marks} onChange={(event) => setMarksByStudent((current) => ({ ...current, [row.student.id]: event.target.value }))} className="h-9 w-full rounded-lg border border-slate-200 px-2 text-right text-sm font-black tabular-nums outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100" /></div>)}</div>
              </div>
              <div className="mt-4 space-y-2 sm:hidden">{rows.map((row, index) => <article key={row.student.id} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-black text-slate-800">{index + 1}. {row.student.student_name || "Unnamed student"}</p>{row.attendanceStatus === "absent" ? <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-1 text-[9px] font-black text-red-700">ABSENT · 0</span> : null}<p className="mt-1 truncate text-[10px] font-semibold text-slate-500">Class {row.student.class_name || "—"} · UID {row.student.student_username || `SDUID-${row.student.id}`}</p></div><label className="w-24 shrink-0 text-right text-[9px] font-bold uppercase text-slate-500">Obtained / {Number(totalMarks) || 100}<input aria-label={`Obtained marks for ${row.student.student_name || "student"}`} type="number" min="0" max={Number(totalMarks) || 100} step="0.01" placeholder="Marks" value={row.marks} onChange={(event) => setMarksByStudent((current) => ({ ...current, [row.student.id]: event.target.value }))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-right text-sm font-black tabular-nums outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100" /></label></div></article>)}</div>
              <div className="mt-4 flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center"><p className="text-[11px] text-slate-500">Marks stay on this screen until you press <strong>Save</strong>. Absent students are marked with attendance and start at <strong>0</strong>.</p><div className="flex flex-wrap gap-2"><button type="button" onClick={saveTest} disabled={saving || loading || attendanceLoading || rows.length === 0} className="min-h-11 rounded-xl bg-cyan-700 px-5 py-3 text-sm font-black text-white shadow-md shadow-cyan-100 transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving student marks…" : editingTestId ? "Update saved test" : "Save test and all marks"}</button>{editingTestId ? <button type="button" onClick={cancelEdit} disabled={saving} className="min-h-11 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600">Cancel edit</button> : null}</div></div>
            </> : <div className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">{loading ? "Loading all students…" : "No students were admitted and active on this test date."}</div>}
          </section>

          <aside className="space-y-5">
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3"><h2 className="font-black">Saved offline tests</h2><p className="text-xs text-slate-500">Open a class test to see student marks and average.</p></div>
              {loading ? <p className="py-5 text-sm text-slate-400">Loading saved tests…</p> : tests.length ? <div className="max-h-96 space-y-2 overflow-auto">{tests.map((test) => <div key={test.id} className={`flex items-center gap-2 rounded-xl border p-2 transition ${selectedTestId === test.id ? "border-cyan-300 bg-cyan-50" : "border-slate-200 hover:border-cyan-200"}`}><button type="button" onClick={() => void showTest(test)} className="min-w-0 flex-1 rounded-lg p-1 text-left"><span className="block truncate text-sm font-bold text-slate-800">{test.title.slice(PREFIX.length)}</span><span className="mt-1 flex justify-between gap-2 text-[10px] font-semibold text-slate-500"><span className="truncate">#{test.id} · {test.target_classes?.join(", ") || test.class_name || "All classes"}</span><span className="shrink-0">{test.scheduled_date || ""}</span></span></button><button type="button" onClick={() => void editOfflineTest(test)} disabled={saving || deletingTestId === test.id} aria-label={`Edit ${test.title.slice(PREFIX.length)}`} className="shrink-0 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-black text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-wait disabled:opacity-50">Edit</button><button type="button" onClick={() => void deleteOfflineTest(test)} disabled={deletingTestId === test.id || saving} aria-label={`Delete ${test.title.slice(PREFIX.length)}`} className="shrink-0 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-black text-red-700 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-50">{deletingTestId === test.id ? "Deleting…" : "Delete"}</button></div>)}</div> : <p className="rounded-xl bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">No offline tests saved yet.</p>}
            </section>

            {selectedTestId ? (
              <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Class result</p>
                    <h2 className="mt-1 font-black">{selectedTest?.title.slice(PREFIX.length)}</h2>
                    <p className="text-xs text-slate-500">{selectedTest?.target_classes?.join(", ") || selectedTest?.class_name || "All classes"} · {results.length} marked</p>
                  </div>
                  <span className="rounded-xl bg-indigo-50 px-3 py-2 text-right"><span className="block text-[9px] font-bold uppercase text-indigo-600">Average</span><span className="text-lg font-black text-indigo-800">{resultAverage.toFixed(2)} / {selectedMaximum}</span></span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void downloadOverallPdf()} disabled={!results.length} className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-black text-white disabled:opacity-50">Overall PDF</button>
                  <button type="button" onClick={() => void downloadOverallPdf(true)} disabled={!results.length} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-black text-indigo-700 disabled:opacity-50">Overall Images</button>
                  <button type="button" onClick={downloadOverallExcel} disabled={!results.length} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-black text-white disabled:opacity-50">Overall Excel</button>
                </div>
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <div className="min-w-[680px]">
                    <div className="grid grid-cols-[minmax(180px,1.4fr)_90px_minmax(130px,1fr)_100px_110px_130px] gap-2 bg-slate-50 px-3 py-2 text-[9px] font-black uppercase text-slate-500"><span>Student name</span><span>Class</span><span>Student UID</span><span className="text-right">Total</span><span className="text-right">Obtained</span><span className="text-right">Downloads</span></div>
                    {sortedResultStudents.length ? <div className="divide-y divide-slate-100">{sortedResultStudents.map((student) => {
                      const result = resultMap.get(student.id)!;
                      return <div key={student.id} className="grid grid-cols-[minmax(180px,1.4fr)_90px_minmax(130px,1fr)_100px_110px_130px] items-center gap-2 px-3 py-2">
                        <span className="truncate text-sm font-bold text-slate-800">{student.student_name || "Student"}</span>
                        <span className="text-xs font-semibold text-slate-500">{student.class_name || "—"}</span>
                        <span className="truncate text-xs font-semibold text-slate-500">{student.student_username || `SDUID-${student.id}`}</span>
                        <span className="text-right text-sm tabular-nums text-slate-600">{result.total_marks ?? selectedMaximum}</span>
                        <span className="text-right text-sm font-black tabular-nums text-indigo-700">{result.obtained_marks ?? "—"}</span>
                        <span className="flex justify-end gap-1"><button type="button" onClick={() => downloadStudentPdf(student)} className="rounded-md border border-indigo-200 px-2 py-1 text-[10px] font-bold text-indigo-700">PDF</button><button type="button" onClick={() => downloadStudentExcel(student)} className="rounded-md border border-emerald-200 px-2 py-1 text-[10px] font-bold text-emerald-700">Excel</button></span>
                      </div>;
                    })}</div> : <p className="p-4 text-center text-xs text-slate-500">No marks have been saved for this test.</p>}
                  </div>
                </div>
                <p className="mt-2 text-[10px] text-slate-400">Use each student’s separate buttons or download the overall class report.</p>
              </section>
            ) : null}
          </aside>
        </div>

        {message ? <div role="status" className={`mt-5 rounded-xl border px-4 py-3 text-sm font-semibold ${message.startsWith("Saved ") || message.startsWith("Deleted ") ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{message}</div> : null}
      </div>
    </main>
  );
}
