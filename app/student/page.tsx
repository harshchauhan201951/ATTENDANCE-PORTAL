"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { supabase } from "../../lib/supabase";

type DashboardCard = {
  icon: string;
  title: string;
  description: string;
  path: string;
  className: string;
};

type Announcement = {
  id: number;
  title: string;
  message: string;
  created_at: string;
  likeCount: number;
  likedByMe: boolean;
};

export default function StudentDashboardPage() {
  const [accountActive, setAccountActive] = useState(true);

  // DIRECT ACCOUNT STATUS FROM DATABASE
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const username = localStorage.getItem("studentUsername") || localStorage.getItem("student_username") || "";
        const rawId = localStorage.getItem("attendance_student_id") || localStorage.getItem("studentId") || localStorage.getItem("student_id") || "";
        let query = supabase.from("students").select("is_active");
        if (username) {
          query = query.eq("student_username", username);
        } else {
          const id = Number(rawId);
          if (!Number.isInteger(id) || id <= 0) return;
          query = query.eq("id", id);
        }
        const { data, error } = await query.maybeSingle();
        if (!cancelled && !error && data) {
          setAccountActive(data.is_active !== false);
          localStorage.setItem("studentAccountActive", String(data.is_active !== false));
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const router = useRouter();

  const [studentName, setStudentName] = useState("Student");
  const [username, setUsername] = useState("");
  const [studentId, setStudentId] = useState<number | null>(null);
  const [time, setTime] = useState("");

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementLoading, setAnnouncementLoading] = useState(true);
  const [likingId, setLikingId] = useState<number | null>(null);

  const [announcementOpen, setAnnouncementOpen] = useState(false);

  useEffect(() => {
    const savedStatus = localStorage.getItem("studentAccountActive");
    setAccountActive(savedStatus !== "false");


    initializeStudent();

    updateTime();

    const interval = setInterval(updateTime, 1000);

    return () => clearInterval(interval);
  }, []);

  async function initializeStudent() {
    const name =
      localStorage.getItem("studentName") ||
      localStorage.getItem("student_name") ||
      "Student";

    const savedUsername =
      localStorage.getItem("student_username") ||
      localStorage.getItem("studentUsername") ||
      "";

    const savedStudentId = localStorage.getItem("studentId");

    setStudentName(name);
    setUsername(savedUsername);

    if (savedUsername) {
      const resolvedId = await resolveStudentId(savedUsername);

      if (resolvedId !== null) {
        setStudentId(resolvedId);

        localStorage.setItem(
          "studentId",
          String(resolvedId)
        );

        await loadAnnouncements(resolvedId);
        await registerPushNotifications(resolvedId);

        return;
      }
    }

    if (savedStudentId) {
      const parsedId = Number(savedStudentId);

      if (!Number.isNaN(parsedId) && parsedId > 0) {
        setStudentId(parsedId);

        await loadAnnouncements(parsedId);
        await registerPushNotifications(parsedId);

        return;
      }
    }

    setStudentId(null);

    await loadAnnouncements(null);
  }

  async function resolveStudentId(
    studentUsername: string
  ): Promise<number | null> {
    try {
      const { data, error } = await supabase
        .from("students")
        .select("id")
        .eq("student_username", studentUsername)
        .maybeSingle();

      if (error) {
        console.error(
          "Student ID lookup error:",
          error
        );

        return null;
      }

      if (!data?.id) {
        console.error(
          "Student ID not found for username:",
          studentUsername
        );

        return null;
      }

      return Number(data.id);
    } catch (error) {
      console.error(
        "Unexpected student ID lookup error:",
        error
      );

      return null;
    }
  }

  /*
   * =====================================================
   * PUSH NOTIFICATION REGISTRATION
   * =====================================================
   */

  async function registerPushNotifications(
    currentStudentId: number
  ) {
    try {
      if (Capacitor.isNativePlatform()) return;
      if (typeof window === "undefined") {
        return;
      }

      if (!("serviceWorker" in navigator)) {
        console.warn(
          "Service Worker is not supported by this browser."
        );

        return;
      }

      if (!("PushManager" in window)) {
        console.warn(
          "Push notifications are not supported by this browser."
        );

        return;
      }

      if (!("Notification" in window)) {
        console.warn(
          "Notifications are not supported by this browser."
        );

        return;
      }

      const registration =
        await navigator.serviceWorker.register(
          "/sw.js"
        );

      console.log(
        "Push service worker registered:",
        registration.scope
      );

      let permission = Notification.permission;

      if (permission === "default") {
        permission =
          await Notification.requestPermission();
      }

      if (permission !== "granted") {
        console.warn(
          "Notification permission was not granted."
        );

        return;
      }

      let subscription =
        await registration.pushManager.getSubscription();

      if (!subscription) {
        const vapidPublicKey =
          process.env
            .NEXT_PUBLIC_VAPID_PUBLIC_KEY;

        if (!vapidPublicKey) {
          console.error(
            "NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing."
          );

          return;
        }

        const applicationServerKey =
          urlBase64ToArrayBuffer(
            vapidPublicKey
          );

        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey,
          });
      }

      const response = await fetch(
        "/api/push/subscribe",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            studentId: currentStudentId,
            subscription:
              subscription.toJSON(),
          }),
        }
      );

      if (!response.ok) {
        const errorText =
          await response.text();

        console.error(
          "Push subscription API error:",
          errorText
        );

        return;
      }

      console.log(
        "Student push notification registration completed."
      );
    } catch (error) {
      console.error(
        "Push notification registration error:",
        error
      );
    }
  }

  function urlBase64ToArrayBuffer(
    base64String: string
  ): ArrayBuffer {
    const padding =
      "=".repeat(
        (4 -
          (base64String.length % 4)) %
          4
      );

    const base64 = (
      base64String + padding
    )
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const rawData =
      window.atob(base64);

    const outputArray =
      new Uint8Array(
        rawData.length
      );

    for (
      let i = 0;
      i < rawData.length;
      i++
    ) {
      outputArray[i] =
        rawData.charCodeAt(i);
    }

    return outputArray.buffer;
  }

  function updateTime() {
    setTime(
      new Date().toLocaleTimeString(
        "en-IN",
        {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }
      )
    );
  }

  /*
   * =====================================================
   * LOAD ANNOUNCEMENTS
   * =====================================================
   */

  async function loadAnnouncements(
    currentStudentId: number | null
  ) {
    setAnnouncementLoading(true);

    try {
      const {
        data: announcementData,
        error: announcementError,
      } = await supabase
        .from("announcements")
        .select(
          "id, title, message, created_at"
        )
        .order("created_at", {
          ascending: false,
        });

      if (announcementError) {
        console.error(
          "Announcements loading error:",
          announcementError
        );

        setAnnouncements([]);

        return;
      }

      const announcementRows =
        announcementData || [];

      if (announcementRows.length === 0) {
        setAnnouncements([]);

        return;
      }

      const announcementIds =
        announcementRows.map(
          (announcement) =>
            announcement.id
        );

      const {
        data: likesData,
        error: likesError,
      } = await supabase
        .from("announcement_likes")
        .select(
          "announcement_id, student_id"
        )
        .in(
          "announcement_id",
          announcementIds
        );

      if (likesError) {
        console.error(
          "Announcement likes loading error:",
          likesError
        );
      }

      const likes =
        likesData || [];

      const formattedAnnouncements =
        announcementRows.map(
          (announcement) => {
            const announcementLikes =
              likes.filter(
                (like) =>
                  Number(
                    like.announcement_id
                  ) ===
                  Number(
                    announcement.id
                  )
              );

            const likedByMe =
              currentStudentId !== null &&
              announcementLikes.some(
                (like) =>
                  Number(
                    like.student_id
                  ) ===
                  Number(
                    currentStudentId
                  )
              );

            return {
              id: Number(
                announcement.id
              ),
              title:
                announcement.title,
              message:
                announcement.message,
              created_at:
                announcement.created_at,
              likeCount:
                announcementLikes.length,
              likedByMe,
            };
          }
        );

      setAnnouncements(
        formattedAnnouncements
      );
    } catch (error) {
      console.error(
        "Unexpected announcements error:",
        error
      );

      setAnnouncements([]);
    } finally {
      setAnnouncementLoading(false);
    }
  }

  /*
   * =====================================================
   * LIKE / UNLIKE
   * =====================================================
   */

  async function toggleLike(
    announcementId: number
  ) {
    let currentStudentId =
      studentId;

    if (
      !currentStudentId &&
      username
    ) {
      const resolvedId =
        await resolveStudentId(
          username
        );

      if (resolvedId !== null) {
        currentStudentId =
          resolvedId;

        setStudentId(
          resolvedId
        );

        localStorage.setItem(
          "studentId",
          String(resolvedId)
        );
      }
    }

    if (!currentStudentId) {
      alert(
        "Student information could not be found. Please login again."
      );

      return;
    }

    if (likingId !== null) {
      return;
    }

    const selectedAnnouncement =
      announcements.find(
        (item) =>
          item.id ===
          announcementId
      );

    if (!selectedAnnouncement) {
      return;
    }

    setLikingId(
      announcementId
    );

    try {
      if (
        selectedAnnouncement.likedByMe
      ) {
        const { error } =
          await supabase
            .from(
              "announcement_likes"
            )
            .delete()
            .eq(
              "announcement_id",
              announcementId
            )
            .eq(
              "student_id",
              currentStudentId
            );

        if (error) {
          console.error(
            "Unlike error:",
            error
          );

          alert(
            `Could not remove like: ${error.message}`
          );

          return;
        }

        setAnnouncements(
          (previous) =>
            previous.map(
              (item) =>
                item.id ===
                announcementId
                  ? {
                      ...item,
                      likedByMe:
                        false,
                      likeCount:
                        Math.max(
                          0,
                          item.likeCount -
                            1
                        ),
                    }
                  : item
            )
        );

        return;
      }

      const { error } =
        await supabase
          .from(
            "announcement_likes"
          )
          .insert({
            announcement_id:
              announcementId,
            student_id:
              currentStudentId,
          });

      if (error) {
        console.error(
          "Like error:",
          error
        );

        if (
          error.code ===
          "23505"
        ) {
          await loadAnnouncements(
            currentStudentId
          );
        } else {
          alert(
            `Could not like announcement: ${error.message}`
          );
        }

        return;
      }

      setAnnouncements(
        (previous) =>
          previous.map(
            (item) =>
              item.id ===
              announcementId
                ? {
                    ...item,
                    likedByMe:
                      true,
                    likeCount:
                      item.likeCount +
                      1,
                  }
                : item
          )
      );
    } catch (error) {
      console.error(
        "Unexpected like error:",
        error
      );
    } finally {
      setLikingId(null);
    }
  }

  function logout() {
    void fetch("/api/student/session", { method: "DELETE", credentials: "same-origin", keepalive: true }).catch(() => undefined);
    localStorage.removeItem(
      "studentLoggedIn"
    );

    localStorage.removeItem(
      "student_username"
    );

    localStorage.removeItem(
      "studentUsername"
    );

    localStorage.removeItem(
      "studentName"
    );

    localStorage.removeItem(
      "student_name"
    );

    localStorage.removeItem(
      "studentId"
    );

    sessionStorage.clear();

    router.push("/");
  }

  function formatAnnouncementDate(
    date: string
  ) {
    if (!date) {
      return "";
    }

    return new Date(
      date
    ).toLocaleString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  }

  const latestAnnouncement =
    announcements.length > 0
      ? announcements[0]
      : null;

  const firstLetter =
    studentName
      .charAt(0)
      .toUpperCase();

  const cards: DashboardCard[] = [
    {
      icon: String.fromCodePoint(0x1F4CA),
      title: "My Attendance",
      description:
        "View your current attendance and attendance percentage.",
      path: "/student/attendance",
      className: "blue",
    },
    {
      icon: String.fromCodePoint(0x1F4DC),
      title: "Attendance History",
      description:
        "Check your previous attendance records and details.",
      path: "/student/attendance-history",
      className: "purple",
    },
    {
      icon: String.fromCodePoint(0x1F4C5),
      title: "Academic Calendar",
      description:
        "View important academic dates and calendar information.",
      path: "/student/calendar",
      className: "green",
    },
    {
      icon: String.fromCodePoint(0x1F4C8),
      title: "Reports",
      description:
        "View your attendance reports and performance details.",
      path: "/student/reports",
      className: "orange",
    },
    {
      icon: String.fromCodePoint(0x1F4B0),
      title: "Fees",
      description:
        "Check your student fee information and payment details.",
      path: "/student/fees",
      className: "pink",
    },
    {
      icon: String.fromCodePoint(0x1F4DA),
      title: "Homework",
      description:
        "View homework assigned to your class by your teacher.",
      path: "/student/homework",
      className: "indigo",
    },
    {
      icon: String.fromCodePoint(0x2699,0xFE0F),
      title: "Settings",
      description:
        "Manage your account, name and password.",
      path: "/student/settings",
      className: "cyan",
    },

    // NEW QUIZ TESTS OPTION
    {
      icon: String.fromCodePoint(0x1F9EA),
      title: "QUIZ TESTS",
      description:
        "Attempt scheduled quizzes, view your scores and quiz history.",
      path: "/student/quiz-tests",
      className: "quiz",
    },
  ];

  return (
    <main className="student-dashboard-page" style={styles.page}>
      <div className="student-dashboard-container" style={styles.container}>

        {/* TOP NAVIGATION */}

        <nav className="student-dashboard-nav" style={styles.navbar}>
          <div className="student-dashboard-brand" style={styles.brandArea}>
            <div className="student-dashboard-brand-icon" style={styles.brandIcon}>
              🎓
            </div>

            <div>
              <div style={styles.brandName}>
                ATTENDANCE PORTAL
              </div>

              <div style={styles.brandSub}>
                STUDENT CENTER
              </div>
            </div>
          </div>

          <div style={styles.navRight}>
            <div style={styles.clock}>
              🕒 {time}
            </div>

            <button
              type="button"
              onClick={logout}
              style={styles.logoutButton}
            >
              Logout
            </button>
          </div>
        </nav>

        {/* HERO */}

        <section className="student-hero" style={styles.hero}>
          <div style={styles.heroGlowOne} />
          <div style={styles.heroGlowTwo} />

          <div className="student-hero-content" style={styles.heroContent}>
            <div className="student-avatar" style={styles.avatar}>
              {firstLetter}
            </div>

            <div style={styles.welcomeArea}>
              <div className="student-welcome-eyebrow" style={styles.smallGreeting}>
                STUDENT DASHBOARD
              </div>

              <h1 className="student-welcome-title" style={styles.welcomeTitle}>
                Welcome, {studentName}
              </h1>

              <p className="student-welcome-text" style={styles.welcomeText}>
                Manage your attendance,
                academic information,
                homework, reports, fees
                and account settings from
                one place.
              </p>

              {username && (
                <div
                  style={
                    styles.usernameBadge
                  }
                >
                  Username: {username}
                </div>
              )}
            </div>
          </div>

          <div className="student-hero-side" style={{...styles.heroSide,...(!accountActive?{background:"#fef2f2",border:"1px solid #fca5a5"}:{})}}>
            <div style={{...styles.statusDot,...(!accountActive?{background:"#ef4444",boxShadow:"0 0 0 4px rgba(239,68,68,0.12)"}:{})}} />

            <div>
              <div style={styles.onlineText}>{accountActive ? "ACCOUNT ACTIVE" : "DEACTIVATED ACCOUNT"}</div>

              <div style={styles.onlineSub}>
                Student Portal
              </div>
            </div>
          </div>
        </section>

        {/* LATEST ANNOUNCEMENT TAB */}

        <section
          className="student-announcement-section"
          style={
            styles.announcementSection
          }
        >
          <div
            style={
              styles.latestAnnouncementHeader
            }
          >
            <div
              style={
                styles.latestAnnouncementLeft
              }
            >
              <div
                style={
                  styles.latestAnnouncementIcon
                }
              >
                📢
              </div>

              <div>
                <div
                  style={
                    styles.announcementEyebrow
                  }
                >
                  📢 IMPORTANT
                </div>

                <h2
                  style={
                    styles.announcementTitle
                  }
                >
                  Latest Announcement
                </h2>

                <p
                  style={
                    styles.announcementSubtitle
                  }
                >
                  Your latest update from
                  the teacher.
                </p>
              </div>
            </div>

            {latestAnnouncement && (
              <div
                style={
                  styles.latestBadge
                }
              >
                NEW
              </div>
            )}
          </div>

          {announcementLoading ? (
            <div
              style={
                styles.announcementLoading
              }
            >
              <div
                style={
                  styles.loadingIcon
                }
              >
                ⏳
              </div>

              <div>
                <div
                  style={
                    styles.loadingTitle
                  }
                >
                  Checking Latest Announcement...
                </div>

                <div
                  style={
                    styles.loadingText
                  }
                >
                  Please wait.
                </div>
              </div>
            </div>
          ) : !latestAnnouncement ? (
            <div
              style={
                styles.noAnnouncements
              }
            >
              <div
                style={
                  styles.noAnnouncementIcon
                }
              >
                📭
              </div>

              <div>
                <h3
                  style={
                    styles.noAnnouncementTitle
                  }
                >
                  No Announcements Yet
                </h3>

                <p
                  style={
                    styles.noAnnouncementText
                  }
                >
                  Your teacher has not
                  published any announcement
                  yet.
                </p>
              </div>
            </div>
          ) : (
            <div
              className="student-announcement-card"
              style={
                styles.latestAnnouncementCard
              }
            >
              <div
                style={
                  styles.latestAnnouncementCardTop
                }
              >
                <div
                  style={
                    styles.announcementIcon
                  }
                >
                  📢
                </div>

                <div
                  style={
                    styles.announcementCardContent
                  }
                >
                  <div
                    style={
                      styles.announcementMeta
                    }
                  >
                    <span
                      style={
                        styles.teacherBadge
                      }
                    >
                      TEACHER
                    </span>

                    <span
                      style={
                        styles.latestText
                      }
                    >
                      LATEST ANNOUNCEMENT
                    </span>

                    <span
                      style={
                        styles.announcementDate
                      }
                    >
                      {formatAnnouncementDate(
                        latestAnnouncement.created_at
                      )}
                    </span>
                  </div>

                  <h3
                    style={
                      styles.announcementCardTitle
                    }
                  >
                    {
                      latestAnnouncement.title
                    }
                  </h3>

                  <p
                    style={
                      styles.latestPreview
                    }
                  >
                    {getAnnouncementPreview(
                      latestAnnouncement.message
                    )}
                  </p>
                </div>
              </div>

              <div
                style={
                  styles.latestAnnouncementBottom
                }
              >
                <div
                  style={
                    styles.everyoneText
                  }
                >
                  👥 For all students
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementOpen(
                      true
                    )
                  }
                  style={
                    styles.openAnnouncementButton
                  }
                >
                  Open Announcement
                  <span>→</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ANNOUNCEMENT MODAL */}

        {announcementOpen &&
          latestAnnouncement && (
            <div
              style={
                styles.modalOverlay
              }
              onClick={() =>
                setAnnouncementOpen(
                  false
                )
              }
            >
              <div
                style={
                  styles.modal
                }
                onClick={(event) =>
                  event.stopPropagation()
                }
              >
                <div
                  style={
                    styles.modalHeader
                  }
                >
                  <div
                    style={
                      styles.modalHeaderLeft
                    }
                  >
                    <div
                      style={
                        styles.modalIcon
                      }
                    >
                      📢
                    </div>

                    <div>
                      <div
                        style={
                          styles.modalEyebrow
                        }
                      >
                        LATEST ANNOUNCEMENT
                      </div>

                      <div
                        style={
                          styles.modalTeacher
                        }
                      >
                        TEACHER
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setAnnouncementOpen(
                        false
                      )
                    }
                    style={
                      styles.closeButton
                    }
                    aria-label="Close announcement"
                  >
                    ×
                  </button>
                </div>

                <div
                  style={
                    styles.modalDate
                  }
                >
                  {formatAnnouncementDate(
                    latestAnnouncement.created_at
                  )}
                </div>

                <h2
                  style={
                    styles.modalTitle
                  }
                >
                  {
                    latestAnnouncement.title
                  }
                </h2>

                <div
                  style={
                    styles.modalMessage
                  }
                >
                  {
                    latestAnnouncement.message
                  }
                </div>

                <div
                  style={
                    styles.modalBottom
                  }
                >
                  <div
                    style={
                      styles.everyoneText
                    }
                  >
                    👥 For all students
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      toggleLike(
                        latestAnnouncement.id
                      )
                    }
                    disabled={
                      likingId ===
                      latestAnnouncement.id
                    }
                    style={{
                      ...styles.likeButton,
                      ...(latestAnnouncement.likedByMe
                        ? styles.likeButtonActive
                        : {}),
                      opacity:
                        likingId ===
                        latestAnnouncement.id
                          ? 0.65
                          : 1,
                      cursor:
                        likingId ===
                        latestAnnouncement.id
                          ? "not-allowed"
                          : "pointer",
                    }}
                  >
                    {latestAnnouncement.likedByMe
                      ? "❤️ Liked"
                      : "🤍 Like"}

                    <span
                      style={
                        styles.likeCount
                      }
                    >
                      {
                        latestAnnouncement.likeCount
                      }
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* NOTICE */}

        <section className="student-notice" style={styles.notice}>
          <div style={styles.noticeIcon}>
            ℹ️
          </div>

          <div>
            <div style={styles.noticeTitle}>
              Student Information Center
            </div>

            <p style={styles.noticeText}>
              Use the options below to check
              your attendance, academic
              calendar, homework, reports,
              fees, quiz tests and account
              settings.
            </p>
          </div>
        </section>

        {/* SERVICES */}

        <section className="student-services-section">
          <div className="student-services-heading" style={styles.sectionHeading}>
            <div>
              <div
                style={
                  styles.sectionEyebrow
                }
              >
                STUDENT SERVICES
              </div>

              <h2 style={styles.sectionTitle}>
                Your Dashboard
              </h2>
            </div>

            <div style={styles.serviceCount}>
              {cards.length} OPTIONS
            </div>
          </div>

          <div className="student-card-grid" style={styles.cardGrid}>
            {cards.map((card) => {
              const styleKey =
                `card${card.className
                  .charAt(0)
                  .toUpperCase()}${card.className.slice(
                  1
                )}`;

              return (
                <button
                  key={card.path}
                  className="student-service-card"
                  type="button"
                  onClick={() =>
                    router.push(
                      card.path
                    )
                  }
                  style={
                    styles.serviceCard
                  }
                >
                  <div className="student-card-top"
                    style={{
                      ...styles.cardTop,
                      ...(styles[
                        styleKey
                      ] || {}),
                    }}
                  >
                    <div className="student-card-icon"
                      style={
                        styles.cardIcon
                      }
                    >
                      {card.title === "My Attendance" ? String.fromCodePoint(0x1F4CA) : card.title === "Attendance History" ? String.fromCodePoint(0x1F4DC) : card.title === "Academic Calendar" ? String.fromCodePoint(0x1F4C5) : card.title === "Reports" ? String.fromCodePoint(0x1F4C8) : card.title === "Fees" ? String.fromCodePoint(0x1F4B0) : card.title === "Homework" ? String.fromCodePoint(0x1F4DA) : card.title === "Settings" ? String.fromCodePoint(0x2699,0xFE0F) : String.fromCodePoint(0x1F9EA)}
                    </div>

                    <div className="student-card-arrow"
                      style={
                        styles.arrow
                      }
                    >
                      {String.fromCodePoint(0x2192)}
                    </div>
                  </div>

                  <div className="student-card-body"
                    style={
                      styles.cardBody
                    }
                  >
                    <h3 className="student-card-title"
                      style={
                        styles.cardTitle
                      }
                    >
                      {card.title}
                    </h3>

                    <p className="student-card-description"
                      style={
                        styles.cardDescription
                      }
                    >
                      {
                        card.description
                      }
                    </p>

                    <div className="student-open-link"
                      style={
                        styles.openLink
                      }
                    >
                      <span>
                        Open
                      </span>

                      <span>
                        {String.fromCodePoint(0x2192)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* PROFILE PANEL */}

        <section
          className="student-bottom-panel"
          style={
            styles.bottomPanel
          }
        >
          <div style={styles.bottomIcon}>
            {String.fromCodePoint(0x1F464)}
          </div>

          <div style={styles.bottomText}>
            <h3
              style={
                styles.bottomTitle
              }
            >
              Keep your profile updated
            </h3>

            <p
              style={
                styles.bottomDescription
              }
            >
              Your personal information is
              managed through your student
              profile.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              router.push(
                "/student/profile"
              )
            }
            style={
              styles.profileButton
            }
          >
             View Profile {String.fromCodePoint(0x2192)}
          </button>
        </section>

        {/* FOOTER */}

        <footer style={styles.footer}>
          <div style={styles.footerBrand}>
            🎓 Attendance Portal
          </div>

          <div>
            Student Portal • 2026
          </div>
        </footer>
      </div>
    </main>
  );
}

/*
 * =====================================================
 * ANNOUNCEMENT PREVIEW
 * =====================================================
 */

function getAnnouncementPreview(
  message: string
): string {
  if (!message) {
    return "You have a new announcement from your teacher.";
  }

  const cleanMessage =
    message.replace(/\s+/g, " ").trim();

  if (cleanMessage.length <= 170) {
    return cleanMessage;
  }

  return (
    cleanMessage.substring(0, 170) +
    "..."
  );
}

/*
 * =====================================================
 * STYLES
 * =====================================================
 */

const styles: {
  [key: string]: React.CSSProperties;
} = {
  page: {
    minHeight: "100vh",
    background:
      "linear-gradient(135deg,#f8fafc 0%,#eef2ff 50%,#f0f9ff 100%)",
    padding: "18px",
    boxSizing: "border-box",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    color: "#0f172a",
  },

  container: {
    width: "100%",
    maxWidth: "1250px",
    margin: "0 auto",
  },

  navbar: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "14px 18px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "15px",
    marginBottom: "18px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.06)",
    flexWrap: "wrap",
  },

  brandArea: {
    display: "flex",
    alignItems: "center",
    gap: "11px",
  },

  brandIcon: {
    width: "45px",
    height: "45px",
    borderRadius: "13px",
    background:
      "linear-gradient(135deg,#2563eb,#7c3aed)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "22px",
  },

  brandName: {
    fontSize: "13px",
    fontWeight: "1000",
    letterSpacing: "1px",
    color: "#172554",
  },

  brandSub: {
    marginTop: "3px",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "2px",
    color: "#64748b",
  },

  navRight: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },

  clock: {
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    padding: "9px 12px",
    borderRadius: "9px",
    color: "#475569",
    fontSize: "11px",
    fontWeight: "800",
  },

  logoutButton: {
    border: "none",
    background: "#0f172a",
    color: "#ffffff",
    padding: "10px 15px",
    borderRadius: "9px",
    fontWeight: "900",
    cursor: "pointer",
  },

  hero: {
    position: "relative",
    overflow: "hidden",
    background:
      "linear-gradient(135deg,#172554,#2563eb,#4f46e5)",
    borderRadius: "25px",
    padding: "34px",
    minHeight: "220px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "25px",
    marginBottom: "18px",
    boxShadow:
      "0 18px 45px rgba(37,99,235,0.22)",
    boxSizing: "border-box",
  },

  heroGlowOne: {
    position: "absolute",
    width: "230px",
    height: "230px",
    borderRadius: "50%",
    background:
      "rgba(255,255,255,0.08)",
    right: "120px",
    top: "-100px",
  },

  heroGlowTwo: {
    position: "absolute",
    width: "180px",
    height: "180px",
    borderRadius: "50%",
    background:
      "rgba(255,255,255,0.06)",
    right: "-40px",
    bottom: "-90px",
  },

  heroContent: {
    position: "relative",
    zIndex: 2,
    display: "flex",
    alignItems: "center",
    gap: "20px",
    minWidth: 0,
  },

  avatar: {
    width: "88px",
    height: "88px",
    minWidth: "88px",
    borderRadius: "24px",
    background: "#ffffff",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "38px",
    fontWeight: "1000",
    boxShadow:
      "0 12px 30px rgba(0,0,0,0.18)",
  },

  welcomeArea: {
    minWidth: 0,
  },

  smallGreeting: {
    color: "#bfdbfe",
    fontSize: "10px",
    fontWeight: "1000",
    letterSpacing: "2px",
    marginBottom: "8px",
  },

  welcomeTitle: {
    margin: 0,
    color: "#ffffff",
    fontSize: "30px",
    lineHeight: 1.2,
    fontWeight: "1000",
    wordBreak: "break-word",
  },

  welcomeText: {
    margin: "9px 0 0",
    color: "#dbeafe",
    fontSize: "13px",
    fontWeight: "600",
    lineHeight: 1.6,
    maxWidth: "600px",
  },

  usernameBadge: {
    display: "inline-block",
    marginTop: "13px",
    padding: "7px 11px",
    borderRadius: "8px",
    background:
      "rgba(255,255,255,0.13)",
    border:
      "1px solid rgba(255,255,255,0.22)",
    color: "#ffffff",
    fontSize: "11px",
    fontWeight: "900",
  },

  heroSide: {
    position: "relative",
    zIndex: 2,
    background:
      "rgba(255,255,255,0.12)",
    border:
      "1px solid rgba(255,255,255,0.2)",
    borderRadius: "14px",
    padding: "13px 15px",
    display: "flex",
    alignItems: "center",
    gap: "9px",
    minWidth: "155px",
  },

  statusDot: {
    width: "10px",
    height: "10px",
    borderRadius: "50%",
    background: "#4ade80",
    boxShadow:
      "0 0 0 5px rgba(74,222,128,0.15)",
  },

  onlineText: {
    color: "#ffffff",
    fontSize: "10px",
    fontWeight: "1000",
    letterSpacing: "1px",
  },

  onlineSub: {
    marginTop: "3px",
    color: "#bfdbfe",
    fontSize: "10px",
    fontWeight: "700",
  },

  announcementSection: {
    background: "#ffffff",
    border: "1px solid #dbeafe",
    borderRadius: "20px",
    padding: "20px",
    marginBottom: "25px",
    boxShadow:
      "0 8px 26px rgba(15,23,42,0.06)",
  },

  latestAnnouncementHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "15px",
    marginBottom: "16px",
    flexWrap: "wrap",
  },

  latestAnnouncementLeft: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: 0,
  },

  latestAnnouncementIcon: {
    width: "48px",
    height: "48px",
    minWidth: "48px",
    borderRadius: "14px",
    background:
      "linear-gradient(135deg,#dbeafe,#ede9fe)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "23px",
  },

  latestBadge: {
    background: "#dcfce7",
    color: "#15803d",
    border: "1px solid #bbf7d0",
    padding: "8px 12px",
    borderRadius: "9px",
    fontSize: "9px",
    fontWeight: "1000",
    letterSpacing: "1px",
  },

  announcementEyebrow: {
    color: "#2563eb",
    fontSize: "9px",
    fontWeight: "1000",
    letterSpacing: "2px",
    marginBottom: "4px",
  },

  announcementTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "24px",
    fontWeight: "1000",
  },

  announcementSubtitle: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "11px",
    fontWeight: "600",
  },

  latestAnnouncementCard: {
    background:
      "linear-gradient(135deg,#f8fbff,#ffffff)",
    border: "1px solid #bfdbfe",
    borderRadius: "16px",
    padding: "16px",
  },

  latestAnnouncementCardTop: {
    display: "flex",
    alignItems: "flex-start",
    gap: "13px",
  },

  announcementIcon: {
    width: "45px",
    height: "45px",
    minWidth: "45px",
    borderRadius: "12px",
    background:
      "linear-gradient(135deg,#dbeafe,#ede9fe)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "21px",
  },

  announcementCardContent: {
    minWidth: 0,
    flex: 1,
  },

  announcementMeta: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },

  teacherBadge: {
    background: "#dbeafe",
    color: "#1d4ed8",
    padding: "4px 7px",
    borderRadius: "6px",
    fontSize: "8px",
    fontWeight: "1000",
    letterSpacing: "0.7px",
  },

  latestText: {
    background: "#dcfce7",
    color: "#15803d",
    padding: "4px 7px",
    borderRadius: "6px",
    fontSize: "8px",
    fontWeight: "1000",
    letterSpacing: "0.7px",
  },

  announcementDate: {
    color: "#94a3b8",
    fontSize: "9px",
    fontWeight: "700",
  },

  announcementCardTitle: {
    margin: "7px 0 0",
    color: "#172554",
    fontSize: "18px",
    fontWeight: "1000",
    wordBreak: "break-word",
  },

  latestPreview: {
    margin: "7px 0 0",
    color: "#475569",
    fontSize: "12px",
    lineHeight: 1.65,
    fontWeight: "600",
    wordBreak: "break-word",
  },

  latestAnnouncementBottom: {
    marginTop: "14px",
    paddingTop: "12px",
    borderTop: "1px solid #e2e8f0",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    flexWrap: "wrap",
  },

  openAnnouncementButton: {
    border: "none",
    background:
      "linear-gradient(135deg,#2563eb,#4f46e5)",
    color: "#ffffff",
    padding: "10px 14px",
    borderRadius: "10px",
    fontSize: "11px",
    fontWeight: "1000",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "9px",
    boxShadow:
      "0 7px 18px rgba(37,99,235,0.18)",
  },

  announcementLoading: {
    display: "flex",
    alignItems: "center",
    gap: "13px",
    padding: "18px",
    background: "#f8fafc",
    borderRadius: "14px",
    border: "1px dashed #cbd5e1",
  },

  loadingIcon: {
    fontSize: "27px",
  },

  loadingTitle: {
    color: "#334155",
    fontSize: "13px",
    fontWeight: "900",
  },

  loadingText: {
    marginTop: "3px",
    color: "#64748b",
    fontSize: "10px",
    fontWeight: "600",
  },

  noAnnouncements: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "20px",
    background: "#f8fafc",
    borderRadius: "14px",
    border: "1px dashed #cbd5e1",
  },

  noAnnouncementIcon: {
    width: "48px",
    height: "48px",
    borderRadius: "13px",
    background: "#eff6ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "23px",
    flexShrink: 0,
  },

  noAnnouncementTitle: {
    margin: 0,
    color: "#334155",
    fontSize: "14px",
    fontWeight: "1000",
  },

  noAnnouncementText: {
    margin: "4px 0 0",
    color: "#64748b",
    fontSize: "11px",
    fontWeight: "600",
  },

  everyoneText: {
    color: "#64748b",
    fontSize: "10px",
    fontWeight: "800",
  },

  modalOverlay: {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    background:
      "rgba(15,23,42,0.62)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "18px",
    boxSizing: "border-box",
    backdropFilter: "blur(5px)",
  },

  modal: {
    width: "100%",
    maxWidth: "720px",
    maxHeight: "88vh",
    overflowY: "auto",
    background: "#ffffff",
    borderRadius: "22px",
    padding: "22px",
    boxSizing: "border-box",
    boxShadow:
      "0 25px 70px rgba(0,0,0,0.28)",
  },

  modalHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },

  modalHeaderLeft: {
    display: "flex",
    alignItems: "center",
    gap: "11px",
  },

  modalIcon: {
    width: "45px",
    height: "45px",
    borderRadius: "12px",
    background:
      "linear-gradient(135deg,#dbeafe,#ede9fe)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "21px",
  },

  modalEyebrow: {
    color: "#2563eb",
    fontSize: "9px",
    fontWeight: "1000",
    letterSpacing: "1.5px",
  },

  modalTeacher: {
    marginTop: "3px",
    color: "#64748b",
    fontSize: "9px",
    fontWeight: "900",
  },

  closeButton: {
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    border: "1px solid #e2e8f0",
    background: "#f8fafc",
    color: "#475569",
    fontSize: "25px",
    lineHeight: 1,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },

  modalDate: {
    marginTop: "14px",
    color: "#94a3b8",
    fontSize: "10px",
    fontWeight: "700",
  },

  modalTitle: {
    margin: "9px 0 0",
    color: "#172554",
    fontSize: "23px",
    lineHeight: 1.3,
    fontWeight: "1000",
    wordBreak: "break-word",
  },

  modalMessage: {
    marginTop: "16px",
    color: "#334155",
    fontSize: "13px",
    lineHeight: 1.8,
    fontWeight: "600",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    padding: "16px",
  },

  modalBottom: {
    marginTop: "17px",
    paddingTop: "14px",
    borderTop: "1px solid #e2e8f0",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    flexWrap: "wrap",
  },

  likeButton: {
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#475569",
    padding: "8px 11px",
    borderRadius: "9px",
    fontSize: "11px",
    fontWeight: "1000",
    display: "flex",
    alignItems: "center",
    gap: "7px",
  },

  likeButtonActive: {
    background: "#fff1f2",
    border:
      "1px solid #fecdd3",
    color: "#be123c",
  },

  likeCount: {
    background: "#f1f5f9",
    color: "#475569",
    minWidth: "19px",
    height: "19px",
    padding: "0 4px",
    borderRadius: "999px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "9px",
    fontWeight: "1000",
  },

  notice: {
    background: "#ffffff",
    border: "1px solid #dbeafe",
    borderRadius: "17px",
    padding: "15px 18px",
    display: "flex",
    alignItems: "center",
    gap: "13px",
    marginBottom: "25px",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
  },

  noticeIcon: {
    width: "40px",
    height: "40px",
    minWidth: "40px",
    borderRadius: "11px",
    background: "#eff6ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "19px",
  },

  noticeTitle: {
    color: "#172554",
    fontSize: "13px",
    fontWeight: "900",
  },

  noticeText: {
    margin: "3px 0 0",
    color: "#64748b",
    fontSize: "11px",
    lineHeight: 1.5,
    fontWeight: "600",
  },

  sectionHeading: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: "15px",
    marginBottom: "15px",
  },

  sectionEyebrow: {
    color: "#2563eb",
    fontSize: "9px",
    fontWeight: "1000",
    letterSpacing: "2px",
    marginBottom: "3px",
  },

  sectionTitle: {
    margin: 0,
    fontSize: "24px",
    fontWeight: "1000",
    color: "#172554",
  },

  serviceCount: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    color: "#64748b",
    padding: "8px 11px",
    borderRadius: "9px",
    fontSize: "10px",
    fontWeight: "900",
  },

  cardGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(3,minmax(0,1fr))",
    gap: "15px",
  },

  serviceCard: {
    border: "1px solid #e2e8f0",
    background: "#ffffff",
    borderRadius: "19px",
    overflow: "hidden",
    padding: 0,
    textAlign: "left",
    cursor: "pointer",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
  },

  cardTop: {
    padding: "15px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },

  cardBlue: {
    background:
      "linear-gradient(135deg,#dbeafe,#bfdbfe)",
  },

  cardPurple: {
    background:
      "linear-gradient(135deg,#ede9fe,#ddd6fe)",
  },

  cardGreen: {
    background:
      "linear-gradient(135deg,#dcfce7,#bbf7d0)",
  },

  cardOrange: {
    background:
      "linear-gradient(135deg,#ffedd5,#fed7aa)",
  },

  cardPink: {
    background:
      "linear-gradient(135deg,#fce7f3,#fbcfe8)",
  },

  cardIndigo: {
    background:
      "linear-gradient(135deg,#e0e7ff,#c7d2fe)",
  },

  cardCyan: {
    background:
      "linear-gradient(135deg,#cffafe,#a5f3fc)",
  },

  // NEW QUIZ CARD STYLE
  cardQuiz: {
    background:
      "linear-gradient(135deg,#fef9c3,#fde68a)",
  },

  cardIcon: {
    width: "47px",
    height: "47px",
    borderRadius: "14px",
    background:
      "rgba(255,255,255,0.72)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "23px",
  },

  arrow: {
    width: "30px",
    height: "30px",
    borderRadius: "50%",
    background:
      "rgba(255,255,255,0.65)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#172554",
    fontWeight: "1000",
  },

  cardBody: {
    padding: "17px",
  },

  cardTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "17px",
    fontWeight: "1000",
  },

  cardDescription: {
    margin: "7px 0 0",
    color: "#64748b",
    fontSize: "11px",
    lineHeight: 1.6,
    minHeight: "36px",
    fontWeight: "600",
  },

  openLink: {
    marginTop: "13px",
    color: "#2563eb",
    fontSize: "11px",
    fontWeight: "1000",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },

  bottomPanel: {
    marginTop: "20px",
    background:
      "linear-gradient(135deg,#ffffff,#f8fafc)",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "17px",
    display: "flex",
    alignItems: "center",
    gap: "13px",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
    flexWrap: "wrap",
  },

  bottomIcon: {
    width: "48px",
    height: "48px",
    borderRadius: "13px",
    background: "#eef2ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "23px",
  },

  bottomText: {
    flex: 1,
    minWidth: "200px",
  },

  bottomTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "14px",
    fontWeight: "1000",
  },

  bottomDescription: {
    margin: "4px 0 0",
    color: "#64748b",
    fontSize: "11px",
    fontWeight: "600",
  },

  profileButton: {
    border: "none",
    background: "#2563eb",
    color: "#ffffff",
    padding: "10px 15px",
    borderRadius: "9px",
    fontWeight: "900",
    cursor: "pointer",
  },

  footer: {
    marginTop: "25px",
    padding: "18px 5px",
    borderTop: "1px solid #e2e8f0",
    display: "flex",
    justifyContent: "space-between",
    gap: "10px",
    color: "#94a3b8",
    fontSize: "10px",
    fontWeight: "700",
    flexWrap: "wrap",
  },

  footerBrand: {
    color: "#475569",
    fontWeight: "900",
  },
};










