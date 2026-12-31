"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { downloadPdfFile } from "../../../lib/download-pdf";
import { buildMonthlyResultPdf } from "../../../lib/monthly-result-pdf";
import { paperPhotoAsPng } from "../../../lib/monthly-result-paper-photo";
import type { MonthlyResultSnapshot } from "../../../lib/monthly-result";
import { filterMonthlySnapshotByAdmission } from "../../../lib/monthly-result";
import StudentExportOptions from "../_components/student-export-options";
import { formatFeeMonth, getStudentFeeLockedMonths } from "../../../lib/student-fee-result-lock";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

function dateText(v:string){ if(!v) return "-"; const d=new Date(`${String(v).slice(0,10)}T00:00:00`); return Number.isNaN(d.getTime())?v:d.toLocaleDateString("en-IN"); }
type MonthlyAchiever={rank:number;name:string;className:string};
type ClassPerformance={studentId:number;name:string;quizzes:{obtained:number;total:number};weeklyTests:{obtained:number;total:number};mahaTest:{obtained:number|null;total:number;attendanceStatus:string};totalMarks:{obtained:number;total:number};percentage:number;position:number};
export default function StudentMonthlyResultPage(){
 const [snapshot,setSnapshot]=useState<MonthlyResultSnapshot|null>(null);const [topAchievers,setTopAchievers]=useState<MonthlyAchiever[]>([]);const [classPerformances,setClassPerformances]=useState<ClassPerformance[]>([]);const [showClassPerformances,setShowClassPerformances]=useState(false);const [loading,setLoading]=useState(true);const [message,setMessage]=useState("");const [error,setError]=useState("");const [pdfMessage,setPdfMessage]=useState("");const [pendingPeriod,setPendingPeriod]=useState<any>(null);const [availablePeriods,setAvailablePeriods]=useState<any[]>([]);const [selectedPeriodKey,setSelectedPeriodKey]=useState("");const [latestOnly,setLatestOnly]=useState(false);const [historySelection,setHistorySelection]=useState(false);const [livePreviewMode,setLivePreviewMode]=useState(false);const [feeLockedMonths,setFeeLockedMonths]=useState<string[]>([]);const [lockedResultPeriod,setLockedResultPeriod]=useState("");
  useEffect(()=>{void load();},[]);
  async function fetchSnapshotForPeriod(monthKey:string,studentId:number){
   const resultRes=await fetch(`/api/monthly-results/publish?monthKey=${encodeURIComponent(monthKey)}&studentId=${encodeURIComponent(String(studentId))}`,{cache:"no-store"});
   const resultData=await resultRes.json();
   if(!resultRes.ok||!resultData.success)throw new Error(resultData.error||"Student result load failed.");
   const row=resultData.results?.[0];
   if(!row?.snapshot)return null;
   const {data:studentInfo,error:studentInfoError}=await supabase.from("students").select("admission_date").eq("id",studentId).maybeSingle();
   if(studentInfoError)throw studentInfoError;
   const filtered=filterMonthlySnapshotByAdmission(row.snapshot as MonthlyResultSnapshot,studentInfo?.admission_date);
   try{
    const photosResponse=await fetch(`/api/monthly-results/paper-photos?monthKey=${encodeURIComponent(monthKey)}`,{cache:"no-store"});
    const photosData=await photosResponse.json();
    if(photosResponse.ok&&photosData.success)return {...filtered,paperPhotos:photosData.photos||[],paperPdfs:photosData.pdfs||[]};
   }catch{}
   return {...filtered,paperPhotos:[],paperPdfs:[]};
  }
  async function fetchTopAchieversForPeriod(monthKey:string):Promise<MonthlyAchiever[]>{
   try{
    const response=await fetch(`/api/monthly-results/publish?monthKey=${encodeURIComponent(monthKey)}&summary=top`,{cache:"no-store"});
    const data=await response.json();
    return response.ok&&data.success&&Array.isArray(data.leaders)?data.leaders:[];
   }catch{return [];}
  }
  async function fetchClassPerformancesForPeriod(monthKey:string):Promise<ClassPerformance[]>{
   try{
    const response=await fetch(`/api/monthly-results/publish?monthKey=${encodeURIComponent(monthKey)}&summary=all`,{cache:"no-store"});
    const data=await response.json();
    return response.ok&&data.success&&Array.isArray(data.students)?data.students:[];
   }catch{return [];}
  }
  async function load(){
   setLoading(true);setError("");setPendingPeriod(null);setTopAchievers([]);
   const latestOnlyMode=new URLSearchParams(window.location.search).get("latest")==="1";
   setLatestOnly(latestOnlyMode);
   try{
    if(process.env.NODE_ENV==="development"&&new URLSearchParams(window.location.search).get("preview")==="fee-results-lock"){
     setSnapshot(null);setMessage("");setAvailablePeriods([{month_key:"2026-12",month_label:"December 2026",is_released:true}]);setFeeLockedMonths(["2026-12"]);setLockedResultPeriod("2026-12");setSelectedPeriodKey("");setPendingPeriod(null);return;
    }
    if(process.env.NODE_ENV==="development"&&new URLSearchParams(window.location.search).get("preview")==="monthly-mahatest"){
     setSnapshot(null);setMessage("");setAvailablePeriods([]);setPendingPeriod({month_label:"OCTOBER MONTHLY MAHATEST",scheduled_release_at:"2026-10-26T09:00:00+05:30"});return;
    }
    if(process.env.NODE_ENV==="development"&&new URLSearchParams(window.location.search).get("preview")==="monthly-result-live"){
     const generatedAt="2026-11-01T10:00:00+05:30";
     const demoSnapshot:MonthlyResultSnapshot={monthKey:"2026-10",monthLabel:"October 2026",student:{id:0,name:"Aditya Chauhan · Demo",username:"DEMO-STUDENT",className:"10th",fatherName:"Demo preview",rollNo:"01",medium:"English",academicSession:"2026-27"},quizzes:[{quizId:1,title:"Mathematics Quiz",subject:"Mathematics",date:"2026-10-10",attemptedDate:"2026-10-10",obtained:90,total:100,percentage:90},{quizId:2,title:"Science Quiz",subject:"Science",date:"2026-10-17",attemptedDate:"2026-10-17",obtained:84,total:100,percentage:84}],weeklyTests:[{id:1,name:"Saturday Weekly Test",subject:"Mathematics",date:"2026-10-10",obtained:42,total:50,percentage:84},{id:2,name:"Saturday Weekly Test",subject:"Science",date:"2026-10-24",obtained:45,total:50,percentage:90}],mahaTest:{date:"2026-10-31",durationMinutes:120,total:100,obtained:86,remarks:"Demo preview only"},totals:{quizObtained:174,quizTotal:200,weeklyObtained:87,weeklyTotal:100,mahaObtained:86,mahaTotal:100,grandObtained:347,grandTotal:400,percentage:86.75,passPercentage:40,status:"PASS"},generatedAt,position:4,award:"Consistent Performer",awardGroup:"Demo"};
      setLivePreviewMode(true);setSnapshot(demoSnapshot);setTopAchievers([{rank:1,name:"Aarav Demo",className:"10th"},{rank:2,name:"Sia Demo",className:"9th"},{rank:3,name:"Vivaan Demo",className:"8th"}]);setClassPerformances([{studentId:0,name:"Aditya Chauhan · Demo",quizzes:{obtained:174,total:200},weeklyTests:{obtained:87,total:100},mahaTest:{obtained:86,total:100,attendanceStatus:"PRESENT"},totalMarks:{obtained:347,total:400},percentage:86.75,position:4},{studentId:1,name:"Aarav Demo",quizzes:{obtained:174,total:200},weeklyTests:{obtained:87,total:100},mahaTest:{obtained:86,total:100,attendanceStatus:"PRESENT"},totalMarks:{obtained:347,total:400},percentage:86.75,position:1},{studentId:2,name:"Sia Demo",quizzes:{obtained:168,total:200},weeklyTests:{obtained:84,total:100},mahaTest:{obtained:82,total:100,attendanceStatus:"PRESENT"},totalMarks:{obtained:334,total:400},percentage:83.5,position:2},{studentId:3,name:"Vivaan Demo",quizzes:{obtained:160,total:200},weeklyTests:{obtained:80,total:100},mahaTest:{obtained:78,total:100,attendanceStatus:"PRESENT"},totalMarks:{obtained:318,total:400},percentage:79.5,position:3}]);setAvailablePeriods([{month_key:"2026-10",month_label:"October 2026",is_released:true,released_at:generatedAt}]);setSelectedPeriodKey("2026-10");setPendingPeriod(null);setMessage("");return;
    }
    setLivePreviewMode(false);
    const id=Number(localStorage.getItem("studentId")||localStorage.getItem("attendance_student_id")||localStorage.getItem("student_id")||"0");
    if(!id)throw new Error("Student session not found. Please login again.");
    const feeLockedMonths=await getStudentFeeLockedMonths(supabase,id);setFeeLockedMonths([...feeLockedMonths]);
    const res=await fetch("/api/monthly-results/publish?list=1",{cache:"no-store"});
    const listData=await res.json();
    if(!res.ok||!listData.success)throw new Error(listData.error||"Monthly result load failed.");
    const periods=[...(listData.periods||[])].sort((a:any,b:any)=>String(b?.month_key||"").localeCompare(String(a?.month_key||"")));
    const now=Date.now();
    const releasedPeriods=periods.filter((period:any)=>Boolean(period.is_released)||(period.scheduled_release_at&&now>=new Date(period.scheduled_release_at).getTime()));
    setAvailablePeriods(releasedPeriods);
    const latest=feeLockedMonths.size ? undefined : periods.find((period:any)=>(Boolean(period.is_released)||Boolean(period.scheduled_release_at)));
    const newestLocked=feeLockedMonths.size ? periods.find((period:any)=>(Boolean(period.is_released)||Boolean(period.scheduled_release_at))) : undefined;
    setLockedResultPeriod(newestLocked ? String(newestLocked.month_key) : "");
    if(!latest){setSnapshot(null);setSelectedPeriodKey("");setMessage("Monthly result has not been released yet.");return;}
    const latestScheduledAt=latest.scheduled_release_at?new Date(latest.scheduled_release_at).getTime():NaN;
    if(!latest.is_released&&Number.isFinite(latestScheduledAt)&&now<latestScheduledAt){
     setSnapshot(null);setSelectedPeriodKey("");setPendingPeriod(latest);setMessage("");return;
    }
    if(!latest.is_released&&(!Number.isFinite(latestScheduledAt)||now<latestScheduledAt)){
     setSnapshot(null);setSelectedPeriodKey("");setMessage("Monthly result has not been released yet.");return;
    }
     const [latestSnapshot,leaders,performances]=await Promise.all([fetchSnapshotForPeriod(String(latest.month_key),id),fetchTopAchieversForPeriod(String(latest.month_key)),fetchClassPerformancesForPeriod(String(latest.month_key))]);
     setTopAchievers(leaders);setClassPerformances(performances);
    if(!latestSnapshot){setSnapshot(null);setSelectedPeriodKey(String(latest.month_key));setMessage("Your latest result is not available yet.");return;}
    setSnapshot(latestSnapshot);setSelectedPeriodKey(String(latest.month_key));setMessage("");
   }catch(e){setError(e instanceof Error?e.message:"Result load failed.");}
   finally{setLoading(false);}
  }
  async function openHistoryPeriod(monthKey:string){
   setHistorySelection(true);
   setLoading(true);setError("");setMessage("");setPendingPeriod(null);
   try{
    const id=Number(localStorage.getItem("studentId")||localStorage.getItem("attendance_student_id")||localStorage.getItem("student_id")||"0");
    if(!id)throw new Error("Student session not found. Please login again.");
    const feeLockedMonths=await getStudentFeeLockedMonths(supabase,id);setFeeLockedMonths([...feeLockedMonths]);
    if(feeLockedMonths.size>0){setSnapshot(null);setSelectedPeriodKey(monthKey);setLockedResultPeriod(monthKey);setTopAchievers([]);setClassPerformances([]);return;}
    const [historicalSnapshot,leaders,performances]=await Promise.all([fetchSnapshotForPeriod(monthKey,id),fetchTopAchieversForPeriod(monthKey),fetchClassPerformancesForPeriod(monthKey)]);
    if(!historicalSnapshot)throw new Error("This monthly result is not available yet.");
    setSnapshot(historicalSnapshot);setTopAchievers(leaders);setClassPerformances(performances);setSelectedPeriodKey(monthKey);
   }catch(e){setError(e instanceof Error?e.message:"Result load failed.");}
   finally{setLoading(false);}
  }
 async function download(){if(!snapshot)return;setPdfMessage("");try{const paperPhotos=await Promise.all((snapshot.paperPhotos||[]).filter((photo:any)=>photo.signedUrl).map(async(photo:any)=>({name:photo.name,dataUrl:await paperPhotoAsPng(photo.signedUrl)})));downloadPdfFile(await buildMonthlyResultPdf(snapshot,paperPhotos),`RACER_ACADEMY_${snapshot.student.name.replace(/[^a-z0-9]+/gi,"_")}_${snapshot.monthKey}_MONTHLY_RESULT.pdf`);setPdfMessage("Your full result PDF has been downloaded.");}catch(e){setPdfMessage(e instanceof Error?e.message:"PDF download could not start. Please try again.");}}
 const ownPosition=classPerformances.find((student)=>student.studentId===Number(snapshot?.student.id))?.position;
 return (
  <main className="monthly-result-page">
   <div className="monthly-result-heading">
    <div><div style={{color:"#0b58a5",fontSize:10,fontWeight:900,letterSpacing:1}}>STUDENT MODULE</div><h1>Monthly Final Result</h1><p>Official result and performance breakdown</p></div>
   </div>
   {!latestOnly&&availablePeriods.length>0&&<section className="monthly-result-card" aria-label="Monthly MahaTest result history" style={{padding:18,marginTop:12}}><div className="monthly-result-section-heading"><div><span>MONTHLY MAHATEST MODULE</span><h2>Released result history</h2></div><strong>{availablePeriods.length}</strong></div><div style={{display:"flex",flexWrap:"wrap",gap:8}}>{availablePeriods.map((period:any)=>{const locked=feeLockedMonths.length>0;return <button key={period.month_key} type="button" className="monthly-result-download" disabled={locked} aria-current={selectedPeriodKey===String(period.month_key)?"page":undefined} onClick={()=>void openHistoryPeriod(String(period.month_key))} style={{background:locked?"#fff4d9":selectedPeriodKey===String(period.month_key)?"#0b57a3":"#eef4fb",color:locked?"#80570c":selectedPeriodKey===String(period.month_key)?"#fff":"#21496f",opacity:locked?.78:1,cursor:locked?"not-allowed":"pointer"}}>{locked?"🔒 ":""}{period.month_label||period.month_key}{String(period.month_key)===String(availablePeriods[0]?.month_key)?" · LATEST":""}</button>})}</div></section>}
   {feeLockedMonths.length>0&&<section className="monthly-result-card" role="status" style={{padding:16,marginTop:12,borderColor:"#f0cf86",background:"linear-gradient(135deg,#fff8e7,#fff1cd)",color:"#67420b"}}><strong>🔒 मासिक नतीजे लॉक रहेंगे (Monthly results will remain locked)</strong><p style={{margin:"6px 0 0",fontSize:12,lineHeight:1.5}}>{feeLockedMonths.map(formatFeeMonth).join(", ")} तक की बकाया फीस जमा होने तक संबंधित मासिक नतीजे नहीं दिखेंगे (Monthly results will remain locked until fees due through each listed month are paid).</p><a href="/student/fees" style={{display:"inline-flex",marginTop:9,padding:"8px 12px",borderRadius:9,background:"#8b5a11",color:"#fff",fontWeight:800,textDecoration:"none"}}>बकाया फीस देखें (View pending fees)</a></section>}
   {snapshot && <div className="monthly-result-period"><span>{livePreviewMode?"LIVE RELEASE PREVIEW · DEMO DATA":selectedPeriodKey&&selectedPeriodKey!==availablePeriods[0]?.month_key?"Selected result period":"Latest released period"}</span><strong>{snapshot.monthLabel}</strong></div>}
   {loading ? <div className="monthly-result-card" role="status" style={{padding:18,marginTop:12}}>Loading your latest result…</div>
    : error ? <div className="monthly-result-card" role="alert" style={{padding:18,marginTop:12}}><strong>Result could not be loaded</strong><p style={{color:"#687b90",fontSize:12}}>{error}</p><button type="button" className="monthly-result-download" onClick={()=>void load()}>Try again</button></div>
    : !snapshot ? lockedResultPeriod ? <section className="monthly-result-card" role="status" style={{padding:18,marginTop:12,borderColor:"#f0cf86",background:"linear-gradient(135deg,#fff8e7,#fff1cd)",color:"#67420b"}}><strong>🔒 {formatFeeMonth(lockedResultPeriod)} का नतीजा छिपा है ({formatFeeMonth(lockedResultPeriod)} result is hidden)</strong><p style={{margin:"7px 0",fontSize:12,lineHeight:1.5}}>{formatFeeMonth(lockedResultPeriod)} तक की बकाया फीस जमा होने तक उस महीने के शनिवार टेस्ट, क्विज़ और Monthly MahaTest के नतीजे नहीं दिखेंगे (Results for this month will remain locked until fees due through this month are paid).</p><a href="/student/fees" style={{display:"inline-flex",padding:"8px 12px",borderRadius:9,background:"#8b5a11",color:"#fff",fontWeight:800,textDecoration:"none"}}>बकाया फीस देखें (View pending fees)</a></section> : pendingPeriod ? <section className="monthly-result-card monthly-result-pending" role="status" style={{padding:18,marginTop:12,borderRadius:16,background:"linear-gradient(135deg,#102d55,#17628a)",color:"#fff"}}><div style={{fontSize:10,fontWeight:950,letterSpacing:1.2,color:"#ffe293"}}>RESULT RELEASE SCHEDULED</div><h2 style={{margin:"8px 0",fontSize:19,color:"#fff"}}>{pendingPeriod.month_label||"Monthly MahaTest Result"}</h2><p style={{margin:"0 0 12px",fontSize:13,lineHeight:1.55,color:"#e5efff"}}>Your result will be available on <strong style={{color:"#fff5ba"}}>{new Date(pendingPeriod.scheduled_release_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric"})} · {new Date(pendingPeriod.scheduled_release_at).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true})}</strong>. This page checks again automatically when the result is released.</p><div style={{display:"inline-flex",alignItems:"center",gap:7,padding:"7px 10px",borderRadius:999,background:"rgba(255,255,255,.12)",fontSize:10,fontWeight:850}}><span aria-hidden="true">◷</span>RESULT LOCKED UNTIL RELEASE</div></section> : <div className="monthly-result-card" style={{padding:18,marginTop:12}}><strong>{message || "Your result is not available yet."}</strong><p style={{color:"#687b90",fontSize:12,lineHeight:1.5}}>This page updates automatically when the academy releases your monthly result.</p></div>
    : <>
       <section className="monthly-result-score">
        <div style={{fontSize:10,fontWeight:900,letterSpacing:1,opacity:.82}}>MONTHLY FINAL RESULT</div>
        <h2 style={{margin:"14px 0 4px",fontSize:20}}>{snapshot.student.name}</h2>
        <div style={{fontSize:12,opacity:.86}}>{snapshot.monthLabel} · Class {snapshot.student.className || "—"}</div>
        <div style={{display:"flex",alignItems:"end",justifyContent:"space-between",gap:12,marginTop:18,flexWrap:"wrap"}}>
          <div><small style={{fontSize:9,fontWeight:800,letterSpacing:.7}}>GRAND TOTAL</small><strong style={{display:"block",fontSize:22}}>{snapshot.totals.grandObtained} / {snapshot.totals.grandTotal}</strong><small style={{fontSize:10,fontWeight:800}}>Position {ownPosition?`#${ownPosition}`:"—"}</small></div>
         <div style={{textAlign:"right"}}><strong style={{display:"block",fontSize:30,lineHeight:1}}>{snapshot.totals.percentage.toFixed(1)}%</strong><small style={{fontSize:10,fontWeight:800}}>{snapshot.totals.status}</small></div>
        </div>
       </section>
       <section className="monthly-result-card monthly-result-student-details">
        <div className="monthly-result-section-heading"><div><span>STUDENT INFORMATION</span><h2>Result profile</h2></div><strong>ID</strong></div>
        <div className="monthly-result-mahatest-grid">
         <div><small>Father / guardian</small><strong>{snapshot.student.fatherName||"Not provided"}</strong></div>
         <div><small>Roll number</small><strong>{snapshot.student.rollNo||"Not assigned"}</strong></div>
         <div><small>Academic session</small><strong>{snapshot.student.academicSession||"—"}</strong></div>
         <div><small>Medium</small><strong>{snapshot.student.medium||"—"}</strong></div>
        </div>
       </section>
       <StudentAssessmentChart snapshot={snapshot} />
       {topAchievers.length>0&&<section className="monthly-result-card monthly-result-achievers" aria-label={`${snapshot.monthLabel} top three achievers`}><div className="monthly-result-section-heading"><div><span>MONTHLY HONOURS</span><h2>Top 3 achievers</h2></div><strong>★</strong></div><p className="monthly-result-achievers-intro">Celebrating the students who led this month’s performance.</p><div className="monthly-result-achiever-grid">{topAchievers.map((student,index)=><article key={`${student.rank}-${student.name}-${index}`} className={`monthly-result-achiever monthly-result-achiever-${index+1}`}><span aria-hidden="true">{index===0?"🥇":index===1?"🥈":"🥉"}</span><div><small>{student.rank===1?"TOP ACHIEVER":`RANK ${student.rank}`}</small><strong>{student.name}</strong><em>{student.className||"RACER ACADEMY"}</em></div></article>)}</div></section>}
       <section className="monthly-result-breakdown" aria-label="Performance breakdown">
        <article><strong>Quizzes</strong><span>{snapshot.totals.quizObtained} / {snapshot.totals.quizTotal}</span><small>{snapshot.quizzes.length} assessments</small></article>
        <article><strong>Saturday Weekly Tests</strong><span>{snapshot.totals.weeklyObtained} / {snapshot.totals.weeklyTotal}</span><small>{snapshot.weeklyTests.length} tests</small></article>
        <article><strong>MahaTest</strong><span>{snapshot.totals.mahaObtained} / {snapshot.totals.mahaTotal}</span><small>{snapshot.mahaTest.durationMinutes} min · monthly assessment</small></article>
       </section>
       <section className="monthly-result-card monthly-result-assessments">
        <div className="monthly-result-section-heading"><div><span>ASSESSMENT DETAILS</span><h2>Quiz performance</h2></div><strong>{snapshot.quizzes.length}</strong></div>
        {snapshot.quizzes.length ? <div className="monthly-result-record-list">{snapshot.quizzes.map((quiz,index)=><article key={`${quiz.quizId}-${index}`}><div className="monthly-result-record-mark">Q</div><div className="monthly-result-record-copy"><strong>{quiz.title}</strong><span>{quiz.subject||"Subject not specified"} · Scheduled {dateText(quiz.date)}{quiz.attemptedDate?` · Attempted ${dateText(quiz.attemptedDate)}`:""}</span></div><div className="monthly-result-record-score"><strong>{quiz.obtained}/{quiz.total}</strong><span>{quiz.percentage.toFixed(1)}%</span></div></article>)}</div> : <p className="monthly-result-empty">No submitted quizzes were included in this result.</p>}
       </section>
       <section className="monthly-result-card monthly-result-assessments">
        <div className="monthly-result-section-heading"><div><span>WEEKLY ASSESSMENTS</span><h2>Saturday tests</h2></div><strong>{snapshot.weeklyTests.length}</strong></div>
        {snapshot.weeklyTests.length ? <div className="monthly-result-record-list">{snapshot.weeklyTests.map((test,index)=><article key={`${test.id}-${index}`}><div className="monthly-result-record-mark">W</div><div className="monthly-result-record-copy"><strong>{test.name}</strong><span>{test.subject||"Subject not specified"} · {dateText(test.date)}</span></div><div className="monthly-result-record-score"><strong>{test.obtained}/{test.total}</strong><span>{test.percentage.toFixed(1)}%</span></div></article>)}</div> : <p className="monthly-result-empty">No Saturday tests were recorded for this month.</p>}
       </section>
       <section className="monthly-result-card monthly-result-mahatest"><div><span>MONTHLY ASSESSMENT</span><h2>MahaTest details</h2></div><div className="monthly-result-mahatest-grid"><div><small>Date</small><strong>{dateText(snapshot.mahaTest.date)}</strong></div><div><small>Duration</small><strong>{snapshot.mahaTest.durationMinutes} minutes</strong></div><div><small>Maximum marks</small><strong>{snapshot.mahaTest.total}</strong></div><div><small>Obtained marks</small><strong>{snapshot.mahaTest.attendanceStatus === "ABSENT" ? "Absent" : snapshot.mahaTest.obtained===null?"Not entered":snapshot.mahaTest.obtained}</strong></div></div>{snapshot.mahaTest.remarks&&<p>{snapshot.mahaTest.remarks}</p>}</section>
       {snapshot.paperPhotos && snapshot.paperPhotos.length>0&&<section className="monthly-result-card monthly-result-assessments"><div className="monthly-result-section-heading"><div><span>YOUR MAHATEST PAPERS</span><h2>Uploaded answer sheets</h2></div><strong>{snapshot.paperPhotos.length}</strong></div><p className="monthly-result-empty">These photos are included at the end of your downloaded PDF.</p><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10}}>{snapshot.paperPhotos.map((photo:any,index:number)=><a key={`${photo.path}-${index}`} href={photo.signedUrl} target="_blank" rel="noreferrer" style={{display:"block",padding:8,border:"1px solid #e1e8f2",borderRadius:12,background:"#fff",color:"#203852",textDecoration:"none"}}><img src={photo.signedUrl} alt={`MahaTest paper ${index+1}`} style={{display:"block",width:"100%",height:180,objectFit:"contain",background:"#f4f7fb",borderRadius:8}}/><strong style={{display:"block",marginTop:7,fontSize:11,overflowWrap:"anywhere"}}>{photo.name||`Paper photo ${index+1}`}</strong></a>)}</div></section>}
       {snapshot.paperPdfs && snapshot.paperPdfs.length>0&&<section className="monthly-result-card monthly-result-assessments"><div className="monthly-result-section-heading"><div><span>YOUR MAHATEST PAPERS</span><h2>Uploaded PDF papers</h2></div><strong>{snapshot.paperPdfs.length}</strong></div><div style={{display:"grid",gap:8}}>{snapshot.paperPdfs.map((pdf:any,index:number)=><a key={`${pdf.path}-${index}`} href={pdf.signedUrl} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",gap:10,padding:12,border:"1px solid #e1e8f2",borderRadius:12,background:"#fff",color:"#203852",textDecoration:"none"}}><span aria-hidden="true">📄</span><strong style={{fontSize:12,overflowWrap:"anywhere"}}>{pdf.name||`Paper PDF ${index+1}`}</strong><span style={{marginLeft:"auto",color:"#0b57a3",fontWeight:800}}>Open PDF ↗</span></a>)}</div></section>}
       <section className="monthly-result-card monthly-result-download-panel"><div><span>OFFICIAL STATEMENT</span><strong>Download full result</strong><p>Includes student details, every quiz and weekly test, MahaTest information, marks breakdown and final status{snapshot.paperPhotos?.length?", plus uploaded answer sheet photos":""}.</p>{pdfMessage&&<p role="status" className="monthly-result-pdf-status">{pdfMessage}</p>}</div><div style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}><button type="button" className="monthly-result-download" onClick={()=>void download()}>⬇ Download PDF</button><StudentExportOptions title={`${snapshot.monthLabel} Monthly Result`} fileName={`RACER_ACADEMY_${snapshot.monthKey}_MONTHLY_RESULT`} headers={["Section","Assessment","Subject","Date","Obtained","Total","Percentage","Details"]} rows={[["Student",snapshot.student.name,snapshot.student.className||"—","—","—","—","—",`${snapshot.monthLabel} · ${snapshot.student.academicSession||""}`],...snapshot.quizzes.map((quiz)=>["Quiz",quiz.title,quiz.subject||"—",dateText(quiz.date),quiz.obtained,quiz.total,`${quiz.percentage.toFixed(1)}%`,quiz.attemptedDate?`Attempted ${dateText(quiz.attemptedDate)}`:"—"]),...snapshot.weeklyTests.map((test)=>["Weekly Test",test.name,test.subject||"—",dateText(test.date),test.obtained,test.total,`${test.percentage.toFixed(1)}%`,"—"]),["MahaTest","Monthly MahaTest","—",dateText(snapshot.mahaTest.date),snapshot.mahaTest.obtained??"Not entered",snapshot.mahaTest.total,`${snapshot.totals.percentage.toFixed(1)}%`,snapshot.mahaTest.remarks||`${snapshot.mahaTest.durationMinutes} minutes`]]} formats={["excel"]}/></div></section>
        <section className="monthly-result-class-access"><button type="button" aria-expanded={showClassPerformances} aria-controls="monthly-result-class-performance" onClick={()=>setShowClassPerformances((current)=>!current)}>{showClassPerformances?"Hide other students’ marks":"See other students’ marks"}<span>{showClassPerformances?"−":"+"}</span></button>{showClassPerformances&&<div id="monthly-result-class-performance"><ClassPerformanceBoard students={classPerformances} monthLabel={snapshot.monthLabel} /></div>}</section>
      </>}
  </main>
 );
}
function StudentAssessmentChart({snapshot}:{snapshot:MonthlyResultSnapshot}){
 const entries=[...snapshot.quizzes.map((item)=>({name:item.title,score:item.obtained,total:item.total,date:item.attemptedDate||item.date,kind:"Quiz"})),...snapshot.weeklyTests.map((item)=>({name:item.name,score:item.obtained,total:item.total,date:item.date,kind:"Saturday test"})),...(snapshot.mahaTest.obtained===null?[]:[{name:"Monthly MahaTest",score:snapshot.mahaTest.obtained,total:snapshot.mahaTest.total,date:snapshot.mahaTest.date,kind:"MahaTest"}])].filter((item)=>item.total>0).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const width=Math.max(580,entries.length*86+80);const plotLeft=48;const plotRight=width-20;const slot=(plotRight-plotLeft)/Math.max(1,entries.length);
 const bars=entries.map((item,index)=>{const percent=Math.max(0,Math.min(100,item.score/item.total*100));const height=percent*1.42;return {...item,percent,height,x:plotLeft+index*slot+(slot-42)/2,y:178-height};});
 return <section className="monthly-result-card monthly-result-progress-chart" aria-label="Your assessment progress"><div className="monthly-result-section-heading"><div><span>YOUR PROGRESS</span><h2>Marks across this month</h2></div><strong>{entries.length} tests</strong></div><p className="monthly-result-empty">हर test में मिले percentage को vertical graph में देखें।</p>{entries.length?<div className="monthly-result-chart-scroll"><svg viewBox={`0 0 ${width} 238`} width={width} height="238" style={{width:`${width}px`,minWidth:"100%"}} role="img" aria-label={`Assessment percentage bars for ${snapshot.student.name}: ${bars.map((bar)=>`${bar.name} ${Math.round(bar.percent)} percent`).join(", ")}`}><defs><linearGradient id="monthly-progress-bar-gradient" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="#2860b5"/><stop offset="100%" stopColor="#71a4fa"/></linearGradient></defs><line x1={plotLeft-8} y1="36" x2={width-14} y2="36"/><line x1={plotLeft-8} y1="107" x2={width-14} y2="107"/><line x1={plotLeft-8} y1="178" x2={width-14} y2="178"/><text x="3" y="40">100%</text><text x="10" y="111">50%</text><text x="23" y="182">0%</text>{bars.map((bar,index)=><g className="monthly-result-bar-group" key={`${bar.name}-${index}`}><rect className="monthly-result-bar-track" x={bar.x} y="36" width="42" height="142" rx="9"/><rect className="monthly-result-bar" x={bar.x} y={bar.y} width="42" height={Math.max(bar.height,2)} rx="9" fill={index===bars.length-1?"#d9a536":"url(#monthly-progress-bar-gradient)"}/><text className="monthly-result-chart-value" x={bar.x+21} y={Math.max(27,bar.y-8)} textAnchor="middle">{Math.round(bar.percent)}%</text><text x={bar.x+21} y="200" textAnchor="middle">{bar.kind}</text><text className="monthly-result-chart-label" x={bar.x+21} y="218" textAnchor="middle">{bar.name.length>12?`${bar.name.slice(0,11)}…`:bar.name}</text></g>)}</svg></div>:<p className="monthly-result-empty">इस महीने अभी graph दिखाने के लिए कोई दर्ज test marks नहीं हैं।</p>}</section>;
}function ClassPerformanceBoard({students,monthLabel}:{students:ClassPerformance[];monthLabel:string}){
 return <section className="monthly-result-card monthly-result-class-board" aria-label={`${monthLabel} student assessment marks`}><div className="monthly-result-section-heading"><div><span>CLASS PERFORMANCE</span><h2>All students’ marks</h2></div><strong>{students.length}</strong></div>{students.length?<div className="monthly-result-class-profiles">{students.map((student,index)=><article className="monthly-result-class-profile" data-style={index%4} key={`${student.studentId}-${student.name}`}><h3>{student.name}</h3><div className="monthly-result-class-groups"><div><span>Position</span><strong>#{student.position}</strong></div><div><span>Quiz</span><strong>{student.quizzes.obtained}/{student.quizzes.total}</strong></div><div><span>Saturday Weekly Test</span><strong>{student.weeklyTests.obtained}/{student.weeklyTests.total}</strong></div><div><span>Monthly MahaTest</span><strong>{student.mahaTest.attendanceStatus==="ABSENT"?"Absent":student.mahaTest.obtained===null?"Pending":`${student.mahaTest.obtained}/${student.mahaTest.total}`}</strong></div><div><span>Total Marks</span><strong>{student.totalMarks.obtained}/{student.totalMarks.total}</strong></div><div><span>Percentage</span><strong>{student.percentage.toFixed(1)}%</strong></div></div></article>)}</div>:<p className="monthly-result-empty">इस महीने के released result में student marks उपलब्ध नहीं हैं।</p>}</section>;
}
const card:React.CSSProperties={background:"#fff",border:"1px solid #dbe7f5",borderRadius:14,padding:18,marginTop:14,boxShadow:"0 5px 20px rgba(15,23,42,.05)"};const button:React.CSSProperties={border:0,borderRadius:9,padding:"11px 15px",background:"#0b57a3",color:"#fff",fontWeight:800,cursor:"pointer"};




