import { createClient } from "@supabase/supabase-js";
import { isStudentFeePeriodVisible, type AdmissionHistoryEntry } from "../admission-date";
import { getMonthlyFeeRate, getStudentClassLabel } from "../fee-rates";
import { getAutomaticMonthlyFeePeriods } from "../monthly-fee-period";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

type FeeStudent = Record<string, unknown> & {
  id: number;
  admission_date?: string | null;
  admission_history?: AdmissionHistoryEntry[] | null;
  is_active?: boolean | null;
};

function getAdmissionDate(student: FeeStudent): string {
  for (const key of ["admission_date", "admissionDate", "date_of_admission", "dateOfAdmission", "joining_date", "joiningDate"]) {
    const value = student[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return "";
}

export async function createAutomaticMonthlyFees(now = new Date()) {
  const periods = getAutomaticMonthlyFeePeriods(now);
  const [{ data: students, error: studentsError }, { data: fees, error: feesError }] = await Promise.all([
    supabaseAdmin.from("students").select("*").eq("is_active", true),
    supabaseAdmin.from("fees").select("student_id,month,year"),
  ]);
  if (studentsError) throw studentsError;
  if (feesError) throw feesError;

  const existingKeys = new Set((fees || []).map((fee: any) => `${Number(fee.student_id)}-${Number(fee.month)}-${Number(fee.year)}`));
  const inserts: Array<Record<string, unknown>> = [];

  for (const student of (students || []) as FeeStudent[]) {
    const admissionDate = getAdmissionDate(student);
    if (!admissionDate) continue;

    for (const period of periods) {
      if (!isStudentFeePeriodVisible(admissionDate, student.admission_history, period.year, period.month)) continue;
      const key = `${Number(student.id)}-${period.month}-${period.year}`;
      if (existingKeys.has(key)) continue;

      existingKeys.add(key);
      inserts.push({
        student_id: Number(student.id),
        month: period.month,
        year: period.year,
        amount: getMonthlyFeeRate(getStudentClassLabel(student), period.year, period.month),
        status: "PENDING",
        payment_date: null,
        transaction_id: null,
        remarks: "Automatic monthly fee based on class and calendar month.",
        payment_mode: null,
      });
    }
  }

  if (!inserts.length) return { periods, created: 0 };

  const { error: insertError } = await supabaseAdmin.from("fees").insert(inserts);
  if (insertError) throw insertError;
  return { periods, created: inserts.length };
}
