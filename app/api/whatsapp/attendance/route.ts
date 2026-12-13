import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 30;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAdmin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

function normalizedPhone(value: unknown) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

export async function POST(request: NextRequest) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_ATTENDANCE_TEMPLATE;
  const languageCode = process.env.WHATSAPP_ATTENDANCE_LANGUAGE || "hi";
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v23.0";

  if (!supabaseAdmin) return NextResponse.json({ success: false, error: "Attendance messaging is not configured on the server." }, { status: 503 });
  if (!accessToken || !phoneNumberId || !templateName) {
    return NextResponse.json({ success: true, configured: false, sent: 0, message: "WhatsApp Cloud API credentials or approved attendance template are not configured." });
  }

  try {
    const body = await request.json();
    const studentIds = Array.from(new Set((Array.isArray(body.studentIds) ? body.studentIds : [body.studentId])
      .map(Number).filter((id: number) => Number.isInteger(id) && id > 0)));
    const attendanceDate = String(body.attendanceDate || "");
    const teacherId = Number(body.teacherId);
    if (!studentIds.length || !/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate) || !Number.isInteger(teacherId) || teacherId < 1) {
      return NextResponse.json({ success: false, error: "A valid teacher, student, and attendance date are required." }, { status: 400 });
    }

    const { data: attendanceRows, error: attendanceError } = await supabaseAdmin
      .from("attendance").select("student_id,attendance_date,status,marked_by_teacher_id")
      .in("student_id", studentIds).eq("attendance_date", attendanceDate).ilike("status", "absent");
    if (attendanceError) throw attendanceError;
    const validRows = (attendanceRows || []).filter((row) => Number(row.marked_by_teacher_id) === teacherId);
    if (teacherId !== 1 && validRows.length) {
      const { data: assignedRows, error: assignedError } = await supabaseAdmin.rpc("get_teacher_assigned_student_ids", { p_teacher_id: teacherId });
      if (assignedError) throw assignedError;
      const assigned = new Set((assignedRows || []).map((row: { student_id: number }) => Number(row.student_id)));
      for (let i = validRows.length - 1; i >= 0; i--) if (!assigned.has(Number(validRows[i].student_id))) validRows.splice(i, 1);
    }
    const validIds = validRows.map((row) => Number(row.student_id));
    if (!validIds.length) return NextResponse.json({ success: true, sent: 0, skipped: studentIds.length });

    const { data: students, error: studentsError } = await supabaseAdmin.from("students")
      .select("id,student_name,student_username,father_mobile,father_phone,mother_mobile,mother_phone,is_active")
      .in("id", validIds);
    if (studentsError) throw studentsError;

    const deliveries = await Promise.all((students || []).map(async (student) => {
      if (student.is_active === false) return { studentId: student.id, skipped: "inactive" };
      const recipient = [student.father_mobile, student.father_phone, student.mother_mobile, student.mother_phone]
        .map(normalizedPhone).find(Boolean);
      if (!recipient) return { studentId: student.id, skipped: "no valid guardian phone" };

      const { data: previous } = await supabaseAdmin!.from("whatsapp_attendance_notifications")
        .select("id,status").eq("student_id", student.id).eq("attendance_date", attendanceDate).maybeSingle();
      let reservation: { id: number } | null = null;
      if (previous?.status === "failed") {
        const { data: retry } = await supabaseAdmin!.from("whatsapp_attendance_notifications")
          .update({ status: "pending", recipient_phone: recipient, error_message: null, provider_message_id: null, sent_at: null })
          .eq("id", previous.id).eq("status", "failed").select("id").maybeSingle();
        reservation = retry;
      } else if (previous) {
        return { studentId: student.id, skipped: previous.status === "sent" ? "already notified" : "delivery in progress" };
      } else {
        const { data: inserted, error: reserveError } = await supabaseAdmin!.from("whatsapp_attendance_notifications")
          .insert({ student_id: student.id, attendance_date: attendanceDate, recipient_phone: recipient, status: "pending" })
          .select("id").maybeSingle();
        if (reserveError?.code === "23505") return { studentId: student.id, skipped: "delivery in progress" };
        if (reserveError) throw reserveError;
        reservation = inserted;
      }
      if (!reservation) return { studentId: student.id, skipped: "already notified" };

      const name = String(student.student_name || student.student_username || "Student").trim().slice(0, 100);
      try {
        const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: recipient,
            type: "template",
            template: {
              name: templateName,
              language: { code: languageCode },
              components: [{ type: "body", parameters: [
                { type: "text", text: name },
                { type: "text", text: attendanceDate },
                { type: "text", text: "RACER ACADEMY" },
              ] }],
            },
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error?.message || `WhatsApp API returned ${response.status}`);
        const messageId = result?.messages?.[0]?.id || null;
        const { error: updateError } = await supabaseAdmin!.from("whatsapp_attendance_notifications")
          .update({ status: "sent", provider_message_id: messageId, sent_at: new Date().toISOString() }).eq("id", reservation.id);
        if (updateError) throw updateError;
        return { studentId: student.id, sent: true };
      } catch (error) {
        await supabaseAdmin!.from("whatsapp_attendance_notifications")
          .update({ status: "failed", error_message: error instanceof Error ? error.message.slice(0, 500) : "WhatsApp delivery failed" }).eq("id", reservation.id);
        return { studentId: student.id, sent: false, error: error instanceof Error ? error.message : "WhatsApp delivery failed" };
      }
    }));

    return NextResponse.json({ success: true, configured: true, sent: deliveries.filter((item) => item.sent).length, deliveries });
  } catch (error) {
    console.error("Attendance WhatsApp notification failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Attendance WhatsApp notification failed." }, { status: 500 });
  }
}
