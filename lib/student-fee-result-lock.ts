import type { SupabaseClient } from "@supabase/supabase-js";

export function resultMonthKey(value: string | null | undefined) {
  return String(value || "").slice(0, 7);
}

export function formatFeeMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month || month < 1 || month > 12) return monthKey;
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })
    .format(new Date(Date.UTC(year, month - 1, 15)));
}

/** Months with a non-zero balance; results from those months stay hidden until paid. */
export async function getStudentFeeLockedMonths(client: SupabaseClient, studentId: number) {
  const { data, error } = await client
    .from("fees")
    .select("month,year,status,amount,dues_amount")
    .eq("student_id", studentId);

  if (error) throw new Error(`Fee balance could not be checked: ${error.message}`);

  return new Set((data || []).filter((fee: any) => {
    const status = String(fee.status || "").trim().toUpperCase();
    const dues = Number(fee.dues_amount ?? (status === "PENDING" ? fee.amount : 0));
    const unpaid = status === "PENDING" || status.includes("DUE") || (Number.isFinite(dues) && dues > 0);
    return unpaid && Number(fee.year) > 0 && Number(fee.month) >= 1 && Number(fee.month) <= 12;
  }).map((fee: any) => `${Number(fee.year)}-${String(Number(fee.month)).padStart(2, "0")}`));
}
