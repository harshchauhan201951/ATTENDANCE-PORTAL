"use client";

import {
  CSSProperties,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { isStudentEligibleForDate } from "../../../lib/admission-date";
import { formatFeeMonth, getStudentFeeLockedMonths, resultMonthKey } from "../../../lib/student-fee-result-lock";

type Quiz = {
  id: number;
  title: string;
  description: string | null;
  class_name: string | null;
  target_classes: string[] | null;
  subject: string | null;
  scheduled_date: string;
  scheduled_time: string;
  duration_minutes: number;
  marks_per_question: number;
  negative_marks: number;
  pass_percentage: number;
  is_published: boolean;
};

type QuizResult = {
  id?: number;
  quiz_id: number;
  student_id?: number;
  attempt_number?: number | null;
  obtained_marks: number | null;
  percentage: number | null;
  result_status: string | null;
  started_at?: string | null;
  submitted_at?: string | null;
  submission_type?: string | null;
  created_at?: string | null;
};

function isCompletedQuizResult(result: QuizResult): boolean {
  const status = String(result.result_status || "").trim().toUpperCase();
  return Boolean(result.submitted_at) || ["PASS", "PASSED", "FAIL", "FAILED", "SUBMITTED", "COMPLETED"].includes(status);
}

type Student = {
  id: number;
  student_name: string | null;
  student_username: string | null;
  class_name: string | null;
  admission_date?: string | null;
  admission_history?: { date?: string | null; type?: string | null }[] | null;
  is_active?: boolean | null;
};

export default function StudentQuizTestsPage() {
  const router = useRouter();

  const [student, setStudent] =
    useState<Student | null>(null);

  const [quizzes, setQuizzes] =
    useState<Quiz[]>([]);

  const [results, setResults] =
    useState<QuizResult[]>([]);
  const [feeLockedResultMonths, setFeeLockedResultMonths] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);

  const [now, setNow] = useState(() => new Date());

  const [liveSlideIndex, setLiveSlideIndex] = useState(0);

  const [reattemptQuizIds, setReattemptQuizIds] = useState<Set<number>>(new Set());

  const [errorMessage, setErrorMessage] =
    useState("");

  const [openQuizSections, setOpenQuizSections] = useState<Set<string>>(
    () => new Set(["live"])
  );

  function toggleQuizSection(section: string) {
    setOpenQuizSections((current) => {
      const next = new Set(current);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function normalizeClass(
    value: unknown
  ): string {
    if (typeof value !== "string") {
      return "";
    }

    return value
      .trim()
      .toUpperCase()
      .replace(/^CLASS\s+/i, "")
      .replace(/\s+/g, " ");
  }

  function quizBelongsToStudent(
    quiz: Quiz,
    studentClass: string
  ): boolean {
    const normalizedStudentClass =
      normalizeClass(studentClass);

    if (!normalizedStudentClass) {
      return false;
    }

    const targetClasses = Array.isArray(
      quiz.target_classes
    )
      ? quiz.target_classes
          .filter(
            (
              item
            ): item is string =>
              typeof item === "string"
          )
          .map((item) =>
            normalizeClass(item)
          )
          .filter(Boolean)
      : [];

    if (targetClasses.length > 0) {
      return targetClasses.includes(
        normalizedStudentClass
      );
    }

    return (
      normalizeClass(
        quiz.class_name
      ) === normalizedStudentClass
    );
  }

  async function loadDashboard() {
    setLoading(true);
    setErrorMessage("");

    try {
      let currentStudentId:
        | number
        | null = null;

      let actualStudent: Student | null =
        null;

      const username =
        localStorage.getItem(
          "student_username"
        ) ||
        localStorage.getItem(
          "studentUsername"
        ) ||
        "";

      const storedId =
        localStorage.getItem(
          "studentId"
        ) ||
        localStorage.getItem(
          "student_id"
        ) ||
        localStorage.getItem(
          "attendance_student_id"
        ) ||
        "";

      if (username) {
        const { data, error } =
          await supabase
            .from("students")
            .select(
              "id,student_name,student_username,class_name,admission_date,admission_history,is_active"
            )
            .eq(
              "student_username",
              username
            )
            .maybeSingle();

        if (error) {
          console.error(
            "Student username lookup error:",
            error
          );
        }

        if (data?.id) {
          currentStudentId =
            Number(data.id);

          actualStudent =
            data as Student;

          setStudent(
            actualStudent
          );

          localStorage.setItem(
            "studentId",
            String(currentStudentId)
          );
        }
      }

      if (
        currentStudentId === null &&
        storedId
      ) {
        const numericId =
          Number(storedId);

        if (
          Number.isFinite(
            numericId
          ) &&
          numericId > 0
        ) {
          const { data, error } =
            await supabase
              .from("students")
              .select(
              "id,student_name,student_username,class_name,admission_date,admission_history,is_active"
              )
              .eq(
                "id",
                numericId
              )
              .maybeSingle();

          if (error) {
            console.error(
              "Student ID lookup error:",
              error
            );
          }

          if (data?.id) {
            currentStudentId =
              Number(data.id);

            actualStudent =
              data as Student;

            setStudent(
              actualStudent
            );
          }
        }
      }

      if (
        currentStudentId === null ||
        !actualStudent
      ) {
        setErrorMessage(
          "Student login information not found. Please login again."
        );

        setLoading(false);
        return;
      }

      const {
        data: quizData,
        error: quizError,
      } = await supabase
        .from("quiz_tests")
        .select(
          `
          id,
          title,
          description,
          class_name,
          target_classes,
          subject,
          scheduled_date,
          scheduled_time,
          duration_minutes,
          marks_per_question,
          negative_marks,
          pass_percentage,
          is_published
          `
        )
        .eq(
          "is_published",
          true
        )
        .order(
          "scheduled_date",
          {
            ascending: true,
          }
        )
        .order(
          "scheduled_time",
          {
            ascending: true,
          }
        );

      if (quizError) {
        console.error(
          "Quiz loading error:",
          quizError
        );

        setErrorMessage(
          `Could not load quizzes: ${quizError.message}`
        );

        setLoading(false);
        return;
      }

      const actualStudentClass =
        actualStudent.class_name ||
        "";

      const filteredQuizzes =
        ((quizData ||
          []) as Quiz[]).filter(
          (quiz) =>
            quizBelongsToStudent(
              quiz,
              actualStudentClass
            ) && actualStudent.is_active !== false && isStudentEligibleForDate(actualStudent.admission_date, actualStudent.admission_history, quiz.scheduled_date, actualStudent.is_active)
        );


      let visibleQuizzes = filteredQuizzes;

      const reattemptResponse = await fetch(
        `/api/quiz-tests/reattempt?studentId=${currentStudentId}`,
        { cache: "no-store" }
      );

      if (reattemptResponse.ok) {
        const reattemptData = await reattemptResponse.json();
        const ids = Array.isArray(reattemptData?.quizIds)
          ? reattemptData.quizIds
              .map((id: unknown) => Number(id))
              .filter((id: number) => Number.isInteger(id) && id > 0)
          : [];

        setReattemptQuizIds(new Set(ids));

        if (ids.length > 0) {
          const { data: authorizedQuizRows, error: authorizedQuizError } =
            await supabase
              .from("quiz_tests")
              .select(
                "id,title,description,class_name,target_classes,subject,scheduled_date,scheduled_time,duration_minutes,marks_per_question,negative_marks,pass_percentage,is_published"
              )
              .in("id", ids);

          if (!authorizedQuizError && authorizedQuizRows) {
            const byId = new Map<number, Quiz>();
            visibleQuizzes.forEach((quiz) => byId.set(Number(quiz.id), quiz));
            (authorizedQuizRows as Quiz[])
              .filter((quiz) => quiz.is_published)
              .forEach((quiz) => byId.set(Number(quiz.id), quiz));
            const authorizedIds = new Set(ids);
            visibleQuizzes = Array.from(byId.values()).filter(
              (quiz) =>
                authorizedIds.has(Number(quiz.id)) ||
                actualStudent?.is_active !== false && isStudentEligibleForDate(actualStudent?.admission_date, actualStudent?.admission_history, quiz.scheduled_date, actualStudent?.is_active)
            );
          }
        }
      } else {
        setReattemptQuizIds(new Set());
      }

      setQuizzes(visibleQuizzes);

      const feeLockedMonths = await getStudentFeeLockedMonths(supabase, currentStudentId);

      const {
        data: resultData,
        error: resultError,
      } = await supabase
        .from("quiz_results")
        .select(
          "id,quiz_id,student_id,attempt_number,obtained_marks,percentage,result_status,started_at,submitted_at,submission_type,created_at"
        )
        .eq(
          "student_id",
          currentStudentId
        )
        .order("submitted_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });

      if (resultError) {
        console.error(
          "Quiz results loading error:",
          resultError
        );

        setResults([]);
      } else {
        const quizMonthById = new Map(visibleQuizzes.map((quiz) => [Number(quiz.id), resultMonthKey(quiz.scheduled_date)]));
        const visibleResultRows = ((resultData || []) as QuizResult[]).filter((result) => !feeLockedMonths.has(quizMonthById.get(Number(result.quiz_id)) || ""));
        setFeeLockedResultMonths([...feeLockedMonths]);
        setResults(
          visibleResultRows
        );
      }
    } catch (error) {
      console.error(
        "Unexpected quiz dashboard error:",
        error
      );

      setErrorMessage(
        "Something went wrong while loading your quiz dashboard."
      );
    } finally {
      setLoading(false);
    }
  }

  function getStartTime(
    quiz: Quiz
  ): Date {
    return new Date(`${quiz.scheduled_date}T05:00:00+05:30`);
  }

  function getEndTime(
    quiz: Quiz
  ): Date {
    return new Date(`${quiz.scheduled_date}T21:00:00+05:30`);
  }

  function getStatus(
    quiz: Quiz
  ):
    | "LIVE"
    | "UPCOMING"
    | "ENDED" {
const start =
      getStartTime(
        quiz
      );

    const end =
      getEndTime(
        quiz
      );

    if (now < start) {
      return "UPCOMING";
    }

    if (
      now >= start &&
      now <= end
    ) {
      return "LIVE";
    }

    return "ENDED";
  }

  function hasAttempted(
    quizId: number
  ): boolean {
    return results.some((result) =>
      Number(result.quiz_id) === Number(quizId) &&
      isCompletedQuizResult(result)
    );
  }

  function getResult(
    quizId: number
  ):
    | QuizResult
    | undefined {
    const matching = results.filter((result) => Number(result.quiz_id) === Number(quizId));
    if (!matching.length) return undefined;
    const completed = matching.filter(isCompletedQuizResult);
    const candidates = completed.length ? completed : matching;
    return [...candidates].sort((a, b) => {
      const attemptDiff = Number(b.attempt_number || 0) - Number(a.attempt_number || 0);
      if (attemptDiff !== 0) return attemptDiff;
      return String(b.submitted_at || b.created_at || b.started_at || "").localeCompare(String(a.submitted_at || a.created_at || a.started_at || ""));
    })[0];
  }

  function getDisplayedStudentResultStatus(result: QuizResult): string {
    const status = String(result.result_status || "").trim().toUpperCase();
    const quiz = quizzes.find((item) => Number(item.id) === Number(result.quiz_id));
    const pendingStatuses = ["", "IN_PROGRESS", "IN PROGRESS", "PENDING", "NOT_ATTEMPT", "NOT_ATTEMPTED", "NOT_SUBMITTED"];
    if (
      quiz?.scheduled_date &&
      !result.submitted_at &&
      pendingStatuses.includes(status) &&
      !reattemptQuizIds.has(quiz.id) &&
      Date.now() >= new Date(`${quiz.scheduled_date}T21:00:00+05:30`).getTime()
    ) return "FAIL";

    if (status === "PASS" || status === "PASSED") return "PASS";
    if (status === "FAIL" || status === "FAILED") return "FAIL";
    if (result.submitted_at && ["", "IN_PROGRESS", "IN PROGRESS", "PENDING"].includes(status)) {
      const quiz = quizzes.find((item) => Number(item.id) === Number(result.quiz_id));
      const configured = quiz?.pass_percentage == null ? 40 : Number(quiz.pass_percentage);
      const passPercentage = Number.isFinite(configured) && configured >= 0 ? configured : 40;
      return Number(result.percentage || 0) >= passPercentage ? "PASS" : "FAIL";
    }
    return status || "IN_PROGRESS";
  }

  function getClassDisplay(): string {
    if (
      !student?.class_name
    ) {
      return "Class not available";
    }

    const normalized =
      normalizeClass(
        student.class_name
      );

    if (
      /^\d+$/.test(
        normalized
      )
    ) {
      return `Class ${normalized}`;
    }

    return student.class_name;
  }

  function getTodayInIST(): string {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${value.year}-${value.month}-${value.day}`;
  }

  const todayInIST = getTodayInIST();

  // An unused teacher-authorized re-attempt is available regardless of
  // the quiz's original date/time window. Include every normal quiz scheduled
  // for today as well, so the alert carousel covers the full day's schedule.
  const liveQuizzes = quizzes.filter(
    (quiz) =>
      quiz.is_published &&
      (reattemptQuizIds.has(quiz.id) ||
        (quiz.scheduled_date === todayInIST && !hasAttempted(quiz.id)))
  );

  useEffect(() => {
    if (liveQuizzes.length < 2) {
      setLiveSlideIndex(0);
      return;
    }

    const timer = window.setInterval(() => {
      setLiveSlideIndex((current) => (current + 1) % liveQuizzes.length);
    }, 5500);

    return () => window.clearInterval(timer);
  }, [liveQuizzes.length]);

  const activeLiveQuiz = liveQuizzes[liveSlideIndex] || liveQuizzes[0];

  const upcomingQuizzes =
    quizzes.filter(
      (quiz) =>
        !reattemptQuizIds.has(quiz.id) &&
        quiz.scheduled_date !== todayInIST &&
        getStatus(
          quiz
        ) === "UPCOMING"
    );

  const availableQuizzes = quizzes.filter(
    (quiz) =>
      quiz.is_published &&
      (reattemptQuizIds.has(quiz.id) ||
        (getStatus(quiz) === "LIVE" && !hasAttempted(quiz.id)))
  );

  const activeLiveQuizStatus = activeLiveQuiz
    ? reattemptQuizIds.has(activeLiveQuiz.id)
      ? "LIVE"
      : getStatus(activeLiveQuiz)
    : "ENDED";
  const activeLiveQuizCanStart = activeLiveQuizStatus === "LIVE";

  const missedDeadlineResults: QuizResult[] = quizzes
    .filter((quiz) =>
      Boolean(quiz.scheduled_date) &&
      !reattemptQuizIds.has(quiz.id) &&
      Date.now() >= new Date(`${quiz.scheduled_date}T21:00:00+05:30`).getTime() &&
      !results.some((result) => Number(result.quiz_id) === Number(quiz.id))
    )
    .map((quiz) => ({
      quiz_id: quiz.id,
      obtained_marks: 0,
      percentage: 0,
      result_status: "FAIL",
      attempt_number: 0,
      submitted_at: null,
      created_at: `${quiz.scheduled_date}T15:30:00.000Z`,
      submission_type: "deadline_missed",
    }));
  const completedResults = [
    ...results.filter(isCompletedQuizResult),
    ...missedDeadlineResults,
  ].filter((result) => !feeLockedResultMonths.includes(resultMonthKey(quizzes.find((quiz) => Number(quiz.id) === Number(result.quiz_id))?.scheduled_date)));

  const passedResults =
    completedResults.filter(
      (result) =>
        getDisplayedStudentResultStatus(result) === "PASS"
    );

  const failedResults =
    completedResults.filter(
      (result) =>
        getDisplayedStudentResultStatus(result) === "FAIL"
    );

  const averagePercentage =
    completedResults.length > 0
      ? completedResults.reduce(
          (
            total,
            result
          ) =>
            total +
            Number(
              result.percentage ||
                0
            ),
          0
        ) /
        completedResults.length
      : 0;

  if (loading) {
    return (
      <main
        style={styles.page}
      >
        <div
          style={
            styles.loadingBox
          }
        >
          <div
            style={
              styles.loadingSpinner
            }
          />

          <h2
            style={
              styles.loadingTitle
            }
          >
            Loading Quiz Dashboard...
          </h2>

          <p
            style={
              styles.loadingText
            }
          >
            Checking your class and available quizzes.
          </p>
        </div>
      </main>
    );
  }

  if (errorMessage) {
    return (
      <main
        style={styles.page}
      >
        <div
          style={
            styles.errorBox
          }
        >
          <div
            style={
              styles.errorIcon
            }
          >
            !
          </div>

          <h1
            style={
              styles.errorTitle
            }
          >
            Quiz Dashboard
          </h1>

          <p
            style={
              styles.errorText
            }
          >
            {errorMessage}
          </p>

          <button
            type="button"
            onClick={() =>
              router.push("/")
            }
            style={
              styles.primaryButton
            }
          >
            Login Again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      style={styles.page}
      className="student-quiz-page"
    >
      <div
        style={
          styles.container
        }
        className="student-quiz-container"
      >
        {/* HEADER */}

        <header
          style={
            styles.header
          }
          className="quiz-dashboard-header"
        >
          <div
            className="quiz-header-content"
          >
            <div
              style={
                styles.headerEyebrow
              }
            >
              RACER ACADEMY
            </div>

            <h1
              style={
                styles.headerTitle
              }
            >
              Quiz Dashboard
            </h1>

            <p
              style={
                styles.headerSubtitle
              }
            >
              Welcome back,{" "}
              <strong>
                {student?.student_name ||
                  "Student"}
              </strong>
              . Check scheduled tests, attempt live quizzes and track your results.
            </p>
          </div>

          <div
            style={
              styles.classBadge
            }
            className="quiz-class-badge"
          >
            <div
              style={
                styles.classBadgeSmall
              }
            >
              YOUR CLASS
            </div>

            <div
              style={
                styles.classBadgeValue
              }
            >
              {getClassDisplay()}
            </div>
          </div>
        </header>

        {/* STATS */}

        <section
          style={
            styles.statsGrid
          }
          className="quiz-stats-grid quiz-stats-horizontal"
        >
          <StatCard
            icon="📚"
            label="Total Quizzes"
            value={String(
              quizzes.length
            )}
          />

          <StatCard
            icon="✍️"
            label="Attempted"
            value={String(
              results.length
            )}
          />

          <StatCard
            icon="🏆"
            label="Passed"
            value={String(
              passedResults.length
            )}
          />

          <StatCard
            icon="✕"
            label="Failed"
            value={String(
              failedResults.length
            )}
          />

          <StatCard
            icon="%"
            label="Average"
            value={`${averagePercentage.toFixed(
              1
            )}%`}
          />
        </section>

        {/* QUICK ACTIONS */}

        <section
          style={
            styles.quickGrid
          }
          className="quiz-quick-grid"
        >
          <button
            type="button"
            onClick={() =>
              router.push(
                "/student/quiz-tests/available"
              )
            }
            style={
              styles.quickCard
            }
            className="quiz-quick-card"
          >
            <div
              style={
                styles.quickIcon
              }
              className="quiz-quick-icon"
            >
              📝
            </div>

            <div
              className="quiz-quick-content"
            >
              <h2
                style={
                  styles.quickTitle
                }
              >
                Available Quizzes
              </h2>

              <p
                style={
                  styles.quickText
                }
              >
                View quizzes available to attempt
              </p>
            </div>

            <span
              className="quiz-quick-count"
              aria-label={`${availableQuizzes.length} available quizzes`}
              style={{
                display: "inline-flex",
                minWidth: "28px",
                height: "28px",
                padding: "0 7px",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "999px",
                background: "#eef2ff",
                color: "#4338ca",
                fontSize: "12px",
                fontWeight: 900,
                flexShrink: 0,
              }}
            >
              {availableQuizzes.length}
            </span>

            <span
              style={
                styles.quickArrow
              }
              aria-hidden="true"
            >›
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(
                "/student/quiz-tests/history"
              )
            }
            style={
              styles.quickCard
            }
            className="quiz-quick-card"
          >
            <div
              style={
                styles.quickIcon
              }
              className="quiz-quick-icon"
            >
              🕘
            </div>

            <div
              className="quiz-quick-content"
            >
              <h2
                style={
                  styles.quickTitle
                }
              >
                Quiz History
              </h2>

              <p
                style={
                  styles.quickText
                }
              >
                View all your previous attempts
              </p>
            </div>

            <span
              style={
                styles.quickArrow
              }
              aria-hidden="true"
            >›
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              router.push(
                "/student/quiz-tests/results"
              )
            }
            style={
              styles.quickCard
            }
            className="quiz-quick-card"
          >
            <div
              style={
                styles.quickIcon
              }
              className="quiz-quick-icon"
            >
              📈
            </div>

            <div
              className="quiz-quick-content"
            >
              <h2
                style={
                  styles.quickTitle
                }
              >
                My Results
              </h2>

              <p
                style={
                  styles.quickText
                }
              >
                Check scores and performance
              </p>
            </div>

            <span
              style={
                styles.quickArrow
              }
              aria-hidden="true"
            >›
            </span>
          </button>
          <button type="button" onClick={() => router.push("/student/quiz-tests/results?offline=1")} style={styles.quickCard} className="quiz-quick-card">
            <div style={styles.quickIcon} className="quiz-quick-icon">🧾</div>
            <div className="quiz-quick-content"><h2 style={styles.quickTitle}>Offline Quiz Tests</h2><p style={styles.quickText}>View offline marks entered by your teacher</p></div>
            <span style={styles.quickArrow} aria-hidden="true">›</span>
          </button>
        </section>

        {activeLiveQuiz && (
          <section
            className="quiz-live-bulletin"
            aria-label="Live quiz alerts"
            aria-roledescription="carousel"
          >
            <div className="quiz-live-ribbon">
              <span className="quiz-live-breaking">BREAKING</span>
              <span className="quiz-live-ribbon-dot" aria-hidden="true" />
              <span>LIVE QUIZ ALERT</span>
              <span className="quiz-live-ribbon-message">
                {liveQuizzes.length} quiz{liveQuizzes.length === 1 ? " is" : "es are"} scheduled today or reopened by your teacher
              </span>
            </div>

            <div className="quiz-live-bulletin-body">
              <div className="quiz-live-slide" key={activeLiveQuiz.id} aria-live="polite">
                <div className="quiz-live-kicker">
                  <span className="quiz-live-dot" aria-hidden="true" />
                  {reattemptQuizIds.has(activeLiveQuiz.id)
                    ? "TEACHER RE-ATTEMPT"
                    : activeLiveQuizStatus === "LIVE"
                      ? "LIVE NOW"
                      : activeLiveQuizStatus === "UPCOMING"
                        ? "TODAY · OPENS SOON"
                        : "TODAY · WINDOW ENDED"}
                  <span className="quiz-live-slide-number">
                    {String(liveSlideIndex + 1).padStart(2, "0")} / {String(liveQuizzes.length).padStart(2, "0")}
                  </span>
                </div>

                <h2>{activeLiveQuiz.title}</h2>
                <p className="quiz-live-description">
                  {activeLiveQuiz.subject || activeLiveQuiz.description || "Your quiz is open. Start now and finish within the time limit."}
                </p>

                <div className="quiz-live-meta">
                  <span>{formatQuizDate(activeLiveQuiz.scheduled_date)}</span>
                  <span>5:00 AM – 9:00 PM IST</span>
                  <span>{activeLiveQuiz.duration_minutes} min</span>
                  {reattemptQuizIds.has(activeLiveQuiz.id) && (
                    <span className="quiz-live-reattempt-tag">TEACHER RE-ATTEMPT</span>
                  )}
                </div>
              </div>

              <div className="quiz-live-side">
                <div className="quiz-live-total" aria-label={`${liveQuizzes.length} live quizzes`}>
                  <strong>{String(liveQuizzes.length).padStart(2, "0")}</strong>
                  <span>LIVE<br />QUIZ{liveQuizzes.length === 1 ? "" : "ES"}</span>
                </div>

                <button
                  type="button"
                  className="quiz-live-start"
                  disabled={!activeLiveQuizCanStart}
                  onClick={() => activeLiveQuizCanStart && router.push(`/student/quiz-tests/attempt?quizId=${activeLiveQuiz.id}${reattemptQuizIds.has(activeLiveQuiz.id) ? "&reattempt=true" : ""}`)}
                >
                  {activeLiveQuizCanStart
                    ? reattemptQuizIds.has(activeLiveQuiz.id) ? "Start Re-attempt" : "Start Quiz"
                    : activeLiveQuizStatus === "UPCOMING" ? "Opens at 5:00 AM IST" : "Quiz window ended"}
                  {activeLiveQuizCanStart && <span aria-hidden="true">→</span>}
                </button>

                {liveQuizzes.length > 1 && (
                  <div className="quiz-live-controls" aria-label="Choose a live quiz">
                    <button
                      type="button"
                      className="quiz-live-arrow"
                      aria-label="Previous live quiz"
                      onClick={() => setLiveSlideIndex((current) => (current - 1 + liveQuizzes.length) % liveQuizzes.length)}
                    >
                      ‹
                    </button>
                    <div className="quiz-live-dots">
                      {liveQuizzes.map((quiz, index) => (
                        <button
                          key={quiz.id}
                          type="button"
                          className={`quiz-live-dot-button ${index === liveSlideIndex ? "is-active" : ""}`}
                          aria-label={`Show live quiz ${index + 1}: ${quiz.title}`}
                          aria-current={index === liveSlideIndex ? "true" : undefined}
                          onClick={() => setLiveSlideIndex(index)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="quiz-live-arrow"
                      aria-label="Next live quiz"
                      onClick={() => setLiveSlideIndex((current) => (current + 1) % liveQuizzes.length)}
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* LIVE NOW */}

        <section
          style={
            styles.section
          }
          className={`quiz-section quiz-accordion ${openQuizSections.has("live") ? "is-open" : ""}`}
        >
          <div style={styles.sectionHeader} className="quiz-section-header">
            <button type="button" className="quiz-section-toggle" aria-expanded={openQuizSections.has("live")} onClick={() => toggleQuizSection("live")}>
              <div className="quiz-section-toggle-copy">
              <div className="quiz-section-heading">
              <div
                style={
                  styles.sectionEyebrow
                }
              >
                LIVE NOW · TODAY'S QUIZZES
              </div>

              <h2
                style={
                  styles.sectionTitle
                }
              >
                Quizzes You Can Attempt
              </h2>
              </div>
              </div>
            <span
              style={
                styles.countBadge
              }
              className="quiz-count-badge"
            >
              {liveQuizzes.length}
            </span>
            <span className="quiz-accordion-chevron" aria-hidden="true" />
            </button>
          </div>

          {liveQuizzes.length ===
          0 ? (
            <div
              style={
                styles.emptyBox
              }
              className="quiz-empty-box"
            >
              <div
                style={
                  styles.emptyIcon
                }
              className="quiz-empty-icon"
              >
                📝
              </div>

              <div
                className="quiz-empty-content"
              >
                <h3
                  style={
                    styles.emptyTitle
                  }
                >
                  No Live Quiz
                </h3>

                <p
                  style={
                    styles.emptyText
                  }
                >
                  There are currently no live quizzes for {getClassDisplay()}.
                </p>
              </div>
            </div>
          ) : (
            <div
              style={
                styles.quizGrid
              }
              className="quiz-grid"
            >
              {liveQuizzes.map(
                (quiz) => (
                  <QuizCard
                    key={quiz.id}
                    quiz={quiz}
                    status={reattemptQuizIds.has(quiz.id) ? "LIVE" : getStatus(quiz)}
                    attempted={!reattemptQuizIds.has(quiz.id) && hasAttempted(quiz.id)}
                    result={getResult(
                      quiz.id
                    )}
                    onStart={() =>
                      router.push(
                        `/student/quiz-tests/attempt?quizId=${quiz.id}${reattemptQuizIds.has(quiz.id) ? "&reattempt=true" : ""}`
                      )
                    }
                    onResult={() =>
                      router.push(
                        `/student/quiz-tests/results?quizId=${quiz.id}`
                      )
                    }
                  />
                )
              )}
            </div>
          )}
        </section>

        {/* UPCOMING */}

        <section
          style={
            styles.section
          }
          className={`quiz-section quiz-accordion ${openQuizSections.has("upcoming") ? "is-open" : ""}`}
        >
          <div style={styles.sectionHeader} className="quiz-section-header">
            <button type="button" className="quiz-section-toggle" aria-expanded={openQuizSections.has("upcoming")} onClick={() => toggleQuizSection("upcoming")}>
              <div className="quiz-section-toggle-copy">
              <div className="quiz-section-heading">
              <div
                style={
                  styles.sectionEyebrow
                }
              >
                CALENDAR
              </div>

              <h2
                style={
                  styles.sectionTitle
                }
              >
                Upcoming Quizzes
              </h2>
              </div>
              </div>
              <span className="quiz-accordion-count">{upcomingQuizzes.length}</span>
              <span className="quiz-accordion-chevron" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/student/quiz-tests/available"
                )
              }
              style={
                styles.viewAllButton
              }
              className="quiz-view-all-button"
            >
              View All 
            </button>
          </div>

          {upcomingQuizzes.length ===
          0 ? (
            <div
              style={
                styles.emptyBox
              }
              className="quiz-empty-box"
            >
              <div
                style={
                  styles.emptyIcon
                }
                className="quiz-empty-icon"
              >
                🗓️
              </div>

              <div
                className="quiz-empty-content"
              >
                <h3
                  style={
                    styles.emptyTitle
                  }
                >
                  No Upcoming Quizzes
                </h3>

                <p
                  style={
                    styles.emptyText
                  }
                >
                  There are currently no scheduled quizzes waiting for you.
                </p>
              </div>
            </div>
          ) : (
            <div
              style={
                styles.quizGrid
              }
              className="quiz-grid"
            >
              {upcomingQuizzes
                .slice(0, 4)
                .map(
                  (quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      status={reattemptQuizIds.has(quiz.id) ? "LIVE" : "UPCOMING"}
                      attempted={
                        !reattemptQuizIds.has(quiz.id) &&
                        hasAttempted(quiz.id)
                      }
                      result={getResult(
                        quiz.id
                      )}
                      onStart={() =>
                        router.push(
                          `/student/quiz-tests/attempt?quizId=${quiz.id}${reattemptQuizIds.has(quiz.id) ? "&reattempt=true" : ""}`
                        )
                      }
                      onResult={() =>
                        router.push(
                          `/student/quiz-tests/results?quizId=${quiz.id}`
                        )
                      }
                    />
                  )
                )}
            </div>
          )}
        </section>

        {/* AVAILABLE */}

        <section
          style={
            styles.section
          }
          className={`quiz-section quiz-accordion ${openQuizSections.has("available") ? "is-open" : ""}`}
        >
          <div style={styles.sectionHeader} className="quiz-section-header">
            <button type="button" className="quiz-section-toggle" aria-expanded={openQuizSections.has("available")} onClick={() => toggleQuizSection("available")}>
              <div className="quiz-section-toggle-copy">
              <div className="quiz-section-heading">
              <div
                style={
                  styles.sectionEyebrow
                }
              >
                AVAILABLE
              </div>

              <h2
                style={
                  styles.sectionTitle
                }
              >
                Available Quizzes
              </h2>
              </div>
              </div>
              <span className="quiz-accordion-count">{availableQuizzes.length}</span>
              <span className="quiz-accordion-chevron" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/student/quiz-tests/available"
                )
              }
              style={
                styles.viewAllButton
              }
              className="quiz-view-all-button"
            >
              View All 
            </button>
          </div>

          {availableQuizzes.length ===
          0 ? (
            <div
              style={
                styles.emptyBox
              }
              className="quiz-empty-box"
            >
              <div
                style={
                  styles.emptyIcon
                }
                className="quiz-empty-icon"
              >
                📝
              </div>

              <div
                className="quiz-empty-content"
              >
                <h3
                  style={
                    styles.emptyTitle
                  }
                >
                  No Available Quizzes
                </h3>

                <p
                  style={
                    styles.emptyText
                  }
                >
                  There are currently no available quizzes for {getClassDisplay()}.
                </p>
              </div>
            </div>
          ) : (
            <div
              style={
                styles.quizGrid
              }
              className="quiz-grid"
            >
              {availableQuizzes
                .slice(0, 6)
                .map(
                  (quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      status={reattemptQuizIds.has(quiz.id) ? "LIVE" : getStatus(quiz)}
                      attempted={
                        !reattemptQuizIds.has(quiz.id) &&
                        hasAttempted(quiz.id)
                      }
                      result={getResult(
                        quiz.id
                      )}
                      onStart={() =>
                        router.push(
                          `/student/quiz-tests/attempt?quizId=${quiz.id}${reattemptQuizIds.has(quiz.id) ? "&reattempt=true" : ""}`
                        )
                      }
                      onResult={() =>
                        router.push(
                          `/student/quiz-tests/results?quizId=${quiz.id}`
                        )
                      }
                    />
                  )
                )}
            </div>
          )}
        </section>

        {/* RECENT RESULTS */}

        <section
          style={
            styles.section
          }
          className={`quiz-section quiz-accordion ${openQuizSections.has("results") ? "is-open" : ""}`}
        >
          <div style={styles.sectionHeader} className="quiz-section-header">
            <button type="button" className="quiz-section-toggle" aria-expanded={openQuizSections.has("results")} onClick={() => toggleQuizSection("results")}>
              <div className="quiz-section-toggle-copy">
              <div className="quiz-section-heading">
              <div
                style={
                  styles.sectionEyebrow
                }
              >
                PERFORMANCE
              </div>

              <h2
                style={
                  styles.sectionTitle
                }
              >
                Recent Results
              </h2>
              </div>
              </div>
              <span className="quiz-accordion-count">{completedResults.length}</span>
              <span className="quiz-accordion-chevron" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/student/quiz-tests/results"
                )
              }
              style={
                styles.viewAllButton
              }
              className="quiz-view-all-button"
            >
              All Results 
            </button>
          </div>

          {feeLockedResultMonths.length > 0 && <div role="status" style={{ margin: "0 0 14px", padding: "14px 16px", border: "1px solid #f0cf86", borderRadius: 14, background: "linear-gradient(135deg,#fff8e7,#fff1cd)", color: "#67420b" }}><strong>🔒 क्विज़ नतीजे लॉक रहेंगे (Quiz results will remain locked)</strong><p style={{ margin: "6px 0 9px", fontSize: 12, lineHeight: 1.5 }}>{feeLockedResultMonths.map(formatFeeMonth).join(", ")} तक की बकाया फीस जमा होने तक संबंधित क्विज़ नतीजे नहीं दिखेंगे (Quiz results will remain locked until fees due through each listed month are paid).</p><button type="button" onClick={() => router.push("/student/fees")} style={{ border: 0, borderRadius: 9, padding: "8px 12px", background: "#8b5a11", color: "#fff", fontWeight: 900 }}>बकाया फीस देखें (View pending fees)</button></div>}

          {completedResults.length ===
          0 ? (
            <div
              style={
                styles.emptyBox
              }
              className="quiz-empty-box"
            >
              <div
                style={
                  styles.emptyIcon
                }
                className="quiz-empty-icon"
              >
                📊
              </div>

              <div
                className="quiz-empty-content"
              >
                <h3
                  style={
                    styles.emptyTitle
                  }
                >
                  {feeLockedResultMonths.length ? "इस महीने तक की बकाया फीस जमा होने तक नतीजे नहीं दिखेंगे (Results will remain locked until fees due through this month are paid)" : "No Results Yet"}
                </h3>

                <p
                  style={
                    styles.emptyText
                  }
                >
                  {feeLockedResultMonths.length ? "इस महीने तक की बकाया फीस जमा होने तक क्विज़ नतीजे नहीं दिखेंगे (Quiz results will remain locked until fees due through this month are paid)." : "Your quiz results will appear here after you complete a quiz."}
                </p>
              </div>
            </div>
          ) : (
            <div
              style={
                styles.resultGrid
              }
              className="quiz-result-grid"
            >
              {completedResults
                .slice(0, 4)
                .map(
                  (
                    result,
                    index
                  ) => (
                    <div
                      key={`${result.quiz_id}-${index}`}
                      style={
                        styles.resultCard
                      }
                      className="quiz-result-card"
                    >
                      <div
                        style={
                          styles.resultTop
                        }
                      >
                        <div
                          style={
                            styles.resultIcon
                          }
                          className="quiz-result-icon"
                        >
                          📊
                        </div>

                        <div
                          style={
                            styles.resultInfo
                          }
                        >
                          <div
                            style={
                              styles.resultQuizId
                            }
                          >
                            QUIZ #{result.quiz_id}
                          </div>

                          <div
                            style={
                              styles.resultPercentage
                            }
                          >
                            {Number(
                              result.percentage ||
                                0
                            ).toFixed(
                              1
                            )}
                            %
                          </div>
                        </div>
                      </div>

                      <div
                        style={
                          styles.resultBottom
                        }
                      >
                        <span
                          style={
                            getDisplayedStudentResultStatus(result) === "PASS"
                              ? styles.passBadge
                              : styles.failBadge
                          }
                        >
                          {getDisplayedStudentResultStatus(result)}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/student/quiz-tests/results?quizId=${result.quiz_id}`
                            )
                          }
                          style={
                            styles.smallButton
                          }
                        >
                          View 
                        </button>
                      </div>
                    </div>
                  )
                )}
            </div>
          )}
        </section>

        {/* FOOTER */}

        <footer
          style={
            styles.footer
          }
          className="quiz-footer"
        >
          <span>
            RACER ACADEMY  •  Student Quiz Center
          </span>

          <span>
            Each quiz lasts 30 minutes.
          </span>
        </footer>
      </div>

      <style jsx global>{`
        *,
        *::before,
        *::after {
          box-sizing: border-box;
        }

        html,
        body {
          width: 100%;
          max-width: 100%;
          margin: 0;
          padding: 0;
          overflow-x: hidden !important;
        }

        body {
          min-width: 0 !important;
        }

        button {
          max-width: 100%;
        }

        .student-quiz-page {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          overflow-x: hidden !important;
        }

        .student-quiz-container {
          width: 100% !important;
          max-width: 1250px !important;
          min-width: 0 !important;
          margin: 18px auto 0 !important;
        }

        .quiz-live-bulletin {
          position: relative;
          overflow: hidden;
          margin: 0 0 22px;
          border: 1px solid #fecaca;
          border-radius: 23px;
          background: radial-gradient(circle at 90% 0%, rgba(251, 113, 133, .16), transparent 31%), linear-gradient(115deg, #fff7ed 0%, #fff1f2 54%, #fff 100%);
          box-shadow: 0 14px 36px rgba(190, 24, 93, .1);
        }

        .quiz-live-ribbon {
          min-height: 40px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 18px;
          background: linear-gradient(90deg, #b91c1c, #e11d48 58%, #be123c);
          color: #fff;
          font-size: 10px;
          font-weight: 950;
          letter-spacing: .13em;
        }

        .quiz-live-breaking {
          padding: 4px 7px;
          border: 1px solid rgba(255,255,255,.52);
          border-radius: 5px;
          background: rgba(255,255,255,.14);
        }

        .quiz-live-ribbon-dot,
        .quiz-live-dot {
          width: 8px;
          height: 8px;
          flex: 0 0 8px;
          border-radius: 50%;
          background: #fff;
          box-shadow: 0 0 0 4px rgba(255,255,255,.18);
          animation: quizLivePulse 1.5s infinite;
        }

        .quiz-live-ribbon-message {
          overflow: hidden;
          margin-left: auto;
          text-overflow: ellipsis;
          white-space: nowrap;
          letter-spacing: .04em;
          font-weight: 700;
          opacity: .9;
        }

        .quiz-live-bulletin-body {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 190px;
          align-items: center;
          gap: 24px;
          padding: 23px 26px 24px;
        }

        .quiz-live-slide { min-width: 0; animation: quizLiveSlideIn .38s ease both; }

        .quiz-live-kicker {
          display: flex;
          align-items: center;
          gap: 9px;
          color: #be123c;
          font-size: 10px;
          font-weight: 950;
          letter-spacing: .16em;
        }

        .quiz-live-dot { width: 9px; height: 9px; flex-basis: 9px; background: #e11d48; box-shadow: 0 0 0 4px rgba(225,29,72,.12); }
        .quiz-live-slide-number { margin-left: 4px; color: #9f1239; font-variant-numeric: tabular-nums; letter-spacing: .08em; }
        .quiz-live-slide h2 { margin: 12px 0 0; color: #172554; font-size: clamp(22px, 3vw, 32px); line-height: 1.12; font-weight: 950; letter-spacing: -.035em; }
        .quiz-live-description { margin: 8px 0 0; max-width: 680px; color: #64748b; font-size: 13px; line-height: 1.6; }
        .quiz-live-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 15px; }
        .quiz-live-meta > span { padding: 6px 9px; border: 1px solid #ffe4e6; border-radius: 999px; background: rgba(255,255,255,.82); color: #475569; font-size: 10px; font-weight: 800; }
        .quiz-live-meta > .quiz-live-reattempt-tag { border-color: #fbcfe8; background: #fdf2f8; color: #a21caf; }
        .quiz-live-side { display: flex; flex-direction: column; align-items: stretch; gap: 11px; }
        .quiz-live-total { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 67px; border: 1px solid #fecdd3; border-radius: 17px; background: rgba(255,255,255,.72); color: #9f1239; }
        .quiz-live-total strong { color: #be123c; font-size: 36px; line-height: 1; font-weight: 950; letter-spacing: -.06em; font-variant-numeric: tabular-nums; }
        .quiz-live-total span { font-size: 9px; line-height: 1.25; font-weight: 950; letter-spacing: .12em; }
        .quiz-live-start { min-height: 46px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 15px; border: 0; border-radius: 13px; background: linear-gradient(100deg, #be123c, #e11d48); color: #fff; box-shadow: 0 8px 18px rgba(190,24,93,.18); font-size: 12px; font-weight: 900; cursor: pointer; transition: transform .18s ease, box-shadow .18s ease; }
        .quiz-live-start:hover { transform: translateY(-1px); box-shadow: 0 11px 22px rgba(190,24,93,.24); }
        .quiz-live-start span { font-size: 18px; }
        .quiz-live-controls { display: flex; align-items: center; justify-content: center; gap: 12px; }
        .quiz-live-arrow { width: 23px; height: 23px; display: grid; place-items: center; padding: 0; border: 1px solid #fecdd3; border-radius: 8px; background: #fff; color: #be123c; font-size: 14px !important; line-height: 1; font-weight: 800; cursor: pointer; }
        .quiz-live-dots { display: flex; align-items: center; justify-content: center; gap: 5px; }
        .quiz-live-dot-button { width: 7px; height: 7px; padding: 0; border: 0; border-radius: 99px; background: #fda4af; cursor: pointer; transition: width .2s ease, background .2s ease; }
        .quiz-live-dot-button.is-active { width: 20px; background: #be123c; }

        @keyframes quizLivePulse { 50% { opacity: .58; transform: scale(.8); } }
        @keyframes quizLiveSlideIn { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: translateY(0); } }

        @media (max-width: 700px) {
          .quiz-live-bulletin { margin-bottom: 17px; border-radius: 18px; }
          .quiz-live-ribbon { gap: 8px; min-height: 38px; padding: 8px 12px; font-size: 9px; }
          .quiz-live-ribbon-message { display: none; }
          .quiz-live-bulletin-body { grid-template-columns: minmax(0, 1fr); gap: 17px; padding: 17px 16px 16px; }
          .quiz-live-slide h2 { margin-top: 9px; font-size: 23px; }
          .quiz-live-description { font-size: 12px; }
          .quiz-live-meta { gap: 6px; margin-top: 12px; }
          .quiz-live-meta > span { padding: 5px 8px; font-size: 9px; }
          .quiz-live-side { display: grid; grid-template-columns: minmax(90px, .65fr) minmax(0, 1.5fr); align-items: center; gap: 9px; }
          .quiz-live-total { min-height: 48px; gap: 7px; border-radius: 12px; }
          .quiz-live-total strong { font-size: 26px; }
          .quiz-live-total span { font-size: 8px; }
          .quiz-live-start { min-height: 44px; padding: 0 12px; font-size: 11px; }
          .quiz-live-controls { grid-column: 1 / -1; margin-top: 1px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .quiz-live-ribbon-dot, .quiz-live-dot, .quiz-live-slide { animation: none !important; }
          .quiz-live-start, .quiz-live-dot-button { transition: none !important; }
        }

        .quiz-section {
          padding: 20px;
          border: 1px solid #e3eaf3;
          border-radius: 20px;
          background: linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
          box-shadow: 0 10px 28px rgba(28, 54, 91, 0.07);
          transition: box-shadow 180ms ease, border-color 180ms ease;
        }

        .quiz-section:hover {
          border-color: #c9d9ec;
          box-shadow: 0 13px 32px rgba(28, 54, 91, 0.1);
        }

        .quiz-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          margin-bottom: 14px;
        }

        .quiz-section-toggle {
          min-width: 0;
          flex: 1 1 auto;
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 0;
          border: 0;
          background: transparent;
          color: inherit;
          text-align: left;
          cursor: pointer;
        }

        .quiz-section-toggle-copy,
        .quiz-section-heading {
          min-width: 0;
          flex: 1 1 auto;
        }

        .quiz-accordion-count {
          flex: 0 0 auto;
          min-width: 30px;
          padding: 7px 10px;
          border-radius: 999px;
          background: #eef4ff;
          color: #2854a1;
          font-size: 11px;
          font-weight: 900;
          text-align: center;
        }

        .quiz-accordion-chevron {
          width: 30px;
          height: 30px;
          flex: 0 0 30px;
          display: grid;
          place-items: center;
          border: 1px solid #e3eaf3;
          border-radius: 50%;
          background: #f8faff;
          transition: transform 180ms ease, background 180ms ease;
        }

        .quiz-accordion-chevron::after {
          width: 8px;
          height: 8px;
          content: "";
          border-right: 2px solid #526985;
          border-bottom: 2px solid #526985;
          transform: translateY(-2px) rotate(45deg);
        }

        .quiz-section.is-open .quiz-accordion-chevron {
          transform: rotate(180deg);
          background: #edf4ff;
        }

        .quiz-section:not(.is-open) > :not(.quiz-section-header) {
          display: none !important;
        }

        .quiz-stat-icon,
        .quiz-quick-icon {
          font-size: 20px !important;
          line-height: 1;
        }

        .quiz-empty-icon,
        .quiz-result-icon,
        .quiz-card-icon {
          font-size: 20px !important;
          line-height: 1;
        }

        .quiz-section-toggle:focus-visible,
        .quiz-quick-card:focus-visible,
        .quiz-view-all-button:focus-visible {
          outline: 3px solid #93c5fd;
          outline-offset: 3px;
        }

        .quiz-dashboard-header,
        .quiz-section,
        .quiz-stats-grid,
        .quiz-quick-grid,
        .quiz-grid,
        .quiz-result-grid {
          min-width: 0 !important;
          max-width: 100% !important;
        }

        .quiz-header-content,
        .quiz-section-heading,
        .quiz-quick-content,
        .quiz-empty-content {
          min-width: 0 !important;
          max-width: 100% !important;
        }

        .quiz-dashboard-header h1,
        .quiz-dashboard-header p,
        .quiz-section h2,
        .quiz-section h3,
        .quiz-section p,
        .quiz-quick-card h2,
        .quiz-quick-card p {
          max-width: 100%;
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .quiz-quick-card {
          min-width: 0 !important;
          max-width: 100% !important;
        }

        .quiz-quick-card > div {
          min-width: 0;
          max-width: 100%;
        }

        .quiz-quick-card .quiz-quick-content {
          flex: 1 1 auto;
        }

        .quiz-quick-card .quiz-quick-content h2,
        .quiz-quick-card .quiz-quick-content p {
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .quiz-grid > *,
        .quiz-result-grid > *,
        .quiz-stats-grid > * {
          min-width: 0 !important;
          max-width: 100% !important;
        }

        .quiz-grid .quiz-card-inner,
        .quiz-grid > div {
          min-width: 0;
          max-width: 100%;
        }

        @media (max-width: 900px) {
          .student-quiz-page {
            padding: 14px !important;
          }

          .quiz-dashboard-header {
            padding: 22px !important;
            border-radius: 20px !important;
            align-items: stretch !important;
          }

          .quiz-header-content {
            width: 100% !important;
            flex: 1 1 100% !important;
          }

          .quiz-class-badge {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
          }

          .quiz-stats-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
            gap: 10px !important;
          }

          .quiz-stats-grid > * {
            width: 100% !important;
          }

          .quiz-quick-grid {
            grid-template-columns:
              1fr !important;
            gap: 10px !important;
          }

          .quiz-quick-card {
            width: 100% !important;
          }

          .quiz-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
            gap: 12px !important;
          }

          .quiz-result-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
          }

          .quiz-section-header {
            min-width: 0 !important;
          }

          .quiz-section-title,
          .quiz-section-header h2 {
            min-width: 0 !important;
            overflow-wrap: anywhere !important;
          }

          .quiz-title,
          .quiz-description,
          .quiz-meta {
            min-width: 0 !important;
            max-width: 100% !important;
            overflow-wrap: anywhere !important;
            word-break: break-word !important;
          }
        }

        @media (max-width: 600px) {
          .student-quiz-page {
            padding: 10px !important;
          }

          .student-quiz-container {
            width: 100% !important;
            max-width: 100% !important;
          }

          .quiz-dashboard-header {
            padding: 18px !important;
            margin-bottom: 14px !important;
            gap: 14px !important;
            border-radius: 18px !important;
          }

          .quiz-dashboard-header .quiz-header-content {
            width: 100% !important;
          }

          .quiz-dashboard-header h1 {
            font-size: 25px !important;
            line-height: 1.15 !important;
          }

          .quiz-dashboard-header p {
            font-size: 11px !important;
            line-height: 1.55 !important;
          }

          .quiz-class-badge {
            width: 100% !important;
            padding: 12px 14px !important;
            border-radius: 13px !important;
          }

          .quiz-class-badge .quiz-class-badge-value {
            font-size: 17px !important;
          }

          .quiz-stats-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
            gap: 8px !important;
            margin-bottom: 14px !important;
          }

          .quiz-stats-grid > * {
            padding: 11px !important;
            gap: 8px !important;
            border-radius: 13px !important;
            min-width: 0 !important;
          }

          .quiz-stats-grid > * > div:first-child {
            width: 34px !important;
            height: 34px !important;
            min-width: 34px !important;
            border-radius: 9px !important;
            font-size: 11px !important;
          }

          .quiz-stats-grid > * > div:last-child {
            min-width: 0 !important;
            flex: 1 1 auto !important;
          }

          .quiz-stats-grid > * > div:last-child > div:first-child {
            font-size: 8px !important;
            line-height: 1.25 !important;
            overflow-wrap: anywhere !important;
          }

          .quiz-stats-grid > * > div:last-child > div:last-child {
            font-size: 17px !important;
          }

          .quiz-quick-grid {
            grid-template-columns:
              1fr !important;
            gap: 8px !important;
            margin-bottom: 18px !important;
          }

          .quiz-quick-card {
            width: 100% !important;
            padding: 12px !important;
            gap: 10px !important;
            border-radius: 14px !important;
          }

          .quiz-quick-card .quiz-quick-content {
            min-width: 0 !important;
            flex: 1 1 auto !important;
          }

          .quiz-quick-card .quiz-quick-content h2 {
            font-size: 13px !important;
            line-height: 1.25 !important;
          }

          .quiz-quick-card .quiz-quick-content p {
            font-size: 9px !important;
            line-height: 1.4 !important;
          }

          .quiz-quick-card > div:first-child {
            width: 37px !important;
            height: 37px !important;
            min-width: 37px !important;
            border-radius: 10px !important;
          }

          .quiz-quick-card > span:last-child {
            flex: 0 0 auto !important;
            margin-left: auto !important;
            font-size: 16px !important;
          }

          .quiz-section {
            width: 100% !important;
            margin-bottom: 19px !important;
            padding: 14px !important;
            border-radius: 16px !important;
          }

          .quiz-section-header {
            width: 100% !important;
            align-items: flex-start !important;
            gap: 9px !important;
            margin-bottom: 10px !important;
          }

          .quiz-section-heading {
            flex: 1 1 auto !important;
            min-width: 0 !important;
          }

          .quiz-section-heading h2 {
            font-size: 18px !important;
            line-height: 1.25 !important;
          }

          .quiz-section-heading > div:first-child {
            font-size: 8px !important;
            letter-spacing: 1.5px !important;
          }

          .quiz-count-badge {
            flex: 0 0 auto !important;
            padding: 6px 9px !important;
            font-size: 9px !important;
          }

          .quiz-view-all-button {
            flex: 0 0 auto !important;
            max-width: 100px !important;
            font-size: 9px !important;
            white-space: normal !important;
            text-align: right !important;
          }

          .quiz-grid {
            width: 100% !important;
            grid-template-columns:
              1fr !important;
            gap: 10px !important;
          }

          .quiz-grid > div {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
          }

          .quiz-result-grid {
            width: 100% !important;
            grid-template-columns:
              1fr !important;
            gap: 9px !important;
          }

          .quiz-result-card {
            width: 100% !important;
            min-width: 0 !important;
            max-width: 100% !important;
            padding: 13px !important;
          }

          .quiz-empty-box {
            width: 100% !important;
            min-width: 0 !important;
            padding: 15px !important;
            gap: 10px !important;
            align-items: flex-start !important;
          }

          .quiz-empty-box > div:first-child {
            flex: 0 0 auto !important;
          }

          .quiz-empty-content {
            flex: 1 1 auto !important;
            min-width: 0 !important;
          }

          .quiz-empty-content h3 {
            font-size: 13px !important;
          }

          .quiz-empty-content p {
            font-size: 9px !important;
            line-height: 1.5 !important;
          }

          .quiz-footer {
            width: 100% !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            text-align: center !important;
            line-height: 1.5 !important;
          }
        }

        @media (max-width: 430px) {
          .student-quiz-page {
            padding: 8px !important;
          }

          .quiz-dashboard-header {
            padding: 15px !important;
            border-radius: 16px !important;
          }

          .quiz-dashboard-header h1 {
            font-size: 22px !important;
          }

          .quiz-dashboard-header p {
            font-size: 10px !important;
          }

          .quiz-stats-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
            gap: 7px !important;
          }

          .quiz-stats-grid > * {
            padding: 9px !important;
            gap: 7px !important;
          }

          .quiz-stats-grid > * > div:first-child {
            width: 30px !important;
            height: 30px !important;
            min-width: 30px !important;
            font-size: 10px !important;
          }

          .quiz-stats-grid > * > div:last-child > div:first-child {
            font-size: 7px !important;
          }

          .quiz-stats-grid > * > div:last-child > div:last-child {
            font-size: 15px !important;
          }

          .quiz-section-heading h2 {
            font-size: 17px !important;
          }

          .quiz-grid {
            grid-template-columns:
              1fr !important;
          }

          .quiz-result-grid {
            grid-template-columns:
              1fr !important;
          }
        }

        @media (max-width: 375px) {
          .student-quiz-page {
            padding: 6px !important;
          }

          .quiz-dashboard-header {
            padding: 13px !important;
          }

          .quiz-dashboard-header h1 {
            font-size: 20px !important;
          }

          .quiz-stats-grid {
            gap: 6px !important;
          }

          .quiz-stats-grid > * {
            padding: 8px !important;
            gap: 6px !important;
          }

          .quiz-stats-grid > * > div:first-child {
            width: 28px !important;
            height: 28px !important;
            min-width: 28px !important;
            font-size: 9px !important;
          }

          .quiz-stats-grid > * > div:last-child > div:first-child {
            font-size: 6.8px !important;
          }

          .quiz-stats-grid > * > div:last-child > div:last-child {
            font-size: 14px !important;
          }

          .quiz-quick-card {
            padding: 10px !important;
          }

          .quiz-quick-card .quiz-quick-content h2 {
            font-size: 12px !important;
          }

          .quiz-quick-card .quiz-quick-content p {
            font-size: 8px !important;
          }

          .quiz-section-heading h2 {
            font-size: 16px !important;
          }
        }

        @media (max-width: 360px) {
          .student-quiz-page {
            padding: 5px !important;
          }

          .quiz-stats-grid {
            gap: 5px !important;
          }

          .quiz-stats-grid > * {
            padding: 7px !important;
          }

          .quiz-stats-grid > * > div:first-child {
            width: 26px !important;
            height: 26px !important;
            min-width: 26px !important;
          }

          .quiz-dashboard-header h1 {
            font-size: 19px !important;
          }

          .quiz-section-heading h2 {
            font-size: 15px !important;
          }

          .quiz-view-all-button {
            max-width: 85px !important;
            font-size: 8px !important;
          }
        }
      `}</style>
    </main>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: string;
}) {
  return (
    <div
      style={
        styles.statCard
      }
      className="quiz-stat-card"
    >
      <div
        style={
          styles.statIcon
        }
      className="quiz-stat-icon"
      >
        {icon}
      </div>

      <div
        style={{
          minWidth: 0,
          flex: 1,
        }}
      >
        <div
          style={
            styles.statLabel
          }
        >
          {label}
        </div>

        <div
          style={
            styles.statValue
          }
        >
          {value}
        </div>
      </div>
    </div>
  );
}

