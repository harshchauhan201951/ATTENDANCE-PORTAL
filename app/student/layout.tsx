"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import RacerPageActions from "../../components/RacerPageActions"; import { supabase } from "../../lib/supabase";
import StudentNotificationCenter from "../../components/StudentNotificationCenter";
import "./student-laptop.css";

const items = [
  { href: "/student/dashboard", label: "Home", icon: "home" },
  { href: "/student/dashboard#modules", label: "Modules", icon: "grid" },
  { href: "/student/notifications", label: "Notifications", icon: "bell" },
  { href: "/student/exams", label: "Exams", icon: "chart" },
  { href: "/student/profile", label: "Profile", icon: "user" },
]; // RACER_STUDENT_MOBILE_NAV_REFERENCE_V4


const studentDesktopNavItems = [
  { href: "/student/dashboard", label: "Dashboard", icon: "⌂" },
  { href: "/student/attendance", label: "My Attendance", icon: "▣" },
  { href: "/student/attendance-history", label: "Attendance History", icon: "◷" },
  { href: "/student/calendar", label: "Academic Calendar", icon: "▦" },
  { href: "/student/reports", label: "Reports", icon: "▤" },
  { href: "/student/fees", label: "Fees", icon: "₹" },
  { href: "/student/homework", label: "Homework", icon: "✎" },
  { href: "/student/settings", label: "Settings", icon: "⚙" },
  { href: "/student/exams", label: "Exams", icon: "📋" },
  { href: "/student/timetable", label: "Timetable", icon: "▦" },
];

const studentDesktopExtraItems = [
  { href: "/student/announcements", label: "Announcements", icon: "★" },
  { href: "/student/notifications", label: "Notifications", icon: "🔔" },
  { href: "/student/profile", label: "My Profile", icon: "◉" },
];

function getStudentDesktopModule(pathname: string) {
  if (pathname.startsWith("/student/quiz-tests/attempt")) return { key: "quiz-attempt", title: "Quiz Tests", subtitle: "Read each question carefully and submit your answers before the timer ends.", icon: "✓" };
  if (pathname.startsWith("/student/quiz-tests/history")) return { key: "quiz-history", title: "Quiz Tests", subtitle: "Review your previous quiz attempts and scores.", icon: "◷" };
  if (pathname.startsWith("/student/quiz-tests/results")) return { key: "quiz-results", title: "Quiz Tests", subtitle: "Check your marks, accuracy, and submitted quiz details.", icon: "★" };
  if (pathname.startsWith("/student/quiz-tests/available")) return { key: "quiz-available", title: "Quiz Tests", subtitle: "Choose an assigned quiz and check its duration before starting.", icon: "✓" };
  if (pathname === "/student/dashboard" || pathname === "/student") return { key: "dashboard", title: "Dashboard", subtitle: "Your attendance, learning activities, results, and updates in one place.", icon: "⌂" };
  if (pathname.startsWith("/student/exams")) return { key: "exams", title: "Exams", subtitle: "Quiz tests, monthly final results, and Saturday weekly test reports.", icon: "📋" };
  if (pathname.startsWith("/student/attendance-history")) return { key: "attendance-history", title: "Attendance History", subtitle: "Browse your recorded attendance by date and month.", icon: "◷" };
  if (pathname.startsWith("/student/attendance")) return { key: "attendance", title: "My Attendance", subtitle: "Track present days, absences, and extra-class attendance.", icon: "▣" };
  if (pathname.startsWith("/student/calendar")) return { key: "calendar", title: "Academic Calendar", subtitle: "View school days, holidays, events, and weekly test dates.", icon: "▦" };
  if (pathname.startsWith("/student/reports")) return { key: "reports", title: "Reports", subtitle: "Review attendance, assessment performance, and fee reports.", icon: "▤" };
  if (pathname.startsWith("/student/fees")) return { key: "fees", title: "Fees", subtitle: "View fee status, payment history, and available receipts.", icon: "₹" };
  if (pathname.startsWith("/student/homework")) return { key: "homework", title: "Homework", subtitle: "View assignments, due dates, and completion status.", icon: "✎" };
  if (pathname.startsWith("/student/settings")) return { key: "settings", title: "Settings", subtitle: "Manage your personal details and account security.", icon: "⚙" };
  if (pathname.startsWith("/student/quiz-tests")) return { key: "quiz-tests", title: "Quiz Tests", subtitle: "Start available quizzes or review your attempts and results.", icon: "✓" };
  if (pathname.startsWith("/student/monthly-result")) return { key: "monthly-result", title: "Monthly Final Result", subtitle: "Review quiz, Saturday test, MahaTest, and final score details.", icon: "★" };
  if (pathname.startsWith("/student/timetable")) return { key: "timetable", title: "Timetable", subtitle: "Check your class schedule and subject timings by weekday.", icon: "▦" };
  if (pathname.startsWith("/student/announcements")) return { key: "announcements", title: "Announcements", subtitle: "Read notices and academic updates shared by RACER ACADEMY.", icon: "★" };
  if (pathname.startsWith("/student/notifications")) return { key: "notifications", title: "Notifications", subtitle: "Review notices, reminders, results, and unread updates.", icon: "🔔" };
  if (pathname.startsWith("/student/profile")) return { key: "profile", title: "My Profile", subtitle: "View your student information and saved profile details.", icon: "◉" };
  return { key: "student", title: "Student Portal", subtitle: "Your RACER ACADEMY learning space.", icon: "⌂" };
}

