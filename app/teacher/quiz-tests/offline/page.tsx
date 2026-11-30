"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../../lib/supabase";

type Student = { id: number; student_name: string | null; student_username: string | null; class_name: string | null; is_active: boolean | null };
type OfflineTest = { id: number; title: string; description: string | null; class_name: string | null; target_classes: string[] | null; scheduled_date: string | null; created_at: string | null; created_by: number | null };
type Result = { id: number; student_id: number; total_marks: number | null; obtained_marks: number | null; percentage: number | null; submitted_at: string | null };

const PREFIX = "[OFFLINE TEST] ";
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
  const [results, setResults] = useState<Result[]>([]);
  const [selectedTestId, setSelectedTestId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || localStorage.getItem("teacherId") || localStorage.getItem("teacher_id"));
    const [studentsResponse, testsResponse, assignedResponse] = await Promise.all([
      supabase.from("students").select("id,student_name,student_username,class_name,is_active").order("student_name"),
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

  const classStudents = useMemo(() => students.filter((student) => student.is_active !== false).sort((a, b) => String(a.class_name || "").localeCompare(String(b.class_name || ""), undefined, { numeric: true, sensitivity: "base" }) || String(a.student_name || "").localeCompare(String(b.student_name || ""), undefined, { sensitivity: "base" })), [students]);
  const rows = useMemo(() => classStudents.map((student) => ({ student, marks: marksByStudent[student.id] || "" })), [classStudents, marksByStudent]);
  const enteredCount = rows.filter((row) => row.marks.trim() !== "").length;
  const enteredSum = rows.reduce((sum, row) => sum + (row.marks.trim() === "" ? 0 : Number(row.marks)), 0);
  const average = enteredCount ? enteredSum / enteredCount : 0;
  const nextTestNumber = useMemo(() => Math.max(tests.length, ...tests.map((test) => Number(test.title.match(/Offline Quiz Test\s*(\d+)/i)?.[1] || 0))) + 1, [tests]);
  const nextTestTitle = `Offline Quiz Test ${nextTestNumber}`;

  async function showTest(test: OfflineTest) {
    setSelectedTestId(test.id);
    setMessage("");
    const { data, error } = await supabase.from("quiz_results").select("id,student_id,total_marks,obtained_marks,percentage,submitted_at").eq("quiz_id", test.id).order("obtained_marks", { ascending: false });
    if (error) {
      setMessage(`Could not load marks: ${error.message}`);
      setResults([]);
      return;
    }
    setResults((data || []) as Result[]);
  }

  async function saveTest() {
    setMessage("");
    const cleanTitle = nextTestTitle;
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
    const { data: quiz, error: quizError } = await supabase.from("quiz_tests").insert({
      title: `${PREFIX}${cleanTitle}`,
      description: `Offline class test · total marks ${maximum}`,
      class_name: normalizedClass,
      class_names: targetClasses,
      target_classes: targetClasses,
      subject: "Others",
      scheduled_date: date || today(),
      scheduled_time: "05:00:00",
      access_mode: "any_time",
      duration_minutes: 0,
      marks_per_question: maximum,
      negative_marks: 0,
      pass_percentage: 0,
      is_published: false,
      created_by: teacherId,
    }).select("id").single();
    if (quizError || !quiz) {
      setMessage(quizError?.message || "Could not create the offline test.");
      setSaving(false);
      return;
    }

    const outcomes = await Promise.all(rows.map(async ({ student, marks }) => {
      try {
        const response = await fetch("/api/quiz-tests/assignment-marks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacherId, quizId: quiz.id, studentId: student.id, obtainedMarks: Number(marks), totalMarks: maximum }),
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
      setMarksByStudent({});
      setMessage(`Saved ${cleanTitle} for ${rows.length} students. Class average: ${average.toFixed(2)} / ${maximum}.`);
    }
    await loadWorkspace();
    const created = { id: quiz.id, title: `${PREFIX}${cleanTitle}`, description: `Offline class test · total marks ${maximum}`, class_name: normalizedClass, target_classes: targetClasses, scheduled_date: date || today(), created_at: new Date().toISOString(), created_by: teacherId };
    await showTest(created);
  }

  const resultStudentIds = results.map((result) => result.student_id);
  const resultStudents = students.filter((student) => resultStudentIds.includes(student.id));
  const resultMap = new Map(results.map((result) => [result.student_id, result]));
  const resultAverage = results.length ? results.reduce((sum, result) => sum + Number(result.obtained_marks || 0), 0) / results.length : 0;
  const selectedTest = tests.find((test) => test.id === selectedTestId);
  const selectedMaximum = results[0]?.total_marks || Number(selectedTest?.description?.match(/total marks\s+([\d.]+)/i)?.[1] || selectedTest?.description) || 0;

  return (
    <main className="min-h-screen bg-[#f5f7fc] text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <button onClick={() => router.push("/teacher/quiz-tests")} className="mb-2 text-xs font-bold text-indigo-600 hover:text-indigo-800">← Quiz Management</button>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-700">Teacher tools</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Offline Tests</h1>
            <p className="mt-1 text-sm text-slate-500">Enter marks for the complete student list, including each student’s class and UID. Scores are saved as Quiz marks.</p>
          </div>
          <div className="hidden rounded-2xl border border-cyan-100 bg-white px-4 py-3 text-right shadow-sm sm:block"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Students in roster</p><p className="text-xl font-black text-cyan-700">{classStudents.length}</p></div>
        </header>

        <div className="grid gap-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-black">Enter class marks</h2><p className="text-xs text-slate-500">Every active student in the selected class is listed.</p></div><span className="rounded-full bg-cyan-50 px-3 py-1 text-[10px] font-black text-cyan-700">NEW TEST</span></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="text-xs font-bold text-slate-600">Test name<div className="mt-1.5 flex h-11 items-center rounded-xl border border-cyan-200 bg-cyan-50 px-3 text-sm font-black text-cyan-800">{nextTestTitle}<span className="ml-2 text-[10px] font-semibold text-cyan-700">Auto numbered</span></div></div>
              <label className="text-xs font-bold text-slate-600">Test date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium outline-none focus:border-cyan-400" /></label>
              <label className="text-xs font-bold text-slate-600">Total marks <span className="font-medium text-slate-400">(optional)</span><input type="number" min="0.01" step="0.01" value={totalMarks} onChange={(event) => setTotalMarks(event.target.value)} placeholder="Leave blank for 100" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium outline-none focus:border-cyan-400" /></label>
            </div>

            {rows.length ? <>
              <div className="mt-5 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase text-slate-500">Roster students</p><p className="mt-1 text-lg font-black">{rows.length}</p></div>
                <div className="rounded-xl bg-cyan-50 p-3"><p className="text-[10px] font-bold uppercase text-cyan-700">Marks entered</p><p className="mt-1 text-lg font-black text-cyan-800">{enteredCount}/{rows.length}</p></div>
                <div className="rounded-xl bg-indigo-50 p-3"><p className="text-[10px] font-bold uppercase text-indigo-700">Current average</p><p className="mt-1 text-lg font-black text-indigo-800">{average.toFixed(2)} / {Number(totalMarks) || 100}</p></div>
              </div>
              <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 sm:block">
                <div className="grid grid-cols-[42px_minmax(220px,1.6fr)_minmax(95px,.7fr)_minmax(135px,1fr)_minmax(115px,.75fr)_minmax(145px,1fr)] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-500"><span>#</span><span>Student name</span><span>Class</span><span>Student UID</span><span className="text-right">Total marks</span><span className="text-right">Obtained marks</span></div>
                <div className="divide-y divide-slate-100">{rows.map((row, index) => <div key={row.student.id} className="grid grid-cols-[42px_minmax(220px,1.6fr)_minmax(95px,.7fr)_minmax(135px,1fr)_minmax(115px,.75fr)_minmax(145px,1fr)] items-center gap-2 px-3 py-2"><span className="text-xs font-bold text-slate-400">{index + 1}</span><span className="truncate text-sm font-bold text-slate-800">{row.student.student_name || "Unnamed student"}</span><span className="truncate rounded-md bg-slate-100 px-1.5 py-1 text-center text-[10px] font-bold text-slate-600">{row.student.class_name || "—"}</span><span className="truncate text-xs font-semibold text-slate-500">{row.student.student_username || `SDUID-${row.student.id}`}</span><span className="text-right text-sm font-bold tabular-nums text-slate-600">{Number(totalMarks) || 100}</span><input aria-label={`Obtained marks for ${row.student.student_name || "student"}`} type="number" min="0" max={Number(totalMarks) || 100} step="0.01" placeholder="Marks" value={row.marks} onChange={(event) => setMarksByStudent((current) => ({ ...current, [row.student.id]: event.target.value }))} className="h-9 w-full rounded-lg border border-slate-200 px-2 text-right text-sm font-black tabular-nums outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100" /></div>)}</div>
              </div>
              <div className="mt-4 space-y-2 sm:hidden">{rows.map((row, index) => <article key={row.student.id} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-black text-slate-800">{index + 1}. {row.student.student_name || "Unnamed student"}</p><p className="mt-1 truncate text-[10px] font-semibold text-slate-500">Class {row.student.class_name || "—"} · UID {row.student.student_username || `SDUID-${row.student.id}`}</p></div><label className="w-24 shrink-0 text-right text-[9px] font-bold uppercase text-slate-500">Obtained / {Number(totalMarks) || 100}<input aria-label={`Obtained marks for ${row.student.student_name || "student"}`} type="number" min="0" max={Number(totalMarks) || 100} step="0.01" placeholder="Marks" value={row.marks} onChange={(event) => setMarksByStudent((current) => ({ ...current, [row.student.id]: event.target.value }))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2 text-right text-sm font-black tabular-nums outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100" /></label></div></article>)}</div>
              <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><p className="text-[11px] text-slate-500">Enter <strong>0</strong> for absent students so the class average includes everyone.</p><button onClick={saveTest} disabled={saving || loading || rows.length === 0} className="min-h-11 rounded-xl bg-cyan-700 px-5 py-3 text-sm font-black text-white shadow-md shadow-cyan-100 transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Saving student marks…" : "Save test and all marks"}</button></div>
            </> : <div className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">{loading ? "Loading all students…" : "No active students are available in your roster."}</div>}
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3"><h2 className="font-black">Saved offline tests</h2><p className="text-xs text-slate-500">Open a class test to see student marks and average.</p></div>
              {loading ? <p className="py-5 text-sm text-slate-400">Loading saved tests…</p> : tests.length ? <div className="max-h-72 space-y-2 overflow-auto">{tests.map((test) => <button key={test.id} onClick={() => void showTest(test)} className={`w-full rounded-xl border p-3 text-left transition ${selectedTestId === test.id ? "border-cyan-300 bg-cyan-50" : "border-slate-200 hover:border-cyan-200 hover:bg-slate-50"}`}><span className="block truncate text-sm font-bold text-slate-800">{test.title.slice(PREFIX.length)}</span><span className="mt-1 flex justify-between gap-2 text-[10px] font-semibold text-slate-500"><span>{test.target_classes?.join(", ") || test.class_name || "All classes"}</span><span>{test.scheduled_date || ""}</span></span></button>)}</div> : <p className="rounded-xl bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">No offline tests saved yet.</p>}
            </section>

            {selectedTestId ? <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5"><div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Class result</p><h2 className="mt-1 font-black">{selectedTest?.title.slice(PREFIX.length)}</h2><p className="text-xs text-slate-500">{selectedTest?.target_classes?.join(", ") || selectedTest?.class_name || "All classes"} · {results.length} marked</p></div><span className="rounded-xl bg-indigo-50 px-3 py-2 text-right"><span className="block text-[9px] font-bold uppercase text-indigo-600">Average</span><span className="text-lg font-black text-indigo-800">{resultAverage.toFixed(2)}</span></span></div><div className="mt-4 overflow-hidden rounded-xl border border-slate-200"><div className="grid grid-cols-[minmax(0,1fr)_auto] bg-slate-50 px-3 py-2 text-[10px] font-black uppercase text-slate-500"><span>Student name</span><span>Marks</span></div>{resultStudents.length ? <div className="max-h-72 divide-y divide-slate-100 overflow-auto">{resultStudents.sort((a, b) => (resultMap.get(b.id)?.obtained_marks || 0) - (resultMap.get(a.id)?.obtained_marks || 0)).map((student) => { const result = resultMap.get(student.id)!; return <div key={student.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2"><span className="truncate text-sm font-bold text-slate-800">{student.student_name || student.student_username || "Student"}</span><span className="text-sm font-black tabular-nums text-indigo-700">{Number(result.obtained_marks || 0)}<span className="font-medium text-slate-400"> / {result.total_marks || selectedMaximum}</span></span></div>; })}</div> : <p className="p-4 text-center text-xs text-slate-500">No marks have been saved for this test.</p>}</div><p className="mt-2 text-[10px] text-slate-400">Average is calculated from saved students’ obtained marks.</p></section> : null}
          </aside>
        </div>

        {message ? <div role="status" className={`mt-5 rounded-xl border px-4 py-3 text-sm font-semibold ${message.startsWith("Saved ") ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{message}</div> : null}
      </div>
    </main>
  );
}
