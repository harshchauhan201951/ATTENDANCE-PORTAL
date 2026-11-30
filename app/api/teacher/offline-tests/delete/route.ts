import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const supabaseAdmin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

function positiveInt(value: unknown): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

export async function POST(request: Request) {
  try {
    if (!supabaseAdmin) return NextResponse.json({ success: false, error: "Supabase service configuration is missing." }, { status: 500 });
    const body = await request.json();
    const teacherId = positiveInt(body?.teacherId);
    const quizId = positiveInt(body?.quizId);
    if (!teacherId || !quizId) return NextResponse.json({ success: false, error: "Teacher and offline test are required." }, { status: 400 });

    const { data: teacher, error: teacherError } = await supabaseAdmin.from("teachers").select("id").eq("id", teacherId).maybeSingle();
    if (teacherError) throw teacherError;
    if (!teacher) return NextResponse.json({ success: false, error: "Teacher account was not found." }, { status: 403 });

    const { data: test, error: testError } = await supabaseAdmin.from("quiz_tests").select("id,title,created_by").eq("id", quizId).maybeSingle();
    if (testError) throw testError;
    if (!test || !String(test.title || "").startsWith("[OFFLINE TEST] ")) return NextResponse.json({ success: false, error: "Saved offline test was not found." }, { status: 404 });
    if (teacherId !== 1 && Number(test.created_by) !== teacherId) return NextResponse.json({ success: false, error: "You can only delete offline tests you created." }, { status: 403 });

    const { data: resultRows, error: resultReadError } = await supabaseAdmin.from("quiz_results").select("id,student_id").eq("quiz_id", quizId);
    if (resultReadError) throw resultReadError;
    const resultIds = (resultRows || []).map((row) => Number(row.id)).filter((id) => Number.isInteger(id) && id > 0);

    if (teacherId !== 1 && resultRows?.length) {
      const { data: assignedRows, error: assignedError } = await supabaseAdmin.rpc("get_teacher_assigned_student_ids", { p_teacher_id: teacherId });
      if (assignedError) throw assignedError;
      const assignedIds = new Set((assignedRows || []).map((row: { student_id: number }) => Number(row.student_id)));
      if (resultRows.some((row) => !assignedIds.has(Number(row.student_id)))) return NextResponse.json({ success: false, error: "This offline test includes students outside your roster." }, { status: 403 });
    }

    if (resultIds.length) {
      const { error: answerDeleteError } = await supabaseAdmin.from("quiz_answers").delete().in("result_id", resultIds);
      if (answerDeleteError) throw new Error(`Unable to remove related answer rows: ${answerDeleteError.message}`);
      const { error: resultsDeleteError } = await supabaseAdmin.from("quiz_results").delete().eq("quiz_id", quizId);
      if (resultsDeleteError) throw new Error(`Unable to remove saved student marks: ${resultsDeleteError.message}`);
    }

    const { data: deleted, error: deleteError } = await supabaseAdmin.from("quiz_tests").delete().eq("id", quizId).select("id").maybeSingle();
    if (deleteError) throw deleteError;
    if (!deleted) return NextResponse.json({ success: false, error: "The offline test could not be deleted." }, { status: 409 });
    return NextResponse.json({ success: true, deletedQuizId: quizId, deletedResults: resultIds.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to delete the offline test.";
    console.error("Offline test delete error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
