import type { SupabaseClient } from "@supabase/supabase-js";
import type jsPDF from "jspdf";
import { getFeeAmounts } from "./fee-amounts";
import { getStudentFeeDueDate, isStudentFeePeriodVisible } from "./admission-date";

export type TeacherFeePdfLock = {
  locked: boolean;
  pending: boolean;
  dues: boolean;
  months: string[];
  message: string;
  shortStatus: string;
};

const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

export function buildTeacherFeePdfLocks(studentIds: number[], feeRows: any[], studentRows: any[], assessmentDate?: string) {
  const ids = Array.from(new Set(studentIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)));
  const locks = new Map<number, TeacherFeePdfLock>();
  if (!ids.length) return locks;
  const studentById = new Map(studentRows.map((student: any) => [Number(student.id), student]));
  const grouped = new Map<number, { pending: boolean; dues: boolean; months: Set<string> }>();
  for (const fee of feeRows) {
    const id = Number(fee.student_id);
    const student = studentById.get(id);
    const periodApplies = !student || isStudentFeePeriodVisible(student.admission_date, student.admission_history, fee.year, fee.month);
    if (!periodApplies) continue;
    const feeDueDate = student ? getStudentFeeDueDate(student.admission_date, student.admission_history, fee.year, fee.month) : null;
    if (assessmentDate && feeDueDate && feeDueDate > assessmentDate.slice(0, 10)) continue;
    const status = String(fee.status || "").trim().toUpperCase();
    const pending = status === "PENDING";
    const dueAmount = getFeeAmounts(fee).dues;
    const dues = (Number.isFinite(dueAmount) && dueAmount > 0) || status.includes("DUE");
    if (!pending && !dues) continue;
    const record = grouped.get(id) || { pending: false, dues: false, months: new Set<string>() };
    record.pending ||= pending;
    record.dues ||= dues;
    const month = Number(fee.month);
    const year = Number(fee.year);
    if (year > 0 && month >= 1 && month <= 12) record.months.add(`${MONTHS_HI[month - 1]} ${year}`);
    grouped.set(id, record);
  }
  for (const id of ids) {
    const record = grouped.get(id);
    if (!record) { locks.set(id, { locked: false, pending: false, dues: false, months: [], message: "", shortStatus: "" }); continue; }
    const months = Array.from(record.months);
    const reason = record.pending && record.dues ? "लंबित फीस और बकाया के कारण परिणाम लॉक है" : record.pending ? "लंबित फीस के कारण परिणाम लॉक है" : "बकाया फीस के कारण परिणाम लॉक है";
    const shortStatus = record.pending && record.dues ? "दोनों बकाया" : record.pending ? "फीस लंबित" : "फीस बकाया";
    locks.set(id, { locked: true, pending: record.pending, dues: record.dues, months, message: `${reason}${months.length ? ` (${months.join(", ")})` : ""}।`, shortStatus });
  }
  return locks;
}

export async function getTeacherFeePdfLocks(client: SupabaseClient, studentIds: number[], assessmentDate?: string) {
  const ids = Array.from(new Set(studentIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)));
  if (!ids.length) return new Map<number, TeacherFeePdfLock>();
  const [{ data, error }, { data: students, error: studentError }] = await Promise.all([
    client.from("fees").select("student_id,month,year,status,amount,dues_amount").in("student_id", ids),
    client.from("students").select("id,admission_date,admission_history").in("id", ids),
  ]);
  if (error) throw new Error(`Fee status check failed: ${error.message}`);
  if (studentError) throw new Error(`Student admission date check failed: ${studentError.message}`);
  return buildTeacherFeePdfLocks(ids, data || [], students || [], assessmentDate);
}

/** Register the bundled Devanagari font on a jsPDF document for Hindi lock notices. */
export async function useHindiPdfFont(doc: jsPDF) {
  const response = await fetch("/fonts/NotoSansDevanagari-Regular.ttf");
  if (!response.ok) throw new Error("Hindi font could not be loaded for the locked status.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  doc.addFileToVFS("NotoSansDevanagari-Regular.ttf", btoa(binary));
  doc.addFont("NotoSansDevanagari-Regular.ttf", "NotoHindi", "normal");
}