function QuizCard({
  quiz,
  status,
  attempted,
  result,
  onStart,
  onResult,
}: {
  quiz: Quiz;
  status:
    | "LIVE"
    | "UPCOMING"
    | "ENDED";
  attempted: boolean;
  result?: QuizResult;
  onStart: () => void;
  onResult: () => void;
}) {
  return (
    <div
      style={
        styles.quizCard
      }
      className="quiz-card-inner"
    >
      <div
        style={
          styles.quizCardTop
        }
      >
        <div
          style={
            styles.quizIcon
          }
      className="quiz-card-icon"
        >
          📝
        </div>

        <span
          className={status === "LIVE" ? "animate-pulse" : ""}
          style={
            status === "LIVE"
              ? styles.liveBadge
              : styles.upcomingBadge
          }
        >
          {status}
        </span>
      </div>

      <h3
        style={
          styles.quizTitle
        }
      >
        {quiz.title}
      </h3>

      {quiz.description && (
        <p
          style={
            styles.quizDescription
          }
        >
          {quiz.description}
        </p>
      )}

      <div
        style={
          styles.quizMeta
        }
      >
        <span>
          Date:{" "}
          {formatQuizDate(
            quiz.scheduled_date
          )}
        </span>

        {attempted && (result?.submitted_at || result?.started_at || result?.created_at) && (
          <span>
            Attempted:{" "}
            {formatQuizDateTime(result.submitted_at || result.started_at || result.created_at || null)}
          </span>
        )}

        <span>
          Time:{" "}
          5:00 AM – 9:00 PM IST
        </span>

        <span>
          Duration:{" "}
          {quiz.duration_minutes} min
        </span>

        <span>
          Marks/question:{" "}
          {quiz.marks_per_question}
        </span>

        <span>
          Negative:{" "}
          {quiz.negative_marks}
        </span>

        <span>
          Pass:{" "}
          {quiz.pass_percentage}%
        </span>
      </div>

      {attempted ? (
        <button
          type="button"
          onClick={onResult}
          style={
            styles.resultButton
          }
        >
          View Result 
        </button>
      ) : status === "LIVE" ? (
        <button
          type="button"
          onClick={onStart}
          style={
            styles.startButton
          }
        >
          Start Quiz 
        </button>
      ) : (
        <div
          style={
            styles.waitingButton
          }
        >
          {status === "UPCOMING"
            ? "Opens at 5:00 AM IST."
            : "The quiz window has ended."}
        </div>
      )}

      {result && (
        <div
          style={
            styles.resultMini
          }
        >
          Previous Result:{" "}
          {Number(
            result.percentage ||
              0
          ).toFixed(1)}
          %
        </div>
      )}
    </div>
  );
}

