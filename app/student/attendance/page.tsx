"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { isStudentRecordVisibleOnDate } from "../../../lib/admission-date";
import { getStudentCalendarEvent, getStudentCalendarEvents, getStudentCalendarEventEmoji } from "../../../lib/student-calendar-events";
import { getEffectiveAttendanceDate, getManagedAttendanceDate, getVisibleManagedAttendanceRemarks } from "../../../lib/managed-attendance";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type AttendanceRecord = {
  id: number;
  student_id: number;
  attendance_date: string;
  status: string;
};

type ExtraClassAttendanceRecord = {
  id: number;
  extra_class_id: number | null;
  student_id: number;
  extra_class_date: string;
  class_time: string | null;
  subject: string | null;
  topic: string | null;
  status: string;
  remarks: string | null;
  created_at?: string | null;
};

type UnifiedAttendanceRecord = {
  id: string;
  student_id: number;
  attendance_date: string;
  status: string;
  attendance_type: "regular" | "extra";
  extra_class_id?: number | null;
  class_time?: string | null;
  subject?: string | null;
  topic?: string | null;
  remarks?: string | null;
};

type Student = {
  id: number;
  student_name: string | null;
  student_username: string;
  admission_date?: string | null;
  admission_history?: { date: string; type?: string }[] | null;
};

