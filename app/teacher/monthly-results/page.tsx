"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { downloadPdfFile } from "../../../lib/download-pdf";
import { downloadPdfPagesAsImages } from "../../../lib/academy-report-export";
import { buildMonthlyResultPdf } from "../../../lib/monthly-result-pdf";
import { paperPhotoAsJpeg } from "../../../lib/monthly-result-paper-photo";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { getTeacherFeePdfLocks, useHindiPdfFont } from "../../../lib/teacher-fee-pdf-lock";
import { isOnOrAfterAdmission } from "../../../lib/admission-date";
import {
  calculateMonthlyTotals,
  isSaturday,
  isSubmittedQuizResult,
  latestSubmittedQuizResult,
  monthLabelFromKey,
  attemptedQuizDate,
  quizTargetsStudent,
  scheduledQuizDate,
  safeNumber,
  type MonthlyResultPaperPhoto,
  type MonthlyResultPaperPdf,
  type MonthlyResultSnapshot,
} from "../../../lib/monthly-result";
import styles from "./monthly-results.module.css";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}
function nextMonthKey(value: string) {
  const [year, month] = String(value || "").split("-").map(Number);
  if (!year || !month) return currentMonth();
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
function formatDate(value: string) {
  if (!value) return "---";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-IN");
}
function isoForISTDateTime(input: string) {
  if (!input) return null;
  const [date, time] = input.split("T");
  if (!date || !time) return null;
  return new Date(`${date}T${time}:00+05:30`).toISOString();
}
function isFutureISTDateTime(input: string) {
  const iso = isoForISTDateTime(input);
  return Boolean(iso && new Date(iso).getTime() > Date.now());
}
function isoToISTInput(value: string) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth()+1).padStart(2,"0")}-${String(ist.getUTCDate()).padStart(2,"0")}T${String(ist.getUTCHours()).padStart(2,"0")}:${String(ist.getUTCMinutes()).padStart(2,"0")}`;
}
function addOneDay(value: string) {
  if (!value) return "";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function defaultReleaseInput(testDate: string) {
  const resultDate = addOneDay(testDate);
  return resultDate ? `${resultDate}T09:00` : "";
}
function defaultFutureReleaseInput(testDate: string) {
  const fromTestDate = defaultReleaseInput(testDate);
  if (isFutureISTDateTime(fromTestDate)) return fromTestDate;
  const tomorrowInIndia = new Date(Date.now() + 330 * 60_000);
  tomorrowInIndia.setUTCDate(tomorrowInIndia.getUTCDate() + 1);
  return `${tomorrowInIndia.getUTCFullYear()}-${String(tomorrowInIndia.getUTCMonth() + 1).padStart(2, "0")}-${String(tomorrowInIndia.getUTCDate()).padStart(2, "0")}T09:00`;
}
function cutoffDate(value: string) {
  return String(value || "").slice(0, 10);
}
function monthEndDate(month: string) {
  const [year, monthNumber] = String(month || "").split("-").map(Number);
  return year && monthNumber ? `${year}-${String(monthNumber).padStart(2, "0")}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, "0")}` : "";
}
function periodStartAfterPreviousMahaTest(testDate: string, monthKey: string, history: any[]) {
  const cutoff = cutoffDate(testDate) || `${monthKey}-01`;
  const priorDates = (history || [])
    .map((row: any) => cutoffDate(String(row.test_date || "")))
    .filter((date: string) => date && date < cutoff);
  // Preserve the first recorded academy boundary while using the last MahaTest
  // before the selected assessment date, even if its result was not released.
  if (monthKey >= "2026-10" && cutoff > "2026-10-03") priorDates.push("2026-10-03");
  const previousDate = priorDates.sort().at(-1) || "";
  return previousDate ? addOneDay(previousDate) : "";
}
export default function MonthlyResultsPage() {
  const [monthKey, setMonthKey] = useState(currentMonth());
  const didCheckInitialPublishedMonth = useRef(false);
  const [releaseInput, setReleaseInput] = useState("");
  const [passPercentage, setPassPercentage] = useState("");
  const [mahaDate, setMahaDate] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [mahaMarks, setMahaMarks] = useState<Record<number, string>>({});
  const [mahaRemarks, setMahaRemarks] = useState<Record<number, string>>({});
  const [mahaAbsentStudents, setMahaAbsentStudents] = useState<Set<number>>(() => new Set<number>());
  const [students, setStudents] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [quizResults, setQuizResults] = useState<any[]>([]);
  const [tests, setTests] = useState<any[]>([]);
  const [liveAddedAssessments, setLiveAddedAssessments] = useState<Record<number, { quizzes: any[]; weeklyTests: any[] }>>({});
  const [liveExcludedAssessments, setLiveExcludedAssessments] = useState<Record<number, { quizzes: string[]; weeklyTests: number[] }>>({});
  const [openLiveAssessmentPanel, setOpenLiveAssessmentPanel] = useState("");
  const [openLiveStudentDetails, setOpenLiveStudentDetails] = useState<Record<number, boolean>>({});
  const [mahaHistory, setMahaHistory] = useState<any[]>([]);
  const [snapshots, setSnapshots] = useState<MonthlyResultSnapshot[]>([]);
  const [paperPhotosByStudent, setPaperPhotosByStudent] = useState<Record<number, MonthlyResultPaperPhoto[]>>({});
  const [paperPdfsByStudent, setPaperPdfsByStudent] = useState<Record<number, MonthlyResultPaperPdf[]>>({});
  const [uploadingPhotosFor, setUploadingPhotosFor] = useState<number | null>(null);
  const [savedPeriods, setSavedPeriods] = useState<any[]>([]);
  const [archiveMonthKey, setArchiveMonthKey] = useState("");
  const [archiveResults, setArchiveResults] = useState<MonthlyResultSnapshot[]>([]);
  const [archivePeriodData, setArchivePeriodData] = useState<any>(null);
  const [archiveEditMode, setArchiveEditMode] = useState(false);
  const [openArchiveAssessmentPanel, setOpenArchiveAssessmentPanel] = useState("");
  const [openArchiveStudentDetails, setOpenArchiveStudentDetails] = useState<Record<number, boolean>>({});
  const [archiveSaving, setArchiveSaving] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState("");
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveExporting, setArchiveExporting] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setLiveAddedAssessments({});
    setLiveExcludedAssessments({});
    setOpenLiveAssessmentPanel("");
    setReleaseInput("");
    setMahaDate("");
    setPeriodStart("");
    void loadMonth();
  }, [monthKey]);

  useEffect(() => {
    let active = true;
    if (!mahaDate || students.length === 0) {
      setMahaAbsentStudents(new Set());
      return () => { active = false; };
    }
    void (async () => {
      const { data, error: attendanceError } = await supabase.from("attendance")
        .select("student_id,status")
        .eq("attendance_date", mahaDate);
      if (!active) return;
      if (attendanceError) {
        setError(`Could not check attendance for ${mahaDate}: ${attendanceError.message}`);
        setMahaAbsentStudents(new Set());
        return;
      }
      setMahaAbsentStudents(new Set<number>((data || [])
        .filter((row: any) => ["absent", "a"].includes(String(row.status || "").toLowerCase()))
        .map((row: any) => Number(row.student_id))));
    })();
    return () => { active = false; };
  }, [mahaDate, students]);

  async function loadMonth() {
    setLoading(true); setError(""); setMessage("");
    try {
      const savedRes = await fetch(`/api/monthly-results/publish?monthKey=${encodeURIComponent(monthKey)}`);
      const savedData = await savedRes.json();
      if (!savedRes.ok || !savedData.success) throw new Error(savedData.error || "Saved monthly result load failed.");
      const listRes = await fetch("/api/monthly-results/publish?list=1");
      const listData = await listRes.json();
      const periods = listRes.ok && listData.success ? listData.periods || [] : [];
      const mahaHistoryRows = listRes.ok && listData.success && Array.isArray(listData.mahatestHistory) ? listData.mahatestHistory : [];
      setSavedPeriods(periods);
      if (!didCheckInitialPublishedMonth.current) {
        didCheckInitialPublishedMonth.current = true;
        const currentPeriodIsReleased = monthKey === currentMonth() && periods.some((period: any) => String(period.month_key) === monthKey && period.is_released);
        if (currentPeriodIsReleased) {
          setMonthKey(nextMonthKey(monthKey));
          return;
        }
      }
      const studentsRes = await supabase.from("students").select("id,student_name,student_username,class_name,father_name,admission_date,is_active").order("class_name").order("student_name");
      const allQuizRows: any[] = [];
      const quizTestsPageSize = 1000;
      for (let from = 0; ; from += quizTestsPageSize) {
        const { data: batch, error: batchError } = await supabase.from("quiz_tests")
          .select("id,title,subject,class_name,target_classes,scheduled_date,created_at")
          .order("scheduled_date").range(from, from + quizTestsPageSize - 1);
        if (batchError) throw batchError;
        allQuizRows.push(...(batch || []));
        if (!batch || batch.length < quizTestsPageSize) break;
      }
      const allWeeklyTestRows: any[] = [];
      const weeklyPageSize = 1000;
      for (let from = 0; ; from += weeklyPageSize) {
        const { data: batch, error: batchError } = await supabase.from("academy_assessments")
          .select("id,test_name,test_date,total_marks,student_id,obtained_marks,subject,attendance_status,remarks")
          .order("test_date").range(from, from + weeklyPageSize - 1);
        if (batchError) throw batchError;
        allWeeklyTestRows.push(...(batch || []));
        if (!batch || batch.length < weeklyPageSize) break;
      }
      const allQuizResults: any[] = [];
      const quizPageSize = 1000;
      for (let from = 0; ; from += quizPageSize) {
        const { data: batch, error: batchError } = await supabase.from("quiz_results").select("id,quiz_id,student_id,attempt_number,total_marks,obtained_marks,percentage,submitted_at,submission_type,created_at").order("created_at").range(from, from + quizPageSize - 1);
        if (batchError) throw batchError;
        allQuizResults.push(...(batch || []));
        if (!batch || batch.length < quizPageSize) break;
      }
      if (studentsRes.error) throw studentsRes.error;
      // Monthly results are academy-wide: show every currently active student,
      // regardless of teacher assignment. Offline quiz scores share quiz_results
      // and are included below with the regular submitted quiz marks.
      const ss = (studentsRes.data || []).filter((s: any) => s.is_active !== false);

      const savedMahaDate = String(savedData.mahatest?.test_date || "").slice(0, 10);
      const effectivePeriodStart = periodStartAfterPreviousMahaTest(savedMahaDate, monthKey, mahaHistoryRows);
      // Leave a new result's date blank. Keep a previously saved, valid choice
      // when editing that same monthly result.
      const effectiveMahaDate = savedMahaDate && (!effectivePeriodStart || savedMahaDate >= effectivePeriodStart) ? savedMahaDate : "";

      setAllStudents(studentsRes.data || []); setStudents(ss); setQuizzes(allQuizRows); setQuizResults(allQuizResults); setTests(allWeeklyTestRows); setMahaHistory(mahaHistoryRows);
      setMahaDate(effectiveMahaDate);
      setPeriodStart(periodStartAfterPreviousMahaTest(effectiveMahaDate, monthKey, mahaHistoryRows));
      const period = savedData.period as any;
      if (period) {
        setPassPercentage(String(period.pass_percentage ?? 40));
        setReleaseInput(period.scheduled_release_at ? isoToISTInput(String(period.scheduled_release_at)) : defaultReleaseInput(effectiveMahaDate));
      } else {
        setReleaseInput(defaultReleaseInput(effectiveMahaDate));
      }
      const mm: Record<number,string> = {}; const mr: Record<number,string> = {};
      for (const row of (savedData.marks || [])) { mm[Number(row.student_id)] = row.obtained_marks == null ? "" : String(row.obtained_marks); mr[Number(row.student_id)] = row.remarks || ""; }
      setMahaMarks(mm); setMahaRemarks(mr);
      const savedSnapshots = (savedData.results || []).map((r:any)=>r.snapshot).filter(Boolean);
      setSnapshots(savedSnapshots);
      setPaperPhotosByStudent(Object.fromEntries(savedSnapshots.map((snapshot: MonthlyResultSnapshot) => [Number(snapshot.student.id), snapshot.paperPhotos || []])));
      setPaperPdfsByStudent(Object.fromEntries(savedSnapshots.map((snapshot: MonthlyResultSnapshot) => [Number(snapshot.student.id), snapshot.paperPdfs || []])));
      if (savedData.period?.is_released) setMessage(`Published: ${savedData.period.month_label || monthLabelFromKey(monthKey)}${savedData.period.released_at ? ` on ${new Date(savedData.period.released_at).toLocaleString("en-IN")}` : ""}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Monthly data load failed."); }
    finally { setLoading(false); }
  }

  function buildSnapshot(student: any, absentStudentIds: Set<number> = mahaAbsentStudents): MonthlyResultSnapshot {
    const cutoff = monthEndDate(monthKey) || cutoffDate(mahaDate);
    const start = cutoffDate(periodStart);
    const quizMap = new Map(quizzes.map((q: any) => [Number(q.id), q]));
    const qEntries = quizResults
      .filter((r) => Number(r.student_id) === Number(student.id))
      .filter((r) => {
        const q = quizMap.get(Number(r.quiz_id));
        if (!q) return false;
        const scheduledDate = scheduledQuizDate(q, r);
        if (!isSubmittedQuizResult(r) || !scheduledDate || (start && scheduledDate < start) || (cutoff && scheduledDate > cutoff)) return false;
        if (!isOnOrAfterAdmission(student.admission_date, scheduledDate)) return false;
        return quizTargetsStudent(q, student.class_name || "");
      })
      .sort((a, b) => {
        const aq = quizMap.get(Number(a.quiz_id));
        const bq = quizMap.get(Number(b.quiz_id));
        const ad = scheduledQuizDate(aq, a);
        const bd = scheduledQuizDate(bq, b);
        return ad.localeCompare(bd) || String(a.submitted_at || a.created_at || "").localeCompare(String(b.submitted_at || b.created_at || "")) || Number(a.quiz_id) - Number(b.quiz_id) || Number(a.attempt_number || 1) - Number(b.attempt_number || 1);
      })
      .map((r) => {
        const q = quizMap.get(Number(r.quiz_id));
        const obtained = safeNumber(r.obtained_marks);
        const total = safeNumber(r.total_marks);
        const attemptNumber = Number(r.attempt_number || 1);
        const baseTitle = q?.title || "Quiz";
        return {
          quizId: Number(r.quiz_id),
          title: attemptNumber > 1 ? `${baseTitle} (Attempt #${attemptNumber})` : baseTitle,
          subject: q?.subject || "",
          date: scheduledQuizDate(q, r),
          attemptedDate: attemptedQuizDate(r),
          obtained,
          total,
          percentage: total > 0 ? (obtained / total) * 100 : 0,
        };
      });
    const added = liveAddedAssessments[Number(student.id)];
    const includedQuizKeys = new Set(qEntries.map((entry) => `${entry.quizId}|${entry.title}|${entry.date}`));
    for (const entry of added?.quizzes || []) {
      const key = `${entry.quizId}|${entry.title}|${entry.date}`;
      if (!includedQuizKeys.has(key)) { qEntries.push(entry); includedQuizKeys.add(key); }
    }
    const excluded = liveExcludedAssessments[Number(student.id)];
    const excludedQuizKeys = new Set(excluded?.quizzes || []);
    const includedQuizzes = qEntries.filter((entry) => !excludedQuizKeys.has(`${entry.quizId}|${entry.title}|${entry.date}`));
    const tEntries = tests.filter((t) => {
      const testDate = String(t.test_date || "").slice(0, 10);
      return Number(t.student_id) === Number(student.id)
        && testDate
        && isOnOrAfterAdmission(student.admission_date, testDate)
        && (!start || testDate >= start)
        && (!cutoff || testDate <= cutoff)
        && isSaturday(t.test_date)
        && !/maha\s*test/i.test(String(t.test_name || ""))
        && String(t.attendance_status || "PRESENT").toUpperCase() === "PRESENT";
    }).map((t) => {
      const obtained = safeNumber(t.obtained_marks), total = safeNumber(t.total_marks);
      return { id: Number(t.id), name: t.test_name || "Saturday Test", subject: t.subject || "", date: t.test_date, obtained, total, percentage: total > 0 ? (obtained/total)*100 : 0 };
    });
    const includedTestIds = new Set(tEntries.map((entry) => Number(entry.id)));
    for (const entry of added?.weeklyTests || []) {
      if (!includedTestIds.has(Number(entry.id))) { tEntries.push(entry); includedTestIds.add(Number(entry.id)); }
    }
    const excludedTestIds = new Set(excluded?.weeklyTests || []);
    const includedWeeklyTests = tEntries.filter((entry) => !excludedTestIds.has(Number(entry.id)));
    const mahaEligible = Boolean(mahaDate) && isOnOrAfterAdmission(student.admission_date, mahaDate);
    const mahaAbsent = absentStudentIds.has(Number(student.id));
    const mahaValue = !mahaEligible || mahaAbsent || mahaMarks[Number(student.id)] === undefined || mahaMarks[Number(student.id)] === "" ? null : Math.max(0, Math.min(100, Number(mahaMarks[Number(student.id)])));
    const totals = calculateMonthlyTotals({ quizzes: includedQuizzes, weeklyTests: includedWeeklyTests, mahaObtained: mahaValue, passPercentage: Number(passPercentage) || 40 });
    return {
      monthKey, monthLabel: monthLabelFromKey(monthKey),
      student: { id: Number(student.id), name: student.student_name || student.student_username || "Student", username: student.student_username || "", className: student.class_name || "", fatherName: student.father_name || "", rollNo: "", medium: "", academicSession: "2026-27" },
      quizzes: includedQuizzes, weeklyTests: includedWeeklyTests,
      mahaTest: { date: mahaDate, durationMinutes: 120, total: 100, obtained: mahaValue, remarks: mahaRemarks[Number(student.id)] || "", attendanceStatus: !mahaEligible ? "PENDING" : mahaAbsent ? "ABSENT" : "PRESENT" },
      totals, generatedAt: new Date().toISOString(),
      paperPhotos: paperPhotosByStudent[Number(student.id)] || [],
      paperPdfs: paperPdfsByStudent[Number(student.id)] || [],
    };
  }

  function applyMonthlyAwards(list: MonthlyResultSnapshot[]) {
  const group = (value: string) => {
    const c = String(value || "").trim().toUpperCase();
    if (c === "NURSERY" || c === "LKG" || c === "UKG") return "NURSERY-UKG";
    const n = parseInt(c.replace(/[^0-9]/g, ""), 10);
    if (Number.isFinite(n) && n >= 1 && n <= 5) return "CLASS 1-5";
    if (Number.isFinite(n) && n >= 6 && n <= 10) return "CLASS 6-10";
    return "OTHER";
  };
  const result = list.map(s => ({ ...s, position: 0 as number | undefined, award: "", awardGroup: group(s.student.className) }));
  for (const g of ["NURSERY-UKG","CLASS 1-5","CLASS 6-10"]) {
    const eligible = result.filter(s => s.awardGroup === g && s.totals.grandTotal > 0).sort((a,b) => b.totals.percentage - a.totals.percentage || b.totals.grandObtained - a.totals.grandObtained || a.student.name.localeCompare(b.student.name));
    eligible.slice(0, 3).forEach((s, index) => { const pos = index + 1; s.position = pos; s.award = pos === 1 ? "1st Position - GIFT / SURPRISE AWARD" : pos === 2 ? "2nd Position - GIFT / SURPRISE AWARD" : "3rd Position - GIFT / SURPRISE AWARD"; });
  }
  return result;
}

  const preview = useMemo(() => applyMonthlyAwards(students.map((student) => buildSnapshot(student))), [students, quizzes, quizResults, tests, liveAddedAssessments, liveExcludedAssessments, mahaMarks, mahaRemarks, paperPhotosByStudent, mahaDate, periodStart, passPercentage, monthKey]); const displaySnapshots = preview;

  function availableLiveAssessments(snapshot: MonthlyResultSnapshot) {
    const cutoff = monthEndDate(monthKey) || cutoffDate(mahaDate);
    const start = cutoffDate(periodStart);
    const quizMap = new Map(quizzes.map((quiz: any) => [Number(quiz.id), quiz]));
    const presentQuizKeys = new Set(snapshot.quizzes.map((entry) => `${entry.quizId}|${entry.title}|${entry.date}`));
    const availableQuizzes = quizResults.filter((row: any) => {
      const quiz = quizMap.get(Number(row.quiz_id));
      const date = scheduledQuizDate(quiz, row);
      return Number(row.student_id) === Number(snapshot.student.id) && isSubmittedQuizResult(row)
        && row.obtained_marks != null && row.total_marks != null && date && (!start || date >= start) && (!cutoff || date <= cutoff)
        && quiz && quizTargetsStudent(quiz, snapshot.student.className || "")
        && isOnOrAfterAdmission((allStudents.find((student: any) => Number(student.id) === Number(snapshot.student.id)) || {}).admission_date, date);
    }).map((row: any) => {
      const quiz = quizMap.get(Number(row.quiz_id));
      const attempt = Number(row.attempt_number || 1);
      const title = attempt > 1 ? `${quiz?.title || "Quiz"} (Attempt #${attempt})` : quiz?.title || "Quiz";
      const date = scheduledQuizDate(quiz, row);
      const obtained = safeNumber(row.obtained_marks), total = safeNumber(row.total_marks);
      return { quizId: Number(row.quiz_id), title, subject: quiz?.subject || "", date, attemptedDate: attemptedQuizDate(row), obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
    }).filter((entry: any) => !presentQuizKeys.has(`${entry.quizId}|${entry.title}|${entry.date}`));
    const presentTestIds = new Set(snapshot.weeklyTests.map((entry) => Number(entry.id)));
    const availableTests = tests.filter((test: any) => {
      const date = String(test.test_date || "").slice(0, 10);
      return Number(test.student_id) === Number(snapshot.student.id) && test.obtained_marks != null && test.total_marks != null
        && date && (!start || date >= start) && (!cutoff || date <= cutoff) && isSaturday(date)
        && !/maha\s*test/i.test(String(test.test_name || ""))
        && String(test.attendance_status || "PRESENT").toUpperCase() === "PRESENT"
        && isOnOrAfterAdmission((allStudents.find((student: any) => Number(student.id) === Number(snapshot.student.id)) || {}).admission_date, date)
        && !presentTestIds.has(Number(test.id));
    }).map((test: any) => {
      const obtained = safeNumber(test.obtained_marks), total = safeNumber(test.total_marks);
      return { id: Number(test.id), name: test.test_name || "Saturday Test", subject: test.subject || "", date: String(test.test_date).slice(0, 10), obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
    });
    return { quizzes: availableQuizzes, weeklyTests: availableTests };
  }

  function addLiveAssessment(studentId: number, kind: "quiz" | "weekly", entry: any) {
    setLiveExcludedAssessments((current) => {
      const existing = current[studentId] || { quizzes: [], weeklyTests: [] };
      return { ...current, [studentId]: kind === "quiz"
        ? { ...existing, quizzes: existing.quizzes.filter((key) => key !== `${entry.quizId}|${entry.title}|${entry.date}`) }
        : { ...existing, weeklyTests: existing.weeklyTests.filter((id) => id !== Number(entry.id)) } };
    });
    setLiveAddedAssessments((current) => {
      const existing = current[studentId] || { quizzes: [], weeklyTests: [] };
      if (kind === "quiz") {
        if (existing.quizzes.some((item) => item.quizId === entry.quizId && item.title === entry.title && item.date === entry.date)) return current;
        return { ...current, [studentId]: { ...existing, quizzes: [...existing.quizzes, entry] } };
      }
      if (existing.weeklyTests.some((item) => item.id === entry.id)) return current;
      return { ...current, [studentId]: { ...existing, weeklyTests: [...existing.weeklyTests, entry] } };
    });
  }

  function removeLiveAssessment(studentId: number, kind: "quiz" | "weekly", entry: any) {
    setLiveExcludedAssessments((current) => {
      const existing = current[studentId] || { quizzes: [], weeklyTests: [] };
      const next = kind === "quiz"
        ? { ...existing, quizzes: [...new Set([...existing.quizzes, `${entry.quizId}|${entry.title}|${entry.date}`])] }
        : { ...existing, weeklyTests: [...new Set([...existing.weeklyTests, Number(entry.id)])] };
      return { ...current, [studentId]: next };
    });
    setLiveAddedAssessments((current) => {
      const existing = current[studentId];
      if (!existing) return current;
      return { ...current, [studentId]: kind === "quiz"
        ? { ...existing, quizzes: existing.quizzes.filter((item) => !(item.quizId === entry.quizId && item.title === entry.title && item.date === entry.date)) }
        : { ...existing, weeklyTests: existing.weeklyTests.filter((item) => Number(item.id) !== Number(entry.id)) } };
    });
  }

  function renderLiveAssessmentOptions(snapshot: MonthlyResultSnapshot, kind: "quiz" | "weekly") {
    const key = `${snapshot.student.id}|${kind}`;
    if (openLiveAssessmentPanel !== key) return null;
    const options = availableLiveAssessments(snapshot);
    const entries = kind === "quiz" ? options.quizzes : options.weeklyTests;
    return <div className={styles.availableGroup}><strong>Available {kind === "quiz" ? "quiz attempts" : "Saturday weekly tests"} · {entries.length}</strong>
      {entries.length ? entries.map((entry: any) => <div className={styles.availableAssessment} key={kind === "quiz" ? `${entry.quizId}-${entry.title}-${entry.date}` : entry.id}>
        <span>{kind === "quiz" ? entry.title : entry.name}<small>{entry.subject || (kind === "quiz" ? "Quiz" : "Weekly test")} · {kind === "quiz" ? `Scheduled ${formatDate(entry.date)}${entry.attemptedDate ? ` · Attempted ${formatDate(entry.attemptedDate)}` : ""}` : formatDate(entry.date)} · {entry.obtained}/{entry.total}</small></span>
        <button type="button" onClick={() => addLiveAssessment(snapshot.student.id, kind, entry)}>Add</button>
      </div>) : <small>No additional eligible {kind === "quiz" ? "quiz attempts" : "Saturday tests"} with recorded marks.</small>}
    </div>;
  }

  function calculatedSnapshots() {
    if (!students.length) return [];
    return applyMonthlyAwards(students.map((student) => buildSnapshot(student)));
  }

  async function persistMonthly(action:"save"|"schedule"|"publish"): Promise<boolean> {
    setSaving(true); setError(""); setMessage("");
    try {
      if (!mahaDate) throw new Error("Please select the MahaTest date first.");
      if (periodStart && mahaDate < periodStart) throw new Error(`Choose a MahaTest date on or after ${formatDate(periodStart)}.`);
      const releaseIso = releaseInput ? isoForISTDateTime(releaseInput) : null;
      if ((action === "schedule" || action === "publish") && !releaseIso) throw new Error("Please select a valid release date/time.");
      if (action === "schedule" && releaseIso && new Date(releaseIso).getTime() <= Date.now()) throw new Error("Choose a future date and time for the student result announcement.");
      const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacher_id") || "0");
      const existingPeriod = savedPeriods.find((period) => period.month_key === monthKey);
      const scheduledReleaseAt = action === "save" ? (existingPeriod?.scheduled_release_at || null) : releaseIso;
      const { data: dateAttendance, error: dateAttendanceError } = await supabase.from("attendance")
        .select("student_id,status").eq("attendance_date", mahaDate);
      if (dateAttendanceError) throw new Error(`Could not verify MahaTest attendance: ${dateAttendanceError.message}`);
      const absentIds = new Set<number>((dateAttendance || [])
        .filter((row: any) => ["absent", "a"].includes(String(row.status || "").toLowerCase()))
        .map((row: any) => Number(row.student_id)));
      setMahaAbsentStudents(absentIds);
      const finalSnapshots = applyMonthlyAwards(students.map((student) => buildSnapshot(student, absentIds)));
      if (!finalSnapshots.length) throw new Error("No student result data is available. Click Calculate first.");
      const now = new Date().toISOString();
      const markRows = students.map((s) => {
        const absent = absentIds.has(Number(s.id));
        return { month_key: monthKey, student_id: Number(s.id), obtained_marks: absent || mahaMarks[Number(s.id)] === undefined || mahaMarks[Number(s.id)] === "" ? null : Math.max(0, Math.min(100, Number(mahaMarks[Number(s.id)]))), remarks: mahaRemarks[Number(s.id)] || null, updated_at: now };
      });
      const rows = finalSnapshots.map((s) => ({ month_key: monthKey, student_id: s.student.id, grand_obtained: s.totals.grandObtained, grand_total: s.totals.grandTotal, percentage: s.totals.percentage, result_status: s.totals.status, snapshot: s, generated_at: now, updated_at: now }));
      const response = await fetch("/api/monthly-results/publish",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,period:{month_key:monthKey,month_label:monthLabelFromKey(monthKey),scheduled_release_at:scheduledReleaseAt,pass_percentage:Number(passPercentage)||40,created_by:teacherId||null},mahatest:{month_key:monthKey,test_date:mahaDate,duration_minutes:120,total_marks:100,created_by:teacherId||null},marks:markRows,results:rows})});
      const result=await response.json();
      if(!response.ok||!result.success) throw new Error(result.error||"Monthly result save failed.");
      setSnapshots(finalSnapshots);
      const label=monthLabelFromKey(monthKey);
      setMessage(action==="publish"?`${label} monthly result is published now.`:action==="schedule"?`${label} monthly result is scheduled for ${new Date(releaseIso || "").toLocaleString("en-IN")}.`:`${label} monthly result data saved successfully.`);
      const listRes=await fetch("/api/monthly-results/publish?list=1"); const listData=await listRes.json(); if(listRes.ok&&listData.success)setSavedPeriods(listData.periods||[]);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save monthly result."); return false; }
    finally { setSaving(false); }
  }

  async function uploadPaperPhotos(studentId: number, files: FileList | null, archived = false, kind: "photo" | "pdf" = "photo") {
    if (!files?.length) return;
    setUploadingPhotosFor(studentId);
    if (archived) setArchiveError(""); else setError("");
    try {
      const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacher_id") || "0");
      const chosenFiles = Array.from(files);
      const month = archived ? archiveMonthKey : monthKey;
      const requestJson = async (response: Response) => {
        const text = await response.text();
        try { return JSON.parse(text); }
        catch { throw new Error(text.trim().slice(0, 180) || `Upload service returned HTTP ${response.status}.`); }
      };
      const prepareResponse = await fetch("/api/monthly-results/paper-photos", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prepare", kind, teacherId, studentId, monthKey: month, files: chosenFiles.map((file) => ({ name: file.name, type: file.type, size: file.size })) }),
      });
      const preparePayload = await requestJson(prepareResponse);
      if (!prepareResponse.ok || !preparePayload.success) throw new Error(preparePayload.error || "Could not prepare the paper photo upload.");
      const uploaded: Array<{ path: string; name: string }> = [];
      for (const [index, target] of (preparePayload.uploads || []).entries()) {
        const file = chosenFiles[index];
        if (!file || !target?.path || !target?.token) throw new Error("The upload service returned an incomplete photo target.");
        const { error: uploadError } = await supabase.storage.from("monthly-result-paper-photos").uploadToSignedUrl(target.path, target.token, file, { contentType: file.type, cacheControl: "3600" });
        if (uploadError) throw new Error(uploadError.message);
        uploaded.push({ path: target.path, name: target.name || file.name });
      }
      const completeResponse = await fetch("/api/monthly-results/paper-photos", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", kind, teacherId, studentId, monthKey: month, uploads: uploaded }),
      });
      const completePayload = await requestJson(completeResponse);
      if (!completeResponse.ok || !completePayload.success) throw new Error(completePayload.error || "Could not attach the photos to this student's result.");
      const photos = (completePayload.photos || []) as MonthlyResultPaperPhoto[];
      const pdfs = (completePayload.pdfs || []) as MonthlyResultPaperPdf[];
      if (kind === "pdf") setPaperPdfsByStudent((current) => ({ ...current, [studentId]: pdfs }));
      else setPaperPhotosByStudent((current) => ({ ...current, [studentId]: photos }));
      if (archived) {
        setArchiveResults((current) => current.map((snapshot) => Number(snapshot.student.id) === studentId ? { ...snapshot, ...(kind === "pdf" ? { paperPdfs: pdfs } : { paperPhotos: photos }) } : snapshot));
        setArchiveNotice(`${kind === "pdf" ? "PDF" : "Paper photos"} saved for ${archiveResults.find((snapshot) => Number(snapshot.student.id) === studentId)?.student.name || "this student"}.`);
      } else {
        setMessage(`${kind === "pdf" ? "PDF" : "Paper photos"} saved for ${students.find((student) => Number(student.id) === studentId)?.student_name || "this student"}.`);
      }
    } catch (e) {
      const text = e instanceof Error ? e.message : "Could not upload paper photos.";
      if (archived) setArchiveError(text); else setError(text);
    } finally {
      setUploadingPhotosFor(null);
    }
  }

  function calculateOnly() {
    setError("");
    const calculated=calculatedSnapshots();
    setSnapshots(calculated);
    setMessage(`Calculated monthly result for ${calculated.length} students. Click Save to store it permanently.`);
  }

  async function saveOnly(){ await persistMonthly("save"); }
  async function scheduleOnly(){ const scheduled = await persistMonthly("schedule"); if (scheduled) setShowScheduleDialog(false); }
  async function publishNow(){ await persistMonthly("publish"); }

  async function openArchive(key: string) {
    if (archiveMonthKey === key) { setArchiveMonthKey(""); return; }
    setArchiveMonthKey(key); setArchiveLoading(true); setArchiveError(""); setArchiveNotice(""); setArchiveEditMode(false); setOpenArchiveAssessmentPanel(""); setOpenArchiveStudentDetails({}); setArchiveResults([]);
    try {
      const response = await fetch(`/api/monthly-results/publish?monthKey=${encodeURIComponent(key)}`);
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Could not load this result folder.");
      const saved = (data.results || []).map((row: any) => row.snapshot).filter(Boolean);
      setArchiveResults(saved);
      setArchivePeriodData(data);
    } catch (e) { setArchiveError(e instanceof Error ? e.message : "Could not load this result folder."); }
    finally { setArchiveLoading(false); }
  }

  function updateArchivedScore(studentId: number, kind: "quiz" | "weekly" | "maha", index: number, rawValue: string) {
    setArchiveResults((current) => current.map((snapshot) => {
      if (Number(snapshot.student.id) !== studentId) return snapshot;
      const value = rawValue === "" ? null : Math.max(0, Number(rawValue) || 0);
      const quizzes = kind === "quiz" ? snapshot.quizzes.map((entry, i) => i === index && value !== null ? { ...entry, obtained: Math.min(entry.total, value), percentage: entry.total ? Math.min(entry.total, value) / entry.total * 100 : 0 } : entry) : snapshot.quizzes;
      const weeklyTests = kind === "weekly" ? snapshot.weeklyTests.map((entry, i) => i === index && value !== null ? { ...entry, obtained: Math.min(entry.total, value), percentage: entry.total ? Math.min(entry.total, value) / entry.total * 100 : 0 } : entry) : snapshot.weeklyTests;
      const mahaObtained = kind === "maha" ? value === null ? null : Math.min(100, value) : snapshot.mahaTest.obtained;
      return { ...snapshot, quizzes, weeklyTests, mahaTest: { ...snapshot.mahaTest, obtained: mahaObtained }, totals: calculateMonthlyTotals({ quizzes, weeklyTests, mahaObtained, passPercentage: snapshot.totals.passPercentage }) };
    }));
  }

  function availableArchivedAssessments(snapshot: MonthlyResultSnapshot) {
    const student = allStudents.find((row: any) => Number(row.id) === Number(snapshot.student.id));
    const quizMap = new Map(quizzes.map((quiz: any) => [Number(quiz.id), quiz]));
    const existingQuizKeys = new Set(snapshot.quizzes.map((entry) => `${entry.quizId}|${entry.title}|${entry.date}`));
    const availableQuizzes = quizResults.filter((row: any) => {
      const quiz = quizMap.get(Number(row.quiz_id));
      const scheduled = scheduledQuizDate(quiz, row);
      return Number(row.student_id) === Number(snapshot.student.id) && isSubmittedQuizResult(row)
        && row.obtained_marks != null && row.total_marks != null && scheduled
        && quiz && quizTargetsStudent(quiz, snapshot.student.className || "")
        && isOnOrAfterAdmission(student?.admission_date, scheduled);
    }).map((row: any) => {
      const quiz = quizMap.get(Number(row.quiz_id));
      const attempt = Number(row.attempt_number || 1);
      const title = attempt > 1 ? `${quiz?.title || "Quiz"} (Attempt #${attempt})` : quiz?.title || "Quiz";
      const date = scheduledQuizDate(quiz, row);
      const obtained = safeNumber(row.obtained_marks), total = safeNumber(row.total_marks);
      return { quizId: Number(row.quiz_id), title, subject: quiz?.subject || "", date, attemptedDate: attemptedQuizDate(row), obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
    }).filter((entry: any) => !existingQuizKeys.has(`${entry.quizId}|${entry.title}|${entry.date}`))
      .sort((left: any, right: any) => right.date.localeCompare(left.date));
    const existingTestIds = new Set(snapshot.weeklyTests.map((entry) => Number(entry.id)));
    const availableTests = tests.filter((test: any) => {
      const date = String(test.test_date || "").slice(0, 10);
      return Number(test.student_id) === Number(snapshot.student.id) && test.obtained_marks != null && test.total_marks != null
        && date && isSaturday(date) && !/maha\s*test/i.test(String(test.test_name || ""))
        && String(test.attendance_status || "PRESENT").toUpperCase() === "PRESENT"
        && isOnOrAfterAdmission(student?.admission_date, date)
        && !existingTestIds.has(Number(test.id));
    }).map((test: any) => {
      const obtained = safeNumber(test.obtained_marks), total = safeNumber(test.total_marks);
      return { id: Number(test.id), name: test.test_name || "Saturday Test", subject: test.subject || "", date: String(test.test_date).slice(0, 10), obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
    }).sort((left: any, right: any) => String(right.date).localeCompare(String(left.date)));
    return { quizzes: availableQuizzes, weeklyTests: availableTests };
  }

  function archiveAssessmentKey(studentId: number, kind: "quiz" | "weekly") {
    return `${studentId}|${kind}`;
  }

  function addArchivedAssessment(studentId: number, kind: "quiz" | "weekly", entry: any) {
    setArchiveResults((current) => current.map((snapshot) => {
      if (Number(snapshot.student.id) !== studentId) return snapshot;
      const exists = kind === "quiz"
        ? snapshot.quizzes.some((item) => item.quizId === entry.quizId && item.title === entry.title && item.date === entry.date)
        : snapshot.weeklyTests.some((item) => item.id === entry.id);
      if (exists) return snapshot;
      const quizzes = kind === "quiz" ? [...snapshot.quizzes, entry] : snapshot.quizzes;
      const weeklyTests = kind === "weekly" ? [...snapshot.weeklyTests, entry] : snapshot.weeklyTests;
      return { ...snapshot, quizzes, weeklyTests, totals: calculateMonthlyTotals({ quizzes, weeklyTests, mahaObtained: snapshot.mahaTest.obtained, passPercentage: snapshot.totals.passPercentage }) };
    }));
  }

  function removeArchivedAssessment(studentId: number, kind: "quiz" | "weekly", index: number) {
    setArchiveResults((current) => current.map((snapshot) => {
      if (Number(snapshot.student.id) !== studentId) return snapshot;
      const quizzes = kind === "quiz" ? snapshot.quizzes.filter((_, i) => i !== index) : snapshot.quizzes;
      const weeklyTests = kind === "weekly" ? snapshot.weeklyTests.filter((_, i) => i !== index) : snapshot.weeklyTests;
      return { ...snapshot, quizzes, weeklyTests, totals: calculateMonthlyTotals({ quizzes, weeklyTests, mahaObtained: snapshot.mahaTest.obtained, passPercentage: snapshot.totals.passPercentage }) };
    }));
  }

  function renderArchivedAssessmentOptions(snapshot: MonthlyResultSnapshot, kind: "quiz" | "weekly") {
    const options = availableArchivedAssessments(snapshot);
    const entries = kind === "quiz" ? options.quizzes : options.weeklyTests;
    if (openArchiveAssessmentPanel !== archiveAssessmentKey(snapshot.student.id, kind)) return null;
    const isQuiz = kind === "quiz";
    return <div className={styles.availableGroup}>
      <strong>All {isQuiz ? "eligible quiz attempts" : "eligible Saturday weekly tests"} · {entries.length}</strong>
      {entries.length ? entries.map((entry: any) => <div className={styles.availableAssessment} key={isQuiz ? `${entry.quizId}-${entry.title}-${entry.date}` : entry.id}>
        <span>{isQuiz ? entry.title : entry.name}<small>{entry.subject || (isQuiz ? "Quiz" : "Weekly test")} · {formatDate(entry.date)} · {entry.obtained}/{entry.total}</small></span>
        <button type="button" disabled={archiveSaving} onClick={() => addArchivedAssessment(snapshot.student.id, kind, entry)}>Add</button>
      </div>) : <small>All recorded eligible {isQuiz ? "quiz attempts" : "Saturday tests"} so far are already included.</small>}
    </div>;
  }

  async function saveArchiveEdits(results = archiveResults, note = "Saved edits for all student results.") {
    if (!archivePeriodData?.period || !archiveMonthKey) { setArchiveError("This result folder is missing its saved period details."); return; }
    setArchiveSaving(true); setArchiveError(""); setArchiveNotice("");
    try {
      const now = new Date().toISOString();
      const response = await fetch("/api/monthly-results/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        action: "save", period: { ...archivePeriodData.period, month_key: archiveMonthKey, month_label: archivePeriodData.period.month_label || monthLabelFromKey(archiveMonthKey) },
        mahatest: archivePeriodData.mahatest ? { ...archivePeriodData.mahatest, month_key: archiveMonthKey } : undefined,
        marks: results.map((snapshot) => ({ month_key: archiveMonthKey, student_id: snapshot.student.id, obtained_marks: snapshot.mahaTest.attendanceStatus === "ABSENT" ? null : snapshot.mahaTest.obtained, remarks: snapshot.mahaTest.remarks || null, updated_at: now })),
        results: results.map((snapshot) => ({ month_key: archiveMonthKey, student_id: snapshot.student.id, grand_obtained: snapshot.totals.grandObtained, grand_total: snapshot.totals.grandTotal, percentage: snapshot.totals.percentage, result_status: snapshot.totals.status, snapshot, generated_at: snapshot.generatedAt || now, updated_at: now })),
      }) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error || "Could not save archived results.");
      setArchiveResults(results); setArchiveNotice(note);
    } catch (e) { setArchiveError(e instanceof Error ? e.message : "Could not save archived results."); }
    finally { setArchiveSaving(false); }
  }

  function rebuildPreOctoberResults() {
    const cutoff = "2026-10-03";
    const periodKey = archiveMonthKey;
    if (!periodKey || (periodKey !== "2026-09" && String(archivePeriodData?.mahatest?.test_date || "").slice(0, 10) !== cutoff)) {
      setArchiveError("The pre-03 October backfill is for the first saved MahaTest result period (September 2026)."); return;
    }
    const quizMap = new Map(quizzes.map((quiz: any) => [Number(quiz.id), quiz]));
    const existingByStudent = new Map(archiveResults.map((snapshot) => [Number(snapshot.student.id), snapshot]));
    const marksByStudent = new Map<number, any>((archivePeriodData?.marks || []).map((mark: any): [number, any] => [Number(mark.student_id), mark]));
    let addedQuizzes = 0; let addedWeekly = 0;
    const rebuilt = allStudents.map((student: any) => {
      const id = Number(student.id);
      const current = existingByStudent.get(id);
      const quizEntries = quizResults.filter((row: any) => {
        const quiz = quizMap.get(Number(row.quiz_id));
        const scheduled = scheduledQuizDate(quiz, row);
        return Number(row.student_id) === id && row.obtained_marks != null && row.total_marks != null && isSubmittedQuizResult(row)
          && scheduled && scheduled < cutoff && isOnOrAfterAdmission(student.admission_date, scheduled) && quiz && quizTargetsStudent(quiz, student.class_name || "");
      }).map((row: any) => {
        const quiz = quizMap.get(Number(row.quiz_id)); const obtained = safeNumber(row.obtained_marks); const total = safeNumber(row.total_marks); const attempt = Number(row.attempt_number || 1);
        return { quizId: Number(row.quiz_id), title: attempt > 1 ? `${quiz?.title || "Quiz"} (Attempt #${attempt})` : quiz?.title || "Quiz", subject: quiz?.subject || "", date: scheduledQuizDate(quiz, row), attemptedDate: attemptedQuizDate(row), obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
      });
      const testEntries = tests.filter((test: any) => {
        const date = String(test.test_date || "").slice(0, 10);
        return Number(test.student_id) === id && test.obtained_marks != null && test.total_marks != null && date && date < cutoff
          && isOnOrAfterAdmission(student.admission_date, date) && isSaturday(date) && !/maha\s*test/i.test(String(test.test_name || ""))
          && String(test.attendance_status || "PRESENT").toUpperCase() === "PRESENT";
      }).map((test: any) => {
        const obtained = safeNumber(test.obtained_marks); const total = safeNumber(test.total_marks);
        return { id: Number(test.id), name: test.test_name || "Saturday Test", subject: test.subject || "", date: test.test_date, obtained, total, percentage: total > 0 ? obtained / total * 100 : 0 };
      });
      const priorQuizzes = current?.quizzes || []; const priorTests = current?.weeklyTests || [];
      const knownQuizEntries = new Set(priorQuizzes.map((entry) => `${entry.quizId}|${entry.title}`));
      const knownTestIds = new Set(priorTests.map((entry) => Number(entry.id)));
      const missingQuizzes = quizEntries.filter((entry: any) => !knownQuizEntries.has(`${entry.quizId}|${entry.title}`));
      const missingTests = testEntries.filter((entry: any) => !knownTestIds.has(Number(entry.id)));
      addedQuizzes += missingQuizzes.length; addedWeekly += missingTests.length;
      const snapshot: MonthlyResultSnapshot = current || {
        monthKey: periodKey, monthLabel: monthLabelFromKey(periodKey), student: { id, name: student.student_name || student.student_username || "Student", username: student.student_username || "", className: student.class_name || "", fatherName: student.father_name || "", rollNo: "", medium: "", academicSession: "2026-27" },
        quizzes: [], weeklyTests: [], mahaTest: { date: String(archivePeriodData?.mahatest?.test_date || cutoff), durationMinutes: 120, total: 100, obtained: marksByStudent.get(id)?.obtained_marks ?? null, attendanceStatus: marksByStudent.get(id)?.attendance_status || "PRESENT", remarks: marksByStudent.get(id)?.remarks || "" },
        totals: calculateMonthlyTotals({ quizzes: [], weeklyTests: [], mahaObtained: marksByStudent.get(id)?.obtained_marks ?? null, passPercentage: Number(archivePeriodData?.period?.pass_percentage) || 40 }), generatedAt: new Date().toISOString(),
      };
      return { ...snapshot, quizzes: [...priorQuizzes, ...missingQuizzes], weeklyTests: [...priorTests, ...missingTests], totals: calculateMonthlyTotals({ quizzes: [...priorQuizzes, ...missingQuizzes], weeklyTests: [...priorTests, ...missingTests], mahaObtained: snapshot.mahaTest.obtained, passPercentage: Number(archivePeriodData?.period?.pass_percentage) || snapshot.totals.passPercentage || 40 }) };
    }).filter((snapshot) => snapshot.quizzes.length || snapshot.weeklyTests.length || existingByStudent.has(Number(snapshot.student.id)));
    const summary = `Updated ${rebuilt.length} students from recorded pre-03 Oct marks; added ${addedQuizzes} quizzes and ${addedWeekly} Saturday tests.`;
    setArchiveResults(rebuilt); setArchiveEditMode(false);
    void saveArchiveEdits(rebuilt, summary);
  }


  async function downloadPdf(snapshot: MonthlyResultSnapshot) {
    try {
      const pendingFeeStudents = await getTeacherFeePdfLocks(supabase, [Number(snapshot.student.id)]);
      const feeLock = pendingFeeStudents.get(Number(snapshot.student.id));
      const doc = await buildMonthlyResultPdf(snapshot, [], { feePending: Boolean(feeLock?.locked), feeMessage: feeLock?.message });
      downloadPdfFile(doc, "RACER_ACADEMY_" + snapshot.student.name.replace(/[^a-z0-9]+/gi,"_") + "_" + snapshot.monthKey + "_MONTHLY_RESULT.pdf");
    } catch (e) {
      setError(e instanceof Error ? "PDF download failed: " + e.message : "PDF download failed.");
    }
  }
  async function exportArchivePdf(withPhotos: boolean, asImages = false) {
    if (!archiveResults.length || !archiveMonthKey) return;
    setArchiveExporting(asImages ? withPhotos ? "images-photos" : "images" : withPhotos ? "pdf-photos" : "pdf"); setArchiveError(""); setArchiveNotice("");
    try {
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 15;
      const pendingFeeStudents = await getTeacherFeePdfLocks(supabase, archiveResults.map((snapshot) => Number(snapshot.student.id)));
      const hasLockedStudents = Array.from(pendingFeeStudents.values()).some((lock) => lock.locked);
      if (hasLockedStudents) await useHindiPdfFont(doc);
      const addPageHeading = (heading: string, subtitle: string) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(18, 34, 58); doc.text("RACER ACADEMY", margin, 18);
        doc.setFontSize(11); doc.text(heading, margin, 29);
        doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90, 105, 125); doc.text(subtitle, margin, 36, { maxWidth: pageWidth - margin * 2 });
      };
      let photosByStudent: Record<number, Array<{ name: string; dataUrl: string }>> = {};
      let skippedPhotoCount = 0;
      if (withPhotos) {
        const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacher_id") || "0");
        const response = await fetch(`/api/monthly-results/paper-photos?monthKey=${encodeURIComponent(archiveMonthKey)}&teacherId=${encodeURIComponent(String(teacherId))}&allStudents=1`, { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.error || "Could not load saved paper photos.");
        const rawPhotos = Object.entries(payload.photosByStudent || {}).flatMap(([studentId, photos]) =>
          pendingFeeStudents.get(Number(studentId))?.locked ? [] : (photos as Array<{ name: string; signedUrl: string }>).filter((photo) => photo.signedUrl).map((photo) => ({ studentId: Number(studentId), ...photo }))
        );
        const prepared: typeof rawPhotos = [];
        let photoCursor = 0;
        const prepareWorker = async () => {
          while (photoCursor < rawPhotos.length) {
            const index = photoCursor++;
            const photo = rawPhotos[index];
            try {
              prepared[index] = { ...photo, signedUrl: await paperPhotoAsJpeg(photo.signedUrl) };
            } catch (error) {
              skippedPhotoCount++;
              console.warn("Could not decode a saved MahaTest paper photo for the overall PDF.", error);
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(4, rawPhotos.length) }, () => prepareWorker()));
        for (const photo of prepared) (photosByStudent[photo.studentId] ||= []).push({ name: photo.name, dataUrl: photo.signedUrl });
      }
      for (let studentIndex = 0; studentIndex < archiveResults.length; studentIndex++) {
        const snapshot = archiveResults[studentIndex];
        const feeLock = pendingFeeStudents.get(Number(snapshot.student.id));
        const feePending = Boolean(feeLock?.locked);
        addPageHeading("Monthly MahaTest · Overall Student Results", `${snapshot.monthLabel} · ${snapshot.student.name} · ${snapshot.student.className || "Class not set"}`);
        doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(18, 34, 58); doc.text(snapshot.student.name, margin, 53);
        doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(65, 80, 100);
        const rows = feePending ? [
          `Student ID: ${snapshot.student.id}    Father / Guardian: ${snapshot.student.fatherName || "—"}`,
          feeLock?.message || "फीस बकाया होने के कारण परिणाम लॉक है।",
        ] : [
          `Student ID: ${snapshot.student.id}    Father / Guardian: ${snapshot.student.fatherName || "—"}`,
          `Quiz: ${snapshot.totals.quizObtained}/${snapshot.totals.quizTotal} (${snapshot.quizzes.length} entries)`,
          `Saturday weekly tests: ${snapshot.totals.weeklyObtained}/${snapshot.totals.weeklyTotal} (${snapshot.weeklyTests.length} entries)`,
          `MahaTest: ${snapshot.mahaTest.attendanceStatus === "ABSENT" ? "Absent" : snapshot.mahaTest.obtained ?? "Pending"}/${snapshot.mahaTest.total} · ${snapshot.mahaTest.date || "Date not set"}`,
          `Grand total: ${snapshot.totals.grandObtained}/${snapshot.totals.grandTotal}    Percentage: ${snapshot.totals.percentage.toFixed(2)}%    Status: ${snapshot.totals.status}`,
          `Teacher remarks: ${snapshot.mahaTest.remarks || "—"}`,
        ];
        if (feePending) doc.setTextColor(180, 55, 64);
        rows.forEach((line, index) => {
          doc.setFont(feePending && index === 1 ? "NotoHindi" : "helvetica", "normal");
          doc.text(line, margin, 66 + index * 9, { maxWidth: pageWidth - margin * 2 });
        });
        if (!feePending) {
          doc.setDrawColor(222, 229, 238); doc.line(margin, 125, pageWidth - margin, 125);
          doc.setFontSize(8); doc.setTextColor(90, 105, 125); doc.text("Quiz entries", margin, 135);
          doc.text(snapshot.quizzes.length ? snapshot.quizzes.map((entry) => `${entry.title} (${entry.date}): ${entry.obtained}/${entry.total}`).join(" · ") : "None", margin, 142, { maxWidth: pageWidth - margin * 2 });
          doc.text("Saturday weekly test entries", margin, 162);
          doc.text(snapshot.weeklyTests.length ? snapshot.weeklyTests.map((entry) => `${entry.name} (${entry.date}): ${entry.obtained}/${entry.total}`).join(" · ") : "None", margin, 169, { maxWidth: pageWidth - margin * 2 });
        }

        if (withPhotos && !feePending) {
          const photos = photosByStudent[Number(snapshot.student.id)] || [];
          for (let photoIndex = 0; photoIndex < photos.length; photoIndex++) {
            doc.addPage();
            const photo = photos[photoIndex];
            addPageHeading("MahaTest Paper Photo", `${snapshot.student.name} · ${snapshot.student.className || "Class not set"} · ${photo.name || `Photo ${photoIndex + 1} of ${photos.length}`}`);
            const image = doc.getImageProperties(photo.dataUrl);
            const maxWidth = pageWidth - margin * 2;
            const maxHeight = pageHeight - 55;
            const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
            const imageWidth = image.width * scale;
            const imageHeight = image.height * scale;
            doc.addImage(photo.dataUrl, "JPEG", margin + (maxWidth - imageWidth) / 2, 45, imageWidth, imageHeight, undefined, "FAST");
          }
        }
        if (studentIndex < archiveResults.length - 1) doc.addPage();
      }
      const pageCount = doc.getNumberOfPages();
      for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page); doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(105, 120, 141);
        doc.text(`${archiveMonthKey} · ${page} / ${pageCount}`, pageWidth - margin, pageHeight - 9, { align: "right" });
      }
      const fileName = `RACER_ACADEMY_${archiveMonthKey}_OVERALL_MONTHLY_RESULT${withPhotos ? "_WITH_PHOTOS" : ""}.pdf`;
      if (asImages) await downloadPdfPagesAsImages(doc, fileName);
      else downloadPdfFile(doc, fileName);
      const lockedCount = Array.from(pendingFeeStudents.values()).filter((lock) => lock.locked).length;
      const feeLockSummary = lockedCount ? ` ${lockedCount} छात्र परिणाम फीस लंबित/बकाया होने के कारण लॉक हैं।` : "";
      setArchiveNotice((asImages ? "Overall report images downloaded as a ZIP of PNG pages." : withPhotos ? skippedPhotoCount ? `Overall PDF downloaded. ${skippedPhotoCount} unreadable photo${skippedPhotoCount === 1 ? " was" : "s were"} skipped.` : "Overall PDF with student paper photos downloaded." : "Overall PDF without photos downloaded.") + feeLockSummary);
    } catch (e) { setArchiveError(e instanceof Error ? e.message : "Overall PDF could not be prepared."); }
    finally { setArchiveExporting(""); }
  }
  function exportArchiveExcel() {
    if (!archiveResults.length || !archiveMonthKey) return;
    const rows = archiveResults.map((snapshot) => ({
      "Student ID": snapshot.student.id, "Student Name": snapshot.student.name, "Father / Guardian": snapshot.student.fatherName,
      "Class": snapshot.student.className, "Month": snapshot.monthLabel, "Quiz Total": snapshot.totals.quizTotal,
      "Quiz Obtained": snapshot.totals.quizObtained, "Weekly Test Total": snapshot.totals.weeklyTotal,
      "Weekly Test Obtained": snapshot.totals.weeklyObtained, "MahaTest /100": snapshot.mahaTest.obtained ?? "",
      "Grand Total": snapshot.totals.grandTotal, "Obtained": snapshot.totals.grandObtained,
      "Percentage": `${snapshot.totals.percentage.toFixed(2)}%`, "Final Status": snapshot.totals.status,
      "Quiz Details": snapshot.quizzes.map((entry) => `${entry.title} (${entry.date}): ${entry.obtained}/${entry.total}`).join(" | "),
      "Saturday Test Details": snapshot.weeklyTests.map((entry) => `${entry.name} (${entry.date}): ${entry.obtained}/${entry.total}`).join(" | "),
      "MahaTest Remarks": snapshot.mahaTest.remarks,
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Monthly Result");
    XLSX.writeFile(workbook, `RACER_ACADEMY_${archiveMonthKey}_OVERALL_MONTHLY_RESULT.xlsx`);
    setArchiveNotice("Overall monthly result Excel downloaded.");
  }
  function downloadExcel() {
    const rows: any[] = [];
    for (const s of (snapshots.length ? snapshots : preview)) {
      rows.push({ "Student ID": s.student.id, "Student Name": s.student.name, "Father Name": s.student.fatherName, "Class": s.student.className, "Username": s.student.username, "Month": s.monthLabel, "Quiz Total": s.totals.quizTotal, "Quiz Obtained": s.totals.quizObtained, "Weekly Test Total": s.totals.weeklyTotal, "Weekly Test Obtained": s.totals.weeklyObtained, "MahaTest /100": s.totals.mahaTotal ? s.totals.mahaObtained : "", "Grand Total": s.totals.grandTotal, "Obtained": s.totals.grandObtained, "Percentage": `${s.totals.percentage.toFixed(2)}%`, "Final Status": s.totals.status, "Quiz Details": s.quizzes.map(q=>`${q.title}: ${q.obtained}/${q.total}`).join(" | "), "Saturday Test Details": s.weeklyTests.map(t=>`${t.name} (${t.date}): ${t.obtained}/${t.total}`).join(" | "), "MahaTest Remarks": s.mahaTest.remarks });
    }
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Monthly Result"); XLSX.writeFile(wb, `RACER_ACADEMY_${monthKey}_MONTHLY_RESULT.xlsx`);
  }

  const publishedPeriods = savedPeriods.filter((period) => period.is_released);
  const resultLibraryPeriods = savedPeriods;
  const selectedMonthPeriod = savedPeriods.find((period) => period.month_key === monthKey);
  const passCount = displaySnapshots.filter((snapshot) => snapshot.totals.status === "PASS").length;
  const rankByStudentId = new Map<number, number>();
  const rankedStudents = [...displaySnapshots].sort((a,b) => b.totals.percentage - a.totals.percentage || b.totals.grandObtained - a.totals.grandObtained || a.student.name.localeCompare(b.student.name));
  let currentRank = 0;
  rankedStudents.forEach((snapshot,index) => { if (index === 0 || snapshot.totals.percentage !== rankedStudents[index-1].totals.percentage) currentRank = index + 1; rankByStudentId.set(Number(snapshot.student.id),currentRank); });
  return <main className={styles.page} data-racer-vip-module="monthly-results">
    <header className={styles.hero}>
      <div className={styles.heroTop}><a className={styles.backLink} href="/teacher/dashboard">← Dashboard</a><div className={styles.heroHeaderActions}><button type="button" className={styles.headerScheduleButton} onClick={()=>{setError("");setReleaseInput(current=>isFutureISTDateTime(current)?current:defaultFutureReleaseInput(mahaDate));setShowScheduleDialog(true);}} disabled={loading||saving}>Show Monthly MahaTests</button><span className={styles.heroBadge}>ACADEMIC PERFORMANCE</span></div></div>
      <div className={styles.heroContent}><div><p className={styles.eyebrow}>RACER ACADEMY · TEACHER CONSOLE</p><h1>Monthly Results</h1><p className={styles.heroSub}>Every assessment, one clear picture of each student’s progress.</p></div><div className={styles.heroIcon}>✦</div></div>
      <div className={styles.stats}><div><span>Students</span><strong>{loading ? "—" : displaySnapshots.length}</strong></div><div><span>Passing</span><strong>{loading || !displaySnapshots.length ? "—" : `${Math.round((passCount / displaySnapshots.length) * 100)}%`}</strong></div><div><span>Published folders</span><strong>{publishedPeriods.length}</strong></div><div><span>Assessment mix</span><strong>Quiz · Weekly · MahaTest</strong></div></div>
    </header>

    {showScheduleDialog && <div className={styles.scheduleOverlay} role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget&&!saving)setShowScheduleDialog(false);}}><section className={styles.scheduleDialog} role="dialog" aria-modal="true" aria-labelledby="monthly-result-schedule-title"><span className={styles.scheduleEyebrow}>STUDENT DASHBOARD ANNOUNCEMENT</span><h2 id="monthly-result-schedule-title">Show Monthly MahaTests</h2><p>Choose when this result announcement should go live. Students will see the scheduled notice on their dashboard, and the result will be published at the same time.</p><label className={styles.scheduleField}>Result announcement date &amp; time (IST)<input type="datetime-local" value={releaseInput} onChange={event=>{setReleaseInput(event.target.value);setError("");}} /></label>{error&&<div className={styles.error}>{error}</div>}<div className={styles.scheduleDialogActions}><button type="button" className={styles.buttonSoft} onClick={()=>setShowScheduleDialog(false)} disabled={saving}>Cancel</button><button type="button" className={styles.buttonPrimary} onClick={()=>void scheduleOnly()} disabled={saving}>{saving?"Scheduling…":"Schedule result display"}</button></div></section></div>}

    <section className={styles.section}>
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>RESULT WORKSPACE</p><h2>Prepare a monthly result</h2><p>Enter MahaTest marks, review the complete calculation, then save, schedule, or publish.</p></div><span className={`${styles.statusPill} ${selectedMonthPeriod?.is_released ? styles.published : styles.draft}`}>{selectedMonthPeriod?.is_released ? "● Published" : selectedMonthPeriod?.scheduled_release_at ? "● Scheduled" : selectedMonthPeriod ? "● Saved draft" : "● Draft workspace"}</span></div>
      <div className={styles.formGrid}>
        <label className={styles.field}>Result month<input type="month" value={monthKey} onChange={e=>setMonthKey(e.target.value)} /></label>
        <label className={styles.field}>Release date & time (IST)<input type="datetime-local" value={releaseInput} onChange={e=>setReleaseInput(e.target.value)} /></label>
        <label className={styles.field}>Pass percentage<input type="number" min="0" max="100" value={passPercentage} onChange={e=>setPassPercentage(e.target.value)} /></label>
        <label className={styles.field}>MahaTest date<input type="date" min={periodStart || undefined} value={mahaDate} onChange={e=>{const value=e.target.value;setMahaDate(value);setPeriodStart(periodStartAfterPreviousMahaTest(value,monthKey,mahaHistory));setReleaseInput(defaultReleaseInput(value));setError("");}} /><small>Any date and weekday are accepted.</small></label>
      </div>
      <div className={styles.periodNote}><span>✦</span><div><strong>2 hours · 100 marks · Result declared the next day</strong><small>Included records: {periodStart ? `from ${formatDate(periodStart)}` : "all available dates"} to {monthEndDate(monthKey) ? formatDate(monthEndDate(monthKey)) : "the end of the selected month"}. Quiz and weekly-test records include the full month; the MahaTest date is {mahaDate ? formatDate(mahaDate) : "not selected"}. Records from earlier monthly results are not repeated.</small></div></div>
      {error && <div className={styles.error}>{error}</div>}{message && <div className={styles.success}>{message}</div>}
      <div className={styles.actions}><button type="button" onClick={calculateOnly} className={styles.buttonSoft}>Recalculate</button><button type="button" onClick={saveOnly} disabled={saving} className={styles.buttonSoft}>Save all results</button><button type="button" onClick={scheduleOnly} disabled={saving} className={styles.buttonSoft}>Schedule release</button><button type="button" onClick={publishNow} disabled={saving} className={styles.buttonPrimary}>{saving ? "Saving…" : "Publish results ↗"}</button><button type="button" onClick={downloadExcel} className={styles.buttonExcel}>↓ Excel</button></div>
    </section>

    <section className={styles.section}>
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>MARKS ENTRY</p><h2>MahaTest · {monthKey ? monthLabelFromKey(monthKey) : "Choose a month"}</h2><p>Blank marks stay pending; students absent in attendance are marked ABSENT automatically.</p></div><span className={styles.countPill}>{students.length} students</span></div>
      {loading ? <div className={styles.empty}>Loading student and assessment data…</div> : <div className={styles.studentGrid}><div className={styles.studentTableHeader} aria-hidden="true"><span>STUDENT</span><span>MAHATEST MARKS</span><span>TEACHER REMARKS</span></div>{students.map((student,index)=>{const absent=mahaAbsentStudents.has(Number(student.id));return <article className={styles.studentCard} key={student.id}><div className={styles.studentIdentity}><span className={styles.avatar}>{(student.student_name||student.student_username||"S").slice(0,1).toUpperCase()}</span><div><strong>{student.student_name||student.student_username}</strong><small>{student.class_name||"Class not set"} · #{String(index+1).padStart(2,"0")}{absent&&<b style={{display:"inline-block",marginLeft:8,color:"#b42318",background:"#fff0ee",borderRadius:20,padding:"3px 8px"}}>ABSENT</b>}</small></div></div><label className={styles.markField}>MARKS <span>/100</span><input aria-label={`${student.student_name} MahaTest marks`} type="number" min="0" max="100" disabled={absent} value={absent?"":mahaMarks[student.id]??""} placeholder={absent?"Absent":"—"} onChange={e=>setMahaMarks(x=>({...x,[student.id]:e.target.value}))}/></label><input className={styles.remarkInput} aria-label={`${student.student_name} remarks`} placeholder="Teacher remark (optional)" value={mahaRemarks[student.id]??""} onChange={e=>setMahaRemarks(x=>({...x,[student.id]:e.target.value}))}/></article>})}</div>}
    </section>

    <section className={styles.section}>
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>LIVE CALCULATION</p><h2>Complete monthly results</h2><p>Choose which recorded quiz attempts and Saturday weekly tests count for each student.</p></div><span className={styles.countPill}>{displaySnapshots.length} records</span></div>
      <MahaTestMarksChart snapshots={displaySnapshots} title={`Monthly MahaTest marks · ${monthLabelFromKey(monthKey)}`} />
      <div className={styles.resultGrid}>{displaySnapshots.map((snapshot,index)=><article className={styles.resultCard} key={snapshot.student.id}><StudentPerformanceProfile snapshot={snapshot} rank={rankByStudentId.get(Number(snapshot.student.id))||index+1} /><button type="button" className={styles.desktopDetailsToggle} aria-expanded={Boolean(openLiveStudentDetails[snapshot.student.id])} onClick={()=>setOpenLiveStudentDetails(current=>({...current,[snapshot.student.id]:!current[snapshot.student.id]}))}>{openLiveStudentDetails[snapshot.student.id]?"Hide entries":"Show entries"} · {snapshot.quizzes.length} quizzes, {snapshot.weeklyTests.length} Saturday tests <span>{openLiveStudentDetails[snapshot.student.id]?"⌃":"⌄"}</span></button>
        <div className={`${styles.assessmentEditGrid} ${styles.desktopAssessmentDetails} ${openLiveStudentDetails[snapshot.student.id]?styles.desktopAssessmentDetailsOpen:styles.desktopAssessmentDetailsCollapsed}`}>
          <div className={styles.assessmentGroup}><div className={styles.assessmentGroupHeading}><strong>Included quizzes</strong><button type="button" onClick={()=>setOpenLiveAssessmentPanel((current)=>current===`${snapshot.student.id}|quiz`?"":`${snapshot.student.id}|quiz`)}>{openLiveAssessmentPanel===`${snapshot.student.id}|quiz`?"Hide options":"Choose quizzes"} ({availableLiveAssessments(snapshot).quizzes.length})</button></div>{snapshot.quizzes.length?snapshot.quizzes.map((entry,index)=><label key={`${entry.quizId}-${entry.title}-${index}`}><span>{entry.title}<small>Scheduled {formatDate(entry.date)}{entry.attemptedDate?` · Attempted ${formatDate(entry.attemptedDate)}`:""} · {entry.obtained}/{entry.total}</small></span><button className={styles.removeAssessmentButton} type="button" aria-label={`Remove ${entry.title}`} title="Remove quiz" onClick={()=>removeLiveAssessment(snapshot.student.id,"quiz",entry)}>×</button></label>):<small>No quizzes included.</small>}{renderLiveAssessmentOptions(snapshot,"quiz")}</div>
          <div className={styles.assessmentGroup}><div className={styles.assessmentGroupHeading}><strong>Saturday weekly tests</strong><button type="button" onClick={()=>setOpenLiveAssessmentPanel((current)=>current===`${snapshot.student.id}|weekly`?"":`${snapshot.student.id}|weekly`)}>{openLiveAssessmentPanel===`${snapshot.student.id}|weekly`?"Hide options":"Choose tests"} ({availableLiveAssessments(snapshot).weeklyTests.length})</button></div>{snapshot.weeklyTests.length?snapshot.weeklyTests.map((entry)=><label key={entry.id}><span>{entry.name}<small>{formatDate(entry.date)} · {entry.obtained}/{entry.total}</small></span><button className={styles.removeAssessmentButton} type="button" aria-label={`Remove ${entry.name}`} title="Remove Saturday test" onClick={()=>removeLiveAssessment(snapshot.student.id,"weekly",entry)}>×</button></label>):<small>No Saturday tests included.</small>}{renderLiveAssessmentOptions(snapshot,"weekly")}</div>
        </div>
        <button className={styles.pdfButton} onClick={()=>downloadPdf(snapshot)}>↓ Download student PDF</button><div className={styles.paperPhotoTools}><label className={styles.paperPhotoButton}><span>{uploadingPhotosFor===snapshot.student.id?"Uploading…":"↑ Upload paper photos"}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotosFor!==null} onChange={(event)=>{void uploadPaperPhotos(snapshot.student.id,event.currentTarget.files);event.currentTarget.value="";}} /></label><small>{snapshot.paperPhotos?.length||0}/10 photos</small><label className={styles.paperPhotoButton}><span>{uploadingPhotosFor===snapshot.student.id?"Uploading…":"↑ Upload PDF"}</span><input type="file" accept="application/pdf,.pdf" multiple disabled={uploadingPhotosFor!==null} onChange={(event)=>{void uploadPaperPhotos(snapshot.student.id,event.currentTarget.files,false,"pdf");event.currentTarget.value="";}} /></label><small>{snapshot.paperPdfs?.length||0}/5 PDFs · save results first</small></div></article>)}</div>
    </section>

    <section className={styles.archiveSection}>
      <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>RESULT LIBRARY</p><h2>Saved result folders</h2><p>Saved drafts, scheduled releases, and published results stay here. Students only see results after release.</p></div><span className={styles.countPill}>{resultLibraryPeriods.length} saved</span></div>
      {resultLibraryPeriods.length ? <div className={styles.folderGrid}>{resultLibraryPeriods.map((period)=><button key={period.month_key} className={`${styles.folderCard} ${archiveMonthKey===period.month_key?styles.folderActive:""}`} onClick={()=>void openArchive(period.month_key)}><span className={styles.folderIcon}>▰</span><span className={styles.folderInfo}><strong>{period.month_label||monthLabelFromKey(period.month_key)}</strong><small>{period.is_released?`Published ${period.released_at?formatDate(String(period.released_at).slice(0,10)):"result"}`:period.scheduled_release_at?`Scheduled · ${new Date(period.scheduled_release_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true})}`:"Saved draft · Not visible to students"} · Open student records</small></span><span className={styles.folderArrow}>{archiveMonthKey===period.month_key?"−":"↗"}</span></button>)}</div> : <div className={styles.empty}>Saved monthly results will appear here after you click Save all results.</div>}
      {archiveMonthKey && <div className={styles.archiveDetail}><div className={styles.archiveTitle}><div><p className={styles.eyebrow}>ARCHIVED RESULT FOLDER</p><h3>{monthLabelFromKey(archiveMonthKey)}</h3><small className={styles.archiveHint}>Changes recalculate every total and save for the complete student list.</small></div><div className={styles.archiveTools}>{!archiveEditMode && archiveResults.length > 0 && <><button className={styles.closeButton} disabled={Boolean(archiveExporting)} onClick={()=>void exportArchivePdf(false)}>{archiveExporting==="pdf"?"Preparing PDF…":"Overall PDF · No photos"}</button><button className={styles.closeButton} disabled={Boolean(archiveExporting)} onClick={()=>void exportArchivePdf(true)}>{archiveExporting==="pdf-photos"?"Preparing PDF with photos…":"Overall PDF · With photos"}</button><button className={styles.closeButton} disabled={Boolean(archiveExporting)} onClick={()=>void exportArchivePdf(false,true)}>{archiveExporting==="images"?"Preparing images…":"Overall Images · No photos"}</button><button className={styles.closeButton} disabled={Boolean(archiveExporting)} onClick={()=>void exportArchivePdf(true,true)}>{archiveExporting==="images-photos"?"Preparing images…":"Overall Images · With photos"}</button><button className={styles.closeButton} disabled={Boolean(archiveExporting)} onClick={exportArchiveExcel}>Overall Excel</button></>}{!archiveEditMode && <button className={styles.closeButton} onClick={()=>{setArchiveEditMode(true);setArchiveNotice("");}}>Edit overall results</button>}{archiveEditMode && <><button className={styles.closeButton} onClick={rebuildPreOctoberResults} disabled={archiveSaving}>Add missing marks before 03 Oct & save</button><button className={styles.saveArchiveButton} onClick={()=>void saveArchiveEdits()} disabled={archiveSaving}>{archiveSaving?"Saving all…":"Save all student results"}</button><button className={styles.closeButton} onClick={()=>{setArchiveEditMode(false);setOpenArchiveAssessmentPanel("");}} disabled={archiveSaving}>Cancel edit</button></>}<button className={styles.closeButton} onClick={()=>setArchiveMonthKey("")}>Close folder ×</button></div></div>{archiveNotice&&<div className={styles.success}>{archiveNotice}</div>}{archiveError&&<div className={styles.error}>{archiveError}</div>}{!archiveLoading&&archiveResults.length>0&&<MahaTestMarksChart snapshots={archiveResults} title={`Monthly MahaTest marks · ${monthLabelFromKey(archiveMonthKey)}`} />}{archiveLoading?<div className={styles.empty}>Opening saved student results…</div>:archiveResults.length?<div className={styles.archiveList}>{archiveResults.map((snapshot)=><article className={styles.archiveRow} key={snapshot.student.id}><span className={styles.avatar}>{snapshot.student.name.slice(0,1).toUpperCase()}</span><div className={styles.archiveStudent}><strong>{snapshot.student.name}</strong><small>{snapshot.student.className||"Class not set"} · {snapshot.quizzes.length} quizzes · {snapshot.weeklyTests.length} weekly tests</small></div><div className={styles.archiveScore}><strong>{snapshot.totals.grandObtained}/{snapshot.totals.grandTotal}</strong><small>{snapshot.totals.percentage.toFixed(1)}%</small></div><span className={`${styles.statusPill} ${snapshot.totals.status === "PASS" ? styles.published : styles.fail}`}>{snapshot.totals.status}</span>{!archiveEditMode&&<button className={styles.pdfButton} onClick={()=>downloadPdf(snapshot)}>↓ PDF</button>}{archiveEditMode&&<button className={styles.pdfButton} onClick={()=>downloadPdf(snapshot)}>PDF preview</button>}{archiveEditMode&&<div className={styles.paperPhotoTools}><label className={styles.paperPhotoButton}><span>{uploadingPhotosFor===snapshot.student.id?"Uploading…":"↑ Upload paper photos"}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotosFor!==null} onChange={(event)=>{void uploadPaperPhotos(snapshot.student.id,event.currentTarget.files,true);event.currentTarget.value="";}} /></label><small>{snapshot.paperPhotos?.length||0}/10 photos</small><label className={styles.paperPhotoButton}><span>{uploadingPhotosFor===snapshot.student.id?"Uploading…":"↑ Upload PDF"}</span><input type="file" accept="application/pdf,.pdf" multiple disabled={uploadingPhotosFor!==null} onChange={(event)=>{void uploadPaperPhotos(snapshot.student.id,event.currentTarget.files,true,"pdf");event.currentTarget.value="";}} /></label><small>{snapshot.paperPdfs?.length||0}/5 PDFs</small></div>}{archiveEditMode&&<button type="button" className={styles.desktopDetailsToggle} aria-expanded={Boolean(openArchiveStudentDetails[snapshot.student.id])} onClick={()=>setOpenArchiveStudentDetails(current=>({...current,[snapshot.student.id]:!current[snapshot.student.id]}))}>{openArchiveStudentDetails[snapshot.student.id]?"Hide entries":"Show entries"} · {snapshot.quizzes.length} quizzes, {snapshot.weeklyTests.length} Saturday tests + MahaTest <span>{openArchiveStudentDetails[snapshot.student.id]?"⌃":"⌄"}</span></button>}{archiveEditMode&&<div className={`${styles.assessmentEditGrid} ${styles.desktopAssessmentDetails} ${openArchiveStudentDetails[snapshot.student.id]?styles.desktopAssessmentDetailsOpen:styles.desktopAssessmentDetailsCollapsed}`}><div className={styles.assessmentGroup}><div className={styles.assessmentGroupHeading}><strong>Quizzes</strong><button type="button" onClick={()=>setOpenArchiveAssessmentPanel((current)=>current===archiveAssessmentKey(snapshot.student.id,"quiz")?"":archiveAssessmentKey(snapshot.student.id,"quiz"))}>{openArchiveAssessmentPanel===archiveAssessmentKey(snapshot.student.id,"quiz")?"Hide options":"Add All Quizzes"} ({availableArchivedAssessments(snapshot).quizzes.length})</button></div>{snapshot.quizzes.length?snapshot.quizzes.map((entry,index)=><label key={`${entry.quizId}-${entry.title}-${index}`}><span>{entry.title}<small>{formatDate(entry.date)} · max {entry.total}</small></span><input type="number" min="0" max={entry.total} value={entry.obtained} onChange={(event)=>updateArchivedScore(snapshot.student.id,"quiz",index,event.target.value)}/><button className={styles.removeAssessmentButton} type="button" disabled={archiveSaving} aria-label={`Remove ${entry.title}`} title="Remove quiz" onClick={()=>removeArchivedAssessment(snapshot.student.id,"quiz",index)}>×</button></label>):<small>No recorded quiz scores.</small>}{renderArchivedAssessmentOptions(snapshot,"quiz")}</div><div className={styles.assessmentGroup}><div className={styles.assessmentGroupHeading}><strong>Saturday weekly tests</strong><button type="button" onClick={()=>setOpenArchiveAssessmentPanel((current)=>current===archiveAssessmentKey(snapshot.student.id,"weekly")?"":archiveAssessmentKey(snapshot.student.id,"weekly"))}>{openArchiveAssessmentPanel===archiveAssessmentKey(snapshot.student.id,"weekly")?"Hide options":"Add All Saturday Weekly Tests"} ({availableArchivedAssessments(snapshot).weeklyTests.length})</button></div>{snapshot.weeklyTests.length?snapshot.weeklyTests.map((entry,index)=><label key={entry.id}><span>{entry.name}<small>{formatDate(entry.date)} · max {entry.total}</small></span><input type="number" min="0" max={entry.total} value={entry.obtained} onChange={(event)=>updateArchivedScore(snapshot.student.id,"weekly",index,event.target.value)}/><button className={styles.removeAssessmentButton} type="button" disabled={archiveSaving} aria-label={`Remove ${entry.name}`} title="Remove Saturday test" onClick={()=>removeArchivedAssessment(snapshot.student.id,"weekly",index)}>×</button></label>):<small>No recorded weekly test scores.</small>}{renderArchivedAssessmentOptions(snapshot,"weekly")}</div><div className={styles.assessmentGroup}><strong>MahaTest</strong><label><span>{formatDate(snapshot.mahaTest.date)}<small>Maximum marks: {snapshot.mahaTest.total}</small></span><input type="number" min="0" max="100" placeholder="Pending" value={snapshot.mahaTest.obtained??""} onChange={(event)=>updateArchivedScore(snapshot.student.id,"maha",0,event.target.value)}/></label></div></div>}</article>)}</div>:<div className={styles.empty}>No saved student snapshots were found in this folder.</div>}</div>}
    </section>
  </main>;
}
const inputStyle: React.CSSProperties={width:"100%",marginTop:5,padding:"9px 10px",border:"1px solid #cbd5e1",borderRadius:8,boxSizing:"border-box"};
const th: React.CSSProperties={textAlign:"left",padding:9,borderBottom:"2px solid #dbe7f5",whiteSpace:"nowrap"};
const td: React.CSSProperties={padding:9,borderBottom:"1px solid #edf2f7",verticalAlign:"top"};
const buttonStyle: React.CSSProperties={border:0,borderRadius:9,padding:"10px 14px",background:"#0b57a3",color:"#fff",fontWeight:800,cursor:"pointer"};
const smallButton: React.CSSProperties={border:0,borderRadius:7,padding:"6px 9px",background:"#1d4ed8",color:"#fff",fontWeight:800,cursor:"pointer"};

function MahaTestMarksChart({snapshots,title}:{snapshots:MonthlyResultSnapshot[];title:string}){
  const scored=snapshots.filter((snapshot)=>snapshot.mahaTest.attendanceStatus!=="ABSENT"&&snapshot.mahaTest.obtained!==null).sort((a,b)=>(b.mahaTest.obtained??-1)-(a.mahaTest.obtained??-1)||a.student.name.localeCompare(b.student.name));
  const pending=snapshots.length-scored.length;
  return <section aria-label={title} style={{margin:"14px 0",padding:"16px 18px",border:"1px solid #e3e9f2",borderRadius:16,background:"linear-gradient(140deg,#fff,#f7f9ff)"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,marginBottom:14,flexWrap:"wrap"}}><div><h3 style={{margin:0,color:"#1b2d4b",fontSize:15}}>Mock Test — सभी बच्चों के अंक</h3><p style={{margin:"4px 0 0",color:"#718097",fontSize:11}}>{title} · कुल अंक 100</p></div><span style={{padding:"7px 10px",borderRadius:999,background:"#edf2ff",color:"#345ac1",fontSize:10,fontWeight:800}}>{scored.length} marks · {pending} pending</span></div>{scored.length?<div role="img" aria-label={`${title}, student scores out of 100: ${scored.map((snapshot)=>`${snapshot.student.name} ${snapshot.mahaTest.obtained}`).join(", ")}`} style={{display:"grid",gap:9}}>{scored.map((snapshot,index)=>{const score=snapshot.mahaTest.obtained??0;return <div key={snapshot.student.id} style={{display:"grid",gridTemplateColumns:"minmax(110px, .8fr) minmax(100px, 2fr) 42px",alignItems:"center",gap:11}}><span title={snapshot.student.name} style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:"#33445f",fontSize:11,fontWeight:700}}>{index===0&&score>0?"★ ":""}{snapshot.student.name}</span><span style={{height:11,overflow:"hidden",borderRadius:99,background:"#e9eef6"}}><i style={{display:"block",width:`${Math.max(0,Math.min(100,score))}%`,height:"100%",borderRadius:99,background:index===0?"linear-gradient(90deg,#d39418,#f0c65c)":"linear-gradient(90deg,#315ed0,#6b91f2)"}} /></span><strong style={{textAlign:"right",color:"#243753",fontSize:12}}>{score}</strong></div>})}</div>:<p style={{margin:0,color:"#718097",fontSize:12}}>अभी किसी विद्यार्थी के marks दर्ज नहीं हैं।</p>}</section>;
}

function StudentPerformanceProfile({snapshot,rank}:{snapshot:MonthlyResultSnapshot;rank:number}){
  const mahaMarks=snapshot.mahaTest.attendanceStatus==="ABSENT"?"Absent":snapshot.mahaTest.obtained===null?"Pending":`${snapshot.mahaTest.obtained}/${snapshot.mahaTest.total}`;
  return <div className={styles.studentPerformanceProfile}><h3>{snapshot.student.name}</h3><div className={styles.studentPerformanceGroups}><div><span>Position</span><strong>#{rank}</strong></div><div><span>Quiz</span><strong>{snapshot.totals.quizObtained}/{snapshot.totals.quizTotal}</strong></div><div><span>Saturday Weekly Test</span><strong>{snapshot.totals.weeklyObtained}/{snapshot.totals.weeklyTotal}</strong></div><div><span>Monthly MahaTest</span><strong>{mahaMarks}</strong></div><div><span>Total Marks</span><strong>{snapshot.totals.grandObtained}/{snapshot.totals.grandTotal}</strong></div><div><span>Percentage</span><strong>{snapshot.totals.percentage.toFixed(1)}%</strong></div></div></div>;
}



