function formatQuizDate(
  date: string
): string {
  if (!date) {
    return "";
  }

  return new Date(
    `${date}T00:00:00`
  ).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

function formatQuizDateTime(value: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

const styles: Record<
  string,
  CSSProperties
> = {
  page: {
    minHeight: "100vh",
    width: "100%",
    maxWidth: "100%",
    background:
      "linear-gradient(135deg,#f8fafc 0%,#eef2ff 50%,#f0f9ff 100%)",
    padding: "18px",
    boxSizing: "border-box",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    color: "#0f172a",
    overflowX: "hidden",
  },

  container: {
    width: "100%",
    maxWidth: "1250px",
    margin: "0 auto",
    minWidth: 0,
  },

  header: {
    background:
      "linear-gradient(135deg,#172554,#2563eb,#4f46e5)",
    borderRadius: "24px",
    padding: "28px",
    color: "#ffffff",
    display: "flex",
    alignItems: "center",
    justifyContent:
      "space-between",
    gap: "20px",
    marginBottom: "18px",
    boxShadow:
      "0 18px 45px rgba(37,99,235,0.22)",
    flexWrap: "wrap",
    minWidth: 0,
  },

  headerEyebrow: {
    fontSize: "10px",
    fontWeight: 1000,
    letterSpacing: "2px",
    color: "#bfdbfe",
    marginBottom: "6px",
  },

  headerTitle: {
    margin: 0,
    fontSize: "30px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
  },

  headerSubtitle: {
    margin: "8px 0 0",
    maxWidth: "650px",
    color: "#dbeafe",
    fontSize: "13px",
    lineHeight: 1.6,
    fontWeight: 600,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  classBadge: {
    background:
      "rgba(255,255,255,0.12)",
    border:
      "1px solid rgba(255,255,255,0.22)",
    borderRadius: "16px",
    padding: "14px 18px",
    minWidth: "150px",
    maxWidth: "100%",
    boxSizing: "border-box",
  },

  classBadgeSmall: {
    fontSize: "9px",
    letterSpacing: "1.5px",
    color: "#bfdbfe",
    fontWeight: 1000,
  },

  classBadgeValue: {
    marginTop: "5px",
    fontSize: "20px",
    fontWeight: 1000,
    color: "#ffffff",
    overflowWrap: "anywhere",
  },

  statsGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(5,minmax(0,1fr))",
    gap: "12px",
    marginBottom: "18px",
    minWidth: 0,
  },

  statCard: {
    background: "#ffffff",
    border:
      "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "15px",
    display: "flex",
    alignItems: "center",
    gap: "11px",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
    minWidth: 0,
    maxWidth: "100%",
  },

  statIcon: {
    width: "39px",
    height: "39px",
    minWidth: "39px",
    borderRadius: "11px",
    background: "#eef2ff",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "13px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  statLabel: {
    color: "#64748b",
    fontSize: "9px",
    fontWeight: 900,
    overflowWrap: "anywhere",
  },

  statValue: {
    marginTop: "2px",
    color: "#172554",
    fontSize: "20px",
    fontWeight: 1000,
  },

  quickGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(4,minmax(0,1fr))",
    gap: "13px",
    marginBottom: "24px",
    minWidth: 0,
  },

  quickCard: {
    border:
      "1px solid #e2e8f0",
    background: "#ffffff",
    borderRadius: "17px",
    padding: "15px",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    textAlign: "left",
    cursor: "pointer",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
  },

  quickIcon: {
    width: "42px",
    height: "42px",
    borderRadius: "12px",
    background:
      "linear-gradient(135deg,#dbeafe,#ede9fe)",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "11px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  quickTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "14px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  quickText: {
    margin: "4px 0 0",
    color: "#64748b",
    fontSize: "10px",
    fontWeight: 600,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  quickArrow: {
    marginLeft: "auto",
    color: "#2563eb",
    fontSize: "18px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  section: {
    marginBottom: "24px",
    minWidth: 0,
    maxWidth: "100%",
  },

  sectionHeader: {
    display: "flex",
    alignItems: "flex-end",
    justifyContent:
      "space-between",
    gap: "15px",
    marginBottom: "13px",
    minWidth: 0,
  },

  sectionEyebrow: {
    color: "#2563eb",
    fontSize: "9px",
    fontWeight: 1000,
    letterSpacing: "2px",
    marginBottom: "3px",
  },

  sectionTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "22px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  countBadge: {
    background: "#dbeafe",
    color: "#1d4ed8",
    padding: "7px 11px",
    borderRadius: "9px",
    fontSize: "10px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  viewAllButton: {
    border: "none",
    background: "transparent",
    color: "#2563eb",
    fontSize: "11px",
    fontWeight: 1000,
    cursor: "pointer",
    flexShrink: 0,
    maxWidth: "100%",
  },

  quizGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(2,minmax(0,1fr))",
    gap: "14px",
    minWidth: 0,
  },

  quizCard: {
    background: "#ffffff",
    border:
      "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "17px",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
  },

  quizCardTop: {
    display: "flex",
    alignItems: "center",
    justifyContent:
      "space-between",
    gap: "10px",
    minWidth: 0,
  },

  quizIcon: {
    width: "40px",
    height: "40px",
    minWidth: "40px",
    borderRadius: "11px",
    background:
      "linear-gradient(135deg,#fef9c3,#fde68a)",
    color: "#92400e",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "13px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  liveBadge: {
    background: "#dcfce7",
    color: "#15803d",
    border:
      "1px solid #bbf7d0",
    borderRadius: "999px",
    padding: "6px 10px",
    fontSize: "9px",
    fontWeight: 1000,
    flexShrink: 0,
    maxWidth: "100%",
    overflowWrap: "anywhere",
  },

  upcomingBadge: {
    background: "#fef3c7",
    color: "#b45309",
    border:
      "1px solid #fde68a",
    borderRadius: "999px",
    padding: "6px 10px",
    fontSize: "9px",
    fontWeight: 1000,
    flexShrink: 0,
    maxWidth: "100%",
    overflowWrap: "anywhere",
  },

  quizTitle: {
    margin: "13px 0 0",
    color: "#172554",
    fontSize: "18px",
    fontWeight: 1000,
    wordBreak: "break-word",
    overflowWrap: "anywhere",
    minWidth: 0,
  },

  quizDescription: {
    margin: "6px 0 0",
    color: "#64748b",
    fontSize: "11px",
    lineHeight: 1.6,
    fontWeight: 600,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    minWidth: 0,
  },

  quizMeta: {
    marginTop: "13px",
    display: "grid",
    gridTemplateColumns:
      "repeat(2,minmax(0,1fr))",
    gap: "7px",
    color: "#475569",
    fontSize: "9px",
    fontWeight: 700,
    minWidth: 0,
  },

  startButton: {
    width: "100%",
    maxWidth: "100%",
    marginTop: "15px",
    border: "none",
    background:
      "linear-gradient(135deg,#2563eb,#4f46e5)",
    color: "#ffffff",
    padding: "11px",
    borderRadius: "10px",
    fontSize: "11px",
    fontWeight: 1000,
    cursor: "pointer",
    boxSizing: "border-box",
  },

  resultButton: {
    width: "100%",
    maxWidth: "100%",
    marginTop: "15px",
    border:
      "1px solid #bbf7d0",
    background: "#f0fdf4",
    color: "#15803d",
    padding: "11px",
    borderRadius: "10px",
    fontSize: "11px",
    fontWeight: 1000,
    cursor: "pointer",
    boxSizing: "border-box",
  },

  waitingButton: {
    width: "100%",
    maxWidth: "100%",
    marginTop: "15px",
    boxSizing: "border-box",
    background: "#fffbeb",
    border:
      "1px solid #fde68a",
    color: "#b45309",
    padding: "10px",
    borderRadius: "10px",
    fontSize: "10px",
    fontWeight: 800,
    textAlign: "center",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  resultMini: {
    marginTop: "8px",
    color: "#64748b",
    fontSize: "9px",
    fontWeight: 700,
    textAlign: "center",
    overflowWrap: "anywhere",
  },

  emptyBox: {
    background: "#ffffff",
    border:
      "1px dashed #cbd5e1",
    borderRadius: "17px",
    padding: "20px",
    display: "flex",
    alignItems: "center",
    gap: "13px",
    minWidth: 0,
    maxWidth: "100%",
  },

  emptyIcon: {
    width: "44px",
    height: "44px",
    minWidth: "44px",
    borderRadius: "12px",
    background: "#eff6ff",
    color: "#2563eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "12px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  emptyTitle: {
    margin: 0,
    color: "#334155",
    fontSize: "14px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
  },

  emptyText: {
    margin: "4px 0 0",
    color: "#64748b",
    fontSize: "10px",
    lineHeight: 1.5,
    fontWeight: 600,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  resultGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(2,minmax(0,1fr))",
    gap: "12px",
    minWidth: 0,
  },

  resultCard: {
    background: "#ffffff",
    border:
      "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "15px",
    boxShadow:
      "0 7px 22px rgba(15,23,42,0.05)",
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
  },

  resultTop: {
    display: "flex",
    alignItems: "center",
    gap: "11px",
    minWidth: 0,
  },

  resultIcon: {
    width: "40px",
    height: "40px",
    minWidth: "40px",
    borderRadius: "11px",
    background: "#eef2ff",
    color: "#4338ca",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "12px",
    fontWeight: 1000,
    flexShrink: 0,
  },

  resultInfo: {
    flex: 1,
    minWidth: 0,
  },

  resultQuizId: {
    color: "#64748b",
    fontSize: "8px",
    fontWeight: 900,
    letterSpacing: "1px",
    overflowWrap: "anywhere",
  },

  resultPercentage: {
    marginTop: "3px",
    color: "#172554",
    fontSize: "19px",
    fontWeight: 1000,
  },

  resultBottom: {
    marginTop: "13px",
    paddingTop: "11px",
    borderTop:
      "1px solid #e2e8f0",
    display: "flex",
    alignItems: "center",
    justifyContent:
      "space-between",
    gap: "10px",
    minWidth: 0,
  },

  passBadge: {
    background: "#dcfce7",
    color: "#15803d",
    padding: "5px 8px",
    borderRadius: "7px",
    fontSize: "8px",
    fontWeight: 1000,
    maxWidth: "100%",
    overflowWrap: "anywhere",
  },

  failBadge: {
    background: "#fee2e2",
    color: "#b91c1c",
    padding: "5px 8px",
    borderRadius: "7px",
    fontSize: "8px",
    fontWeight: 1000,
    maxWidth: "100%",
    overflowWrap: "anywhere",
  },

  smallButton: {
    border: "none",
    background: "#eff6ff",
    color: "#2563eb",
    padding: "7px 9px",
    borderRadius: "7px",
    fontSize: "9px",
    fontWeight: 1000,
    cursor: "pointer",
    flexShrink: 0,
  },

  footer: {
    marginTop: "28px",
    padding:
      "17px 5px",
    borderTop:
      "1px solid #e2e8f0",
    color: "#64748b",
    fontSize: "10px",
    fontWeight: 800,
    display: "flex",
    justifyContent:
      "space-between",
    gap: "10px",
    flexWrap: "wrap",
    minWidth: 0,
    maxWidth: "100%",
  },

  loadingBox: {
    minHeight: "80vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: "20px",
  },

  loadingSpinner: {
    width: "36px",
    height: "36px",
    border:
      "3px solid #dbeafe",
    borderTop:
      "3px solid #2563eb",
    borderRadius: "50%",
    animation:
      "spin 1s linear infinite",
  },

  loadingTitle: {
    margin: "15px 0 0",
    color: "#172554",
    fontSize: "18px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
  },

  loadingText: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "11px",
    fontWeight: 600,
    overflowWrap: "anywhere",
  },

  errorBox: {
    width: "100%",
    maxWidth: "520px",
    margin: "15vh auto 0",
    background: "#ffffff",
    border:
      "1px solid #fecaca",
    borderRadius: "20px",
    padding: "28px",
    textAlign: "center",
    boxShadow:
      "0 15px 40px rgba(15,23,42,0.08)",
    boxSizing: "border-box",
  },

  errorIcon: {
    width: "50px",
    height: "50px",
    margin: "0 auto",
    borderRadius: "15px",
    background: "#fee2e2",
    color: "#b91c1c",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "15px",
    fontWeight: 1000,
  },

  errorTitle: {
    margin: "13px 0 0",
    color: "#172554",
    fontSize: "21px",
    fontWeight: 1000,
    overflowWrap: "anywhere",
  },

  errorText: {
    margin: "7px 0 0",
    color: "#64748b",
    fontSize: "11px",
    lineHeight: 1.6,
    fontWeight: 600,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },

  primaryButton: {
    marginTop: "17px",
    border: "none",
    background: "#2563eb",
    color: "#ffffff",
    padding: "10px 16px",
    borderRadius: "9px",
    fontSize: "11px",
    fontWeight: 1000,
    cursor: "pointer",
    maxWidth: "100%",
  },
};
