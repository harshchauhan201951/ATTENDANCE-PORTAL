"use client";

import {
  Suspense,
  useEffect,
  useState,
} from "react";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
import { supabase } from "../../../../lib/supabase";
import { isStudentEligibleForDate } from "../../../../lib/admission-date";
import { formatFeeMonth, getStudentFeeLockedMonths, resultMonthKey } from "../../../../lib/student-fee-result-lock";

type Quiz = {
  id: number;
  title: string;
  description: string | null;
  class_name: string | null;
  target_classes: string[] | null;
  subject: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  duration_minutes: number | null;
  marks_per_question: number | null;
  negative_marks: number | null;
  pass_percentage: number | null;
};

function getDisplayedStatus(
  result: { result_status?: string | null; percentage?: number | null },
  passPercentage: number | null = 40
): "PASS" | "FAIL" {
  const status = String(result.result_status ?? "").trim().toUpperCase();
  if (status === "PASS" || status === "PASSED") return "PASS";
  if (status === "FAIL" || status === "FAILED") return "FAIL";
  const configured = Number(passPercentage ?? 40);
  const threshold = Number.isFinite(configured) && configured >= 0 ? configured : 40;
  return Number(result.percentage ?? 0) >= threshold ? "PASS" : "FAIL";
}

type QuizResult = {
  id: number;
  quiz_id: number;
  student_id: number;
  attempt_number: number | null;
  total_questions: number;
  correct_answers: number;
  wrong_answers: number;
  unanswered: number;
  total_marks: number;
  obtained_marks: number;
  percentage: number;
  result_status: string;
  started_at: string | null;
  submitted_at: string | null;
  submission_type: string | null;
  created_at: string | null;
};

type ResultItem = QuizResult & {
  quiz: Quiz | null;
};

type AttemptRecord = {
  id: number;
  question_text: string;
  options: Array<{
    id: number;
    option_text: string;
    option_order: number;
    is_correct: boolean;
  }>;
  selected_option_id: number | null;
  is_correct: boolean;
  marks_awarded: number;
};

function normalizeClass(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/^CLASS\s+/i, "")
    .replace(/\s+/g, " ");
}

const OFFLINE_TEST_PREFIX = "[OFFLINE TEST] ";

function isOfflineTestQuiz(quiz: Quiz | null | undefined): boolean {
  return String(quiz?.title || "").toUpperCase().startsWith(OFFLINE_TEST_PREFIX);
}

function displayQuizTitle(quiz: Quiz | null | undefined, fallback: string): string {
  return String(quiz?.title || fallback).replace(/^\[OFFLINE TEST\]\s*/i, "");
}

function matchesClass(
  quiz: Quiz,
  studentClass: string
): boolean {
  const currentClass =
    normalizeClass(studentClass);

  if (!currentClass) {
    return false;
  }

  const targets = Array.isArray(
    quiz.target_classes
  )
    ? quiz.target_classes
        .filter(
          (value): value is string =>
            typeof value === "string"
        )
        .map(normalizeClass)
        .filter(Boolean)
    : [];

  if (targets.length > 0) {
    return targets.includes(currentClass);
  }

  return (
    normalizeClass(quiz.class_name) ===
    currentClass
  );
}

function numberText(
  value: number | null | undefined
): string {
  const n = Number(value ?? 0);

  if (!Number.isFinite(n)) {
    return "0";
  }

  return Number.isInteger(n)
    ? String(n)
    : n.toFixed(2);
}

function dateTimeText(
  value: string | null
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function dateText(
  value: string | null
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(
    `${value}T00:00:00`
  );

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function timeText(
  value: string | null
): string {
  if (!value) {
    return "—";
  }

  const parts = value.split(":");

  let hour = Number(parts[0]);

  if (!Number.isFinite(hour)) {
    return value;
  }

  const minute = parts[1] || "00";

  const period =
    hour >= 12 ? "PM" : "AM";

  hour = hour % 12 || 12;

  return `${hour}:${minute} ${period}`;
}

/*
 * ---------------------------------------------------------
 * CHECK WHETHER AN ATTEMPT HAS EXPIRED
 * ---------------------------------------------------------
 */
function isAttemptExpired(
  result: QuizResult,
  quiz: Quiz | null
): boolean {
  if (!result.started_at) {
    return false;
  }

  if (result.submitted_at) {
    return false;
  }

  if (!quiz) {
    return false;
  }

  const durationMinutes =
    Number(
      quiz.duration_minutes || 30
    );

  if (
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return false;
  }

  const startedAt =
    new Date(
      result.started_at
    ).getTime();

  if (!Number.isFinite(startedAt)) {
    return false;
  }

  const endTime =
    startedAt +
    durationMinutes * 60 * 1000;

  return Date.now() >= endTime;
}

/*
 * ---------------------------------------------------------
 * FINALIZE ONE EXPIRED RESULT
 *
 * We intentionally send an empty answers object here.
 * The submit API is responsible for calculating the marks.
 *
 * If answers were already saved on the server, the submit
 * API will use them.
 *
 * If nothing was saved, result becomes 0 marks / 0%.
 * ---------------------------------------------------------
 */
async function finalizeExpiredResult(
  result: QuizResult,
  quiz: Quiz | null
): Promise<boolean> {
  if (!quiz) {
    return false;
  }

  if (!isAttemptExpired(result, quiz)) {
    return false;
  }

  try {
    const response = await fetch(
      "/api/quiz-tests/submit",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/json",
        },
        body: JSON.stringify({
          resultId: result.id,
          studentId: result.student_id,
          answers: {},
          submissionType:
            "auto_submit",
        }),
        keepalive: true,
      }
    );

    const data =
      await response
        .json()
        .catch(() => null);

    if (!response.ok) {
      console.error(
        "Expired quiz finalization failed:",
        data
      );

      return false;
    }

    return true;
  } catch (error) {
    console.error(
      "Expired quiz finalization error:",
      error
    );

    return false;
  }
}