export default function StudentLayout({ children }: { children: ReactNode }) {
  const [headerName, setHeaderName] = useState("Student");
  const [headerTime, setHeaderTime] = useState(""); const [profileImage, setProfileImage] = useState<string | null>(null);

  useEffect(() => {
    const savedName = localStorage.getItem("studentName") || localStorage.getItem("student_name") || "Student";
    const firstName = savedName.trim().split(/\s+/)[0] || "Student";
    setHeaderName(firstName); (async()=>{try{const username=localStorage.getItem("studentUsername")||localStorage.getItem("student_username")||localStorage.getItem("attendance_student_id")||localStorage.getItem("studentId")||""; if(username){const {data}=await supabase.from("students").select("profile_image_url").or(`student_username.eq.${username},id.eq.${username}`).limit(1).maybeSingle(); setProfileImage(typeof data?.profile_image_url==="string"&&data.profile_image_url.trim()?data.profile_image_url.trim():null);}}catch{setProfileImage(null);}})();
    // Check only the currently signed-in child's fee rows; the server verifies the ID/username pair.
    const checkCurrentStudentFees = () => {
      const studentUsername = localStorage.getItem("studentUsername") || localStorage.getItem("student_username") || "";
      const studentId = Number(localStorage.getItem("studentId") || localStorage.getItem("attendance_student_id") || localStorage.getItem("student_id") || 0);
      if (!studentUsername && studentId <= 0) return Promise.resolve();
      return fetch("/api/student/fee-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: studentId > 0 ? studentId : undefined, studentUsername }),
      }).catch((error) => console.warn("Pending fee reminder check failed:", error));
    };
    void checkCurrentStudentFees();
    let reminderTimer: number | undefined;
    const scheduleDailyFeeCheck = () => {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
      let target = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), 4, 45, 18);
      if (target <= Date.now()) target += 24 * 60 * 60 * 1000;
      reminderTimer = window.setTimeout(() => {
        void checkCurrentStudentFees().finally(scheduleDailyFeeCheck);
      }, target - Date.now());
    };
    scheduleDailyFeeCheck();
    const updateHeaderTime = () => setHeaderTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }));
    updateHeaderTime();
    const timer = setInterval(updateHeaderTime, 1000);
    return () => { clearInterval(timer); if (reminderTimer) window.clearTimeout(reminderTimer); };
  }, []);
  useEffect(() => {
    const isSignedIn = () => localStorage.getItem("studentLoggedIn") === "true" || sessionStorage.getItem("studentLoggedIn") === "true";
    const ping = () => {
      if (!isSignedIn()) return;
      void fetch("/api/student/session/ping", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    };
    ping();
    const timer = window.setInterval(ping, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  // STUDENT ACCOUNT STATUS CHECK
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const username = localStorage.getItem("studentUsername") || localStorage.getItem("student_username") || "";
        const rawStudentId = localStorage.getItem("attendance_student_id") || localStorage.getItem("studentId") || localStorage.getItem("student_id") || "";
        if (!username && !rawStudentId) {
          return;
        }
        let query = supabase.from("students").select("id,is_active");
        if (username) {
          query = query.eq("student_username", username);
        } else {
          const numericId = Number(rawStudentId);
          if (!Number.isInteger(numericId) || numericId <= 0) {
            return;
          }
          query = query.eq("id", numericId);
        }
        const { data } = await query.maybeSingle();
        const active = data ? data.is_active !== false : true;
        if (!cancelled) {
          localStorage.setItem("studentAccountActive", String(active));
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const pathname = usePathname();
  const isDashboard = pathname === "/student/dashboard";

  const router = useRouter();
  const desktopModule = getStudentDesktopModule(pathname);

  const handleDesktopLogout = () => {
    void fetch("/api/student/session", { method: "DELETE", credentials: "same-origin", keepalive: true }).catch(() => undefined);
    ["student_username", "studentUsername", "studentLoggedIn", "attendance_student_id", "studentId", "student_id", "attendance_student_name", "studentName", "student_name"].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
    router.replace("/");
  };

  return (
    <div className="racer-portal-shell racer-student-shell">
      <StudentNotificationCenter />
      {/* Original mobile app bar is preserved and remains the only header below desktop width. */}
      <header className="racer-mobile-appbar racer-student-fixed-header">
        <Link href="/student/dashboard" className="racer-appbar-brand">
          <span className="racer-appbar-logo racer-student-profile-circle" aria-label="RACER ACADEMY" role="img">
            <img src="/racer-academy-icon.png" alt="" />
          </span>
          <span className="racer-student-header-brand-copy">
            <strong>RACER ACADEMY</strong>
            <small className="racer-student-header-meta"><span className="racer-header-name-first">Hello, {headerName}</span><span className="racer-header-time-after"> · {headerTime}</span></small>
          </span>
        </Link>
        <div className="racer-student-header-actions">
          <Link href="/student/notifications" className="racer-appbar-action racer-student-bell" aria-label="Notifications" title="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg><span className="racer-student-bell-dot" aria-hidden="true" /></Link>
          <button type="button" className="racer-student-header-logout" onClick={handleDesktopLogout}>Logout</button>
        </div>
      </header>

      {/* Desktop header and navigation follow the approved reference board. */}
      <header className="racer-student-desktop-header">
        <Link href="/student/dashboard" className="racer-student-desktop-brand">
          <img src="/racer-academy-icon.png" alt="RACER ACADEMY" />
          <span className="racer-student-desktop-brand-copy">
            <strong>RACER ACADEMY</strong>
            <small>Learn • Grow • Achieve</small>
          </span>
        </Link>
        <div className="racer-student-desktop-title"><span aria-hidden="true">🎓</span><span>Student Portal</span></div>
        <div className="racer-student-desktop-actions">
          <Link href="/student/notifications" className="racer-student-desktop-notice" aria-label="Open notifications" title="Notifications">
            <span aria-hidden="true">🔔</span>
          </Link>
          <div className="racer-student-desktop-user">
            <span className="racer-student-desktop-avatar">
              {profileImage ? <img src={profileImage} alt="" onError={() => setProfileImage(null)} /> : headerName.trim().charAt(0).toUpperCase() || "S"}
            </span>
            <span className="racer-student-desktop-user-copy"><strong>{headerName}</strong><small>Student Account</small></span>
          </div>
          <button type="button" className="racer-student-desktop-logout" onClick={handleDesktopLogout}>Logout <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      {!isDashboard && <RacerPageActions dashboardPath="/student/dashboard" />}

      <div className="racer-student-desktop-workspace">
        <aside className="racer-student-desktop-sidebar" aria-label="Student portal navigation">
          <div className="racer-student-sidebar-section-label">YOUR LEARNING MENU</div>
          <nav className="racer-student-desktop-nav">
            {studentDesktopNavItems.map((item) => {
              const active = pathname === item.href || (item.href !== "/student/dashboard" && pathname.startsWith(item.href));
              return (
                <Link key={item.href} href={item.href} className={`racer-student-nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
                  <span className="racer-student-nav-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="racer-student-sidebar-section-label racer-student-sidebar-secondary-label">STUDENT CENTER</div>
          <nav className="racer-student-desktop-nav racer-student-desktop-extra-nav">
            {studentDesktopExtraItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link key={item.href} href={item.href} className={`racer-student-nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
                  <span className="racer-student-nav-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="racer-student-sidebar-footer"><strong>RACER ACADEMY</strong><small>Learn • Grow • Achieve</small></div>
        </aside>

        <div className={`racer-student-workarea${desktopModule.key === "fees" ? " racer-student-workarea-fees" : ""}`}>
          <div className="racer-student-module-heading">
            <span className="racer-student-module-heading-icon" aria-hidden="true">{desktopModule.icon}</span>
            <div className="racer-student-module-heading-copy"><h1>{desktopModule.title}</h1><p>{desktopModule.subtitle}</p></div>
            <div className="racer-student-module-time"><small>LOCAL TIME</small><strong>{headerTime || "--:--:--"}</strong></div>
          </div>
          <div className="racer-portal-content racer-module-page racer-student-content-area" data-student-route={desktopModule.key}>{children}</div>
        </div>
      </div>

      <nav className="racer-bottom-nav" aria-label="Student navigation">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/student/dashboard" && pathname.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} className={`racer-bottom-nav-item${active ? " active" : ""}`}>
              <span className="racer-bottom-nav-icon" aria-hidden="true">
                {item.icon === "home" ? <svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></svg> :
                 item.icon === "grid" ? <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg> :
                 item.icon === "bell" ? <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg> :
                 item.icon === "chart" ? <svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h17"/><rect x="7" y="11" width="3" height="5" rx="1"/><rect x="13" y="7" width="3" height="9" rx="1"/><rect x="19" y="3" width="2" height="13" rx="1"/></svg> :
                 <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>}
              </span><span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}















