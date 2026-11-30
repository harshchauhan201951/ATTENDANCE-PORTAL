import { createClient } from "@supabase/supabase-js";
import { isStudentFeePeriodVisible, type AdmissionHistoryEntry } from "../admission-date";
import { getMonthlyFeeRate, getStudentClassLabel } from "../fee-rates";
import { getAdmissionFeeCycle, isAdmissionFeeVisible } from "../admission-fee-cycle";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

type FeeStudent = Record<string, unknown> & {
  id: number;
  is_active?: boolean | null;
  admission_history?: AdmissionHistoryEntry[] | null;
};

const AUTOMATIC_FEE_REMARK = "Automatic monthly fee based on admission date.";

function getAdmissionDate(student: FeeStudent): string {
  for (const key of ["admission_date", "admissionDate", "date_of_admission", "dateOfAdmission", "joining_date", "joiningDate"]) {
    const value = student[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return "";
}

function parseAdmissionDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(year, month - 1, day);
    return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? parsed : null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export async function createAutomaticMonthlyFees(now = new Date()) {
  const [{ data: students, error: studentsError }, { data: fees, error: feesError }] = await Promise.all([
    supabaseAdmin.from("students").select("*").eq("is_active", true),
    supabaseAdmin.from("fees").select("student_id,month,year"),
  ]);
  if (studentsError) throw studentsError;
  if (feesError) throw feesError;

  const existing = new Set((fees || []).map((fee: any) => `${Number(fee.student_id)}-${Number(fee.month)}-${Number(fee.year)}`));
  const inserts: Array<Record<string, unknown>> = [];

  for (const student of (students || []) as FeeStudent[]) {
    const admissionDate = parseAdmissionDate(getAdmissionDate(student));
    if (!admissionDate) continue;
    const cycle = getAdmissionFeeCycle(admissionDate, now, 5);
    if (!isAdmissionFeeVisible(admissionDate, now, cycle)) continue;
    if (!isStudentFeePeriodVisible(getAdmissionDate(student), student.admission_history, cycle.feeYear, cycle.feeMonth)) continue;

    const key = `${Number(student.id)}-${cycle.feeMonth}-${cycle.feeYear}`;
    if (existing.has(key)) continue;
    existing.add(key);

    const amount = getMonthlyFeeRate(getStudentClassLabel(student), cycle.feeYear, cycle.feeMonth);
    inserts.push({
      student_id: Number(student.id),
      month: cycle.feeMonth,
      year: cycle.feeYear,
      amount,
      dues_amount: amount,
      status: "PENDING",
      payment_date: null,
      transaction_id: null,
      remarks: AUTOMATIC_FEE_REMARK,
      payment_mode: null,
    });
  }

  if (!inserts.length) return { created: 0 };
  const { error } = await supabaseAdmin.from("fees").insert(inserts);
  if (error) throw error;
  return { created: inserts.length };
}