function ResultsContent() {
  const router = useRouter();

  const searchParams =
    useSearchParams();

  const quizIdParam =
    searchParams.get("quizId");

  const resultIdParam =
    searchParams.get("resultId");

  const offlineOnly = searchParams.get("offline") === "1";

  const parsedQuizId =
    Number(quizIdParam);

  const parsedResultId =
    Number(resultIdParam);

  const isDetail =
    Number.isFinite(parsedQuizId) &&
    parsedQuizId > 0 &&
    Number.isFinite(parsedResultId) &&
    parsedResultId > 0;

  const [studentName, setStudentName] =
    useState("");

  const [studentClass, setStudentClass] =
    useState("");

  const [results, setResults] =
    useState<ResultItem[]>([]);

  const [selectedQuiz, setSelectedQuiz] =
    useState<Quiz | null>(null);

  const [selectedResult, setSelectedResult] =
    useState<QuizResult | null>(null);

  const [attemptRecord, setAttemptRecord] =
    useState<AttemptRecord[]>([]);

  const [attemptRecordLoading, setAttemptRecordLoading] =
    useState(false);

  const [attemptRecordError, setAttemptRecordError] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");
  const [feeLockedMonths, setFeeLockedMonths] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setLoading(true);
      setError("");

      try {
        if (process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("preview") === "fee-results-lock") {
          setStudentName("Sample Student");
          setFeeLockedMonths(["2026-12"]);
          setResults([]);
          setLoading(false);
          return;
        }
        const student =
          await getStudent();

        if (cancelled) {
          return;
        }
        const feeLockedMonths = await getStudentFeeLockedMonths(supabase, student.id);
        if (cancelled) return;
        setFeeLockedMonths([...feeLockedMonths]);

        if (isDetail) {
          await loadSingleResult(
            student.id,
            parsedQuizId,
            parsedResultId,
            feeLockedMonths
          );
        } else {
          await loadAllResults(
            student.id,
            student.className,
            feeLockedMonths
          );
        }

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err: any) {
        if (!cancelled) {
          console.error(
            "Student results loading error:",
            err
          );

          setError(
            err?.message ||
              "Unable to load quiz results."
          );

          setLoading(false);
        }
      }
    }

    void loadPage();

    return () => {
      cancelled = true;
    };
  }, [
    quizIdParam,
    resultIdParam,
    isDetail,
    parsedQuizId,
    parsedResultId,
    offlineOnly,
  ]);

  async function getStudent() {
    /*
     * IMPORTANT:
     * Always prefer the CURRENT logged-in student's username.
     * Old/stale student IDs must never override the current login.
     */

    const storedUsername =
      localStorage.getItem(
        "student_username"
      ) ||
      localStorage.getItem(
        "studentUsername"
      );

    const storedId =
      localStorage.getItem(
        "attendance_student_id"
      ) ||
      localStorage.getItem(
        "studentId"
      ) ||
      localStorage.getItem(
        "student_id"
      );

    let studentId: number | null =
      null;

    let name = "";
    let className = "";

    /*
     * ---------------------------------------------------------
     * 1. AUTHORITATIVE LOOKUP BY CURRENT USERNAME
     * ---------------------------------------------------------
     */
    if (storedUsername) {
      const {
        data,
        error: usernameError,
      } = await supabase
        .from("students")
        .select(
          "id,student_name,student_username,class_name"
        )
        .eq(
          "student_username",
          storedUsername.trim()
        )
        .maybeSingle();

      if (usernameError) {
        console.error(
          "Student username lookup error:",
          usernameError
        );
      }

      if (data) {
        studentId =
          Number(data.id);

        name =
          data.student_name ||
          "";

        className =
          normalizeClass(
            data.class_name
          );

        localStorage.setItem(
          "attendance_student_id",
          String(data.id)
        );

        localStorage.setItem(
          "studentId",
          String(data.id)
        );

        localStorage.setItem(
          "student_id",
          String(data.id)
        );

        localStorage.setItem(
          "student_username",
          data.student_username ||
            storedUsername.trim()
        );

        localStorage.setItem(
          "studentName",
          data.student_name ||
            ""
        );

        localStorage.setItem(
          "student_name",
          data.student_name ||
            ""
        );

        localStorage.setItem(
          "attendance_student_name",
          data.student_name ||
            ""
        );
      }
    }

    /*
     * ---------------------------------------------------------
     * 2. ID FALLBACK ONLY IF USERNAME LOOKUP FAILED
     * ---------------------------------------------------------
     */
    if (!studentId) {
      const parsedId =
        Number(storedId);

      if (
        Number.isFinite(parsedId) &&
        parsedId > 0
      ) {
        const {
          data,
          error: studentError,
        } = await supabase
          .from("students")
          .select(
            "id,student_name,student_username,class_name"
          )
          .eq(
            "id",
            parsedId
          )
          .maybeSingle();

        if (studentError) {
          console.error(
            "Student ID lookup error:",
            studentError
          );
        }

        if (data) {
          studentId =
            Number(data.id);

          name =
            data.student_name ||
            "";

          className =
            normalizeClass(
              data.class_name
            );

          if (
            data.student_username
          ) {
            localStorage.setItem(
              "student_username",
              data.student_username
            );
          }

          localStorage.setItem(
            "attendance_student_id",
            String(data.id)
          );

          localStorage.setItem(
            "studentId",
            String(data.id)
          );

          localStorage.setItem(
            "student_id",
            String(data.id)
          );

          localStorage.setItem(
            "studentName",
            data.student_name ||
              ""
          );

          localStorage.setItem(
            "student_name",
            data.student_name ||
              ""
          );

          localStorage.setItem(
            "attendance_student_name",
            data.student_name ||
              ""
          );
        }
      }
    }

    /*
     * ---------------------------------------------------------
     * 3. NEVER USE A STALE LOCAL NAME AS STUDENT IDENTITY
     * ---------------------------------------------------------
     */
    if (!studentId) {
      throw new Error(
        "Student login information not found. Please login again."
      );
    }

    setStudentName(name);
    setStudentClass(className);

    return {
      id: studentId,
      name,
      className,
    };
  }

  async function loadAllResults(
    studentId: number,
    currentClass: string,
    feeLockedMonths: Set<string>
  ) {
    const {
      data: resultData,
      error: resultError,
    } = await supabase
      .from("quiz_results")
      .select("*")
      .eq("student_id", studentId)
      .order(
        "submitted_at",
        {
          ascending: false,
          nullsFirst: false,
        }
      );

    if (resultError) {
      throw new Error(
        resultError.message
      );
    }

    const rawResults =
      (resultData ||
        []) as QuizResult[];

    const { data: studentMeta, error: studentMetaError } = await supabase
      .from("students")
      .select("admission_date,admission_history,is_active")
      .eq("id", studentId)
      .maybeSingle();
    if (studentMetaError) throw new Error(studentMetaError.message);

    if (rawResults.length === 0) {
      setResults([]);
      return;
    }

    const quizIds =
      Array.from(
        new Set(
          rawResults
            .map((item) =>
              Number(item.quiz_id)
            )
            .filter(
              (id) =>
                Number.isFinite(id) &&
                id > 0
            )
        )
      );

    if (quizIds.length === 0) {
      setResults([]);
      return;
    }

    const {
      data: quizData,
      error: quizError,
    } = await supabase
      .from("quiz_tests")
      .select(
        "id,title,description,class_name,target_classes,subject,scheduled_date,scheduled_time,duration_minutes,marks_per_question,negative_marks,pass_percentage"
      )
      .in(
        "id",
        quizIds
      );

    if (quizError) {
      throw new Error(
        quizError.message
      );
    }

    const quizMap =
      new Map<number, Quiz>();

    (
      (quizData ||
        []) as Quiz[]
    ).forEach((quiz) => {
      quizMap.set(
        Number(quiz.id),
        quiz
      );
    });

    const combinedBeforeCleanup =
      rawResults
        .map((result) => ({
          ...result,
          quiz:
            quizMap.get(
              Number(result.quiz_id)
            ) || null,
        }))
        .filter((item) => {
          // A teacher-deleted quiz must not leave a stale result card behind.
          if (!item.quiz) return false;
          if (!isStudentEligibleForDate(studentMeta?.admission_date, studentMeta?.admission_history, item.quiz.scheduled_date, studentMeta?.is_active)) return false;
          if (
            currentClass
          ) {
            return matchesClass(
              item.quiz,
              currentClass
            );
          }

          return true;
        });

    const lockedMonthsWithResults = [...feeLockedMonths].filter((monthKey) =>
      combinedBeforeCleanup.some((item) => resultMonthKey(item.quiz?.scheduled_date) === monthKey)
    );
    setFeeLockedMonths(lockedMonthsWithResults);
    const visibleResults = combinedBeforeCleanup.filter((item) => !feeLockedMonths.has(resultMonthKey(item.quiz?.scheduled_date)));

    /*
     * ---------------------------------------------------------
     * AUTO-FINALIZE OLD EXPIRED ATTEMPTS
     * ---------------------------------------------------------
     */
    let changed = false;

    for (
      const item of visibleResults
    ) {
      if (
        isAttemptExpired(
          item,
          item.quiz
        )
      ) {
        const finalized =
          await finalizeExpiredResult(
            item,
            item.quiz
          );

        if (finalized) {
          changed = true;
        }
      }
    }

    /*
     * If anything was finalized, reload the database so the
     * page displays the newly calculated marks/status.
     */
    if (changed) {
      const {
        data: refreshedData,
        error: refreshedError,
      } = await supabase
        .from("quiz_results")
        .select("*")
        .eq("student_id", studentId)
      .order(
          "submitted_at",
          {
            ascending: false,
            nullsFirst: false,
          }
        );

      if (!refreshedError) {
        const refreshedResults =
          (refreshedData ||
            []) as QuizResult[];

        const refreshedCombined =
          refreshedResults
            .map((result) => ({
              ...result,
              quiz:
                quizMap.get(
                  Number(result.quiz_id)
                ) || null,
            }))
            .filter((item) => {
              if (!item.quiz) return false;
              if (!isStudentEligibleForDate(studentMeta?.admission_date, studentMeta?.admission_history, item.quiz.scheduled_date, studentMeta?.is_active)) return false;
              if (
                currentClass
              ) {
                if (!matchesClass(
                  item.quiz,
                  currentClass
                )) return false;
              }

              return hasFinalResultStatus(item);
            });

        setResults(refreshedCombined.filter((item) => !feeLockedMonths.has(resultMonthKey(item.quiz?.scheduled_date)) && (!offlineOnly || isOfflineTestQuiz(item.quiz))));

        return;
      }
    }

    setResults(visibleResults.filter((item) => hasFinalResultStatus(item) && (!offlineOnly || isOfflineTestQuiz(item.quiz))));
  }

  function hasFinalResultStatus(item: ResultItem): boolean {
    if (item.submitted_at) return true;
    const status = String(item.result_status || "").trim().toUpperCase();
    return ["PASS", "PASSED", "FAIL", "FAILED", "SUBMITTED", "COMPLETED"].includes(status);
  }

  async function loadSingleResult(
    studentId: number,
    quizId: number,
    resultId: number | null,
    feeLockedMonths: Set<string>
  ) {
    const {
      data: quizData,
      error: quizError,
    } = await supabase
      .from("quiz_tests")
      .select(
        "id,title,description,class_name,target_classes,subject,scheduled_date,scheduled_time,duration_minutes,marks_per_question,negative_marks,pass_percentage"
      )
      .eq(
        "id",
        quizId
      )
      .maybeSingle();

    if (quizError) {
      throw new Error(
        quizError.message
      );
    }

    if (!quizData) {
      throw new Error(
        "Quiz not found."
      );
    }

    const quiz =
      quizData as Quiz;

    const quizMonth = resultMonthKey(quiz.scheduled_date);
    if (feeLockedMonths.has(quizMonth)) {
      throw new Error(`🔒 ${formatFeeMonth(quizMonth)} के क्विज़ नतीजे इस महीने तक की बकाया फीस जमा होने तक नहीं दिखेंगे (${formatFeeMonth(quizMonth)} quiz results will remain locked until fees due through this month are paid).`);
    }

    const { data: studentMeta, error: studentMetaError } = await supabase
      .from("students")
      .select("admission_date,admission_history,is_active")
      .eq("id", studentId)
      .maybeSingle();
    if (studentMetaError) throw new Error(studentMetaError.message);
    if (!isStudentEligibleForDate(studentMeta?.admission_date, studentMeta?.admission_history, quiz.scheduled_date, studentMeta?.is_active)) {
      throw new Error("यह क्विज़ आपकी प्रवेश तिथि से पहले का है, इसलिए उपलब्ध नहीं है।");
    }

    setSelectedQuiz(quiz);

    let resultQuery = supabase
      .from("quiz_results")
      .select("*")
      .eq(
        "quiz_id",
        quizId
      )
      .eq(
        "student_id",
        studentId
      );

    if (resultId) {
      resultQuery =
        resultQuery.eq(
          "id",
          resultId
        );
    } else {
      resultQuery =
        resultQuery
          .not("submitted_at", "is", null)
          .order(
            "submitted_at",
            {
              ascending: false,
            }
          )
          .limit(1);
    }

    const {
      data: resultData,
      error: resultError,
    } = await resultQuery.maybeSingle();

    if (resultError) {
      throw new Error(
        resultError.message
      );
    }

    let result =
      (resultData ||
        null) as QuizResult | null;

    if (!result) {
      // Database is the source of truth. Do not resurrect a result
      // that a teacher has deleted from quiz_results.
      try {
        const staleStorageKey = resultId
          ? `quiz-result-${quizId}-${resultId}`
          : `quiz-result-${quizId}`;
        sessionStorage.removeItem(staleStorageKey);
      } catch {
        // ignore storage cleanup errors
      }
    }

    if (!result) {
      throw new Error(
        "Result not found for this quiz."
      );
    }

    /*
     * ---------------------------------------------------------
     * FINALIZE THIS DETAIL RESULT IF ITS 30 MINUTES ARE OVER
     * ---------------------------------------------------------
     */
    if (
      isAttemptExpired(
        result,
        quiz
      )
    ) {
      const finalized =
        await finalizeExpiredResult(
          result,
          quiz
        );

      if (finalized) {
        const {
          data: refreshedResult,
          error: refreshedResultError,
        } = await supabase
          .from("quiz_results")
          .select("*")
          .eq(
            "id",
            result.id
          )
          .eq(
            "student_id",
            studentId
          )
          .maybeSingle();

        if (
          refreshedResultError
        ) {
          throw new Error(
            refreshedResultError.message
          );
        }

        if (refreshedResult) {
          result =
            refreshedResult as QuizResult;
        }
      }
    }

    if (!hasFinalResultStatus({ ...result, quiz })) {
      throw new Error("This attempt is still in progress and is not shown in quiz results.");
    }

    setSelectedResult(
      result
    );
  
    setAttemptRecord([]);
    setAttemptRecordError("");
    setAttemptRecordLoading(true);

    try {
      const {
        data: questionData,
        error: questionError,
      } = await supabase
        .from("quiz_questions")
        .select("id,question_text,question_order")
        .eq("quiz_id", quizId)
        .order("question_order", { ascending: true });

      if (questionError) {
        throw new Error(questionError.message);
      }

      const questionIds = (questionData || [])
        .map((question: any) => Number(question.id))
        .filter((id: number) => Number.isFinite(id) && id > 0);

      const {
        data: optionData,
        error: optionError,
      } = questionIds.length
        ? await supabase
            .from("quiz_options")
            .select(
              "id,question_id,option_text,option_order,is_correct"
            )
            .in("question_id", questionIds)
            .order("option_order", { ascending: true })
        : { data: [], error: null };

      if (optionError) {
        throw new Error(optionError.message);
      }

      const {
        data: answerData,
        error: answerError,
      } = await supabase
        .from("quiz_answers")
        .select(
          "question_id,selected_option_id,is_correct,marks_awarded"
        )
        .eq("result_id", result.id);

      if (answerError) {
        throw new Error(answerError.message);
      }

      const optionMap = new Map<number, any[]>();

      (optionData || []).forEach((option: any) => {
        const questionId = Number(option.question_id);
        optionMap.set(questionId, [
          ...(optionMap.get(questionId) || []),
          option,
        ]);
      });

      const answerMap = new Map<number, any>();

      (answerData || []).forEach((answer: any) => {
        answerMap.set(Number(answer.question_id), answer);
      });

      const fullRecord: AttemptRecord[] = (questionData || []).map(
        (question: any) => {
          const answer = answerMap.get(Number(question.id));

          return {
            id: Number(question.id),
            question_text: String(question.question_text || ""),
            options: (optionMap.get(Number(question.id)) || []).map(
              (option: any) => ({
                id: Number(option.id),
                option_text: String(option.option_text || ""),
                option_order: Number(option.option_order || 0),
                is_correct: Boolean(option.is_correct),
              })
            ),
            selected_option_id:
              answer?.selected_option_id == null
                ? null
                : Number(answer.selected_option_id),
            is_correct: Boolean(answer?.is_correct),
            marks_awarded: Number(answer?.marks_awarded ?? 0),
          };
        }
      );

      setAttemptRecord(fullRecord);
    } catch (attemptError: any) {
      console.error(
        "Attempt record load error:",
        attemptError
      );

      setAttemptRecordError(
        attemptError?.message ||
          "Unable to load full quiz record."
      );
    } finally {
      setAttemptRecordLoading(false);
    }
}

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div className="text-center">
          <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-white/10 border-t-indigo-500" />

          <h1 className="text-xl font-black">
            Loading Results...
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Please wait.
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-slate-950 px-4 py-10 text-white">
        <div className="mx-auto max-w-2xl rounded-3xl border border-red-400/20 bg-red-500/10 p-8 text-center">

          <h1 className="text-2xl font-black">
            Unable to Load Result
          </h1>

          <p className="mt-3 text-sm leading-6 text-red-200">
            {error}
          </p>

          {error.startsWith("🔒") && <button onClick={() => router.push("/student/fees")} className="mt-5 rounded-xl bg-amber-500 px-6 py-3 font-black text-slate-950 hover:bg-amber-400">बकाया फीस देखें (VIEW PENDING FEES)</button>}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">

            <button
              onClick={() =>
                router.push(
                  "/student/quiz-tests/results"
                )
              }
              className="rounded-xl bg-indigo-600 px-6 py-3 font-black hover:bg-indigo-500"
            >
              VIEW ALL RESULTS
            </button>

            <button
              onClick={() =>
                router.push(
                  "/student/quiz-tests"
                )
              }
              className="rounded-xl border border-white/10 bg-white/5 px-6 py-3 font-black hover:bg-white/10"
            >
              QUIZ TESTS
            </button>

          </div>

        </div>
      </main>
    );
  }

  if (!isDetail) {
    return (
      <main className="quiz-results-list-page">
        <div className="quiz-results-canvas">

          <header className="quiz-results-local-header">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">

              <div>
                <h1 className="text-lg font-black sm:text-xl">
                  RACER ACADEMY
                </h1>

                <p className="text-xs text-slate-400">
                  {offlineOnly ? "OFFLINE QUIZ RESULTS" : "QUIZ RESULTS"}
                  {studentClass
                    ? ` | CLASS ${studentClass}`
                    : ""}
                </p>
              </div>

              <button
                onClick={() =>
                  router.push(
                    "/student/quiz-tests"
                  )
                }
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-bold hover:bg-white/10"
              >
                Quiz Tests
              </button>

            </div>
          </header>

          <div className="mx-auto max-w-6xl px-4 py-8">

            <div className="mb-7">
              <p className="text-xs font-black tracking-[0.25em] text-indigo-400">
                PERFORMANCE
              </p>

              <h2 className="mt-2 text-3xl font-black sm:text-4xl">
                {offlineOnly ? "My Offline Quiz Results" : "My Quiz Results"}
              </h2>

              <p className="mt-2 text-sm text-slate-400">
                {offlineOnly ? "Your offline quiz marks and results." : "Results of all quizzes you have completed."}
              </p>

              {studentName && (
                <p className="mt-2 text-sm text-slate-500">
                  Student:{" "}
                  <strong className="text-slate-300">
                    {studentName}
                  </strong>
                </p>
              )}
              {feeLockedMonths.length > 0 && <div role="status" className="mt-5 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 text-amber-100"><strong className="block text-sm">🔒 क्विज़ नतीजे लॉक रहेंगे (Quiz results will remain locked)</strong><p className="mt-1 text-xs leading-5 text-amber-50/80">{feeLockedMonths.map(formatFeeMonth).join(", ")} तक की बकाया फीस जमा होने तक संबंधित क्विज़ नतीजे नहीं दिखेंगे (Quiz results will remain locked until fees due through each listed month are paid).</p><button onClick={() => router.push("/student/fees")} className="mt-3 rounded-lg bg-amber-300 px-4 py-2 text-xs font-black text-slate-950">बकाया फीस देखें (VIEW PENDING FEES)</button></div>}
            </div>

            {results.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/10 bg-white/5 p-12 text-center">

                <div className="text-5xl">
                  RESULTS
                </div>

                <h3 className="mt-5 text-xl font-black">
                  {feeLockedMonths.length ? "इस महीने तक की बकाया फीस जमा होने तक नतीजे नहीं दिखेंगे (Results will remain locked until fees due through this month are paid)" : offlineOnly ? "No Offline Quiz Results Yet" : "No Quiz Results Yet"}
                </h3>

                <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-400">
                  {feeLockedMonths.length ? "इस महीने तक की बकाया फीस जमा होने तक क्विज़ नतीजे नहीं दिखेंगे (Quiz results will remain locked until fees due through this month are paid)." : offlineOnly ? "Your teacher’s saved offline test marks will appear here." : "Your marks will appear here automatically after you complete and submit a quiz."}
                </p>

                <button
                  onClick={() =>
                    router.push(
                      offlineOnly ? "/student/quiz-tests" : "/student/quiz-tests/available"
                    )
                  }
                  className="mt-6 rounded-xl bg-indigo-600 px-6 py-3 font-black hover:bg-indigo-500"
                >
                  {offlineOnly ? "BACK TO QUIZ TESTS" : "VIEW AVAILABLE QUIZZES"}
                </button>

              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">

                {results.map(
                  (item, index) => {
                    const passed = getDisplayedStatus(item, item.quiz?.pass_percentage ?? 40) === "PASS";

                    const attemptNumber =
                      Number(
                        item.attempt_number ??
                          1
                      );

                    return (
                              <div
                        key={
                          item.id ||
                          `${item.quiz_id}-${index}`
                        }
                        className="quiz-result-list-card overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-xl"
                      >

                        <div
                          className={`p-5 ${
                            passed
                              ? "bg-emerald-500/10"
                              : "bg-red-500/10"
                          }`}
                        >

                          <div className="flex items-start justify-between gap-4">

                            <div className="min-w-0">
                              <p className="text-[10px] font-black tracking-[0.2em] text-slate-500">
                                {isOfflineTestQuiz(item.quiz) ? "OFFLINE QUIZ TEST" : "COMPLETED QUIZ"}
                              </p>

                              <h3 className="quiz-result-title mt-2 text-xl font-black">
                                {displayQuizTitle(item.quiz, `Quiz #${item.quiz_id}`)}
                              </h3>

                              {item.quiz?.subject && (
                                <p className="mt-1 text-sm text-slate-400">
                                  {item.quiz.subject}
                                </p>
                              )}

                              <p className="mt-2 text-xs font-black text-indigo-300">
                                ATTEMPT #{attemptNumber}
                              </p>
                            </div>

                            <span
                              className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black ${
                                passed
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-red-500/20 text-red-300"
                              }`}
                            >
                              {passed
                                ? "PASS"
                                : "FAIL"}
                            </span>

                          </div>

                          <div className="mt-6 grid grid-cols-2 gap-3">

                            <div className="rounded-xl bg-white/5 p-4">
                              <p className="text-[9px] font-bold text-slate-500">
                                PERCENTAGE
                              </p>

                              <p className="mt-1 text-2xl font-black">
                                {numberText(
                                  item.percentage
                                )}
                                %
                              </p>
                            </div>

                            <div className="rounded-xl bg-white/5 p-4">
                              <p className="text-[9px] font-bold text-slate-500">
                                MARKS
                              </p>

                              <p className="mt-1 text-2xl font-black">
                                {numberText(
                                  item.obtained_marks
                                )}{" "}
                                /{" "}
                                {numberText(
                                  item.total_marks
                                )}
                              </p>
                            </div>

                          </div>

                        </div>

                        <div className="p-5">

                          <div className="grid grid-cols-3 gap-2">

                            <div className="rounded-xl bg-emerald-500/10 p-3 text-center">
                              <p className="text-lg font-black text-emerald-300">
                                {item.correct_answers}
                              </p>

                              <p className="text-[9px] font-bold text-emerald-200/60">
                                CORRECT
                              </p>
                            </div>

                            <div className="rounded-xl bg-red-500/10 p-3 text-center">
                              <p className="text-lg font-black text-red-300">
                                {item.wrong_answers}
                              </p>

                              <p className="text-[9px] font-bold text-red-200/60">
                                WRONG
                              </p>
                            </div>

                            <div className="rounded-xl bg-amber-500/10 p-3 text-center">
                              <p className="text-lg font-black text-amber-300">
                                {item.unanswered}
                              </p>

                              <p className="text-[9px] font-bold text-amber-300">
                                SKIPPED
                              </p>
                            </div>

                          </div>

                          {item.quiz?.scheduled_date && <div className="mt-4 rounded-xl bg-indigo-500/10 p-3">
                            <p className="text-[9px] font-bold text-indigo-300">SCHEDULED</p>
                            <p className="mt-1 text-xs font-semibold text-slate-300">{dateText(item.quiz.scheduled_date)}</p>
                          </div>}

                          <div className="mt-3 rounded-xl bg-white/5 p-3">
                            <p className="text-[9px] font-bold text-slate-500">
                              ATTEMPTED / SUBMITTED
                            </p>

                            <p className="mt-1 text-xs font-semibold text-slate-300">
                              {dateTimeText(
                                item.submitted_at ||
                                  item.started_at ||
                                  item.created_at
                              )}
                            </p>
                          </div>

                          <button
                            onClick={() =>
                              router.push(
                                `/student/quiz-tests/results?quizId=${item.quiz_id}&resultId=${item.id}`
                              )
                            }
                            className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 font-black hover:bg-indigo-500"
                          >
                            View Result
                          </button>

                        </div>

                      </div>
                    );
                  }
                )}

              </div>
            )}

            <div className="mt-6">
              <button
                onClick={() =>
                  router.push(
                    "/student/quiz-tests/history"
                  )
                }
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-5 py-4 font-black hover:bg-white/10"
              >
                View All Attempts
              </button>
            </div>

          </div>
        </div>
      </main>
    );
  }

  const result =
    selectedResult;

  const quiz =
    selectedQuiz;

  if (!result || !quiz) {
    return null;
  }

  const passed = getDisplayedStatus(result, quiz.pass_percentage ?? 40) === "PASS";

  const attemptNumber =
    Number(
      result.attempt_number ?? 1
    );

  return (
    <main className="quiz-result-detail-page">
      <div className="quiz-results-canvas">

        <header className="quiz-results-local-header">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">

            <div>
              <h1 className="text-lg font-black">
                RACER ACADEMY
              </h1>

              <p className="text-xs text-slate-400">
                FULL QUIZ RESULT
                {" | "}
                ATTEMPT #{attemptNumber}
              </p>
            </div>

            <button
              onClick={() =>
                router.push(
                  "/student/quiz-tests/results"
                )
              }
              className="rounded-xl bg-white/5 px-4 py-2 text-sm font-bold hover:bg-white/10"
            >
              All Results
            </button>

          </div>
        </header>

        <div className="mx-auto max-w-5xl px-4 py-8">

          <section
            className={`quiz-result-hero rounded-3xl border p-7 text-center ${
              passed
                ? "border-emerald-400/20 bg-emerald-500/10"
                : "border-red-400/20 bg-red-500/10"
            }`}
          >

            <p className="text-xs font-black tracking-[0.25em] text-slate-400">
              {isOfflineTestQuiz(quiz) ? "OFFLINE QUIZ TEST RESULT" : "QUIZ RESULT"}
            </p>

            <h2 className="quiz-detail-title mt-3 text-3xl font-black">
              {displayQuizTitle(quiz, quiz.title)}
            </h2>

            {quiz.subject && (
              <p className="mt-2 text-sm text-slate-400">
                {quiz.subject}
              </p>
            )}

            <div className="mx-auto mt-7 flex h-44 w-44 items-center justify-center rounded-full border-[12px] border-indigo-500/30 bg-slate-950/70">

              <div>
                <div className="text-4xl font-black">
                  {numberText(
                    result.percentage
                  )}
                  %
                </div>

                <p className="text-xs font-bold text-slate-500">
                  SCORE
                </p>
              </div>

            </div>

            <div className="mt-6">
              <span
                className={`inline-block rounded-full px-7 py-3 text-lg font-black ${
                  passed
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-red-500/20 text-red-300"
                }`}
              >
                {passed
                  ? "PASSED"
                  : "FAILED"}
              </span>
            </div>

            <div className="mt-4">
              <span className="inline-block rounded-full border border-indigo-400/20 bg-indigo-500/10 px-5 py-2 text-xs font-black text-indigo-300">
                ATTEMPT #{attemptNumber}
              </span>
            </div>

            {studentName && (
              <p className="mt-5 text-sm text-slate-400">
                Student:{" "}
                <strong className="text-white">
                  {studentName}
                </strong>
              </p>
            )}

          </section>

          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">

            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
              <p className="text-3xl font-black">
                {numberText(
                  result.total_questions
                )}
              </p>

              <p className="mt-1 text-[10px] font-bold text-slate-500">
                QUESTIONS
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-500/10 p-5 text-center">
              <p className="text-3xl font-black text-emerald-300">
                {result.correct_answers}
              </p>

              <p className="mt-1 text-[10px] font-bold text-emerald-200/60">
                CORRECT
              </p>
            </div>

            <div className="rounded-2xl bg-red-500/10 p-5 text-center">
              <p className="text-3xl font-black text-red-300">
                {result.wrong_answers}
              </p>

              <p className="mt-1 text-[10px] font-bold text-red-200/60">
                WRONG
              </p>
            </div>

            <div className="rounded-2xl bg-amber-500/10 p-5 text-center">
              <p className="text-3xl font-black text-amber-300">
                {result.unanswered}
              </p>

              <p className="mt-1 text-[10px] font-bold text-amber-200/60">
                SKIPPED
              </p>
            </div>

          </section>

          <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6">

            <h3 className="text-xl font-black">
              Marks Summary
            </h3>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">

              <div className="rounded-2xl bg-slate-900/70 p-5">
                <p className="text-xs font-bold text-slate-500">
                  TOTAL MARKS
                </p>

                <p className="mt-2 text-3xl font-black">
                  {numberText(
                    result.total_marks
                  )}
                </p>
              </div>

              <div className="rounded-2xl bg-indigo-500/10 p-5">
                <p className="text-xs font-bold text-indigo-300">
                  OBTAINED MARKS
                </p>

                <p className="mt-2 text-3xl font-black text-indigo-300">
                  {numberText(
                    result.obtained_marks
                  )}
                </p>
              </div>

              <div className="rounded-2xl bg-emerald-500/10 p-5">
                <p className="text-xs font-bold text-emerald-300">
                  PERCENTAGE
                </p>

                <p className="mt-2 text-3xl font-black text-emerald-300">
                  {numberText(
                    result.percentage
                  )}
                  %
                </p>
              </div>

            </div>

            <div className="mt-6 h-4 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${
                  passed
                    ? "bg-emerald-500"
                    : "bg-red-500"
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      0,
                      Number(
                        result.percentage ||
                          0
                      )
                    )
                  )}%`,
                }}
              />
            </div>

          </section>

          <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6">

            <h3 className="text-xl font-black">
              Question Performance
            </h3>

            <div className="mt-5 space-y-3">

              <div className="flex items-center justify-between rounded-2xl bg-emerald-500/10 p-4">
                <div>
                  <p className="font-bold text-emerald-300">
                    Correct Answers
                  </p>

                  <p className="text-xs text-slate-400">
                    Questions answered correctly
                  </p>
                </div>

                <strong className="text-2xl text-emerald-300">
                  {result.correct_answers}
                </strong>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-red-500/10 p-4">
                <div>
                  <p className="font-bold text-red-300">
                    Wrong Answers
                  </p>

                  <p className="text-xs text-slate-400">
                    Questions answered incorrectly
                  </p>
                </div>

                <strong className="text-2xl text-red-300">
                  {result.wrong_answers}
                </strong>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-amber-500/10 p-4">
                <div>
                  <p className="font-bold text-amber-300">
                    Unanswered
                  </p>

                  <p className="text-xs text-slate-400">
                    Questions left unanswered
                  </p>
                </div>

                <strong className="text-2xl text-amber-300">
                  {result.unanswered}
                </strong>
              </div>

            </div>

          </section>
          <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">
                  Full Quiz Record
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Every question, all options, your answer, correct answer and marks for this exact attempt.
                </p>
              </div>

              <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-[10px] font-black text-indigo-300">
                {attemptRecord.length} QUESTIONS
              </span>
            </div>

            {attemptRecordLoading ? (
              <div className="mt-5 rounded-2xl bg-slate-900/70 p-6 text-center text-sm font-bold text-slate-400">
                Loading full quiz record...
              </div>
            ) : attemptRecordError ? (
              <div className="mt-5 rounded-2xl bg-red-500/10 p-5 text-sm font-bold text-red-200">
                {attemptRecordError}
              </div>
            ) : attemptRecord.length === 0 ? (
              <div className="mt-5 rounded-2xl bg-slate-900/70 p-6 text-center text-sm font-bold text-slate-400">
                No question record is available for this attempt.
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {attemptRecord.map((question, index) => {
                  const selectedOption = question.options.find(
                    (option) =>
                      Number(option.id) ===
                      Number(question.selected_option_id)
                  );

                  const correctOption = question.options.find(
                    (option) => option.is_correct
                  );

                  const status =
                    question.selected_option_id == null
                      ? "SKIPPED"
                      : question.is_correct
                        ? "CORRECT"
                        : "WRONG";

                  return (
                    <div
                      key={question.id}
                      className="rounded-2xl border border-white/10 bg-slate-900/70 p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black tracking-[0.2em] text-indigo-300">
                            QUESTION {index + 1}
                          </p>

                          <p className="mt-2 whitespace-pre-wrap text-base font-bold leading-7">
                            {question.question_text}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black ${
                            status === "CORRECT"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : status === "WRONG"
                                ? "bg-red-500/20 text-red-300"
                                : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {status}
                        </span>
                      </div>

                      <div className="mt-5 space-y-2">
                        {question.options.map((option, optionIndex) => {
                          const isSelected =
                            Number(option.id) ===
                            Number(question.selected_option_id);

                          const isCorrect = option.is_correct;

                          return (
                            <div
                              key={option.id}
                              className={`rounded-xl border p-4 ${
                                isCorrect
                                  ? "border-emerald-400/40 bg-emerald-500/10"
                                  : isSelected
                                    ? "border-red-400/40 bg-red-500/10"
                                    : "border-white/10 bg-white/5"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                                    isCorrect
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : isSelected
                                        ? "bg-red-500/20 text-red-300"
                                        : "bg-white/10 text-slate-300"
                                  }`}
                                >
                                  {String.fromCharCode(65 + optionIndex)}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-semibold leading-6">
                                    {option.option_text}
                                  </p>

                                  <div className="mt-2 flex flex-wrap gap-2">
                                    {isSelected && (
                                      <span className="rounded-full bg-red-500/20 px-2 py-1 text-[9px] font-black text-red-300">
                                        YOUR ANSWER
                                      </span>
                                    )}

                                    {isCorrect && (
                                      <span className="rounded-full bg-emerald-500/20 px-2 py-1 text-[9px] font-black text-emerald-300">
                                        CORRECT ANSWER
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl bg-white/5 p-3">
                          <p className="text-[9px] font-bold text-slate-500">
                            YOUR ANSWER
                          </p>

                          <p className="mt-1 text-sm font-black">
                            {selectedOption?.option_text ||
                              "Not Answered"}
                          </p>
                        </div>

                        <div className="rounded-xl bg-emerald-500/10 p-3">
                          <p className="text-[9px] font-bold text-emerald-300">
                            CORRECT ANSWER
                          </p>

                          <p className="mt-1 text-sm font-black text-emerald-300">
                            {correctOption?.option_text ||
                              "Not Available"}
                          </p>
                        </div>

                        <div className="rounded-xl bg-indigo-500/10 p-3">
                          <p className="text-[9px] font-bold text-indigo-300">
                            MARKS
                          </p>

                          <p className="mt-1 text-sm font-black text-indigo-300">
                            {numberText(
                              question.marks_awarded
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>


          <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6">

            <h3 className="text-xl font-black">
              Quiz Information
            </h3>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  CLASS
                </p>

                <p className="mt-1 font-black">
                  {quiz.class_name
                    ? `Class ${normalizeClass(
                        quiz.class_name
                      )}`
                    : studentClass
                      ? `Class ${studentClass}`
                      : "—"}
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  SUBJECT
                </p>

                <p className="mt-1 font-black">
                  {quiz.subject || "—"}
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  PASS PERCENTAGE
                </p>

                <p className="mt-1 font-black">
                  {numberText(
                    quiz.pass_percentage
                  )}
                  %
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  DURATION
                </p>

                <p className="mt-1 font-black">
                  {quiz.duration_minutes ||
                    30}{" "}
                  Minutes
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  QUIZ DATE
                </p>

                <p className="mt-1 font-black">
                  {dateText(
                    quiz.scheduled_date
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  START TIME
                </p>

                <p className="mt-1 font-black">
                  {timeText(
                    quiz.scheduled_time
                  )}
                </p>
              </div>

            </div>

          </section>

          <section className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6">

            <h3 className="text-xl font-black">
              Submission Details
            </h3>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  STARTED AT
                </p>

                <p className="mt-1 text-sm font-bold">
                  {dateTimeText(
                    result.started_at
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4">
                <p className="text-[10px] font-bold text-slate-500">
                  SUBMITTED AT
                </p>

                <p className="mt-1 text-sm font-bold">
                  {dateTimeText(
                    result.submitted_at ||
                      result.started_at ||
                      result.created_at
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-900/70 p-4 sm:col-span-2">
                <p className="text-[10px] font-bold text-slate-500">
                  SUBMISSION TYPE
                </p>

                <p className="mt-1 text-sm font-bold uppercase">
                  {result.submission_type ||
                    "MANUAL SUBMISSION"}
                </p>
              </div>

            </div>

          </section>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">

            <button
              onClick={() =>
                router.push(
                  "/student/quiz-tests/results"
                )
              }
              className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 font-black hover:bg-white/10"
            >
              ALL RESULTS
            </button>

            <button
              onClick={() =>
                router.push(
                  "/student/quiz-tests/history"
                )
              }
              className="rounded-2xl bg-indigo-600 px-5 py-4 font-black hover:bg-indigo-500"
            >
              QUIZ HISTORY View Result
            </button>

          </div>

          <div className="py-8 text-center text-xs text-slate-500">
            RACER ACADEMY | Quiz Result
          </div>

        </div>
      </div>
    </main>
  );
}

export default function StudentQuizResultsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
          <div className="text-center">

            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-indigo-500" />

            <p className="font-bold">
              Loading Results...
            </p>

          </div>
        </main>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