export default function StudentAttendancePage() {
  const [student, setStudent] = useState<Student | null>(null);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);

  const [extraClassRecords, setExtraClassRecords] =
    useState<ExtraClassAttendanceRecord[]>([]);
  const [managedAttendanceDates, setManagedAttendanceDates] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void loadAttendance();
  }, []);

  const [mobileTime, setMobileTime] = useState("");

  useEffect(() => {
    const update = () => {
      setMobileTime(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function findStudentByUsername(
    username: string
  ): Promise<Student | null> {
    const cleanUsername = username.trim();

    if (!cleanUsername) {
      return null;
    }

    const exactResult = await supabase
      .from("students")
      .select("id, student_name, student_username, admission_date, admission_history")
      .eq("student_username", cleanUsername)
      .maybeSingle();

    if (exactResult.error) {
      throw new Error(exactResult.error.message);
    }

    if (exactResult.data) {
      return exactResult.data as Student;
    }

    const fallbackResult = await supabase
      .from("students")
      .select("id, student_name, student_username, admission_date, admission_history")
      .ilike("student_username", cleanUsername)
      .limit(1);

    if (fallbackResult.error) {
      throw new Error(fallbackResult.error.message);
    }

    if (
      fallbackResult.data &&
      fallbackResult.data.length > 0
    ) {
      return fallbackResult.data[0] as Student;
    }

    return null;
  }

  async function loadAttendance() {
    if (loading) {
      setLoading(true);
    }

    setRefreshing(true);
    setError("");

    try {
      const username =
        localStorage.getItem("student_username") ||
        localStorage.getItem("studentUsername") ||
        localStorage.getItem("username");

      if (!username) {
        setError("Student login information not found.");
        return;
      }

      const studentData =
        await findStudentByUsername(username);

      if (!studentData) {
        setError("Student account not found.");
        return;
      }

      setStudent(studentData);

      /*
       * -------------------------------------------------------
       * REGULAR ATTENDANCE
       * -------------------------------------------------------
       */
      const regularAttendancePromise = supabase
        .from("attendance")
        .select(
          "id, student_id, attendance_date, status"
        )
        .eq("student_id", studentData.id)
        .order("attendance_date", {
          ascending: false,
        })
        .order("id", {
          ascending: false,
        });

      /*
       * -------------------------------------------------------
       * EXTRA CLASS ATTENDANCE
       * -------------------------------------------------------
       *
       * Teacher Portal is expected to save Extra Classes in:
       *
       * extra_class_attendance
       *
       * with:
       * student_id
       * extra_class_id
       * extra_class_date
       * class_time
       * subject
       * topic
       * status
       * remarks
       *
       * We query it independently from regular attendance.
       */
      const extraClassAttendancePromise = supabase
        .from("extra_class_attendance")
        .select(
          "id, extra_class_id, student_id, extra_class_date, class_time, subject, topic, status, remarks, created_at"
        )
        .eq("student_id", studentData.id)
        .order("extra_class_date", {
          ascending: false,
        })
        .order("id", {
          ascending: false,
        });

      const [
        regularAttendanceResult,
        extraClassAttendanceResult,
      ] = await Promise.all([
        regularAttendancePromise,
        extraClassAttendancePromise,
      ]);

      if (regularAttendanceResult.error) {
        throw new Error(
          regularAttendanceResult.error.message
        );
      }

      /*
       * IMPORTANT:
       *
       * If RLS/table permission is the reason that the Extra Class
       * query cannot be read, show that exact Supabase error instead
       * of silently displaying zero records.
       */
      if (extraClassAttendanceResult.error) {
        throw new Error(
          "Extra Class Attendance could not be loaded: " +
            extraClassAttendanceResult.error.message
        );
      }

      setRecords((regularAttendanceResult.data || []) as AttendanceRecord[]);

      const loadedExtraClassRecords = (extraClassAttendanceResult.data || []) as ExtraClassAttendanceRecord[];
      setExtraClassRecords(loadedExtraClassRecords);
      setManagedAttendanceDates(
        Array.from(new Set(loadedExtraClassRecords
          .map((record) => getManagedAttendanceDate(record.remarks))
          .filter((date): date is string => Boolean(date))))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading attendance."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  /*
   * ---------------------------------------------------------
   * UNIFIED ATTENDANCE
   * ---------------------------------------------------------
   */
  const unifiedAttendance = useMemo<
    UnifiedAttendanceRecord[]
  >(() => {
    const regularRecords: UnifiedAttendanceRecord[] =
      records.map((record) => ({
        id: `regular-${record.id}`,
        student_id: record.student_id,
        attendance_date: record.attendance_date,
        status: record.status,
        attendance_type: "regular",
      }));

    const extraRecords: UnifiedAttendanceRecord[] =
      extraClassRecords.map((record) => ({
        id: `extra-${record.id}`,
        student_id: record.student_id,
        attendance_date: getEffectiveAttendanceDate(record.extra_class_date, record.remarks),
        status: record.status,
        attendance_type: "extra",
        extra_class_id: record.extra_class_id,
        class_time: record.class_time,
        subject: record.subject,
        topic: record.topic,
        remarks: getVisibleManagedAttendanceRemarks(record.remarks),
      }));

    return [
      ...regularRecords,
      ...extraRecords,
    ].filter((record) => isStudentRecordVisibleOnDate(student?.admission_date, student?.admission_history, record.attendance_date)).sort((a, b) => {
      const dateCompare =
        String(b.attendance_date).localeCompare(
          String(a.attendance_date)
        );

      if (dateCompare !== 0) {
        return dateCompare;
      }

      /*
       * On the same date, Extra Class appears first.
       */
      if (
        a.attendance_type === "extra" &&
        b.attendance_type !== "extra"
      ) {
        return -1;
      }

      if (
        a.attendance_type !== "extra" &&
        b.attendance_type === "extra"
      ) {
        return 1;
      }

      return b.id.localeCompare(a.id);
    });
  }, [records, extraClassRecords, student]);

  /*
   * ---------------------------------------------------------
   * STATUS HELPERS
   * ---------------------------------------------------------
   */
  function isPresent(status: string): boolean {
    const value = String(status || "")
      .trim()
      .toUpperCase();

    return value === "PRESENT" || value === "P";
  }

  function isAbsent(status: string): boolean {
    const value = String(status || "")
      .trim()
      .toUpperCase();

    return value === "ABSENT" || value === "A";
  }

  /*
   * ---------------------------------------------------------
   * STATS
   * ---------------------------------------------------------
   */
  const totalClasses = unifiedAttendance.length;

  const present = unifiedAttendance.filter((record) =>
    isPresent(record.status)
  ).length;

  const absent = unifiedAttendance.filter((record) =>
    isAbsent(record.status)
  ).length;

  const regularTotal = records.length;

  const regularPresent = records.filter((record) =>
    isPresent(record.status)
  ).length;

  const regularAbsent = records.filter((record) =>
    isAbsent(record.status)
  ).length;

  const extraTotal = extraClassRecords.length;

  const extraPresent = extraClassRecords.filter((record) =>
    isPresent(record.status)
  ).length;

  const extraAbsent = extraClassRecords.filter((record) =>
    isAbsent(record.status)
  ).length;

  const percentage =
    totalClasses > 0
      ? Math.round((present / totalClasses) * 100)
      : 0;

  const extraPercentage =
    extraTotal > 0
      ? Math.round((extraPresent / extraTotal) * 100)
      : 0;

  const [mobileCalendarMonthKey, setMobileCalendarMonthKey] = useState(() => {
    const now = new Date();
    return (
      String(now.getFullYear()) +
      "-" +
      String(now.getMonth() + 1).padStart(2, "0")
    );
  });

  const mobileCalendarMonths = useMemo(() => {
    const now = new Date();
    const currentKey =
      String(now.getFullYear()) +
      "-" +
      String(now.getMonth() + 1).padStart(2, "0");
    const currentMonthIndex =
      now.getFullYear() * 12 + now.getMonth();
    const keys = new Set<string>();

    // Always keep the current month available.
    keys.add(currentKey);

    // Previous months are available when attendance exists.
    // Future months are available only when attendance exists in them.
    unifiedAttendance.forEach((record) => {
      const value = String(record.attendance_date || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;

      const key = value.slice(0, 7);
      const [yearText, monthText] = key.split("-");
      const monthIndex =
        Number(yearText) * 12 + (Number(monthText) - 1);

      if (monthIndex <= currentMonthIndex) {
        keys.add(key);
        return;
      }

      const hasFutureAttendance = unifiedAttendance.some((item) =>
        String(item.attendance_date || "").startsWith(key)
      );
      if (hasFutureAttendance) keys.add(key);
    });

    managedAttendanceDates.forEach((value) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) keys.add(value.slice(0, 7));
    });

    return Array.from(keys)
      .sort()
      .reverse()
      .map((key) => {
        const [yearText, monthText] = key.split("-");
        const date = new Date(
          Number(yearText),
          Number(monthText) - 1,
          1
        );
        return {
          key,
          label: date.toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric",
          }),
        };
      });
  }, [unifiedAttendance, managedAttendanceDates]);

  useEffect(() => {
    if (
      mobileCalendarMonths.length > 0 &&
      !mobileCalendarMonths.some(
        (item) => item.key === mobileCalendarMonthKey
      )
    ) {
      setMobileCalendarMonthKey(mobileCalendarMonths[0].key);
    }
  }, [mobileCalendarMonths, mobileCalendarMonthKey]);

  const mobileCalendarWeek = useMemo(() => {
    const [yearText, monthText] = mobileCalendarMonthKey.split("-");
    const year = Number(yearText);
    const monthIndex = Number(monthText) - 1;
    const monthStart = new Date(year, monthIndex, 1);
    const monthEnd = new Date(year, monthIndex + 1, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let endDate = new Date(Math.min(today.getTime(), monthEnd.getTime()));
    managedAttendanceDates
      .filter((date) => date.startsWith(mobileCalendarMonthKey))
      .forEach((date) => {
        const managedDate = new Date(`${date}T00:00:00`);
        if (!Number.isNaN(managedDate.getTime()) && managedDate > endDate) {
          endDate = managedDate;
        }
      });

    const dates = [];
    for (
      let cursor = new Date(endDate);
      cursor >= monthStart;
      cursor.setDate(cursor.getDate() - 1)
    ) {
      dates.push(new Date(cursor));
    }

    return dates;
  }, [mobileCalendarMonthKey, managedAttendanceDates]);

  const mobileCalendarMonthName = useMemo(() => {
    const [yearText, monthText] = mobileCalendarMonthKey.split("-");
    return new Date(
      Number(yearText),
      Number(monthText) - 1,
      1
    ).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  }, [mobileCalendarMonthKey]);

  const mobileMonthStats = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthPrefix =
      String(year) + "-" + String(month + 1).padStart(2, "0");

    const monthRecords = unifiedAttendance.filter((record) =>
      record.attendance_date.startsWith(monthPrefix)
    );

    const monthPresent = monthRecords.filter((record) =>
      isPresent(record.status)
    ).length;

    const monthAbsent = monthRecords.filter((record) =>
      isAbsent(record.status)
    ).length;

    const monthRate =
      monthRecords.length > 0
        ? Math.round((monthPresent / monthRecords.length) * 100)
        : 0;

    return {
      monthName: now.toLocaleDateString("en-IN", { month: "long" }),
      year,
      monthPresent,
      monthAbsent,
      monthTotal: monthRecords.length,
      monthRate,
    };
  }, [unifiedAttendance]);

  const mobileWeek = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - 6 + index);

      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const key = String(year) + "-" + month + "-" + day;

      const dayRecords = unifiedAttendance.filter((record) =>
        record.attendance_date === key
      );

      const hasPresent = dayRecords.some((record) =>
        isPresent(record.status)
      );
      const hasAbsent = dayRecords.some((record) =>
        isAbsent(record.status)
      );

      return {
        key,
        dayName: date.toLocaleDateString("en-IN", { weekday: "short" }),
        dayNumber: date.getDate(),
        status: hasPresent ? "P" : hasAbsent ? "A" : "",
      };
    });
  }, [unifiedAttendance]);

  /*
   * ---------------------------------------------------------
   * STATUS STYLE
   * ---------------------------------------------------------
   */
  function getStatusStyle(status: string, isExtraClass = false) {
    const value = String(status || "")
      .trim()
      .toUpperCase();

    if (isExtraClass) {
      return { background: "#e0f2fe", color: "#0369a1", border: "1px solid #7dd3fc" };
    }

    if (isPresent(value)) {
      return {
        background: "#dcfce7",
        color: "#166534",
      };
    }

    if (isAbsent(value)) {
      return {
        background: "#fee2e2",
        color: "#991b1b",
      };
    }

    return {
      background: "#fef3c7",
      color: "#92400e",
    };
  }

  /*
   * ---------------------------------------------------------
   * DATE / TIME
   * ---------------------------------------------------------
   */
  function formatDate(date: string) {
    const d = new Date(`${date}T00:00:00`);

    if (Number.isNaN(d.getTime())) {
      return date;
    }

    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatTime(time: string | null) {
    if (!time) {
      return "";
    }

    const parts = time.split(":");

    if (parts.length < 2) {
      return time;
    }

    const hour = Number(parts[0]);
    const minute = parts[1];

    if (!Number.isFinite(hour)) {
      return time;
    }

    const suffix = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 || 12;

    return `${displayHour}:${minute} ${suffix}`;
  }

  function getDayName(date: string) {
    const d = new Date(`${date}T00:00:00`);

    if (Number.isNaN(d.getTime())) {
      return "—";
    }

    return d.toLocaleDateString("en-IN", {
      weekday: "long",
    });
  }

  /*
   * ---------------------------------------------------------
   * LOGOUT
   * ---------------------------------------------------------
   */
  function logout() {
    void fetch("/api/student/session", { method: "DELETE", credentials: "same-origin", keepalive: true }).catch(() => undefined);
    const keys = [
      "student_username",
      "studentUsername",
      "username",
    ];

    keys.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });

    window.location.href = "/";
  }

  if (loading) {
    return (
      <main style={styles.page}>
        <div style={styles.loading}>
          Loading Attendance...
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div className="student-attendance-vip-container" style={styles.container}>
        <section id="attendance-top" className="student-attendance-vip-mobile-shell" aria-label="My Attendance">
          <header className="student-attendance-vip-mobile-header">
            <div className="vip-mobile-avatar">
              {(student?.student_name || student?.student_username || "S").trim().charAt(0).toUpperCase()}
            </div>
            <div className="vip-mobile-header-copy">
              <strong>RACER ACADEMY</strong>
              <span>
                Hello, {student?.student_name || student?.student_username || "Student"}{" "}
                •{" "}
                {mobileTime || "--:--:-- --"}
              </span>
            </div>
            <Link className="vip-mobile-bell" href="/student/announcements" aria-label="Announcements">
              🔔
            </Link>
            <button className="vip-mobile-logout" type="button" onClick={logout}>
              Logout
            </button>
          </header>

          <div className="vip-mobile-hero">
            <div className="vip-mobile-hero-icon">
              <span>✓</span>
            </div>
            <div className="vip-mobile-hero-copy">
              <span>STUDENT ATTENDANCE</span>
              <h1>My Attendance</h1>
              <p>Track your daily attendance and stay consistent with your goals.</p>
            </div>
            <div className="vip-attendance-score">
              <strong>{percentage}%</strong>
              <span>OVERALL</span>
            </div>
          </div>

          <div className="vip-mobile-stats-grid">
            <article className="vip-mobile-stat vip-stat-present">
              <div className="vip-stat-icon">✓</div>
              <strong>{mobileMonthStats.monthPresent}</strong>
              <span>Present</span>
              <small>This Month</small>
            </article>
            <article className="vip-mobile-stat vip-stat-absent">
              <div className="vip-stat-icon">×</div>
              <strong>{mobileMonthStats.monthAbsent}</strong>
              <span>Absent</span>
              <small>This Month</small>
            </article>
            <article className="vip-mobile-stat vip-stat-rate">
              <div className="vip-stat-icon">%</div>
              <strong>{mobileMonthStats.monthRate}%</strong>
              <span>Attendance Rate</span>
              <small>This Month</small>
            </article>
            <article className="vip-mobile-stat vip-stat-days">
              <div className="vip-stat-icon">#</div>
              <strong>{mobileMonthStats.monthTotal}</strong>
              <span>Classes</span>
              <small>Recorded this month</small>
            </article>
          </div>

          <section className="vip-mobile-panel vip-mobile-calendar-panel">
            <div className="vip-panel-heading">
              <div>
                <span className="vip-panel-icon">🗓️</span>
                <div>
                  <h2>Attendance Calendar</h2>
                  <p>Tap on a date to view details</p>
                </div>
              </div>

              <select
                className="vip-calendar-month-select"
                value={mobileCalendarMonthKey}
                onChange={(event) =>
                  setMobileCalendarMonthKey(event.target.value)
                }
                aria-label="Select attendance month"
              >
                {mobileCalendarMonths.map((month) => (
                  <option key={month.key} value={month.key}>
                    {month.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="vip-week-grid">
              {mobileCalendarWeek.map((date) => {
                const key =
                  String(date.getFullYear()) +
                  "-" +
                  String(date.getMonth() + 1).padStart(2, "0") +
                  "-" +
                  String(date.getDate()).padStart(2, "0");

                const dayRecords = unifiedAttendance.filter(
                  (record) => record.attendance_date === key
                );

                const hasPresent = dayRecords.some((record) =>
                  isPresent(record.status)
                );
                const hasAbsent = dayRecords.some((record) =>
                  isAbsent(record.status)
                );
                const hasExtra = dayRecords.some(
                  (record) => record.attendance_type === "extra"
                );
                const isManagedAttendanceDate = managedAttendanceDates.includes(key);
                const calendarEvent = getStudentCalendarEvent(date);
                const calendarEvents = getStudentCalendarEvents(date);
                const isOffDate = Boolean(
                  calendarEvent?.type === "holiday" &&
                  calendarEvent.title.toLowerCase().includes("off")
                );
                const holidayEmoji = calendarEvent?.type === "holiday" && !isOffDate
                  ? getStudentCalendarEventEmoji(calendarEvent)
                  : "";

                const status = hasPresent
                  ? "P"
                  : hasAbsent
                  ? "A"
                  : "";

                return (
                  <div
                    className={
                      "vip-week-day " +
                      (status === "A"
                        ? "is-absent"
                        : status === "P"
                        ? "is-present"
                        : isManagedAttendanceDate
                        ? "is-managed-attendance"
                        : isOffDate
                        ? "is-off-day"
                        : holidayEmoji
                        ? "is-holiday-day"
                        : "is-empty") +
                      (isManagedAttendanceDate && status ? " is-managed-attendance" : "") +
                      (hasExtra ? " is-extra-class-attendance" : "")
                    }
                    key={key}
                  >
                    <span>
                      {date.toLocaleDateString("en-IN", {
                        weekday: "short",
                      })}
                    </span>
                    <strong>{date.getDate()}</strong>
                    <em>
                      {status || (isManagedAttendanceDate ? "M" : isOffDate ? <><span className="vip-off-cross">×</span> OFF</> : holidayEmoji || "•")}
                    </em>
                    {isManagedAttendanceDate ? (
                      <small
                        className="vip-week-event-name is-managed-attendance-label"
                        title={calendarEvent?.type === "holiday" ? `Managed Attendance · ${calendarEvent.title}` : "Managed Attendance"}
                      >
                        Managed Attendance
                      </small>
                    ) : calendarEvent?.type === "holiday" && (
                      <small
                        className={"vip-week-event-name" + (status ? " has-attendance" : "")}
                        title={calendarEvent.title}
                      >
                        {calendarEvent.title}
                      </small>
                    )}
                    {calendarEvents.some((event) => event.title === "Monday Off") && (
                      <small className="vip-week-event-name" title="Monday Off · Monthly Result" style={{ color: "#b45309", fontWeight: 800 }}>× OFF · Monthly Result</small>
                    )}
                    {isManagedAttendanceDate ? (
                      <b className="vip-managed-attendance-marker" title="Managed Attendance">↻</b>
                    ) : holidayEmoji && status && (
                      <b className="vip-week-holiday-marker" title={calendarEvent?.title}>
                        {holidayEmoji}
                      </b>
                    )}
                    {hasExtra && <i title="Extra Class">★</i>}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="vip-mobile-panel vip-mobile-recent-panel">
            <div className="vip-recent-topline">
              <div className="vip-calendar-title-block">
                <span className="vip-panel-icon vip-clock-icon">◷</span>
                <div>
                  <h2>Recent Attendance</h2>
                  <p>All attendance records, newest first</p>
                </div>
              </div>

              <Link className="vip-view-all-link" href="/student/attendance-history">
                View All ›
              </Link>
            </div>

            {unifiedAttendance.length === 0 ? (
              <div className="vip-mobile-empty">No attendance records yet.</div>
            ) : (
              <div className="vip-recent-list">
                {unifiedAttendance.slice(0, 5).map((record) => {
                  const recordDate = new Date(
                    record.attendance_date + "T00:00:00"
                  );
                  const recordStatus = String(
                    record.status || ""
                  )
                    .trim()
                    .toUpperCase();
                  const presentRecord = isPresent(recordStatus);
                  const extraRecord = record.attendance_type === "extra";

                  return (
                    <article
                      className="vip-recent-row"
                      key={record.id}
                    >
                      <div className="vip-recent-date">
                        <strong>{recordDate.getDate()}</strong>
                        <span>
                          {recordDate.toLocaleDateString(
                            "en-IN",
                            { month: "short" }
                          )}
                        </span>
                      </div>

                      <div className="vip-recent-copy">
                        <strong>
                          {recordDate.toLocaleDateString(
                            "en-IN",
                            { weekday: "long" }
                          )}
                        </strong>
                        <span>
                          {extraRecord && (
                            <b className="vip-recent-extra">★ EXTRA</b>
                          )}
                          {record.subject ||
                            (extraRecord
                              ? "Extra Class"
                              : "Regular Class")}
                          {record.class_time
                            ? " • " + formatTime(record.class_time)
                            : ""}
                        </span>
                      </div>

                      <div
                        className={
                          "vip-recent-status " +
                          (presentRecord
                            ? "is-present"
                            : "is-absent")
                        }
                      >
                        <b>{presentRecord ? "✓" : "×"}</b>
                        {presentRecord ? "Present" : "Absent"}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {extraClassRecords.length > 0 && (
            <section className="vip-mobile-extra-strip">
              <strong>Extra Classes</strong>
              <span>
                {extraClassRecords.length} records • {extraPresent} Present • {extraAbsent} Absent
              </span>
            </section>
          )}

          {error && (
            <div className="vip-mobile-error">{error}</div>
          )}

          <nav className="vip-mobile-bottom-nav" aria-label="Student navigation">
            <Link href="/student/dashboard">⌂<span>Home</span></Link>
            <a className="active" href="#attendance-top">▣<span>Attendance</span></a>
            <Link href="/student/announcements">★<span>Notice</span></Link>
            <Link href="/student/profile">◉<span>Profile</span></Link>
          </nav>
        </section>

        {/* HEADER */}

        <header style={styles.header}>
          <div>
            <div style={styles.smallTitle}>
              STUDENT PORTAL
            </div>

            <h1 style={styles.title}>
              Attendance
            </h1>

            <p style={styles.subtitle}>
              View your complete attendance record
            </p>
          </div>

          <div style={styles.headerButtons}>
            <Link
              href="/student/dashboard"
              style={styles.backButton}
            >
              Back to Dashboard
            </Link>

            <button
              type="button"
              onClick={logout}
              style={styles.logoutButton}
            >
              Logout
            </button>
          </div>
        </header>

        {/* STUDENT INFO */}

        <section className="student-attendance-profile-card" style={styles.studentCard}>
          <div style={styles.avatar}>
            🎓
          </div>

          <div style={styles.studentInfo}>
            <span style={styles.profileBadge}>
              STUDENT
            </span>

            <h2 style={styles.studentName}>
              {student?.student_name ||
                student?.student_username ||
                "Student"}
            </h2>

            <p style={styles.username}>
              Username:{" "}
              {student?.student_username || "—"}
            </p>

            <p style={styles.studentId}>
              Student ID: {student?.id ?? "—"}
            </p>
          </div>
        </section>

        {/* ERROR */}

        {error && (
          <div style={styles.error}>
            <strong>⚠️ Attendance Error</strong>
            <div style={styles.errorText}>
              {error}
            </div>
          </div>
        )}

        {/* SUMMARY */}

        <section style={styles.statsGrid}>
          <div style={styles.statCard}>
            <div style={styles.statIcon}>
              TC
            </div>

            <div>
              <p style={styles.statLabel}>
                Total Classes
              </p>

              <h2 style={styles.statValue}>
                {totalClasses}
              </h2>

              <small style={styles.statSmall}>
                Regular {regularTotal} + Extra{" "}
                {extraTotal}
              </small>
            </div>
          </div>

          <div style={styles.statCard}>
            <div
              style={{
                ...styles.statIcon,
                background: "#dcfce7",
                color: "#166534",
              }}
            >
              P
            </div>

            <div>
              <p style={styles.statLabel}>
                Present
              </p>

              <h2
                style={{
                  ...styles.statValue,
                  color: "#16a34a",
                }}
              >
                {present}
              </h2>

              <small style={styles.statSmall}>
                {regularPresent} regular +{" "}
                {extraPresent} extra
              </small>
            </div>
          </div>

          <div style={styles.statCard}>
            <div
              style={{
                ...styles.statIcon,
                background: "#fee2e2",
                color: "#991b1b",
              }}
            >
              A
            </div>

            <div>
              <p style={styles.statLabel}>
                Absent
              </p>

              <h2
                style={{
                  ...styles.statValue,
                  color: "#dc2626",
                }}
              >
                {absent}
              </h2>

              <small style={styles.statSmall}>
                {regularAbsent} regular +{" "}
                {extraAbsent} extra
              </small>
            </div>
          </div>

          <div style={styles.statCard}>
            <div
              style={{
                ...styles.statIcon,
                background:
                  percentage >= 75
                    ? "#dcfce7"
                    : "#fee2e2",
                color:
                  percentage >= 75
                    ? "#166534"
                    : "#991b1b",
              }}
            >
              %
            </div>

            <div>
              <p style={styles.statLabel}>
                Attendance %
              </p>

              <h2
                style={{
                  ...styles.statValue,
                  color:
                    percentage >= 75
                      ? "#16a34a"
                      : "#dc2626",
                }}
              >
                {percentage}%
              </h2>

              <small style={styles.statSmall}>
                Including Extra Classes
              </small>
            </div>
          </div>
        </section>

        {/* EXTRA CLASS SUMMARY */}

        <section
          style={{
            ...styles.card,
            border:
              extraTotal > 0
                ? "1px solid #f9a8d4"
                : "1px solid #e2e8f0",
            background:
              extraTotal > 0
                ? "linear-gradient(135deg,#fff7ed,#fdf2f8)"
                : "#ffffff",
          }}
        >
          <div style={styles.extraHeader}>
            <div style={styles.extraIcon}>
              ⭐
            </div>

            <div style={styles.extraInfo}>
              <h2 style={styles.sectionTitle}>
                Extra Class Attendance
              </h2>

              <p style={styles.sectionSubtitle}>
                Attendance marked by your teacher
                for additional classes
              </p>
            </div>

            <strong
              style={{
                color: "#db2777",
                fontSize: "24px",
                whiteSpace: "nowrap",
              }}
            >
              {extraPercentage}%
            </strong>
          </div>

          <div style={styles.extraStatsGrid}>
            <div style={styles.extraStatBox}>
              <span>EXTRA CLASSES</span>
              <strong>{extraTotal}</strong>
            </div>

            <div
              style={{
                ...styles.extraStatBox,
                background: "#f0fdf4",
              }}
            >
              <span>PRESENT</span>
              <strong
                style={{ color: "#16a34a" }}
              >
                {extraPresent}
              </strong>
            </div>

            <div
              style={{
                ...styles.extraStatBox,
                background: "#fef2f2",
              }}
            >
              <span>ABSENT</span>
              <strong
                style={{ color: "#dc2626" }}
              >
                {extraAbsent}
              </strong>
            </div>
          </div>

          {extraTotal === 0 && !error && (
            <div style={styles.extraEmpty}>
              <strong>
                No Extra Class Attendance Found
              </strong>

              <p>
                Extra Class attendance will appear
                here after your teacher uploads and
                marks it for you.
              </p>
            </div>
          )}
        </section>

        {/* ATTENDANCE PROGRESS */}

        <section style={styles.card}>
          <div style={styles.progressHeader}>
            <div>
              <h2 style={styles.sectionTitle}>
                Attendance Overview
              </h2>

              <p style={styles.sectionSubtitle}>
                Your current attendance percentage
                including Extra Classes
              </p>
            </div>

            <strong
              style={{
                color:
                  percentage >= 75
                    ? "#16a34a"
                    : "#dc2626",
                fontSize: "22px",
              }}
            >
              {percentage}%
            </strong>
          </div>

          <div style={styles.progressBackground}>
            <div
              style={{
                ...styles.progressBar,
                width: `${Math.min(
                  percentage,
                  100
                )}%`,
                background:
                  percentage >= 75
                    ? "#16a34a"
                    : "#dc2626",
              }}
            />
          </div>

          <div style={styles.progressMessage}>
            {percentage >= 75
              ? "Your attendance is good."
              : "Your attendance is below 75%. Try to attend more classes."}
          </div>
        </section>

        {/* ATTENDANCE RECORDS */}

        <section style={styles.card}>
          <div style={styles.historyHeader}>
            <div>
              <h2 style={styles.sectionTitle}>
                Attendance Records
              </h2>

              <p style={styles.sectionSubtitle}>
                Regular + Extra Class attendance
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadAttendance()}
              style={styles.refreshButton}
              disabled={refreshing}
            >
              {refreshing
                ? "Refreshing..."
                : "Refresh"}
            </button>
          </div>

          {unifiedAttendance.length === 0 ? (
            <div style={styles.empty}>
              <div style={styles.emptyIcon}>
                📅
              </div>

              <h3 style={styles.emptyTitle}>
                No Attendance Records
              </h3>

              <p style={styles.emptyText}>
                Your attendance records will
                appear here once your teacher
                marks attendance.
              </p>
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>#</th>

                    <th style={styles.th}>
                      Date
                    </th>

                    <th style={styles.th}>
                      Day
                    </th>

                    <th style={styles.th}>
                      Type
                    </th>

                    <th style={styles.th}>
                      Details
                    </th>

                    <th style={styles.th}>
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {unifiedAttendance.map(
                    (record, index) => {
                      const date = new Date(
                        `${record.attendance_date}T00:00:00`
                      );

                      const isExtra =
                        record.attendance_type ===
                        "extra";

                      const recordStatus =
                        String(
                          record.status || ""
                        )
                          .trim()
                          .toUpperCase();

                      return (
                        <tr
                          key={record.id}
                          style={
                            isExtra
                              ? styles.extraRow
                              : undefined
                          }
                        >
                          <td style={styles.td}>
                            {index + 1}
                          </td>

                          <td style={styles.td}>
                            <strong>
                              {formatDate(
                                record.attendance_date
                              )}
                            </strong>
                          </td>

                          <td style={styles.td}>
                            {date.toLocaleDateString(
                              "en-IN",
                              {
                                weekday: "long",
                              }
                            )}
                          </td>

                          <td style={styles.td}>
                            {isExtra ? (
                              <span
                                style={
                                  styles.extraBadge
                                }
                              >
                                {getManagedAttendanceDate(record.remarks)
                                  ? "↻ MANAGED EXTRA"
                                  : "⭐ EXTRA"}
                              </span>
                            ) : (
                              <span
                                style={
                                  styles.regularBadge
                                }
                              >
                                REGULAR
                              </span>
                            )}
                          </td>

                          <td style={styles.td}>
                            {isExtra ? (
                              <div
                                style={
                                  styles.details
                                }
                              >
                                <strong
                                  style={{
                                    color:
                                      "#9d174d",
                                  }}
                                >
                                  {record.subject ||
                                    "Extra Class"}
                                </strong>

                                {record.topic && (
                                  <span>
                                    Topic:{" "}
                                    {
                                      record.topic
                                    }
                                  </span>
                                )}

                                {record.class_time && (
                                  <span>
                                    🕐{" "}
                                    {formatTime(
                                      record.class_time
                                    )}
                                  </span>
                                )}

                                {getVisibleManagedAttendanceRemarks(record.remarks) && (
                                  <span>
                                    Remark:{" "}
                                    {
                                      getVisibleManagedAttendanceRemarks(record.remarks)
                                    }
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span
                                style={{
                                  color:
                                    "#64748b",
                                }}
                              >
                                Regular Class
                              </span>
                            )}
                          </td>

                          <td style={styles.td}>
                            <span
                              style={{
                                ...styles.badge,
                                ...getStatusStyle(
                                  recordStatus,
                                  isExtra
                                ),
                              }}
                            >
                              {isExtra
                                ? (isPresent(recordStatus) ? "P" : "A")
                                : <>{isPresent(recordStatus) && "✓ "}{isAbsent(recordStatus) && "✕ "}{record.status}</>}
                            </span>
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* EXTRA CLASS DETAILS */}

        {extraClassRecords.length > 0 && (
          <section
            style={{
              ...styles.card,
              border: "1px solid #f9a8d4",
            }}
          >
            <div style={styles.historyHeader}>
              <div>
                <h2 style={styles.sectionTitle}>
                  ⭐ Extra Class Details
                </h2>

                <p style={styles.sectionSubtitle}>
                  Complete Extra Class attendance
                  uploaded by your teacher
                </p>
              </div>

              <span
                style={{
                  ...styles.extraBadge,
                  fontSize: "11px",
                  padding: "8px 12px",
                }}
              >
                {extraClassRecords.length} Records
              </span>
            </div>

            <div style={styles.extraCards}>
              {extraClassRecords.map((record) => (
                <article
                  key={`extra-detail-${record.id}`}
                  style={styles.extraCard}
                >
                  <div
                    style={
                      styles.extraCardHeader
                    }
                  >
                    <div>
                      <span
                        style={
                          styles.extraSmallLabel
                        }
                      >
                        {getManagedAttendanceDate(record.remarks)
                          ? "↻ MANAGED EXTRA CLASS"
                          : "⭐ EXTRA CLASS"}
                      </span>

                      <h3
                        style={
                          styles.extraCardTitle
                        }
                      >
                        {record.subject ||
                          "Extra Class"}
                      </h3>
                    </div>

                    <span
                      style={{
                        ...styles.badge,
                        ...getStatusStyle(
                          record.status,
                          true
                        ),
                      }}
                    >
                      {isPresent(record.status) ? "P" : isAbsent(record.status) ? "A" : record.status}
                    </span>
                  </div>

                  <div
                    style={
                      styles.extraCardGrid
                    }
                  >
                    <div>
                      <span>DATE</span>
                      <strong>
                        {formatDate(getEffectiveAttendanceDate(record.extra_class_date, record.remarks))}
                        {getManagedAttendanceDate(record.remarks) && <small style={{ display: "block", color: "#64748b", fontWeight: 600 }}>Class held {formatDate(record.extra_class_date)}</small>}
                      </strong>
                    </div>

                    <div>
                      <span>DAY</span>
                      <strong>
                        {getDayName(getEffectiveAttendanceDate(record.extra_class_date, record.remarks))}
                      </strong>
                    </div>

                    <div>
                      <span>TIME</span>
                      <strong>
                        {formatTime(
                          record.class_time
                        ) || "—"}
                      </strong>
                    </div>

                    <div>
                      <span>TOPIC</span>
                      <strong>
                        {record.topic || "—"}
                      </strong>
                    </div>
                  </div>

                  {getVisibleManagedAttendanceRemarks(record.remarks) && (
                    <div
                      style={
                        styles.remarksBox
                      }
                    >
                      <span>
                        REMARKS
                      </span>

                      <p>
                        {getVisibleManagedAttendanceRemarks(record.remarks)}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* FOOTER */}

        <footer style={styles.footer}>
          <strong>Attendance Portal</strong>

          <span>
            Student Attendance - 2026
          </span>
        </footer>
      </div>

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        html,
        body {
          margin: 0;
          padding: 0;
          width: 100%;
          max-width: 100%;
          overflow-x: hidden;
        }

        body {
          min-width: 0;
        }

        button,
        input,
        select {
          font: inherit;
        }

        button {
          -webkit-tap-highlight-color: transparent;
        }

        @media (max-width: 800px) {
          .attendance-page-table {
            min-width: 850px;
          }
        }

        @media (max-width: 600px) {
          .student-attendance-page {
            padding: 10px !important;
          }

          .student-attendance-header {
            padding: 16px !important;
          }

          .student-attendance-header
            h1 {
            font-size: 24px !important;
          }

          .student-card-mobile {
            padding: 17px !important;
          }

          .stats-grid-mobile {
            grid-template-columns: 1fr 1fr !important;
          }

          .attendance-card-mobile {
            padding: 16px !important;
          }

          .history-header-mobile {
            align-items: flex-start !important;
            flex-direction: column !important;
          }

          .refresh-mobile {
            width: 100%;
          }

          .extra-header-mobile {
            align-items: flex-start !important;
          }
        }

        @media (max-width: 430px) {
          .student-attendance-page {
            padding: 7px !important;
          }

          .student-attendance-header
            > div:last-child {
            width: 100%;
            display: flex;
          }

          .student-attendance-header
            a,
          .student-attendance-header
            button {
            flex: 1;
          }

          .stats-grid-mobile {
            grid-template-columns: 1fr !important;
          }

          .extra-stats-mobile {
            grid-template-columns: 1fr !important;
          }

          .extra-card-grid-mobile {
            grid-template-columns: 1fr 1fr !important;
          }
        }        /* RACER STUDENT MY ATTENDANCE VIP FINAL CSS 2026-09-29 */
        .student-attendance-vip-mobile-shell { display: none; }

        @media (max-width: 640px) {
          html, body { background: #f5f8fd !important; }
          .student-attendance-vip-container {
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 0 92px !important;
          }
          .student-attendance-vip-container > *:not(.student-attendance-vip-mobile-shell) {
            display: none !important;
          }

          .student-attendance-vip-mobile-shell {
            display: block !important;
            width: 100%;
            min-height: 100vh;
            color: #10296d;
            font-family: inherit;
          }

          .student-attendance-vip-mobile-header {
            position: sticky;
            top: 0;
            z-index: 60;
            display: flex;
            align-items: center;
            gap: 10px;
            width: 100%;
            padding: 11px 12px;
            background: linear-gradient(90deg, #0759bc, #2a53e8);
            box-shadow: 0 6px 18px rgba(25, 75, 165, .18);
          }
          .vip-mobile-avatar {
            width: 42px;
            height: 42px;
            min-width: 42px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            background: #fff;
            color: #1666c5;
            font-size: 18px;
            font-weight: 900;
            box-shadow: 0 4px 10px rgba(0,0,0,.12);
          }
          .vip-mobile-header-copy {
            min-width: 0;
            flex: 1;
            display: flex;
            flex-direction: column;
          }
          .vip-mobile-header-copy strong {
            color: #fff;
            font-size: 13px;
            line-height: 1.05;
            letter-spacing: .3px;
          }
          .vip-mobile-header-copy span {
            color: rgba(255,255,255,.92);
            font-size: 8px;
            font-weight: 700;
            margin-top: 3px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .vip-mobile-bell {
            width: 42px;
            height: 42px;
            min-width: 42px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            border: 1px solid rgba(255,255,255,.28);
            background: rgba(255,255,255,.12);
            color: #fff;
            text-decoration: none;
            font-size: 18px;
          }
          .vip-mobile-logout {
            border: 0;
            border-radius: 12px;
            background: #fff;
            color: #1158b4;
            padding: 11px 13px;
            font-size: 9px;
            font-weight: 900;
          }

          .vip-mobile-hero {
            margin: 16px 18px 0;
            padding: 18px 16px;
            min-height: 150px;
            border-radius: 22px;
            overflow: hidden;
            position: relative;
            display: flex;
            align-items: center;
            gap: 14px;
            background: linear-gradient(135deg, #0f63ce 0%, #2b59ed 58%, #4b52ee 100%);
            box-shadow: 0 12px 28px rgba(43, 83, 212, .2);
            color: #fff;
          }
          .vip-mobile-hero::before,
          .vip-mobile-hero::after {
            content: '';
            position: absolute;
            border-radius: 50%;
            background: rgba(255,255,255,.08);
          }
          .vip-mobile-hero::before {
            width: 250px;
            height: 250px;
            top: -155px;
            left: 135px;
          }
          .vip-mobile-hero::after {
            width: 230px;
            height: 230px;
            right: -95px;
            bottom: -150px;
          }
          .vip-mobile-hero-icon {
            width: 74px;
            height: 74px;
            min-width: 74px;
            border-radius: 18px;
            display: grid;
            place-items: center;
            background: rgba(255,255,255,.92);
            color: #1266cb;
            font-size: 30px;
            z-index: 1;
          }
          .vip-mobile-hero-copy {
            min-width: 0;
            z-index: 1;
          }
          .vip-mobile-hero-copy > span {
            font-size: 8px;
            font-weight: 900;
            letter-spacing: 1px;
            opacity: .95;
          }
          .vip-mobile-hero-copy h1 {
            margin: 5px 0 6px;
            font-size: 23px;
            line-height: 1;
            color: #fff;
          }
          .vip-mobile-hero-copy p {
            margin: 0;
            max-width: 250px;
            font-size: 11px;
            line-height: 1.35;
            color: rgba(255,255,255,.94);
          }
          .vip-mobile-active-pill {
            margin-left: auto;
            min-width: 125px;
            max-width: 145px;
            padding: 11px 12px;
            border-radius: 17px;
            border: 1px solid rgba(255,255,255,.25);
            background: rgba(255,255,255,.09);
            backdrop-filter: blur(4px);
            z-index: 1;
            position: relative;
          }
          .vip-mobile-active-pill i {
            display: inline-block;
            width: 9px;
            height: 9px;
            border-radius: 50%;
            background: #32df8a;
            margin-right: 6px;
            box-shadow: 0 0 0 4px rgba(50,223,138,.14);
          }
          .vip-mobile-active-pill strong {
            color: #fff;
            font-size: 10px;
            line-height: 1.05;
          }
          .vip-mobile-active-pill small {
            display: block;
            margin-left: 15px;
            margin-top: 3px;
            font-size: 7px;
            color: rgba(255,255,255,.92);
          }

          .vip-mobile-stats-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0,1fr));
            gap: 10px;
            margin: 12px 18px 0;
          }
          .vip-mobile-stat {
            min-height: 116px;
            padding: 14px;
            border-radius: 20px;
            border: 1px solid rgba(255,255,255,.85);
            box-shadow: 0 8px 22px rgba(35,67,125,.06);
            background: #fff;
          }
          .vip-mobile-stat .vip-stat-icon {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            font-size: 20px;
            font-weight: 900;
            margin-bottom: 8px;
          }
          .vip-mobile-stat strong {
            display: block;
            font-size: 27px;
            line-height: 1;
            margin-bottom: 6px;
            color: #10296d;
          }
          .vip-mobile-stat span {
            display: block;
            font-size: 12px;
            font-weight: 800;
            color: #111827;
          }
          .vip-mobile-stat small {
            display: block;
            margin-top: 6px;
            font-size: 9px;
            color: #6b7ea8;
          }
          .vip-stat-present { background: linear-gradient(135deg,#e9fff5,#dff9f1); }
          .vip-stat-present .vip-stat-icon { background: #28d693; color: #fff; }
          .vip-stat-present strong { color: #166a48; }
          .vip-stat-absent { background: linear-gradient(135deg,#fff0f4,#ffe8ed); }
          .vip-stat-absent .vip-stat-icon { background: #ff4f61; color: #fff; }
          .vip-stat-absent strong { color: #8f1d2a; }
          .vip-stat-rate { background: linear-gradient(135deg,#eff6ff,#e6f0ff); }
          .vip-stat-rate .vip-stat-icon { background: #dbeafe; color: #0e63cb; }
          .vip-stat-rate strong { color: #153d8f; }
          .vip-stat-days { background: linear-gradient(135deg,#f5f1ff,#eeeaff); }
          .vip-stat-days .vip-stat-icon { background: #dfd5ff; color: #5a43dd; }
          .vip-stat-days strong { color: #2f267b; }

          .vip-mobile-panel {
            margin: 12px 18px 0;
            padding: 16px;
            background: #fff;
            border: 1px solid #e2eaf7;
            border-radius: 22px;
            box-shadow: 0 8px 22px rgba(35,67,125,.05);
          }
          .vip-panel-heading {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
          }
          .vip-panel-heading > div {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
          }
          .vip-panel-icon {
            width: 38px;
            height: 38px;
            min-width: 38px;
            border-radius: 50%;
            background: #def7ef;
            color: #1e71cb;
            display: grid;
            place-items: center;
            font-size: 18px;
          }
          .vip-panel-heading h2 {
            margin: 0;
            font-size: 17px;
            line-height: 1.05;
            color: #0d2363;
          }
          .vip-panel-heading p {
            margin: 4px 0 0;
            font-size: 9px;
            color: #62759d;
          }
          .vip-panel-heading > strong {
            font-size: 11px;
            color: #10296d;
            white-space: nowrap;
          }
          .vip-panel-heading > button {
            border: 0;
            background: #edf5ff;
            color: #0e5ec6;
            border-radius: 20px;
            padding: 8px 10px;
            font-size: 9px;
            font-weight: 900;
            white-space: nowrap;
          }

          .vip-week-grid {
            display: grid;
            grid-template-columns: repeat(7, minmax(0,1fr));
            gap: 7px;
            margin-top: 16px;
          }
          .vip-week-day {
            position: relative;
            min-width: 0;
            padding: 12px 4px;
            border-radius: 13px;
            text-align: center;
            background: #effcf8;
            color: #11685d;
          }
          .vip-week-day span {
            display: block;
            font-size: 9px;
            font-weight: 800;
          }
          .vip-week-day strong {
            display: block;
            margin-top: 5px;
            font-size: 13px;
            color: #18264c;
          }
          .vip-week-day em {
            display: grid;
            place-items: center;
            width: 27px;
            height: 27px;
            margin: 8px auto 0;
            border-radius: 50%;
            background: #20cb89;
            color: #fff;
            font-size: 11px;
            font-style: normal;
            font-weight: 900;
          }
          .vip-week-day.is-absent { background: #fff1f3; color: #903244; }
          .vip-week-day.is-absent em { background: #ff586b; }
          .vip-week-day.is-off-day { background: #fff8e9; color: #8c5700; border-color: #f4d99c; }
          .vip-week-day.is-off-day em { display: flex !important; width: auto !important; min-width: 35px !important; height: 19px !important; padding: 0 5px !important; align-items: center; justify-content: center; gap: 2px; background: linear-gradient(135deg,#ffe49a,#ffc94f) !important; color: #765000 !important; border: 1px solid #e6ad2e; border-radius: 999px !important; font-size: 7px !important; }
          .vip-week-day.is-managed-attendance { background: #e7f5ff; color: #145b86; border-color: #9ad5fb; }
          .vip-week-day.is-managed-attendance em { background: #bce7ff; color: #075985; }
          .vip-week-day.is-managed-attendance.is-present em { background: #20cb89; color: #fff; }
          .vip-week-day.is-managed-attendance.is-absent em { background: #ff586b; color: #fff; }
          .vip-managed-attendance-marker { position: absolute; top: 29px; left: 50%; z-index: 3; display: grid; width: 10px; height: 10px; place-items: center; transform: translateX(-13px); border: 1px solid #7dc8f2; border-radius: 50%; background: #fff; color: #0873a8; font-size: 8px; font-weight: 900; line-height: 1; }
          .vip-week-event-name.is-managed-attendance-label { color: #075985; font-weight: 900; }
          .vip-off-cross { color: #e53935; font-size: 11px; font-weight: 1000; line-height: 1; }
          .vip-week-day.is-holiday-day { background: #fff8f1; color: #8c5700; border-color: #f4d8b8; }
          .vip-week-day.is-holiday-day em { background: #fff; color: #805000; }
          .vip-week-event-name { display: block; width: 100%; margin-top: 3px; overflow: hidden; color: #6b7280; font-size: 6px; font-weight: 700; line-height: 1.1; text-overflow: ellipsis; white-space: nowrap; }
          .vip-week-day.is-present .vip-week-event-name.has-attendance { color: #087d59; font-weight: 900; }
          .vip-week-day.is-absent .vip-week-event-name.has-attendance { color: #bd3047; font-weight: 900; }
          .vip-week-holiday-marker { position: absolute; top: 29px; left: 50%; z-index: 3; display: grid; width: 10px; height: 10px; place-items: center; transform: translateX(-13px); border: 1px solid #e7c5a1; border-radius: 50%; background: #fff; font-size: 7px; line-height: 1; }
          .vip-week-day.is-empty { background: #f3f7fd; color: #7184a7; }
          .vip-week-day.is-empty em { background: #d9e2f0; color: #7184a7; }

          .vip-mobile-recent-panel { padding-bottom: 14px; }
          .vip-clock-icon { background: #edf5ff; }
          .vip-recent-list {
            margin-top: 12px;
            display: grid;
            gap: 7px;
          }
          .vip-recent-row {
            display: grid;
            grid-template-columns: 44px minmax(0,1fr) auto;
            gap: 10px;
            align-items: center;
            padding: 10px;
            border: 1px solid #e4ecf8;
            border-radius: 14px;
            background: #fbfdff;
          }
          .vip-recent-date {
            width: 44px;
            height: 44px;
            border-radius: 12px;
            background: #edf5ff;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
          }
          .vip-recent-date strong {
            font-size: 17px;
            line-height: 1;
            color: #16489e;
          }
          .vip-recent-date span {
            margin-top: 2px;
            font-size: 8px;
            font-weight: 800;
            color: #647aa7;
            text-transform: uppercase;
          }
          .vip-recent-copy { min-width: 0; }
          .vip-recent-copy strong {
            display: block;
            font-size: 11px;
            line-height: 1.1;
            color: #132d79;
          }
          .vip-recent-copy span {
            display: block;
            margin-top: 3px;
            font-size: 9px;
            color: #6e83ab;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .vip-recent-status {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 7px 9px;
            border-radius: 999px;
            font-size: 8px;
            font-weight: 900;
            white-space: nowrap;
          }
          .vip-recent-status b {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            font-size: 11px;
          }
          .vip-recent-status.is-present { background: #e1fff3; color: #08a769; }
          .vip-recent-status.is-present b { background: #24cc8b; color: #fff; }
          .vip-recent-status.is-absent { background: #ffe9ee; color: #cf2942; }
          .vip-recent-status.is-absent b { background: #ff586b; color: #fff; }
          .vip-mobile-empty {
            padding: 18px 4px 6px;
            text-align: center;
            color: #7385a8;
            font-size: 10px;
          }
          .vip-mobile-extra-strip,
          .vip-mobile-error {
            margin: 12px 18px 0;
            border-radius: 15px;
            padding: 11px 13px;
          }
          .vip-mobile-extra-strip {
            background: linear-gradient(135deg,#fff6eb,#fff0fa);
            border: 1px solid #f4d0e1;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
          }
          .vip-mobile-extra-strip strong { font-size: 11px; color: #8f315d; }
          .vip-mobile-extra-strip span { font-size: 8px; color: #9c6a84; text-align: right; }
          .vip-mobile-error {
            background: #fff0f0;
            border: 1px solid #ffd1d1;
            color: #b02121;
            font-size: 9px;
          }

          .vip-mobile-bottom-nav {
            position: fixed;
            left: 8px;
            right: 8px;
            bottom: 8px;
            z-index: 70;
            display: grid;
            grid-template-columns: repeat(4,1fr);
            gap: 4px;
            padding: 9px 8px;
            border: 1px solid #dce6f4;
            border-radius: 22px;
            background: rgba(255,255,255,.97);
            box-shadow: 0 12px 30px rgba(30,55,95,.14);
            backdrop-filter: blur(12px);
          }
          .vip-mobile-bottom-nav a {
            text-decoration: none;
            color: #7585a1;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-direction: column;
            gap: 3px;
            font-size: 15px;
            font-weight: 900;
            padding: 5px 2px;
          }
          .vip-mobile-bottom-nav a span {
            font-size: 8px;
            line-height: 1;
            font-weight: 800;
          }
          .vip-mobile-bottom-nav a.active { color: #0f65cf; }

          @media (max-width: 420px) {
            .student-attendance-vip-mobile-header {
              padding-left: 9px;
              padding-right: 9px;
              gap: 7px;
            }
            .vip-mobile-avatar,
            .vip-mobile-bell {
              width: 38px;
              height: 38px;
              min-width: 38px;
            }
            .vip-mobile-header-copy strong { font-size: 11px; }
            .vip-mobile-header-copy span { font-size: 7px; }
            .vip-mobile-logout { padding: 10px 10px; font-size: 8px; }
            .vip-mobile-hero {
              margin-left: 12px;
              margin-right: 12px;
              padding: 15px 12px;
              gap: 10px;
            }
            .vip-mobile-hero-icon {
              width: 58px;
              height: 58px;
              min-width: 58px;
              font-size: 24px;
            }
            .vip-mobile-hero-copy h1 { font-size: 20px; }
            .vip-mobile-hero-copy p { font-size: 9px; }
            .vip-mobile-active-pill { min-width: 102px; padding: 9px; }
            .vip-mobile-active-pill strong { font-size: 8px; }
            .vip-mobile-active-pill small { font-size: 6px; }
            .vip-mobile-stats-grid,
            .vip-mobile-panel,
            .vip-mobile-extra-strip,
            .vip-mobile-error {
              margin-left: 12px;
              margin-right: 12px;
            }
            .vip-mobile-stat { min-height: 106px; padding: 11px; }
            .vip-mobile-stat strong { font-size: 24px; }
            .vip-mobile-stat span { font-size: 11px; }
            .vip-week-grid { gap: 4px; }
            .vip-week-day { padding: 9px 2px; }
            .vip-week-day span { font-size: 8px; }
            .vip-week-day strong { font-size: 12px; }
            .vip-recent-row { grid-template-columns: 38px minmax(0,1fr) auto; }
            .vip-recent-date { width: 38px; height: 38px; }
            .vip-recent-date strong { font-size: 15px; }
            .vip-recent-status { padding: 6px 7px; font-size: 7px; }
            .vip-recent-status b { width: 16px; height: 16px; }
          }
        }
        /* RACER MY ATTENDANCE MOBILE TIGHTEN 2026-09-29 */

          /* Tight mobile layout: the global Student header remains at the top. */
          .student-attendance-vip-mobile-header { display: none !important; }
          .vip-mobile-hero { margin-top: 6px !important; }

          .vip-mobile-stats-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            gap: 6px !important;
            margin: 8px 8px 0 !important;
          }
          .vip-mobile-stat {
            min-width: 0 !important;
            min-height: 78px !important;
            padding: 8px 5px !important;
            border-radius: 14px !important;
            text-align: center !important;
          }
          .vip-mobile-stat .vip-stat-icon {
            width: 25px !important;
            height: 25px !important;
            margin: 0 auto 4px !important;
            font-size: 14px !important;
          }
          .vip-mobile-stat strong {
            font-size: 17px !important;
            margin-bottom: 2px !important;
          }
          .vip-mobile-stat span {
            display: block !important;
            font-size: 7.5px !important;
            line-height: 1.05 !important;
            font-weight: 900 !important;
          }
          .vip-mobile-stat small {
            display: block !important;
            margin-top: 2px !important;
            font-size: 6px !important;
            line-height: 1.05 !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }

          .vip-mobile-calendar-panel {
            margin: 8px 10px 0 !important;
            padding: 12px !important;
            border-radius: 18px !important;
          }
          .vip-calendar-heading {
            align-items: center !important;
          }
          .vip-calendar-heading h2 {
            font-size: 14px !important;
          }
          .vip-calendar-heading p {
            font-size: 7px !important;
          }
          .vip-calendar-tools {
            display: flex !important;
            align-items: center !important;
            gap: 4px !important;
            min-width: 0 !important;
          }
          .vip-calendar-tools strong {
            font-size: 8px !important;
            white-space: nowrap !important;
          }
          .vip-calendar-tools button {
            width: 24px !important;
            height: 24px !important;
            padding: 0 !important;
            border: 1px solid #dbe6f4 !important;
            border-radius: 50% !important;
            background: #f1f6fd !important;
            color: #155bb1 !important;
            font-size: 17px !important;
            line-height: 1 !important;
            font-weight: 900 !important;
          }
          .vip-calendar-scroll {
            display: flex !important;
            grid-template-columns: none !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            gap: 5px !important;
            margin-top: 10px !important;
            padding-bottom: 4px !important;
            scrollbar-width: none !important;
            -webkit-overflow-scrolling: touch !important;
            scroll-snap-type: x proximity !important;
          }
          .vip-calendar-scroll::-webkit-scrollbar { display: none !important; }
          .vip-calendar-scroll .vip-week-day {
            flex: 0 0 47px !important;
            width: 47px !important;
            min-width: 47px !important;
            padding: 8px 3px !important;
            border-radius: 12px !important;
            scroll-snap-align: center !important;
          }
          .vip-calendar-scroll .vip-week-day span { font-size: 7px !important; }
          .vip-calendar-scroll .vip-week-day strong { font-size: 12px !important; margin-top: 4px !important; }
          .vip-calendar-scroll .vip-week-day em { width: 22px !important; height: 22px !important; margin-top: 5px !important; font-size: 9px !important; }

          .vip-mobile-recent-panel {
            margin: 8px 10px 0 !important;
            padding: 12px !important;
            border-radius: 18px !important;
          }
          .vip-mobile-recent-panel .vip-panel-heading h2 { font-size: 14px !important; }
          .vip-mobile-recent-panel .vip-panel-heading p { font-size: 7px !important; }
          .vip-view-all-link {
            display: inline-flex !important;
            align-items: center !important;
            text-decoration: none !important;
            background: #edf5ff !important;
            color: #0e5ec6 !important;
            border-radius: 18px !important;
            padding: 7px 9px !important;
            font-size: 8px !important;
            font-weight: 900 !important;
            white-space: nowrap !important;
          }
          .vip-recent-list {
            margin-top: 9px !important;
            gap: 6px !important;
          }
          .vip-recent-row {
            padding: 8px !important;
            border-radius: 12px !important;
            grid-template-columns: 38px minmax(0,1fr) auto !important;
            gap: 8px !important;
          }
          .vip-recent-date {
            width: 38px !important;
            height: 38px !important;
            border-radius: 10px !important;
          }
          .vip-recent-date strong { font-size: 15px !important; }
          .vip-recent-copy strong { font-size: 10px !important; }
          .vip-recent-copy span { font-size: 8px !important; }
          .vip-recent-status { padding: 5px 7px !important; font-size: 7px !important; }
          .vip-recent-status b { width: 16px !important; height: 16px !important; font-size: 9px !important; }
          .vip-recent-extra {
            display: inline-block !important;
            margin-right: 4px !important;
            padding: 2px 4px !important;
            border-radius: 5px !important;
            background: #fff1d8 !important;
            color: #a55d00 !important;
            font-size: 6px !important;
            font-weight: 900 !important;
            vertical-align: 1px !important;
          }
          .vip-mobile-extra-strip { display: none !important; }
        /* RACER MY ATTENDANCE CALENDAR + RECENT FIX 2026-09-29 */
        @media (max-width: 640px) {
          .student-attendance-vip-mobile-shell {
            padding-top: 0 !important;
          }

          .vip-mobile-hero {
            margin-top: 4px !important;
            margin-bottom: 7px !important;
          }

          .vip-mobile-calendar-panel,
          .vip-mobile-recent-panel {
            margin-top: 7px !important;
            padding: 10px !important;
            border-radius: 17px !important;
          }

          .vip-calendar-topline,
          .vip-recent-topline {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 7px !important;
            min-width: 0 !important;
          }

          .vip-calendar-title-block {
            display: flex !important;
            align-items: center !important;
            gap: 7px !important;
            min-width: 0 !important;
            flex: 1 1 auto !important;
          }

          .vip-calendar-title-block .vip-panel-icon {
            width: 31px !important;
            height: 31px !important;
            min-width: 31px !important;
            font-size: 14px !important;
          }

          .vip-calendar-title-block h2 {
            margin: 0 !important;
            font-size: 13px !important;
            line-height: 1.05 !important;
            white-space: nowrap !important;
          }

          .vip-calendar-title-block p {
            margin: 2px 0 0 !important;
            font-size: 6.5px !important;
            white-space: nowrap !important;
          }

          .vip-calendar-month-tools {
            display: flex !important;
            align-items: center !important;
            gap: 3px !important;
            flex: 0 0 auto !important;
          }

          .vip-calendar-month-tools button {
            width: 22px !important;
            height: 22px !important;
            min-width: 22px !important;
            padding: 0 !important;
            border: 1px solid #dbe6f4 !important;
            border-radius: 50% !important;
            background: #f1f6fd !important;
            color: #1a5eb5 !important;
            font-size: 16px !important;
            line-height: 1 !important;
            font-weight: 900 !important;
          }

          .vip-calendar-month-select {
            width: 106px !important;
            max-width: 106px !important;
            height: 28px !important;
            padding: 0 5px !important;
            border: 1px solid #d5e3f4 !important;
            border-radius: 9px !important;
            background: #f8fbff !important;
            color: #143a86 !important;
            font-size: 7.5px !important;
            font-weight: 900 !important;
            outline: none !important;
          }

          .vip-calendar-day-strip {
            display: flex !important;
            align-items: stretch !important;
            gap: 5px !important;
            margin-top: 8px !important;
            padding: 1px 1px 4px !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            scrollbar-width: none !important;
            -webkit-overflow-scrolling: touch !important;
            scroll-behavior: smooth !important;
          }

          .vip-calendar-day-strip::-webkit-scrollbar {
            display: none !important;
          }

          .vip-calendar-day {
            flex: 0 0 44px !important;
            width: 44px !important;
            min-width: 44px !important;
            min-height: 67px !important;
            padding: 6px 2px 5px !important;
            border-radius: 11px !important;
            text-align: center !important;
            position: relative !important;
          }

          .vip-calendar-day span {
            display: block !important;
            font-size: 6.5px !important;
            font-weight: 900 !important;
          }

          .vip-calendar-day strong {
            display: block !important;
            margin-top: 3px !important;
            font-size: 11px !important;
            line-height: 1 !important;
          }

          .vip-calendar-day em {
            display: grid !important;
            place-items: center !important;
            width: 19px !important;
            height: 19px !important;
            margin: 5px auto 0 !important;
            border-radius: 50% !important;
            font-size: 8px !important;
            font-style: normal !important;
            font-weight: 900 !important;
          }

          .vip-calendar-day i {
            position: absolute !important;
            top: 3px !important;
            right: 3px !important;
            width: 10px !important;
            height: 10px !important;
            display: grid !important;
            place-items: center !important;
            border-radius: 50% !important;
            background: #fff0d5 !important;
            color: #b56b08 !important;
            font-size: 6px !important;
            font-style: normal !important;
            line-height: 1 !important;
          }

          .vip-recent-list.vip-recent-scroll {
            max-height: 360px !important;
            overflow-y: auto !important;
            overflow-x: hidden !important;
            padding-right: 2px !important;
            scrollbar-width: thin !important;
          }

          .vip-recent-list.vip-recent-scroll::-webkit-scrollbar {
            width: 4px !important;
          }

          .vip-recent-list.vip-recent-scroll::-webkit-scrollbar-thumb {
            background: #c8d7eb !important;
            border-radius: 10px !important;
          }

          .vip-recent-row {
            min-height: 51px !important;
            padding: 6px 7px !important;
            border-radius: 11px !important;
            grid-template-columns: 39px minmax(0,1fr) auto !important;
            gap: 7px !important;
          }

          .vip-recent-date {
            width: 39px !important;
            height: 39px !important;
            border-radius: 10px !important;
          }

          .vip-recent-date strong {
            font-size: 15px !important;
          }

          .vip-recent-date span {
            font-size: 7px !important;
          }

          .vip-recent-copy strong {
            font-size: 9px !important;
            line-height: 1.05 !important;
          }

          .vip-recent-copy span {
            margin-top: 2px !important;
            font-size: 7px !important;
            line-height: 1.05 !important;
          }

          .vip-recent-extra {
            display: inline-block !important;
            margin-right: 3px !important;
            padding: 2px 4px !important;
            border-radius: 4px !important;
            background: #fff1d8 !important;
            color: #a55d00 !important;
            font-size: 5.5px !important;
            font-weight: 900 !important;
            vertical-align: 1px !important;
          }

          .vip-recent-status {
            padding: 5px 7px !important;
            font-size: 6.5px !important;
          }

          .vip-recent-status b {
            width: 15px !important;
            height: 15px !important;
            font-size: 8px !important;
          }

          .vip-view-all-link {
            flex: 0 0 auto !important;
            padding: 6px 8px !important;
            border-radius: 14px !important;
            font-size: 7px !important;
          }
        }
        /* BLUE HERO + ORIGINAL CALENDAR RESTORE 2026-09-29 */
        @media (max-width: 640px) {
          .vip-mobile-hero {
            width: calc(100% - 24px) !important;
            margin: 5px 12px 8px !important;
            min-height: 0 !important;
            height: 178px !important;
            padding: 15px 13px !important;
            display: grid !important;
            grid-template-columns: 56px minmax(0, 1fr) 98px !important;
            align-items: center !important;
            gap: 9px !important;
            border-radius: 26px !important;
            overflow: hidden !important;
          }

          .vip-mobile-hero-icon {
            width: 56px !important;
            height: 56px !important;
            min-width: 56px !important;
            border-radius: 17px !important;
          }

          .vip-mobile-hero-copy {
            min-width: 0 !important;
            overflow: hidden !important;
          }

          .vip-mobile-hero-copy > span {
            display: block !important;
            font-size: 8px !important;
            letter-spacing: 1px !important;
            white-space: nowrap !important;
          }

          .vip-mobile-hero-copy h1 {
            margin: 5px 0 4px !important;
            font-size: 23px !important;
            line-height: 1.05 !important;
            white-space: normal !important;
            word-break: normal !important;
            overflow-wrap: normal !important;
          }

          .vip-mobile-hero-copy p {
            margin: 0 !important;
            max-width: 112px !important;
            font-size: 8px !important;
            line-height: 1.25 !important;
          }

          .vip-mobile-active-pill {
            min-width: 0 !important;
            width: 98px !important;
            padding: 9px 8px !important;
            border-radius: 15px !important;
          }

          .vip-calendar-month-select {
            width: 104px !important;
            min-width: 104px !important;
            height: 30px !important;
            padding: 0 7px !important;
            border: 1px solid #d8e5f4 !important;
            border-radius: 9px !important;
            background: #f8fbff !important;
            color: #16449a !important;
            font-size: 8px !important;
            font-weight: 900 !important;
            outline: none !important;
          }

          .vip-mobile-calendar-panel .vip-panel-heading {
            align-items: center !important;
            gap: 7px !important;
          }

          .vip-week-grid {
            margin-top: 12px !important;
            grid-template-columns: repeat(7, minmax(0, 1fr)) !important;
            gap: 4px !important;
          }

          .vip-week-day {
            min-width: 0 !important;
            min-height: 64px !important;
            padding: 8px 2px !important;
            border-radius: 11px !important;
            position: relative !important;
          }

          .vip-week-day span { font-size: 7px !important; }
          .vip-week-day strong { margin-top: 4px !important; font-size: 12px !important; }
          .vip-week-day em { width: 21px !important; height: 21px !important; margin-top: 5px !important; font-size: 8px !important; }
          .vip-week-day i {
            position: absolute !important;
            top: 3px !important;
            right: 3px !important;
            width: 10px !important;
            height: 10px !important;
            display: grid !important;
            place-items: center !important;
            border-radius: 50% !important;
            background: #fff0d5 !important;
            color: #b56b08 !important;
            font-size: 6px !important;
            font-style: normal !important;
            line-height: 1 !important;
          }

          @media (max-width: 420px) {
            .vip-mobile-hero {
              height: 168px !important;
              grid-template-columns: 52px minmax(0, 1fr) 92px !important;
              gap: 7px !important;
              padding: 13px 10px !important;
            }
            .vip-mobile-hero-icon {
              width: 52px !important;
              height: 52px !important;
              min-width: 52px !important;
            }
            .vip-mobile-hero-copy h1 { font-size: 21px !important; }
            .vip-mobile-active-pill { width: 92px !important; }
            .vip-calendar-month-select { width: 98px !important; min-width: 98px !important; }
            .vip-week-grid { gap: 3px !important; }
            .vip-week-day { min-height: 60px !important; padding: 7px 1px !important; }
            .vip-week-day span { font-size: 6.5px !important; }
            .vip-week-day strong { font-size: 11px !important; }
            .vip-week-day em { width: 19px !important; height: 19px !important; }
          }
        }
        /* FINAL MOBILE ATTENDANCE SWIPE + HERO FIX 2026-09-29 */
        @media (max-width: 640px) {
          /* Blue My Attendance hero: wider middle column so title never breaks vertically. */
          .vip-mobile-hero {
            width: calc(100% - 14px) !important;
            margin: 4px 7px 8px !important;
            height: 176px !important;
            min-height: 176px !important;
            padding: 14px 12px !important;
            display: grid !important;
            grid-template-columns: 54px minmax(120px, 1fr) 88px !important;
            align-items: center !important;
            gap: 8px !important;
            overflow: hidden !important;
          }

          .vip-mobile-hero-icon {
            width: 54px !important;
            height: 54px !important;
            min-width: 54px !important;
          }

          .vip-mobile-hero-copy {
            min-width: 0 !important;
            width: 100% !important;
          }

          .vip-mobile-hero-copy > span {
            white-space: nowrap !important;
            font-size: 8px !important;
          }

          .vip-mobile-hero-copy h1 {
            white-space: nowrap !important;
            word-break: keep-all !important;
            overflow-wrap: normal !important;
            font-size: 22px !important;
            line-height: 1.05 !important;
            letter-spacing: -0.2px !important;
            margin: 5px 0 5px !important;
          }

          .vip-mobile-hero-copy p {
            max-width: 122px !important;
            font-size: 8px !important;
            line-height: 1.25 !important;
          }

          .vip-mobile-active-pill {
            width: 88px !important;
            min-width: 88px !important;
            padding: 8px 7px !important;
            border-radius: 14px !important;
          }

          /* Only seven blocks visible at once; touch swipe reveals older dates. */
          .vip-week-grid {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            gap: 5px !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 1px 2px 4px !important;
            margin-top: 10px !important;
            scroll-behavior: smooth !important;
            scroll-snap-type: x proximity !important;
            -webkit-overflow-scrolling: touch !important;
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
            touch-action: pan-x !important;
          }

          .vip-week-grid::-webkit-scrollbar {
            display: none !important;
            width: 0 !important;
            height: 0 !important;
          }

          .vip-week-day {
            flex: 0 0 calc((100% - 30px) / 7) !important;
            width: calc((100% - 30px) / 7) !important;
            min-width: calc((100% - 30px) / 7) !important;
            max-width: calc((100% - 30px) / 7) !important;
            min-height: 64px !important;
            padding: 8px 2px !important;
            scroll-snap-align: start !important;
            position: relative !important;
          }

          .vip-week-day span { font-size: 7px !important; }
          .vip-week-day strong { margin-top: 4px !important; font-size: 12px !important; }
          .vip-week-day em {
            position: relative !important;
            z-index: 2 !important;
            width: 21px !important;
            height: 21px !important;
            margin-top: 5px !important;
            font-size: 8px !important;
          }

          /* Extra Class star sits directly above the status/P circle. */
          .vip-week-day i {
            position: absolute !important;
            left: 50% !important;
            top: 30px !important;
            right: auto !important;
            transform: translateX(4px) !important;
            z-index: 4 !important;
            width: 11px !important;
            height: 11px !important;
            display: grid !important;
            place-items: center !important;
            border-radius: 50% !important;
            background: #fff7d6 !important;
            border: 1px solid #f6c95b !important;
            color: #b56b08 !important;
            font-size: 6px !important;
            font-style: normal !important;
            line-height: 1 !important;
            box-shadow: 0 1px 3px rgba(0,0,0,.12) !important;
            pointer-events: none !important;
          }
        }

        @media (max-width: 420px) {
          .vip-mobile-hero {
            height: 168px !important;
            min-height: 168px !important;
            grid-template-columns: 50px minmax(112px, 1fr) 82px !important;
            gap: 7px !important;
            padding: 12px 9px !important;
          }

          .vip-mobile-hero-icon {
            width: 50px !important;
            height: 50px !important;
            min-width: 50px !important;
          }

          .vip-mobile-hero-copy h1 {
            font-size: 20px !important;
          }

          .vip-mobile-active-pill {
            width: 82px !important;
            min-width: 82px !important;
          }

          .vip-week-grid { gap: 4px !important; }
          .vip-week-day {
            flex-basis: calc((100% - 24px) / 7) !important;
            width: calc((100% - 24px) / 7) !important;
            min-width: calc((100% - 24px) / 7) !important;
            max-width: calc((100% - 24px) / 7) !important;
            min-height: 61px !important;
            padding: 7px 1px !important;
          }
          .vip-week-day span { font-size: 6.5px !important; }
          .vip-week-day strong { font-size: 11px !important; }
          .vip-week-day em { width: 19px !important; height: 19px !important; }
          .vip-week-day i { top: 29px !important; transform: translateX(4px) !important; }
        }
        /* FINAL MOBILE ATTENDANCE SWIPE + HERO FIX 2026-09-29 */
        @media (max-width: 640px) {
          /* Blue My Attendance hero: wider middle column so title never breaks vertically. */
          .vip-mobile-hero {
            width: calc(100% - 14px) !important;
            margin: 4px 7px 8px !important;
            height: 176px !important;
            min-height: 176px !important;
            padding: 14px 12px !important;
            display: grid !important;
            grid-template-columns: 54px minmax(120px, 1fr) 88px !important;
            align-items: center !important;
            gap: 8px !important;
            overflow: hidden !important;
          }

          .vip-mobile-hero-icon {
            width: 54px !important;
            height: 54px !important;
            min-width: 54px !important;
          }

          .vip-mobile-hero-copy {
            min-width: 0 !important;
            width: 100% !important;
          }

          .vip-mobile-hero-copy > span {
            white-space: nowrap !important;
            font-size: 8px !important;
          }

          .vip-mobile-hero-copy h1 {
            white-space: nowrap !important;
            word-break: keep-all !important;
            overflow-wrap: normal !important;
            font-size: 22px !important;
            line-height: 1.05 !important;
            letter-spacing: -0.2px !important;
            margin: 5px 0 5px !important;
          }

          .vip-mobile-hero-copy p {
            max-width: 122px !important;
            font-size: 8px !important;
            line-height: 1.25 !important;
          }

          .vip-mobile-active-pill {
            width: 88px !important;
            min-width: 88px !important;
            padding: 8px 7px !important;
            border-radius: 14px !important;
          }

          /* Only seven blocks visible at once; touch swipe reveals older dates. */
          .vip-week-grid {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            gap: 5px !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 1px 2px 4px !important;
            margin-top: 10px !important;
            scroll-behavior: smooth !important;
            scroll-snap-type: x proximity !important;
            -webkit-overflow-scrolling: touch !important;
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
            touch-action: pan-x !important;
          }

          .vip-week-grid::-webkit-scrollbar {
            display: none !important;
            width: 0 !important;
            height: 0 !important;
          }

          .vip-week-day {
            flex: 0 0 calc((100% - 30px) / 7) !important;
            width: calc((100% - 30px) / 7) !important;
            min-width: calc((100% - 30px) / 7) !important;
            max-width: calc((100% - 30px) / 7) !important;
            min-height: 64px !important;
            padding: 8px 2px !important;
            scroll-snap-align: start !important;
            position: relative !important;
          }

          .vip-week-day span { font-size: 7px !important; }
          .vip-week-day strong { margin-top: 4px !important; font-size: 12px !important; }
          .vip-week-day em {
            position: relative !important;
            z-index: 2 !important;
            width: 21px !important;
            height: 21px !important;
            margin-top: 5px !important;
            font-size: 8px !important;
          }

          /* Extra Class star sits directly above the status/P circle. */
          .vip-week-day i {
            position: absolute !important;
            left: 50% !important;
            top: 30px !important;
            right: auto !important;
            transform: translateX(4px) !important;
            z-index: 4 !important;
            width: 11px !important;
            height: 11px !important;
            display: grid !important;
            place-items: center !important;
            border-radius: 50% !important;
            background: #fff7d6 !important;
            border: 1px solid #f6c95b !important;
            color: #b56b08 !important;
            font-size: 6px !important;
            font-style: normal !important;
            line-height: 1 !important;
            box-shadow: 0 1px 3px rgba(0,0,0,.12) !important;
            pointer-events: none !important;
          }
        }

        @media (max-width: 420px) {
          .vip-mobile-hero {
            height: 168px !important;
            min-height: 168px !important;
            grid-template-columns: 50px minmax(112px, 1fr) 82px !important;
            gap: 7px !important;
            padding: 12px 9px !important;
          }

          .vip-mobile-hero-icon {
            width: 50px !important;
            height: 50px !important;
            min-width: 50px !important;
          }

          .vip-mobile-hero-copy h1 {
            font-size: 20px !important;
          }

          .vip-mobile-active-pill {
            width: 82px !important;
            min-width: 82px !important;
          }

          .vip-week-grid { gap: 4px !important; }
          .vip-week-day {
            flex-basis: calc((100% - 24px) / 7) !important;
            width: calc((100% - 24px) / 7) !important;
            min-width: calc((100% - 24px) / 7) !important;
            max-width: calc((100% - 24px) / 7) !important;
            min-height: 61px !important;
            padding: 7px 1px !important;
          }
          .vip-week-day span { font-size: 6.5px !important; }
          .vip-week-day strong { font-size: 11px !important; }
          .vip-week-day em { width: 19px !important; height: 19px !important; }
          .vip-week-day i { top: 29px !important; transform: translateX(4px) !important; }
        }






        /* Attendance refresh: compact Racer Academy app styling. */
        @media (max-width: 640px) {
          .student-attendance-vip-mobile-shell { padding: 0 12px 104px !important; gap: 10px !important; }
          .vip-mobile-hero { height: auto !important; min-height: 132px !important; max-height: 148px !important; margin: 4px 0 9px !important; padding: 16px 14px !important; border-radius: 18px !important; background: linear-gradient(125deg,#0b58a5,#0a477f) !important; box-shadow: 0 8px 20px rgba(12,77,145,.16) !important; }
          .vip-mobile-hero-icon { width: 48px !important; height: 48px !important; min-width: 48px !important; border-radius: 14px !important; font-size: 24px !important; color: #0b58a5 !important; }
          .vip-mobile-hero-copy { flex: 1 1 auto !important; }
          .vip-mobile-hero-copy h1 { margin: 4px 0 !important; color: #fff !important; font-size: 19px !important; letter-spacing: -.35px !important; }
          .vip-mobile-hero-copy > span { color: #d8eaff !important; }
          .vip-mobile-hero-copy p { max-width: 220px !important; font-size: 9px !important; line-height: 1.35 !important; }
          .vip-attendance-score { position:relative !important; z-index:2 !important; display:flex !important; width:68px !important; min-width:68px !important; height:68px !important; flex-direction:column !important; align-items:center !important; justify-content:center !important; gap:3px !important; margin-left:auto !important; border:1px solid rgba(255,255,255,.28) !important; border-radius:18px !important; background:rgba(255,255,255,.12) !important; }
          .vip-attendance-score strong { color:#fff !important; font-size:21px !important; line-height:1 !important; }
          .vip-attendance-score span { color:#dbeafe !important; font-size:7px !important; font-weight:900 !important; letter-spacing:.6px !important; }
          .vip-mobile-stats-grid { grid-template-columns: repeat(2,minmax(0,1fr)) !important; gap: 8px !important; margin: 0 0 2px !important; }
          .vip-mobile-stat { min-height: 84px !important; border: 1px solid #dce8f6 !important; border-radius: 15px !important; padding: 9px 11px !important; text-align: left !important; box-shadow: 0 4px 12px rgba(16,57,103,.05) !important; }
          .vip-mobile-stat .vip-stat-icon { width: 28px !important; height: 28px !important; margin: 0 0 7px !important; border-radius: 9px !important; }
          .vip-mobile-stat strong { font-size: 22px !important; line-height: 1 !important; }
          .vip-mobile-stat span { margin-top: 4px !important; font-size: 9px !important; }
          .vip-mobile-stat small { margin-top: 3px !important; font-size: 8px !important; }
          .vip-mobile-calendar-panel, .vip-mobile-recent-panel { margin: 0 !important; padding: 12px !important; border: 1px solid #dce8f6 !important; border-radius: 17px !important; box-shadow: 0 4px 14px rgba(16,57,103,.05) !important; }
          .vip-recent-list.vip-recent-scroll { max-height:none !important; overflow:visible !important; padding-right:0 !important; }
          .vip-panel-heading h2, .vip-calendar-title-block h2 { color: #17365e !important; font-size: 14px !important; }
          .vip-panel-heading p, .vip-calendar-title-block p { color: #75869b !important; font-size: 9px !important; }
          .vip-week-grid { gap: 5px !important; }
          .vip-week-day { position: relative !important; min-height: 62px !important; border: 1px solid #e2ebf5 !important; border-radius: 12px !important; background: #f9fbfe !important; }
          .vip-week-day.is-present { border-color: #b9ecd9 !important; background: #effbf6 !important; }
          .vip-week-day.is-absent { border-color: #f4c9d0 !important; background: #fff5f6 !important; }
          .vip-week-day.is-off-day { border-color: #f4d99c !important; background: #fff8e9 !important; color: #8c5700 !important; }
          .vip-week-day.is-off-day em { display: flex !important; width: auto !important; min-width: 35px !important; height: 19px !important; padding: 0 5px !important; align-items: center !important; justify-content: center !important; gap: 2px !important; border-radius: 999px !important; border: 1px solid #e6ad2e !important; background: linear-gradient(135deg,#ffe49a,#ffc94f) !important; color: #765000 !important; font-size: 7px !important; }
          .vip-week-day.is-managed-attendance { border-color: #9ad5fb !important; background: #e7f5ff !important; color: #145b86 !important; }
          .vip-week-day.is-managed-attendance:not(.is-present):not(.is-absent) em { width: 19px !important; height: 19px !important; background: #bce7ff !important; color: #075985 !important; font-size: 8px !important; }
          .vip-week-day.is-managed-attendance.is-present em { background: #20cb89 !important; color: #fff !important; }
          .vip-week-day.is-managed-attendance.is-absent em { background: #ff586b !important; color: #fff !important; }
          .vip-managed-attendance-marker { position: absolute !important; top: 29px !important; left: 50% !important; z-index: 3 !important; display: grid !important; width: 10px !important; height: 10px !important; place-items: center !important; transform: translateX(-13px) !important; border: 1px solid #7dc8f2 !important; border-radius: 50% !important; background: #fff !important; color: #0873a8 !important; font-size: 8px !important; font-weight: 900 !important; line-height: 1 !important; }
          .vip-week-event-name.is-managed-attendance-label { color: #075985 !important; font-weight: 900 !important; }
          .vip-off-cross { color: #e53935 !important; font-size: 11px !important; font-weight: 1000 !important; line-height: 1 !important; }
          .vip-week-day.is-holiday-day { border-color: #f4d8b8 !important; background: #fff8f1 !important; color: #8c5700 !important; }
          .vip-week-day.is-holiday-day em { background: #fff !important; color: #805000 !important; }
          .vip-week-event-name { margin-top: 2px !important; color: #725d45 !important; font-size: 5px !important; line-height: 1 !important; }
          .vip-week-day.is-present .vip-week-event-name.has-attendance { color: #087d59 !important; font-size: 5.5px !important; font-weight: 900 !important; }
          .vip-week-day.is-absent .vip-week-event-name.has-attendance { color: #bd3047 !important; font-size: 5.5px !important; font-weight: 900 !important; }
          .vip-week-day.is-extra-class-attendance { border-color: #7dd3fc !important; background: #e0f2fe !important; color: #075985 !important; }
          .vip-week-day.is-extra-class-attendance em { border: 1px solid #7dd3fc !important; background: #bae6fd !important; color: #075985 !important; }
          .vip-week-day.is-extra-class-attendance .vip-week-event-name.has-attendance { color: #0369a1 !important; }
          .vip-week-holiday-marker { position: absolute !important; top: 29px !important; left: 50% !important; z-index: 3 !important; display: grid !important; width: 10px !important; height: 10px !important; place-items: center !important; transform: translateX(-13px) !important; border: 1px solid #e7c5a1 !important; border-radius: 50% !important; background: #fff !important; font-size: 7px !important; line-height: 1 !important; }
          .vip-recent-list { gap: 7px !important; }
          .vip-recent-row { min-height: 62px !important; padding: 9px !important; border: 1px solid #e4ebf4 !important; border-radius: 13px !important; background: #fff !important; }
          .vip-recent-date { border-radius: 10px !important; background: #eef5fd !important; }
          .vip-recent-status { border-radius: 999px !important; }
          .vip-view-all-link { padding: 7px 10px !important; border-radius: 10px !important; background: #edf5ff !important; color: #0b58a5 !important; font-weight: 800 !important; }
        }
      `}</style>
    </main>
  );
}

const styles: {
  [key: string]: React.CSSProperties;
} = {
  page: {
    minHeight: "100vh",
    width: "100%",
    background:
      "linear-gradient(135deg,#eff6ff,#f8fafc,#eef2ff)",
    padding: "20px",
    boxSizing: "border-box",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    overflowX: "hidden",
  },

  container: {
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    minWidth: 0,
  },

  header: {
    background: "white",
    borderRadius: "20px",
    padding: "22px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "15px",
    flexWrap: "wrap",
    marginBottom: "20px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.08)",
  },

  smallTitle: {
    color: "#2563eb",
    fontSize: "11px",
    fontWeight: "800",
    letterSpacing: "2px",
    marginBottom: "5px",
  },

  title: {
    margin: 0,
    color: "#172554",
    fontSize: "30px",
    fontWeight: "800",
  },

  subtitle: {
    margin: "6px 0 0",
    color: "#64748b",
    fontSize: "14px",
  },

  headerButtons: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },

  backButton: {
    textDecoration: "none",
    background: "#1e3a8a",
    color: "white",
    padding: "12px 18px",
    borderRadius: "10px",
    fontWeight: "700",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },

  logoutButton: {
    border: "none",
    background: "#dc2626",
    color: "white",
    padding: "12px 18px",
    borderRadius: "10px",
    fontWeight: "700",
    cursor: "pointer",
  },

  studentCard: {
    background:
      "linear-gradient(135deg,#1d4ed8,#4f46e5)",
    color: "white",
    borderRadius: "20px",
    padding: "25px",
    display: "flex",
    alignItems: "center",
    gap: "18px",
    marginBottom: "20px",
    boxShadow:
      "0 12px 30px rgba(37,99,235,0.20)",
  },

  avatar: {
    width: "70px",
    height: "70px",
    borderRadius: "20px",
    background:
      "rgba(255,255,255,0.16)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "28px",
    flexShrink: 0,
  },

  studentInfo: {
    minWidth: 0,
  },

  profileBadge: {
    display: "inline-block",
    background:
      "rgba(255,255,255,0.16)",
    padding: "5px 8px",
    borderRadius: "999px",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "1.2px",
  },

  studentName: {
    margin: "7px 0 3px",
    fontSize: "25px",
    fontWeight: "800",
    overflowWrap: "anywhere",
  },

  username: {
    margin: 0,
    fontSize: "13px",
    opacity: 0.85,
    overflowWrap: "anywhere",
  },

  studentId: {
    margin: "5px 0 0",
    fontSize: "11px",
    opacity: 0.78,
  },

  statsGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(210px,1fr))",
    gap: "15px",
    marginBottom: "20px",
  },

  statCard: {
    background: "white",
    borderRadius: "18px",
    padding: "20px",
    display: "flex",
    alignItems: "center",
    gap: "14px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.07)",
    minWidth: 0,
  },

  statIcon: {
    width: "52px",
    height: "52px",
    minWidth: "52px",
    borderRadius: "15px",
    background: "#eff6ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "18px",
    fontWeight: "800",
    color: "#1e3a8a",
  },

  statLabel: {
    margin: 0,
    color: "#64748b",
    fontSize: "12px",
    fontWeight: "700",
  },

  statValue: {
    margin: "4px 0 0",
    color: "#172554",
    fontSize: "25px",
    fontWeight: "800",
  },

  statSmall: {
    display: "block",
    marginTop: "3px",
    color: "#94a3b8",
    fontSize: "9px",
    lineHeight: 1.4,
  },

  card: {
    background: "white",
    borderRadius: "20px",
    padding: "25px",
    marginBottom: "20px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.07)",
    minWidth: 0,
  },

  sectionTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "21px",
    fontWeight: "800",
  },

  sectionSubtitle: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "13px",
    lineHeight: 1.5,
  },

  extraHeader: {
    display: "flex",
    alignItems: "center",
    gap: "13px",
  },

  extraIcon: {
    width: "48px",
    height: "48px",
    minWidth: "48px",
    borderRadius: "14px",
    background: "#fce7f3",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "23px",
  },

  extraInfo: {
    flex: 1,
    minWidth: 0,
  },

  extraStatsGrid: {
    marginTop: "15px",
    display: "grid",
    gridTemplateColumns:
      "repeat(3,1fr)",
    gap: "10px",
  },

  extraStatBox: {
    background: "#fff7ed",
    borderRadius: "11px",
    padding: "12px",
    textAlign: "center",
    border: "1px solid #f9a8d4",
  },

  extraStatBoxLabel: {
    color: "#64748b",
    fontSize: "8px",
    fontWeight: "900",
  },

  extraEmpty: {
    marginTop: "15px",
    padding: "15px",
    background: "rgba(255,255,255,0.75)",
    borderRadius: "12px",
    border: "1px dashed #f9a8d4",
    color: "#9d174d",
    textAlign: "center",
  },

  progressHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "15px",
    marginBottom: "18px",
  },

  progressBackground: {
    width: "100%",
    height: "15px",
    background: "#e2e8f0",
    borderRadius: "999px",
    overflow: "hidden",
  },

  progressBar: {
    height: "100%",
    borderRadius: "999px",
    transition: "width 0.4s ease",
  },

  progressMessage: {
    marginTop: "13px",
    color: "#475569",
    fontSize: "13px",
    fontWeight: "600",
  },

  historyHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "15px",
    marginBottom: "20px",
  },

  refreshButton: {
    border: "none",
    background: "#2563eb",
    color: "white",
    padding: "10px 15px",
    borderRadius: "10px",
    fontWeight: "700",
    cursor: "pointer",
  },

  tableWrapper: {
    width: "100%",
    overflowX: "auto",
    WebkitOverflowScrolling: "touch",
  },

  table: {
    width: "100%",
    minWidth: "850px",
    borderCollapse: "collapse",
    tableLayout: "fixed",
  },

  th: {
    background: "#eff6ff",
    color: "#1e3a8a",
    padding: "13px",
    textAlign: "left",
    borderBottom: "2px solid #dbeafe",
    fontSize: "13px",
  },

  td: {
    padding: "14px 13px",
    borderBottom: "1px solid #e2e8f0",
    color: "#334155",
    fontSize: "14px",
    verticalAlign: "top",
  },

  extraRow: {
    background:
      "linear-gradient(90deg,#fff7ed,#ffffff)",
  },

  regularBadge: {
    display: "inline-flex",
    alignItems: "center",
    background: "#eff6ff",
    color: "#2563eb",
    border: "1px solid #bfdbfe",
    padding: "5px 8px",
    borderRadius: "999px",
    fontSize: "9px",
    fontWeight: "900",
    whiteSpace: "nowrap",
  },

  extraBadge: {
    display: "inline-flex",
    alignItems: "center",
    background: "#fce7f3",
    color: "#9d174d",
    border: "1px solid #f9a8d4",
    padding: "5px 8px",
    borderRadius: "999px",
    fontSize: "9px",
    fontWeight: "900",
    whiteSpace: "nowrap",
  },

  details: {
    display: "flex",
    flexDirection: "column",
    gap: "3px",
    minWidth: 0,
  },

  badge: {
    display: "inline-block",
    padding: "7px 12px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "800",
    whiteSpace: "nowrap",
  },

  extraCards: {
    marginTop: "15px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },

  extraCard: {
    background:
      "linear-gradient(135deg,#fff7ed,#fdf2f8)",
    border: "1px solid #f9a8d4",
    borderRadius: "15px",
    padding: "15px",
  },

  extraCardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "12px",
  },

  extraSmallLabel: {
    display: "block",
    color: "#db2777",
    fontSize: "8px",
    fontWeight: "900",
    letterSpacing: "1px",
  },

  extraCardTitle: {
    margin: "4px 0 0",
    color: "#9d174d",
    fontSize: "16px",
  },

  extraCardGrid: {
    marginTop: "12px",
    display: "grid",
    gridTemplateColumns:
      "repeat(4,1fr)",
    gap: "8px",
  },

  remarksBox: {
    marginTop: "10px",
    padding: "10px",
    background: "rgba(255,255,255,0.85)",
    borderRadius: "10px",
    border: "1px solid #f9a8d4",
  },

  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: "13px 16px",
    borderRadius: "12px",
    marginBottom: "20px",
    fontWeight: "600",
    overflowWrap: "anywhere",
  },

  errorText: {
    marginTop: "5px",
    fontSize: "12px",
    lineHeight: 1.5,
  },

  empty: {
    textAlign: "center",
    padding: "45px 20px",
  },

  emptyIcon: {
    fontSize: "45px",
    fontWeight: "800",
    color: "#64748b",
  },

  emptyTitle: {
    margin: "10px 0 5px",
    color: "#172554",
    fontSize: "19px",
  },

  emptyText: {
    margin: 0,
    color: "#64748b",
    fontSize: "13px",
  },

  loading: {
    background: "white",
    maxWidth: "400px",
    margin: "100px auto",
    padding: "40px",
    borderRadius: "20px",
    textAlign: "center",
    fontSize: "18px",
    fontWeight: "700",
  },

  footer: {
    padding: "20px 10px",
    textAlign: "center",
    display: "flex",
    justifyContent: "center",
    gap: "8px",
    flexWrap: "wrap",
    color: "#64748b",
    fontSize: "12px",
  },
};
