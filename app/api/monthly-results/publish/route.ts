import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// RACER_MONTHLY_RESULT_PUSH_NOTIFICATION_V4
async function notifyMonthlyResult(request: Request, monthKey: string) {
  try {
    const { data: rows, error } = await supabaseAdmin
      .from("monthly_results")
      .select("student_id")
      .eq("month_key", monthKey);
    if (error) throw error;
    const studentIds = Array.from(new Set((rows || [])
      .map((row: { student_id: number }) => Number(row.student_id))
      .filter((id: number) => Number.isInteger(id) && id > 0)));
    if (!studentIds.length) return { success: false, sent: 0, failed: 0, total: 0, error: "No student result records were found." };
    const response = await fetch(new URL("/api/push/send", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "RACER ACADEMY: मासिक MahaTest Result जारी",
        message: `${monthKey} का मासिक MahaTest Result RACER ACADEMY ने जारी कर दिया है। अपना Result देखने के लिए Monthly Result section खोलें।`,
        category: "result",
        url: "/student/monthly-result",
        notificationKey: `monthly-result-announcement-v2:${monthKey}`,
        metadata: { source: "published_monthly_result", monthKey },
        studentIds,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Monthly result notification was not sent:", result);
      return { success: false, sent: Number(result.sent || 0), failed: Number(result.failed || 0), total: studentIds.length, error: result.error || "Notification dispatch failed." };
    }
    return { success: Boolean(result.success), recipients: studentIds.length, sent: Number(result.sent || 0), failed: Number(result.failed || 0), total: Number(result.total || 0), message: result.message || "Monthly result announcement processed." };
  } catch (error) {
    // Never fail a result save/release solely because push delivery failed.
    console.error("Monthly result notification request failed:", error);
    return { success: false, sent: 0, failed: 0, total: 0, error: error instanceof Error ? error.message : "Notification dispatch failed." };
  }
}

async function savePayload(body:any) {
  const {period,mahatest,marks,results}=body;
  if(!period?.month_key) throw new Error("Invalid monthly result data");
  const now=new Date().toISOString();
  const existing=await supabaseAdmin.from("monthly_result_periods").select("is_released,released_at").eq("month_key",period.month_key).maybeSingle();
  if(existing.error) throw existing.error;
  const action=String(body.action||"save");
  const releaseNow=action==="publish";
  const periodRow={
    ...period,
    is_released: releaseNow ? true : (action==="schedule" ? false : (existing.data?.is_released ?? false)),
    released_at: releaseNow ? now : (existing.data?.released_at ?? null),
    updated_at:now
  };
  const {error:pErr}=await supabaseAdmin.from("monthly_result_periods").upsert(periodRow,{onConflict:"month_key"});
  if(pErr) throw new Error(`monthly_result_periods save failed: ${pErr.message}`);
  if(mahatest){
    const {error:e}=await supabaseAdmin.from("monthly_mahatests").upsert({...mahatest,updated_at:now},{onConflict:"month_key"});
    if(e) throw new Error(`monthly_mahatests save failed: ${e.message}`);
  }
  if(Array.isArray(marks)){
    const {error:e}=await supabaseAdmin.from("monthly_mahatest_marks").upsert(marks,{onConflict:"month_key,student_id"});
    if(e) throw new Error(`monthly_mahatest_marks save failed: ${e.message}`);
  }
  if(Array.isArray(results)&&results.length){
    const {error:e}=await supabaseAdmin.from("monthly_results").upsert(results,{onConflict:"month_key,student_id"});
    if(e) throw new Error(`monthly_results save failed: ${e.message}`);
  }
  return {monthKey:period.month_key,action,released:releaseNow||Boolean(periodRow.is_released),releasedAt:periodRow.released_at};
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (String(body?.action || "") === "announce") {
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!serviceRoleKey || request.headers.get("authorization") !== `Bearer ${serviceRoleKey}`) {
        return NextResponse.json({ success: false, error: "Unauthorized result announcement request." }, { status: 401 });
      }
      const monthKey = String(body?.monthKey || "");
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
        return NextResponse.json({ success: false, error: "Choose a valid result month." }, { status: 400 });
      }
      const { data: period, error: periodError } = await supabaseAdmin.from("monthly_result_periods").select("is_released").eq("month_key", monthKey).maybeSingle();
      if (periodError) throw periodError;
      if (!period?.is_released) return NextResponse.json({ success: false, error: "Only a published monthly result can be announced." }, { status: 409 });
      const announcement = await notifyMonthlyResult(request, monthKey);
      return NextResponse.json(announcement, { status: announcement.success ? 200 : 502 });
    }
    const saved = await savePayload(body);
    if (String(body?.action || "save") === "publish" && body?.period?.month_key) {
      await notifyMonthlyResult(request, String(body.period.month_key));
    }
    return NextResponse.json({ success: true, ...saved });
  } catch (error) {
    console.error("Monthly result save error:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Monthly result save failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const url=new URL(request.url);
    const monthKey=url.searchParams.get("monthKey");
    const studentId=url.searchParams.get("studentId");
    const list=url.searchParams.get("list");
    const now=new Date().toISOString();
    if(list==="1"){
      const {data:due,error:dueError}=await supabaseAdmin.from("monthly_result_periods").select("id,month_key").eq("is_released",false).lte("scheduled_release_at",now);
      if(dueError) throw dueError;
      for(const p of due||[]){const {data:releasedRow,error}=await supabaseAdmin.from("monthly_result_periods").update({is_released:true,released_at:now,updated_at:now}).eq("id",p.id).eq("is_released",false).select("id").maybeSingle();if(error)throw error;if(releasedRow)await notifyMonthlyResult(request,String(p.month_key));}
      const [periodsResult,mahaHistoryResult]=await Promise.all([
        supabaseAdmin.from("monthly_result_periods").select("*").order("month_key",{ascending:false}),
        supabaseAdmin.from("monthly_mahatests").select("month_key,test_date").order("test_date"),
      ]);
      if(periodsResult.error) throw periodsResult.error;
      if(mahaHistoryResult.error) throw mahaHistoryResult.error;
      return NextResponse.json({success:true,periods:periodsResult.data||[],mahatestHistory:mahaHistoryResult.data||[]});
    }
    const summaryMode=url.searchParams.get("summary");
    if(monthKey&&(summaryMode==="top"||summaryMode==="all")){
      const [periodRes,resultsRes]=await Promise.all([
        supabaseAdmin.from("monthly_result_periods").select("is_released").eq("month_key",monthKey).maybeSingle(),
        supabaseAdmin.from("monthly_results").select("student_id,percentage,grand_obtained,grand_total,snapshot").eq("month_key",monthKey),
      ]);
      if(periodRes.error) throw periodRes.error;
      if(resultsRes.error) throw resultsRes.error;
      if(!periodRes.data?.is_released) return NextResponse.json({success:false,error:"Monthly result is not released."},{status:404});
       if(summaryMode==="all"){
         const students=(resultsRes.data||[]).map((row:any)=>{
           const snapshot=row.snapshot||{};
           return {
             studentId:Number(row.student_id),
             name:String(snapshot.student?.name||"").trim(),
             quizzes:{obtained:Number(snapshot.totals?.quizObtained||0),total:Number(snapshot.totals?.quizTotal||0)},
             weeklyTests:{obtained:Number(snapshot.totals?.weeklyObtained||0),total:Number(snapshot.totals?.weeklyTotal||0)},
             mahaTest:{obtained:snapshot.mahaTest?.obtained??null,total:snapshot.mahaTest?.total??100,attendanceStatus:snapshot.mahaTest?.attendanceStatus||"PENDING"},
             totalMarks:{obtained:Number(row.grand_obtained??snapshot.totals?.grandObtained??0),total:Number(row.grand_total??snapshot.totals?.grandTotal??0)},
             percentage:Number(row.percentage??snapshot.totals?.percentage??0),
           };
         }).filter((student:any)=>student.name).sort((a:any,b:any)=>b.percentage-a.percentage||b.totalMarks.obtained-a.totalMarks.obtained||a.name.localeCompare(b.name,"en"));
         let position=0;
         const rankedStudents=students.map((student:any,index:number)=>{if(index===0||student.percentage!==students[index-1].percentage)position=index+1;return {...student,position};});
         return NextResponse.json({success:true,monthKey,students:rankedStudents});
       }
      const candidates=(resultsRes.data||[]).map((row:any)=>({
        name:String(row.snapshot?.student?.name||"").trim(),
        className:String(row.snapshot?.student?.className||"").trim(),
        percentage:Number(row.percentage??row.snapshot?.totals?.percentage),
        total:Number(row.grand_total??row.snapshot?.totals?.grandTotal),
      })).filter((student:any)=>student.name&&Number.isFinite(student.percentage)&&Number.isFinite(student.total)&&student.total>0)
        .sort((a:any,b:any)=>b.percentage-a.percentage||a.name.localeCompare(b.name,"en"));
      let rank=0;
      const leaders=candidates.slice(0,3).map((student:any,index:number,top:any[])=>{
        if(index===0||student.percentage!==top[index-1].percentage) rank=index+1;
        return {rank,name:student.name,className:student.className};
      });
      return NextResponse.json({success:true,monthKey,leaders});
    }
    if(monthKey){
      const [periodRes,mahatestRes,marksRes,resultsRes]=await Promise.all([
        supabaseAdmin.from("monthly_result_periods").select("*").eq("month_key",monthKey).maybeSingle(),
        supabaseAdmin.from("monthly_mahatests").select("*").eq("month_key",monthKey).maybeSingle(),
        supabaseAdmin.from("monthly_mahatest_marks").select("student_id,obtained_marks,remarks").eq("month_key",monthKey),
        studentId ? supabaseAdmin.from("monthly_results").select("*").eq("month_key",monthKey).eq("student_id",Number(studentId)).maybeSingle() : supabaseAdmin.from("monthly_results").select("*").eq("month_key",monthKey).order("student_id")
      ]);
      for(const r of [periodRes,mahatestRes,marksRes,resultsRes]) if(r.error) throw r.error;
      return NextResponse.json({success:true,monthKey,period:periodRes.data||null,mahatest:mahatestRes.data||null,marks:marksRes.data||[],results:studentId?(resultsRes.data?[resultsRes.data]:[]):(resultsRes.data||[])});
    }
    const expected=process.env.CRON_SECRET||process.env.MONTHLY_RESULT_CRON_SECRET;
    const auth=request.headers.get("authorization")||"";
    if(expected&&auth!==`Bearer ${expected}`) return NextResponse.json({success:false,error:"Unauthorized"},{status:401});
    const {data:due,error:fetchError}=await supabaseAdmin.from("monthly_result_periods").select("id,month_key,scheduled_release_at,is_released").eq("is_released",false).lte("scheduled_release_at",now);
    if(fetchError) throw fetchError;
    if(!due?.length) return NextResponse.json({success:true,released:0,checkedAt:now});
    const releasedKeys:string[]=[];
    for(const period of due){const {data:releasedRow,error}=await supabaseAdmin.from("monthly_result_periods").update({is_released:true,released_at:now,updated_at:now}).eq("id",period.id).eq("is_released",false).select("id").maybeSingle();if(error)throw error;if(releasedRow){releasedKeys.push(String(period.month_key));await notifyMonthlyResult(request,String(period.month_key));}}
    return NextResponse.json({success:true,released:releasedKeys.length,monthKeys:releasedKeys,releasedAt:now});
  } catch(error) { console.error("Monthly result load/publish error:",error); return NextResponse.json({success:false,error:error instanceof Error?error.message:"Monthly result request failed"},{status:500}); }
}
