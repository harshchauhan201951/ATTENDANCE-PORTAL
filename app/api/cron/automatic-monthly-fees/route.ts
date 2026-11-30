import { NextRequest, NextResponse } from "next/server";
import { createAutomaticMonthlyFees } from "../../../../lib/server/automatic-monthly-fees";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET || process.env.MONTHLY_RESULT_CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await createAutomaticMonthlyFees(new Date());
    return NextResponse.json({ success: true, ...result, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error("Automatic monthly fee generation failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Automatic fees could not be created." }, { status: 500 });
  }
}
