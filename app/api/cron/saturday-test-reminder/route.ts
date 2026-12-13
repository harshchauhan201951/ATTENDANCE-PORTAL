import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

function indiaDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET || process.env.MONTHLY_RESULT_CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const date = new Date();
    if (new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Kolkata" }).format(date) !== "Saturday") {
      return NextResponse.json({ success: true, skipped: true, reason: "Not Saturday in India." });
    }
    const { data, error } = await supabaseAdmin.from("students").select("id").eq("is_active", true);
    if (error) throw error;
    const studentIds = (data || []).map((student) => Number(student.id)).filter((id) => Number.isInteger(id) && id > 0);
    if (!studentIds.length) return NextResponse.json({ success: true, sent: 0, date: indiaDateKey(date) });

    const response = await fetch(new URL("/api/push/send", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentIds,
        category: "weekly_test",
        title: "📚 आज Saturday Test है!",
        message: "आज Saturday Test है। तैयारी करें, आत्मविश्वास रखें और अपना सर्वश्रेष्ठ दें। RACER ACADEMY की ओर से all the best! 🌟",
        url: "/student/reports?section=tests",
        notificationKey: `saturday-test-reminder:${indiaDateKey(date)}`,
        metadata: { source: "saturday_test_cron", testDate: indiaDateKey(date) },
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Saturday test reminders could not be sent.");
    return NextResponse.json({ success: true, date: indiaDateKey(date), recipients: studentIds.length, ...result });
  } catch (error) {
    console.error("Saturday test reminder failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Saturday test reminders could not be sent." }, { status: 500 });
  }
}
