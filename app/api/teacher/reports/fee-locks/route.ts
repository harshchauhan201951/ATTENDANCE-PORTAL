import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { buildTeacherFeePdfLocks } from "../../../../../lib/teacher-fee-pdf-lock";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const admin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

function positiveInt(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

export async function POST(request: Request) {
  try {
    if (!admin) return NextResponse.json({ success: false, error: "Fee status service is unavailable." }, { status: 500 });
    const body = await request.json();
    const teacherId = positiveInt(body?.teacherId);
    const assessmentDate = typeof body?.assessmentDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.assessmentDate) ? body.assessmentDate : undefined;
    const ids: number[] = Array.isArray(body?.studentIds)
      ? Array.from(new Set<number>((body.studentIds as unknown[]).map(positiveInt).filter((id): id is number => id !== null)))
      : [];
    if (!teacherId || !ids.length || ids.length > 500) return NextResponse.json({ success: false, error: "Teacher and student records are required." }, { status: 400 });

    const { data: teacher, error: teacherError } = await admin.from("teachers").select("id").eq("id", teacherId).maybeSingle();
    if (teacherError) throw teacherError;
    if (!teacher) return NextResponse.json({ success: false, error: "Teacher account was not found." }, { status: 403 });
    if (teacherId !== 1) {
      const { data: assigned, error: assignedError } = await admin.rpc("get_teacher_assigned_student_ids", { p_teacher_id: teacherId });
      if (assignedError) throw assignedError;
      const assignedIds = new Set((assigned || []).map((row: { student_id: number }) => Number(row.student_id)));
      if (ids.some((id) => !assignedIds.has(id))) return NextResponse.json({ success: false, error: "Requested students are outside this teacher's assigned roster." }, { status: 403 });
    }

    const [{ data: fees, error: feesError }, { data: students, error: studentsError }] = await Promise.all([
      admin.from("fees").select("student_id,month,year,status,amount,dues_amount").in("student_id", ids),
      admin.from("students").select("id,admission_date,admission_history").in("id", ids),
    ]);
    if (feesError) throw feesError;
    if (studentsError) throw studentsError;
    const locks = buildTeacherFeePdfLocks(ids, fees || [], students || [], assessmentDate);
    return NextResponse.json({ success: true, locks: Object.fromEntries(locks) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Teacher PDF fee status lookup failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Fee status could not be verified." }, { status: 500 });
  }
}
