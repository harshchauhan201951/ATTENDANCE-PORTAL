"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import * as XLSX from "xlsx-js-style"; // RACER_FEES_EXCEL_EXPORT_V1
import jsPDF from "jspdf";
import { downloadPdfFile } from "../../../lib/download-pdf";
import { downloadPdfPagesAsImages } from "../../../lib/academy-report-export";
import { buildFeeReceiptPdf } from "../../../lib/fee-receipt-pdf";
import { isStudentFeePeriodVisible } from "../../../lib/admission-date";
import { getFeeAmounts } from "../../../lib/fee-amounts";
import { getMonthlyFeeRate, getStudentClassLabel } from "../../../lib/fee-rates";
import { getAdmissionFeeCycle, isAdmissionFeeVisible } from "../../../lib/admission-fee-cycle";

type Student = {
  id: number;
  student_name: string | null;
  student_username: string;
  admission_date?: string | null;
  admission_history?: { date?: string | null; type?: string | null }[] | null;
  [key: string]: unknown;
};

function highlightPendingFeeRows(worksheet: XLSX.WorkSheet, rows: Array<Record<string, unknown>>) {
  const headers = Object.keys(rows[0] || {});
  const statusColumn = headers.indexOf("Status");
  const duesColumn = headers.indexOf("Due Amount (INR)");
  if (statusColumn < 0 && duesColumn < 0) return;

  rows.forEach((row, rowIndex) => {
    const status = String(row.Status || "").trim().toUpperCase();
    const dues = Number(row["Due Amount (INR)"] || 0);
    const columnsToHighlight = [
      ...(status.includes("PENDING") && statusColumn >= 0 ? [statusColumn] : []),
      ...(Number.isFinite(dues) && dues > 0 && duesColumn >= 0 ? [duesColumn] : []),
    ];

    columnsToHighlight.forEach((columnIndex) => {
      const address = `${XLSX.utils.encode_col(columnIndex)}${rowIndex + 2}`;
      const cell = worksheet[address];
      if (cell) {
        cell.s = {
          fill: { patternType: "solid", fgColor: { rgb: "FFF1F2" } },
          font: { color: { rgb: "B42318" }, bold: true },
          border: {
            top: { style: "thin", color: { rgb: "FECDD3" } },
            bottom: { style: "thin", color: { rgb: "FECDD3" } },
          },
        };
      }
    });
  });
}

type Fee = {
  id: number;
  student_id: number;
  month: number;
  year: number;
  amount: number;
  dues_amount: number;
  status: string;
  payment_date: string | null;
  transaction_id: string | null;
  remarks: string | null;
  payment_mode: string | null;
  created_at?: string;
};

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const statuses = [
  "PENDING",
  "SUBMITTED",
  "REFUNDED",
  "CANCELLED",
];

const AUTOMATIC_FEE_REMARK =
  "Automatic monthly fee based on admission date.";

const DELETED_AUTO_FEE_STORAGE_KEY =
  "racer_academy_deleted_automatic_fees";

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function getStudentClass(student: Student): string {
  return getStudentClassLabel(student);
}

function getFeeAmount(student: Student, year: number, month: number): number {
  return getMonthlyFeeRate(getStudentClass(student), year, month);
}

function getAdmissionDate(student: Student): string {
  const possibleKeys = [
    "admission_date",
    "admissionDate",
    "date_of_admission",
    "dateOfAdmission",
    "joining_date",
    "joiningDate",
  ];

  for (const key of possibleKeys) {
    const value = student[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
    ) {
      return String(value).trim();
    }
  }

  return "";
}

function getOriginalAdmissionDate(student: Student): string {
  const initialEntry = Array.isArray(student.admission_history)
    ? student.admission_history.find((entry) => /initial\s+admission/i.test(String(entry?.type || "")) && entry.date)
    : null;
  return initialEntry?.date || getAdmissionDate(student);
}

function getFeeDueDateForMonth(admissionDateValue: string, feeYear: number, feeMonth: number): Date | null {
  const admissionDate = parseLocalDate(admissionDateValue);
  if (!admissionDate || !Number.isInteger(feeYear) || !Number.isInteger(feeMonth) || feeMonth < 1 || feeMonth > 12) {
    return null;
  }

  const dueMonthIndex = feeMonth % 12;
  const dueYear = feeYear + (feeMonth === 12 ? 1 : 0);
  const lastDayOfDueMonth = new Date(dueYear, dueMonthIndex + 1, 0).getDate();
  return new Date(dueYear, dueMonthIndex, Math.min(admissionDate.getDate(), lastDayOfDueMonth));
}

function formatFeeDisplayDate(date: Date | null): string {
  return date
    ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "—";
}

function parseLocalDate(
  value: string
): Date | null {
  if (!value) {
    return null;
  }

  const cleanValue = value.trim();

  /*
   * YYYY-MM-DD
   */
  const isoMatch =
    /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(
      cleanValue
    );

  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);

    const date = new Date(
      year,
      month - 1,
      day
    );

    if (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    ) {
      return date;
    }

    return null;
  }

  /*
   * 02 Aug 2026
   */
  const textMatch =
    /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(
      cleanValue
    );

  if (textMatch) {
    const day = Number(textMatch[1]);

    const monthText =
      textMatch[2]
        .toLowerCase()
        .slice(0, 3);

    const year = Number(textMatch[3]);

    const monthMap: Record<
      string,
      number
    > = {
      jan: 0,
      feb: 1,
      mar: 2,
      apr: 3,
      may: 4,
      jun: 5,
      jul: 6,
      aug: 7,
      sep: 8,
      oct: 9,
      nov: 10,
      dec: 11,
    };

    const month =
      monthMap[monthText];

    if (month !== undefined) {
      const date =
        new Date(
          year,
          month,
          day
        );

      if (
        date.getFullYear() === year &&
        date.getMonth() === month &&
        date.getDate() === day
      ) {
        return date;
      }
    }
  }

  /*
   * dd/mm/yyyy or dd-mm-yyyy
   */
  const slashMatch =
    /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(
      cleanValue
    );

  if (slashMatch) {
    const day =
      Number(slashMatch[1]);

    const month =
      Number(slashMatch[2]);

    const year =
      Number(slashMatch[3]);

    const date =
      new Date(
        year,
        month - 1,
        day
      );

    if (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    ) {
      return date;
    }
  }

  const parsed =
    new Date(cleanValue);

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return null;
  }

  return new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );
}

function createDateOnly(
  year: number,
  monthIndex: number,
  day: number
): Date {
  return new Date(
    year,
    monthIndex,
    day
  );
}

/*
 * ============================================================
 * CORRECT FEE CYCLE
 * ============================================================
 *
 * Admission: 10 August 2026
 *
 * August cycle:
 * Visible  = 27 August (five days before completion)
 * Complete = 10 September
 * Fee      = August 2026
 *
 * September cycle:
 * Visible  = 25 September (five days before completion)
 * Complete = 10 October
 * Fee      = September 2026
 *
 * October cycle:
 * Visible  = 26 October (five days before completion)
 * Complete = 10 November
 * Fee      = October 2026
 *
 * IMPORTANT:
 * Fee month is the START month of the cycle,
 * not the month of the trigger/completion date.
 * ============================================================
 */

function getFeeCycleForToday(
  admissionDate: Date,
  today: Date
): {
  feeMonth: number;
  feeYear: number;
  dueDate: Date;
  triggerDate: Date;
} {
  return getAdmissionFeeCycle(admissionDate, today, 5);
}

function shouldGenerateAutomaticFeeToday(
  admissionDateString: string,
  today: Date
): boolean {
  const admissionDate =
    parseLocalDate(
      admissionDateString
    );

  if (!admissionDate) {
    return false;
  }

  const todayOnly =
    createDateOnly(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

  if (
    todayOnly < admissionDate
  ) {
    return false;
  }

  const cycle =
    getFeeCycleForToday(
      admissionDate,
      todayOnly
    );

  return isAdmissionFeeVisible(admissionDate, todayOnly, cycle);
}

function getAutomaticFeeCycle(
  admissionDateString: string,
  today: Date
) {
  const admissionDate =
    parseLocalDate(
      admissionDateString
    );

  if (!admissionDate) {
    return null;
  }

  return getFeeCycleForToday(
    admissionDate,
    today
  );
}

/*
 * ============================================================
 * PERSISTENT DELETE MEMORY
 * ============================================================
 *
 * Deleted automatic fee keys are stored in the browser.
 *
 * Example:
 * 6-8-2026
 *
 * means:
 * Student ID 6
 * August 2026
 *
 * Once teacher deletes that automatic fee,
 * the same cycle will not recreate it after refresh.
 * ============================================================
 */

function getDeletedAutomaticFeeKeys(): string[] {
  if (
    typeof window ===
    "undefined"
  ) {
    return [];
  }

  try {
    const raw =
      window.localStorage.getItem(
        DELETED_AUTO_FEE_STORAGE_KEY
      );

    if (!raw) {
      return [];
    }

    const parsed =
      JSON.parse(raw);

    if (
      !Array.isArray(parsed)
    ) {
      return [];
    }

    return parsed.filter(
      (item): item is string =>
        typeof item === "string"
    );
  } catch {
    return [];
  }
}

function isAutomaticFeeDeleted(
  key: string
): boolean {
  return getDeletedAutomaticFeeKeys().includes(
    key
  );
}

function rememberDeletedAutomaticFee(
  key: string
): void {
  if (
    typeof window ===
    "undefined"
  ) {
    return;
  }

  try {
    const current =
      getDeletedAutomaticFeeKeys();

    if (
      current.includes(key)
    ) {
      return;
    }

    current.push(key);

    window.localStorage.setItem(
      DELETED_AUTO_FEE_STORAGE_KEY,
      JSON.stringify(current)
    );
  } catch {
    console.error(
      "Unable to remember deleted automatic fee."
    );
  }
}

function getAutomaticFeeKey(
  studentId: number,
  feeMonth: number,
  feeYear: number
): string {
  return `${studentId}-${feeMonth}-${feeYear}`;
}

function isAutomaticFee(
  fee: Fee
): boolean {
  return (
    String(
      fee.remarks || ""
    ).trim() ===
    AUTOMATIC_FEE_REMARK
  );
}

export default function TeacherFeesPage() {
  const [students, setStudents] =
    useState<Student[]>([]);
  const [allStudents, setAllStudents] =
    useState<Student[]>([]);

  const [fees, setFees] =
    useState<Fee[]>([]);

    const [monthlyReportOpen, setMonthlyReportOpen] = useState(false);
  const [monthlyReportMonth, setMonthlyReportMonth] = useState(String(new Date().getMonth() + 1));
  const [monthlyReportYear, setMonthlyReportYear] = useState(String(new Date().getFullYear()));
  const [monthlyReportFilter, setMonthlyReportFilter] = useState<"all" | "submitted" | "pending" | "other" | "missing">("all");const [studentId, setStudentId] =
    useState("");

  const [month, setMonth] =
    useState(
      String(
        new Date().getMonth() + 1
      )
    );

  const [year, setYear] =
    useState(
      String(
        new Date().getFullYear()
      )
    );

  const [amount, setAmount] =
    useState("200");

  const [paidAmount, setPaidAmount] =
    useState("0");

  const [duesAmount, setDuesAmount] =
    useState("");

  const [editingFeeId, setEditingFeeId] = useState<number | null>(null);

  const [status, setStatus] =
    useState("PENDING");

  const [paymentDate, setPaymentDate] =
    useState("");

  const [transactionId, setTransactionId] =
    useState("");

  const [remarks, setRemarks] =
    useState("");

  const [paymentMode, setPaymentMode] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  /*
   * Prevent duplicate initial loads.
   */
  const initialLoadDone =
    useRef(false);

  const [feeSearch, setFeeSearch] = useState("");
  const [feeFilter, setFeeFilter] = useState<"all" | "paid" | "pending" | "due">("all");
  const [feePage, setFeePage] = useState(1);

  useEffect(() => {
    if (
      initialLoadDone.current
    ) {
      return;
    }

    initialLoadDone.current = true;

    loadData(true);
  }, []);

  /*
   * ============================================================
   * CLEAN WRONG OLD AUTOMATIC FEES
   * ============================================================
   *
   * Old version created September 2026 for
   * August-admission students.
   *
   * On current August cycle we must remove
   * stale automatic rows that belong to a
   * future cycle.
   *
   * Manual fees are NEVER touched.
   */
  async function removeWrongAutomaticFees(
    studentList: Student[],
    existingFees: Fee[]
  ): Promise<Fee[]> {
    const automaticFees =
      existingFees.filter(
        isAutomaticFee
      );

    if (
      automaticFees.length === 0
    ) {
      return existingFees;
    }

    const idsToDelete: number[] =
      [];

    const now = new Date();

    for (
      const student of studentList
    ) {
      const admissionDateString =
        getAdmissionDate(
          student
        );

      if (
        !admissionDateString
      ) {
        continue;
      }

      const admissionDate =
        parseLocalDate(
          admissionDateString
        );

      if (!admissionDate) {
        continue;
      }

      const cycle =
        getAutomaticFeeCycle(
          admissionDateString,
          now
        );

      if (!cycle) {
        continue;
      }

      if (!isStudentFeePeriodVisible(admissionDateString, student.admission_history, cycle.feeYear, cycle.feeMonth)) {
        continue;
      }

      const currentKey =
        getAutomaticFeeKey(
          Number(student.id),
          cycle.feeMonth,
          cycle.feeYear
        );

      /*
       * Don't touch a current cycle that
       * was intentionally deleted.
       */
      const currentWasDeleted =
        isAutomaticFeeDeleted(
          currentKey
        );

      const studentAutomaticFees =
        automaticFees.filter(
          (fee) =>
            Number(
              fee.student_id
            ) ===
            Number(student.id)
        );

      for (
        const fee of studentAutomaticFees
      ) {
        const feeKey =
          getAutomaticFeeKey(
            Number(
              fee.student_id
            ),
            Number(fee.month),
            Number(fee.year)
          );

        /*
         * Current cycle is valid.
         */
        if (
          feeKey === currentKey
        ) {
          continue;
        }

        /*
         * A deleted key should remain
         * deleted.
         */
        if (
          isAutomaticFeeDeleted(
            feeKey
          )
        ) {
          idsToDelete.push(
            Number(fee.id)
          );
          continue;
        }

        // October 2026 onward is the new fee policy period; preserve those rows here.
        if (Number(fee.year) > 2026 || (Number(fee.year) === 2026 && Number(fee.month) >= 10)) {
          continue;
        }

        /*
         * Any future automatic record
         * produced by an older buggy version
         * should not stay ahead of the
         * current cycle.
         *
         * We compare against current cycle.
         */
        const feeDate =
          createDateOnly(
            Number(fee.year),
            Number(fee.month) - 1,
            1
          );

        const currentCycleDate =
          createDateOnly(
            cycle.feeYear,
            cycle.feeMonth - 1,
            1
          );

        /*
         * Future stale automatic row:
         * delete it.
         *
         * Example:
         * Current cycle = August
         * Wrong old row = September
         */
        if (
          feeDate >
          currentCycleDate
        ) {
          idsToDelete.push(
            Number(fee.id)
          );
          continue;
        }

        /*
         * Special protection for the exact
         * old incorrect due-month record.
         *
         * August cycle's due month is September.
         * If old code made September automatic
         * row for this cycle, remove it.
         */
        const oldWrongMonth =
          cycle.dueDate.getMonth() + 1;

        const oldWrongYear =
          cycle.dueDate.getFullYear();

        if (
          Number(fee.month) ===
            oldWrongMonth &&
          Number(fee.year) ===
            oldWrongYear &&
          !currentWasDeleted
        ) {
          idsToDelete.push(
            Number(fee.id)
          );
        }
      }
    }

    const uniqueIds =
      Array.from(
        new Set(idsToDelete)
      );

    if (
      uniqueIds.length === 0
    ) {
      return existingFees;
    }

    const {
      error: cleanupError,
    } =
      await supabase
        .from("fees")
        .delete()
        .in(
          "id",
          uniqueIds
        );

    if (cleanupError) {
      console.error(
        "Automatic fee cleanup error:",
        cleanupError
      );

      return existingFees;
    }

    return existingFees.filter(
      (fee) =>
        !uniqueIds.includes(
          Number(fee.id)
        )
    );
  }

  async function ensureAutomaticFees(
    studentList: Student[],
    existingFees: Fee[]
  ) {
    const now = new Date();

    const cleanedFees =
      await removeWrongAutomaticFees(
        studentList,
        existingFees
      );

    const studentById = new Map(
      studentList.map((student) => [Number(student.id), student])
    );
    const automaticFeeUpdates = cleanedFees
      .filter((fee) => {
        const isOctoberOrLater = Number(fee.year) > 2026 || (Number(fee.year) === 2026 && Number(fee.month) >= 10);
        return isOctoberOrLater && isAutomaticFee(fee) && String(fee.status || "").trim().toUpperCase() === "PENDING";
      })
      .map(async (fee) => {
        const student = studentById.get(Number(fee.student_id));
        if (!student) return;
        const expectedAmount = getFeeAmount(student, Number(fee.year), Number(fee.month));
        if (Number(fee.amount) === expectedAmount && Number(fee.dues_amount ?? 0) === expectedAmount) return;

        const { error } = await supabase
          .from("fees")
      .update({ amount: expectedAmount, dues_amount: expectedAmount })
          .eq("id", fee.id)
          .eq("status", "PENDING");
        if (error) console.error("Automatic fee amount update error:", error);
      });
    await Promise.all(automaticFeeUpdates);

    const inserts: Array<{
      student_id: number;
      month: number;
      year: number;
      amount: number;
      dues_amount: number;
      status: string;
      payment_date: null;
      transaction_id: null;
      remarks: string;
      payment_mode: null;
    }> = [];

    for (
      const student of studentList
    ) {
      const admissionDateString =
        getAdmissionDate(
          student
        );

      if (
        !admissionDateString
      ) {
        continue;
      }

      /* Generate from five days before the monthly completion through that day. */
      if (
        !shouldGenerateAutomaticFeeToday(
          admissionDateString,
          now
        )
      ) {
        continue;
      }

      const cycle =
        getAutomaticFeeCycle(
          admissionDateString,
          now
        );

      if (!cycle) {
        continue;
      }

      if (!isStudentFeePeriodVisible(admissionDateString, student.admission_history, cycle.feeYear, cycle.feeMonth)) {
        continue;
      }

      /*
       * IMPORTANT:
       *
       * Admission 10 Aug
       * Today 08 Sep
       *
       * cycle.feeMonth = 8
       *
       * Therefore August fee.
       */
      const automaticFeeKey =
        getAutomaticFeeKey(
          Number(student.id),
          cycle.feeMonth,
          cycle.feeYear
        );

      /*
       * If teacher deleted this cycle,
       * never recreate it.
       */
      if (
        isAutomaticFeeDeleted(
          automaticFeeKey
        )
      ) {
        continue;
      }

      const alreadyExists =
        cleanedFees.some(
          (fee) =>
            Number(
              fee.student_id
            ) ===
              Number(student.id) &&
            Number(fee.month) ===
              cycle.feeMonth &&
            Number(fee.year) ===
              cycle.feeYear
        );

      if (
        alreadyExists
      ) {
        continue;
      }

      const monthlyAmount = getFeeAmount(student, cycle.feeYear, cycle.feeMonth);
      inserts.push({
        student_id:
          Number(student.id),

        month:
          cycle.feeMonth,

        year:
          cycle.feeYear,

        amount: monthlyAmount,

        dues_amount: monthlyAmount,

        status:
          "PENDING",

        payment_date:
          null,

        transaction_id:
          null,

        remarks:
          AUTOMATIC_FEE_REMARK,

        payment_mode:
          null,
      });
    }

    if (
      inserts.length === 0
    ) {
      return;
    }

    const {
      error: insertError,
    } =
      await supabase
        .from("fees")
        .insert(
          inserts
        );

    if (insertError) {
      console.error(
        "Automatic fee creation error:",
        insertError
      );
    }
  }

  async function loadData(
    generateAutomatic = true
  ) {
    try {
      setLoading(true);
      setError("");

      const savedTeacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
      if (!Number.isInteger(savedTeacherId) || savedTeacherId <= 0) {
        throw new Error("Teacher ID was not found. Please login again as a teacher.");
      }

      let assignedStudentIds: number[] = [];
      if (savedTeacherId !== 1) {
        const { data: assignedData, error: assignedError } = await supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: savedTeacherId });
        if (assignedError) throw new Error(assignedError.message);
        assignedStudentIds = (assignedData || []).map((item: { student_id: number }) => Number(item.student_id));
      }

      // Keep inactive students in the historical lookup so their old fee rows retain names.
      let allStudentsQuery = supabase.from("students").select("*").order("student_name", { ascending: true });
      let studentsQuery = supabase.from("students").select("*").eq("is_active", true).order("student_name", { ascending: true });
      if (savedTeacherId !== 1) {
        if (assignedStudentIds.length === 0) {
          setStudents([]);
          setAllStudents([]);
          setFees([]);
          return;
        }
        studentsQuery = studentsQuery.in("id", assignedStudentIds);
        allStudentsQuery = allStudentsQuery.in("id", assignedStudentIds);
      }

      const [{ data: studentsData, error: studentsError }, { data: allStudentsData, error: allStudentsError }] = await Promise.all([studentsQuery, allStudentsQuery]);
      if (studentsError) {
        setError(studentsError.message);
        return;
      }
      if (allStudentsError) {
        setError(allStudentsError.message);
        return;
      }

      const studentList = (studentsData || []) as Student[];
      const allStudentList = (allStudentsData || []) as Student[];

      let feesQuery = supabase
        .from("fees")
        .select("*")
        .order("year", { ascending: false })
        .order("month", { ascending: false });
      if (savedTeacherId !== 1) {
        feesQuery = feesQuery.in("student_id", assignedStudentIds);
      }

      const { data: feesData, error: feesError } = await feesQuery;
      if (feesError) {
        setError(feesError.message);
        return;
      }

      let existingFees = (feesData || []) as Fee[];

      if (generateAutomatic) {
        await ensureAutomaticFees(studentList, existingFees);

        let refreshedFeesQuery = supabase
          .from("fees")
          .select("*")
          .order("year", { ascending: false })
          .order("month", { ascending: false });
        if (savedTeacherId !== 1) {
          refreshedFeesQuery = refreshedFeesQuery.in("student_id", assignedStudentIds);
        }

        const { data: refreshedFees, error: refreshedFeesError } = await refreshedFeesQuery;
        if (refreshedFeesError) {
          setError(refreshedFeesError.message);
          return;
        }

        existingFees = (refreshedFees || []) as Fee[];
      }

      setStudents(studentList);
      setAllStudents(allStudentList);
      // Pending dues remain visible after deactivation so staff can update the final balance.
      const studentById = new Map(allStudentList.map((student) => [Number(student.id), student]));
      setFees(existingFees.filter((fee) => {
        const student = studentById.get(Number(fee.student_id));
        const isPending = String(fee.status || "").trim().toUpperCase() === "PENDING";
        return isPending || !student || isStudentFeePeriodVisible(student.admission_date, student.admission_history, fee.year, fee.month);
      }));
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load fee management data."
      );
    } finally {
      setLoading(false);
    }
  }
  async function saveFee(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setMessage("");
    setError("");

    if (!studentId) {
      setError(
        "Please select a student."
      );
      return;
    }

    if (!amount || Number(amount) < 0) {
      setError(
        "Please enter a valid fee amount."
      );
      return;
    }

    if (Number(paidAmount || 0) > Number(amount)) {
      setError("Paid amount cannot be greater than the monthly fee.");
      return;
    }

    /*
     * CASH required only when
     * teacher marks SUBMITTED.
     */
    if (
      status === "SUBMITTED" &&
      paymentMode !== "CASH"
    ) {
      setError(
        "Please select CASH payment mode for a cash payment."
      );
      return;
    }

    const currentTeacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
    if (!Number.isInteger(currentTeacherId) || currentTeacherId <= 0) {
      setError("Teacher ID was not found. Please login again as a teacher.");
      return;
    }

    if (currentTeacherId !== 1) {
      const { data: assignedData, error: assignedError } = await supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: currentTeacherId });
      if (assignedError) {
        setError(assignedError.message);
        return;
      }
      const isAssigned = (assignedData || []).some((row: { student_id: number }) => Number(row.student_id) === Number(studentId));
      if (!isAssigned) {
        setError("You can only manage fees for students assigned to you.");
        return;
      }
    }

    setSaving(true);

    try {
      let existingFeesQuery = supabase
        .from("fees")
        .select("id,status,amount,remarks")
        .order("id", { ascending: false });

      existingFeesQuery = editingFeeId !== null
        ? existingFeesQuery.eq("id", editingFeeId)
        : existingFeesQuery
            .eq("student_id", Number(studentId))
            .eq("month", Number(month))
            .eq("year", Number(year))
            .limit(1);

      const { data: existingFees, error: existingError } = await existingFeesQuery;

      if (existingError) {
        setError(
          existingError.message
        );
        return;
      }

      const existingFee = existingFees && existingFees.length > 0
        ? existingFees[0]
        : null;
      if (editingFeeId !== null && !existingFee) {
        setError("The selected fee history record was not found. Refresh the page and try again.");
        return;
      }
      const teacherChangedAutomaticAmount = Boolean(
        existingFee &&
        String(existingFee.remarks || "").trim() === AUTOMATIC_FEE_REMARK &&
        Number(existingFee.amount) !== Number(amount)
      );

      const feeData = {
        student_id:
          Number(studentId),

        month:
          Number(month),

        year:
          Number(year),

        amount:
          Number(amount),

        dues_amount:
          Number(duesAmount || 0),

        status,

        payment_date:
          status ===
          "SUBMITTED"
            ? paymentDate ||
              new Date()
                .toISOString()
                .split("T")[0]
            : paymentDate ||
              null,

        transaction_id:
          transactionId.trim() ||
          null,

        remarks: teacherChangedAutomaticAmount
          ? [remarks.trim(), `${AUTOMATIC_FEE_REMARK} Teacher adjusted.`].filter(Boolean).join(" | ")
          : remarks.trim() || null,

        payment_mode:
          status ===
            "SUBMITTED" &&
          paymentMode ===
            "CASH"
            ? "CASH"
            : null,
      };

      if (
        existingFee
      ) {
        const {
          error:
            updateError,
        } =
          await supabase
            .from("fees")
            .update(
              feeData
            )
            .eq(
              "id",
              existingFee.id
            );

        if (
          updateError
        ) {
          setError(
            updateError.message
          );
          return;
        }

        setMessage(
          status ===
            "SUBMITTED"
            ? "Cash payment saved successfully. Receipt is ready."
            : "Fee record updated successfully."
        );
      } else {
        const {
          error:
            insertError,
        } =
          await supabase
            .from("fees")
            .insert(
              feeData
            );

        if (
          insertError
        ) {
          setError(
            insertError.message
          );
          return;
        }

        setMessage(
          status ===
            "SUBMITTED"
            ? "Cash payment saved successfully. Receipt is ready."
            : "Fee record added successfully."
        );
      }

      // RACER_FEE_PUSH_NOTIFICATION_V3
      {
        try {
          const normalizedFeeStatus = String(status).toUpperCase();
          const refunded = normalizedFeeStatus.includes("REFUND");
          const feePaid = ["SUBMITTED", "PAID", "PAID ONLINE"].includes(normalizedFeeStatus);
          const feePushResponse = await fetch("/api/push/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: refunded ? "RACER ACADEMY: Fee Refund अपडेट" : feePaid ? "RACER ACADEMY: Fee Payment दर्ज" : "RACER ACADEMY: Fee Status अपडेट",
              message: `${getMonthName(Number(month))} ${year} की आपकी ₹${Number(amount).toLocaleString("en-IN")} फीस ${refunded ? "वापस कर दी गई है" : feePaid ? "जमा हो गई है" : `का status ${status} है`}। अधिक जानकारी के लिए Fees section खोलें।`,
              studentId: Number(studentId),
              category: refunded ? "fee_refunded" : feePaid ? "fee_paid" : "fee_pending",
              url: "/student/fees",
              notificationKey: `fee-status:${studentId}:${month}:${year}:${String(status).toUpperCase()}:${Number(amount)}:${paymentDate || ""}`,
              metadata: { source: "teacher_fee_update", month: Number(month), year: Number(year), status: String(status).toUpperCase(), amount: Number(amount) },
            }),
          });
          if (!feePushResponse.ok) console.warn("Fee notification was not sent:", await feePushResponse.json().catch(() => null));
        } catch (feePushError) {
          console.error("Fee notification request failed:", feePushError);
        }
      }

      setPaymentMode("");
      setEditingFeeId(null);
      await loadData(true);
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save fee."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteFee(
    id: number
  ) {
    const confirmed =
      window.confirm(
        "Are you sure you want to delete this fee record?"
      );

    if (!confirmed) {
      return;
    }

    setError("");
    setMessage("");

    const feeToDelete =
      fees.find(
        (fee) =>
          Number(fee.id) ===
          Number(id)
      );

    if (!feeToDelete) {
      setError(
        "Fee record not found."
      );
      return;
    }

    const currentTeacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
    if (!Number.isInteger(currentTeacherId) || currentTeacherId <= 0) {
      setError("Teacher ID was not found. Please login again as a teacher.");
      return;
    }

    if (currentTeacherId !== 1) {
      const { data: assignedData, error: assignedError } = await supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: currentTeacherId });
      if (assignedError) {
        setError(assignedError.message);
        return;
      }
      const isAssigned = (assignedData || []).some((row: { student_id: number }) => Number(row.student_id) === Number(feeToDelete.student_id));
      if (!isAssigned) {
        setError("You can only delete fees for students assigned to you.");
        return;
      }
    }

    /*
     * IMPORTANT:
     *
     * Before deleting an automatic fee,
     * permanently remember its cycle in
     * this browser so the automatic generator
     * cannot recreate it.
     */
    if (
      isAutomaticFee(
        feeToDelete
      )
    ) {
      const key =
        getAutomaticFeeKey(
          Number(
            feeToDelete.student_id
          ),
          Number(
            feeToDelete.month
          ),
          Number(
            feeToDelete.year
          )
        );

      rememberDeletedAutomaticFee(
        key
      );
    }

    const {
      error:
        deleteError,
    } =
      await supabase
        .from("fees")
        .delete()
        .eq(
          "id",
          id
        );

    if (
      deleteError
    ) {
      /*
       * If DB deletion fails,
       * do not keep the block.
       */
      if (
        isAutomaticFee(
          feeToDelete
        )
      ) {
        try {
          const current =
            getDeletedAutomaticFeeKeys();

          const key =
            getAutomaticFeeKey(
              Number(
                feeToDelete.student_id
              ),
              Number(
                feeToDelete.month
              ),
              Number(
                feeToDelete.year
              )
            );

          const updated =
            current.filter(
              (item) =>
                item !== key
            );

          window.localStorage.setItem(
            DELETED_AUTO_FEE_STORAGE_KEY,
            JSON.stringify(
              updated
            )
          );
        } catch {
          // Ignore localStorage cleanup failure.
        }
      }

      setError(
        deleteError.message
      );

      return;
    }

    /*
     * Remove immediately from UI.
     */
    setFees(
      (current) =>
        current.filter(
          (fee) =>
            Number(
              fee.id
            ) !==
            Number(id)
        )
    );

    /*
     * Do NOT call the automatic generator
     * before showing success.
     *
     * The deletion memory prevents recreation.
     */
    setMessage(
      "Fee record deleted permanently."
    );

    /*
     * Refresh database only without
     * running automatic creation.
     */
    await loadData(false);
  }

  function getStudentName(
    id: number
  ) {
    const student =
      allStudents.find(
        (item) =>
          Number(item.id) ===
          Number(id)
      );

    if (!student) {
      return "Unknown Student";
    }

    return (
      student.student_name ||
      student.student_username
    );
  }

  function getStudentUsername(
    id: number
  ) {
    const student =
      allStudents.find(
        (item) =>
          Number(item.id) ===
          Number(id)
      );

    return (
      student?.student_username ||
      ""
    );
  }

  function getMonthName(
    monthNumber: number
  ) {
    return (
      months[
        monthNumber - 1
      ] ||
      `Month ${monthNumber}`
    );
  }

  async function downloadReceipt(fee: Fee) {
    try {
      const studentName = getStudentName(fee.student_id) || "Student";
      const username = getStudentUsername(fee.student_id);
      const student = allStudents.find((item) => Number(item.id) === Number(fee.student_id));
      const monthName = getMonthName(fee.month);
      const receiptNumber = `RA-${fee.year}-${String(fee.month).padStart(2, "0")}-${fee.id}`;
      const feeAmounts = getFeeAmounts(fee);
      const doc = await buildFeeReceiptPdf({
        receiptNumber,
        studentName,
        username,
        className: student ? getStudentClass(student) : "—",
        rollNumber: String(student?.roll_number || "—"),
        fatherName: String(student?.father_name || "—"),
        motherName: String(student?.mother_name || "—"),
        feePeriod: `${monthName} ${fee.year}`,
        amount: feeAmounts.amount,
        paid: feeAmounts.paid,
        dues: feeAmounts.dues,
        paymentStatus: String(fee.status || "PAID").toUpperCase(),
        paymentMode: String(fee.payment_mode || "—").toUpperCase(),
        paymentDate: String(fee.payment_date || "—"),
        transactionId: String(fee.transaction_id || "—"),
        remarks: String(fee.remarks || "—"),
        totalFees: fees.filter((item) => Number(item.student_id) === Number(fee.student_id)).reduce((sum, item) => sum + Number(item.amount || 0), 0),
        totalPaid: fees.filter((item) => Number(item.student_id) === Number(fee.student_id)).reduce((sum, item) => sum + getFeeAmounts(item).paid, 0),
        pendingMonths: fees.filter((item) => Number(item.student_id) === Number(fee.student_id) && (getFeeAmounts(item).dues > 0 || String(item.status || "").toUpperCase() === "PENDING")).map((item) => ({
          period: `${getMonthName(Number(item.month))} ${item.year}`,
          amount: getFeeAmounts(item).dues,
        })),
        portalUrl: `${window.location.origin}/student/dashboard`,
      });
      downloadPdfFile(doc, `RACER_ACADEMY_${receiptNumber}.pdf`);
    } catch (error) { setError(error instanceof Error ? error.message : "Receipt PDF could not be downloaded."); }
  }

  function downloadMonthlyFeeExcel() {
    const rows = fees.filter((fee) =>
      Number(fee.month) === Number(month) && Number(fee.year) === Number(year)
    );

    if (rows.length === 0) {
      setMessage("");
      setError(`No fee records found for ${getMonthName(Number(month))} ${year}.`);
      return;
    }

    const exportRows = rows.map((fee, index) => {
      const { amount: amountValue, paid, dues } = getFeeAmounts(fee);
      const student = allStudents.find((item) => Number(item.id) === Number(fee.student_id));
      return {
        "S.No.": index + 1,
        "Student Name": getStudentName(fee.student_id),
        "Student Username / ID": getStudentUsername(fee.student_id),
        "Class": student ? getStudentClass(student) : "",
        "Month": getMonthName(Number(fee.month)),
        "Year": Number(fee.year),
        "Fee Amount (INR)": amountValue,
        "Paid Amount (INR)": paid,
        "Due Amount (INR)": dues,
        "Status": fee.status || "",
        "Payment Mode": fee.payment_mode || "",
        "Payment Date": fee.payment_date || "",
        "Transaction ID": fee.transaction_id || "",
        "Remarks": fee.remarks || "",
        "Fee Record ID": fee.id
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    highlightPendingFeeRows(worksheet, exportRows);
    worksheet["!cols"] = [
      { wch: 8 }, { wch: 26 }, { wch: 24 }, { wch: 12 },
      { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 18 },
      { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
      { wch: 24 }, { wch: 30 }, { wch: 14 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Fee Details");

    const totals = exportRows.reduce((acc, row) => {
      acc.fee += Number(row["Fee Amount (INR)"] || 0);
      acc.paid += Number(row["Paid Amount (INR)"] || 0);
      acc.due += Number(row["Due Amount (INR)"] || 0);
      return acc;
    }, { fee: 0, paid: 0, due: 0 });
    const period = `${getMonthName(Number(month))} ${year}`;
    const summary = XLSX.utils.aoa_to_sheet([
      ["RACER ACADEMY - Monthly-wise Fee Report"],
      ["Period", period],
      ["Total Records", exportRows.length],
      ["Total Fee Amount (INR)", totals.fee],
      ["Total Paid Amount (INR)", totals.paid],
      ["Total Due Amount (INR)", totals.due],
      [],
      ["Generated At", new Date().toLocaleString("en-IN")]
    ]);
    XLSX.utils.book_append_sheet(workbook, summary, "Summary");
    XLSX.writeFile(workbook, `RACER-ACADEMY-MONTHLY-FEES-${String(month).padStart(2, "0")}-${year}.xlsx`);
    setError("");
    setMessage(`Monthly-wise fee Excel downloaded for ${period} (${exportRows.length} records).`);
  }
  function downloadSelectedMonthlyFeeReportExcel() {
    const period = `${getMonthName(Number(monthlyReportMonth))} ${monthlyReportYear}`;
    const exportRows = monthlyReportRows.map((row, index) => {
      const { amount: amountValue, paid, dues } = row.fee ? getFeeAmounts(row.fee) : { amount: 0, paid: 0, dues: 0 };
      return {
        "S.No.": index + 1,
        "Student Name": row.student.student_name || row.student.student_username,
        "Student Username / ID": row.student.student_username,
        "Class": getStudentClass(row.student),
        "Month": getMonthName(Number(monthlyReportMonth)),
        "Year": Number(monthlyReportYear),
        "Fee Amount (INR)": row.fee ? amountValue : "",
        "Paid Amount (INR)": row.fee ? paid : "",
        "Due Amount (INR)": row.fee ? dues : "",
        "Status": row.fee?.status || "NO ENTRY",
        "Payment Mode": row.fee?.payment_mode || "",
        "Payment Date": row.fee?.payment_date || "",
        "Transaction ID": row.fee?.transaction_id || "",
        "Remarks": row.fee?.remarks || "",
        "Fee Record ID": row.fee?.id ?? "",
      };
    });
    const detailSheet = XLSX.utils.json_to_sheet(exportRows);
    highlightPendingFeeRows(detailSheet, exportRows);
    detailSheet["!cols"] = [{ wch: 8 }, { wch: 26 }, { wch: 24 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 24 }, { wch: 30 }, { wch: 14 }];
    const summarySheet = XLSX.utils.aoa_to_sheet([
      ["RACER ACADEMY - MONTHLY FEE REPORT"],
      ["Month", period],
      ["Students enrolled during selected month", monthlyReportEligibleStudents.length],
      ["Fee records in selected month", monthlyReportFeeRecords.length],
      ["Submitted / Paid records", monthlyReportSubmittedFees.length],
      ["Paid amount (INR)", monthlyReportPaidAmount],
      ["Pending records", monthlyReportPendingFees.length],
      ["Due amount (INR)", monthlyReportDueAmount],
      ["Other status records", monthlyReportOtherFees.length],
      ["Students with no fee entry", monthlyReportNoEntryCount],
      ["Total recorded fee amount (INR)", monthlyReportTotalAmount],
      ["Generated at", new Date().toLocaleString("en-IN")],
    ]);
    summarySheet["!cols"] = [{ wch: 32 }, { wch: 28 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, detailSheet, "All Students");
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");
    XLSX.writeFile(workbook, `RACER-ACADEMY-MONTHLY-FEE-REPORT-${String(monthlyReportMonth).padStart(2, "0")}-${monthlyReportYear}.xlsx`);
    setError("");
    setMessage(`Monthly fee report downloaded for ${period}.`);
  }
function downloadFeeExcel(kind: "paid" | "pending" | "dues", scope: "month" | "overall") {
    const wantedStatus = kind === "paid"
      ? ["SUBMITTED", "PAID", "PAID ONLINE"]
      : ["PENDING"];
    const rows = fees.filter((fee) => {
      const normalized = String(fee.status || "").toUpperCase();
      const statusMatches = kind === "dues"
        ? getFeeAmounts(fee).dues > 0
        : wantedStatus.includes(normalized);
      const monthMatches = scope === "overall" ||
        (Number(fee.month) === Number(month) && Number(fee.year) === Number(year));
      return statusMatches && monthMatches;
    });

    if (rows.length === 0) {
      setMessage("");
      setError(`No ${kind === "dues" ? "pending with dues" : kind} fee records found for ${scope === "month" ? `${getMonthName(Number(month))} ${year}` : "overall history"}.`);
      return;
    }

    const exportRows = rows.map((fee, index) => {
      const student = allStudents.find((item) => Number(item.id) === Number(fee.student_id));
      const { amount, paid, dues } = getFeeAmounts(fee);
      return {
        "S.No.": index + 1,
        "Student Name": getStudentName(fee.student_id),
        "Student Username / ID": getStudentUsername(fee.student_id),
        "Class": student ? getStudentClass(student) : "",
        "Month": getMonthName(Number(fee.month)),
        "Year": Number(fee.year),
        "Fee Amount (INR)": amount,
        "Paid Amount (INR)": paid,
        "Due Amount (INR)": dues,
        "Status": fee.status || "",
        "Payment Mode": fee.payment_mode || "",
        "Payment Date": fee.payment_date || "",
        "Transaction ID": fee.transaction_id || "",
        "Remarks": fee.remarks || "",
        "Fee Record ID": fee.id
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    highlightPendingFeeRows(worksheet, exportRows);
    worksheet["!cols"] = [
      { wch: 8 }, { wch: 26 }, { wch: 24 }, { wch: 12 },
      { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 18 },
      { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
      { wch: 24 }, { wch: 32 }, { wch: 14 }
    ];
    const workbook = XLSX.utils.book_new();
    const reportLabel = kind === "dues" ? "Pending with Dues" : kind === "paid" ? "Paid Fees" : "Pending Fees";
    XLSX.utils.book_append_sheet(workbook, worksheet, kind === "dues" ? "Pending with Dues" : kind === "paid" ? "Paid Fees" : "Pending Fees");
    const totals = exportRows.reduce((acc, row) => {
      acc.fee += Number(row["Fee Amount (INR)"] || 0);
      acc.paid += Number(row["Paid Amount (INR)"] || 0);
      acc.due += Number(row["Due Amount (INR)"] || 0);
      return acc;
    }, { fee: 0, paid: 0, due: 0 });
    const summary = XLSX.utils.aoa_to_sheet([
      ["RACER ACADEMY - Fee Export"],
      ["Report Type", reportLabel],
      ["Period", scope === "month" ? `${getMonthName(Number(month))} ${year}` : "Overall"],
      ["Records", exportRows.length],
      ["Total Fee Amount (INR)", totals.fee],
      ["Total Paid Amount (INR)", totals.paid],
      ["Total Due Amount (INR)", totals.due],
      [],
      ["Generated At", new Date().toLocaleString("en-IN")]
    ]);
    XLSX.utils.book_append_sheet(workbook, summary, "Summary");
    const period = scope === "month" ? `${String(month).padStart(2, "0")}-${year}` : "OVERALL";
    XLSX.writeFile(workbook, `RACER-ACADEMY-${kind === "dues" ? "PENDING-WITH-DUES" : kind.toUpperCase()}-FEES-${period}.xlsx`);
    setError("");
    setMessage(`${reportLabel} Excel downloaded (${exportRows.length} records).`);
  }

  async function downloadFeePdf(kind: "paid" | "pending" | "dues", scope: "month" | "overall", asImages = false) {
    const wantedStatus = kind === "paid"
      ? ["SUBMITTED", "PAID", "PAID ONLINE"]
      : ["PENDING"];
    const rows = fees.filter((fee) => {
      const normalized = String(fee.status || "").toUpperCase();
      const statusMatches = kind === "dues"
        ? getFeeAmounts(fee).dues > 0
        : wantedStatus.includes(normalized);
      const monthMatches = scope === "overall" ||
        (Number(fee.month) === Number(month) && Number(fee.year) === Number(year));
      return statusMatches && monthMatches;
    });

    const period = scope === "month"
      ? `${getMonthName(Number(month))} ${year}`
      : "All fee history";
    if (rows.length === 0) {
      setMessage("");
      setError(`No ${kind === "dues" ? "pending with dues" : kind} fee records found for ${scope === "month" ? period : "overall history"}.`);
      return;
    }

    try {
      const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 10;
      const columns = [
        { title: "#", width: 8 },
        { title: "Student", width: 34 },
        { title: "Username / ID", width: 25 },
        { title: "Class", width: 18 },
        { title: "Period", width: 22 },
        { title: "Fee (INR)", width: 20 },
        { title: "Paid (INR)", width: 20 },
        { title: "Due (INR)", width: 20 },
        { title: "Status", width: 22 },
        { title: "Mode", width: 19 },
        { title: "Payment Date", width: 28 },
        { title: "Transaction ID", width: 21 },
      ];
      const totals = rows.reduce((total, fee) => {
        const amounts = getFeeAmounts(fee);
        total.fee += amounts.amount;
        total.paid += amounts.paid;
        total.due += amounts.dues;
        return total;
      }, { fee: 0, paid: 0, due: 0 });

      const drawTableHeader = (y: number) => {
        doc.setFillColor(17, 57, 102);
        doc.roundedRect(margin, y - 5, pageWidth - margin * 2, 9, 1.5, 1.5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(255, 255, 255);
        let x = margin;
        columns.forEach((column) => {
          doc.text(column.title, x + 1, y, { maxWidth: column.width - 2 });
          x += column.width;
        });
      };

      const drawPageHeading = () => {
        doc.setFillColor(12, 76, 145);
        doc.rect(0, 0, pageWidth, 29, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.text("RACER ACADEMY", margin, 12);
        doc.setFontSize(10);
        doc.text(`${kind === "paid" ? "PAID" : kind === "dues" ? "PENDING WITH DUES" : "PENDING"} FEE HISTORY`, margin, 20);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(`Period: ${period}  |  Records: ${rows.length}`, pageWidth - margin, 13, { align: "right" });
        doc.text(`Fee: INR ${totals.fee.toLocaleString("en-IN")}   Paid: INR ${totals.paid.toLocaleString("en-IN")}   Due: INR ${totals.due.toLocaleString("en-IN")}`, pageWidth - margin, 21, { align: "right" });
        doc.setTextColor(35, 52, 74);
        drawTableHeader(38);
        return 43;
      };

      let y = drawPageHeading();
      rows.forEach((fee, index) => {
        if (y + 9 > pageHeight - 13) {
          doc.addPage();
          y = drawPageHeading();
        }
        if (index % 2 === 0) {
          doc.setFillColor(242, 247, 253);
          doc.rect(margin, y - 5, pageWidth - margin * 2, 9, "F");
        }
        const student = allStudents.find((item) => Number(item.id) === Number(fee.student_id));
        const { amount: amountValue, paid, dues } = getFeeAmounts(fee);
        const normalized = String(fee.status || "").toUpperCase();
        const pendingHighlight = normalized.includes("PENDING") || dues > 0;
        const cells = [
          String(index + 1),
          getStudentName(fee.student_id),
          getStudentUsername(fee.student_id) || "—",
          student ? getStudentClass(student) : "—",
          `${getMonthName(Number(fee.month))} ${fee.year}`,
          amountValue.toLocaleString("en-IN"),
          paid.toLocaleString("en-IN"),
          dues.toLocaleString("en-IN"),
          normalized,
          String(fee.payment_mode || "—").toUpperCase(),
          fee.payment_date || "—",
          fee.transaction_id || "—",
        ];
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.8);
        doc.setTextColor(38, 54, 74);
        if (pendingHighlight) {
          doc.setFillColor(255, 241, 242);
          let dueX = margin;
          for (let columnIndex = 0; columnIndex < 7; columnIndex += 1) dueX += columns[columnIndex].width;
          const statusX = dueX + columns[7].width;
          if (dues > 0) doc.roundedRect(dueX + 0.5, y - 4.5, columns[7].width - 1, 7, 1, 1, "F");
          if (normalized.includes("PENDING")) doc.roundedRect(statusX + 0.5, y - 4.5, columns[8].width - 1, 7, 1, 1, "F");
          doc.setFillColor(180, 35, 24);
          doc.roundedRect(margin, y - 3.5, 1.3, 5, 0.6, 0.6, "F");
        }
        let x = margin;
        cells.forEach((cell, cellIndex) => {
          const column = columns[cellIndex];
          const lines = doc.splitTextToSize(String(cell), column.width - 2).slice(0, 2);
          const highlightCell = (cellIndex === 7 && dues > 0) || (cellIndex === 8 && normalized.includes("PENDING"));
          doc.setTextColor(highlightCell ? 180 : 38, highlightCell ? 35 : 54, highlightCell ? 24 : 74);
          if (highlightCell) doc.setFont("helvetica", "bold");
          else doc.setFont("helvetica", "normal");
          doc.text(lines, x + 1, y - (lines.length > 1 ? 1 : 0));
          x += column.width;
        });
        y += 9;
      });

      const pageCount = doc.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        doc.setPage(page);
        doc.setDrawColor(220, 229, 240);
        doc.line(margin, pageHeight - 9, pageWidth - margin, pageHeight - 9);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(112, 128, 148);
        doc.text(`Generated ${new Date().toLocaleString("en-IN")} · RACER ACADEMY`, margin, pageHeight - 4);
        doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 4, { align: "right" });
      }

      const periodFile = scope === "month" ? `${String(month).padStart(2, "0")}-${year}` : "OVERALL";
      const fileName = `RACER-ACADEMY-${kind === "dues" ? "PENDING-WITH-DUES" : kind.toUpperCase()}-FEES-${periodFile}.pdf`;
      if (asImages) await downloadPdfPagesAsImages(doc, fileName);
      else downloadPdfFile(doc, fileName);
      setError("");
      setMessage(asImages ? `${kind === "dues" ? "Pending with Dues" : kind === "paid" ? "Paid" : "Pending"} fee report images downloaded with the academy signature and official seal (${rows.length} records).` : `${kind === "dues" ? "Pending with Dues" : kind === "paid" ? "Paid" : "Pending"} fees PDF downloaded (${rows.length} records).`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Fee PDF could not be downloaded.");
    }
  }
  const totalSubmitted =
    fees
      .filter(
        (fee) =>
          String(
            fee.status || ""
          ).toUpperCase() ===
          "SUBMITTED"
      )
      .reduce(
        (sum, fee) =>
          sum +
          Number(
            fee.amount || 0
          ),
        0
      );

  const totalPending =
    fees
      .filter(
        (fee) =>
          String(
            fee.status || ""
          ).toUpperCase() ===
          "PENDING"
      )
      .reduce(
        (sum, fee) =>
          sum +
          Number(
            fee.amount || 0
          ),
        0
      );

  const totalRefunded =
    fees
      .filter(
        (fee) =>
          String(
            fee.status || ""
          ).toUpperCase() ===
          "REFUNDED"
      )
      .reduce(
        (sum, fee) =>
          sum +
          Number(
            fee.amount || 0
          ),
        0
      );

  function editFeeRecord(fee: Fee) {
    setEditingFeeId(fee.id);
    setStudentId(String(fee.student_id));
    setMonth(String(fee.month));
    setYear(String(fee.year));
    setAmount(String(fee.amount ?? ""));
    const savedAmount = Number(fee.amount || 0);
    const savedDues = Number(fee.dues_amount ?? (String(fee.status).toUpperCase() === "PENDING" ? savedAmount : 0));
    setDuesAmount(String(savedDues));
    setPaidAmount(String(Math.max(0, savedAmount - savedDues)));
    setStatus(fee.status || "PENDING");
    setPaymentDate(fee.payment_date || "");
    setTransactionId(fee.transaction_id || "");
    setRemarks(fee.remarks || "");
    setPaymentMode(fee.payment_mode || "");
    window.setTimeout(() => {
      const feeEntry = document.getElementById("racer-fee-entry") as HTMLDetailsElement | null;
      if (!feeEntry) return;
      feeEntry.open = true;
      feeEntry.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  function viewFeeRecord(fee: Fee) {
    const studentName = getStudentName(fee.student_id);
    const username = getStudentUsername(fee.student_id);
    const amountValue = Number(fee.amount || 0);
    const dueValue = Number(fee.dues_amount ?? (String(fee.status || "").toUpperCase() === "PENDING" ? amountValue : 0));
    const paidValue = Math.max(0, amountValue - dueValue);
    window.alert(`Student: ${studentName}\nUsername / ID: ${username}\nMonth: ${getMonthName(fee.month)} ${fee.year}\nMonthly Fee (Amount): ${amountValue.toLocaleString("en-IN")}\nPaid: ${paidValue.toLocaleString("en-IN")}\nDue: ${dueValue.toLocaleString("en-IN")}\nStatus: ${fee.status}\nPayment Mode: ${fee.payment_mode || "-"}\nPayment Date: ${fee.payment_date || "-"}\nTransaction ID: ${fee.transaction_id || "-"}\nRemarks: ${fee.remarks || "-"}`);
  }

  const paidVipFees = fees.filter((fee) => {
    const statusValue = String(fee.status || "").toUpperCase();
    return statusValue === "SUBMITTED" || statusValue === "PAID" || statusValue === "PAID ONLINE";
  });
  const pendingVipFees = fees.filter((fee) => String(fee.status || "").toUpperCase() === "PENDING");
  const vipCollectionTotal = fees.reduce((sum, fee) => {
    const amountValue = Number(fee.amount || 0);
    const dueValue = Number(fee.dues_amount ?? (String(fee.status || "").toUpperCase() === "PENDING" ? amountValue : 0));
    return sum + Math.max(0, amountValue - dueValue);
  }, 0);
  const vipPendingFeeTotal = fees.reduce((sum, fee) => sum + Number(fee.dues_amount ?? (String(fee.status || "").toUpperCase() === "PENDING" ? fee.amount : 0)), 0); /* RACER_FEES_FIVE_SUMMARY_CARDS_MOBILE_FIX_V3 */
  const visibleVipFees = fees.filter((fee) => {
    const text = `${getStudentName(fee.student_id)} ${getStudentUsername(fee.student_id)} ${fee.month} ${fee.year}`.toLowerCase();
    const statusValue = String(fee.status || "").toUpperCase();
    const matchesSearch = !feeSearch.trim() || text.includes(feeSearch.trim().toLowerCase());
    const matchesFilter = feeFilter === "all" || (feeFilter === "paid" && (statusValue === "SUBMITTED" || statusValue === "PAID" || statusValue === "PAID ONLINE")) || (feeFilter === "pending" && statusValue === "PENDING") || (feeFilter === "due" && getFeeAmounts(fee).dues > 0);
    return matchesSearch && matchesFilter;
  });
  const feePageSize = 10;
  const feeTotalPages = Math.max(1, Math.ceil(visibleVipFees.length / feePageSize));
  const safeFeePage = Math.min(feePage, feeTotalPages);
  const feePageRows = visibleVipFees.slice((safeFeePage - 1) * feePageSize, safeFeePage * feePageSize);

    // RACER_MONTHLY_FEE_REPORT_MODAL_V2: complete month/year report for every student.
  const monthlyReportYears = Array.from(new Set([
    ...fees.map((fee) => Number(fee.year)).filter((value) => Number.isFinite(value) && value > 0),
    ...Array.from({ length: 9 }, (_, index) => new Date().getFullYear() - 4 + index),
  ])).sort((a, b) => b - a);
  const monthlyReportEligibleStudents = allStudents.filter((student) =>
    isStudentFeePeriodVisible(student.admission_date, student.admission_history, monthlyReportYear, monthlyReportMonth)
  );
  const monthlyReportEligibleStudentIds = new Set(monthlyReportEligibleStudents.map((student) => Number(student.id)));
  const monthlyReportFeeRecords = fees.filter((fee) =>
    Number(fee.month) === Number(monthlyReportMonth) &&
    Number(fee.year) === Number(monthlyReportYear) &&
    monthlyReportEligibleStudentIds.has(Number(fee.student_id))
  );
  const monthlyReportSubmittedFees = monthlyReportFeeRecords.filter((fee) =>
    ["SUBMITTED", "PAID", "PAID ONLINE"].includes(String(fee.status || "").toUpperCase())
  );
  const monthlyReportPendingFees = monthlyReportFeeRecords.filter((fee) =>
    String(fee.status || "").toUpperCase() === "PENDING"
  );
  const monthlyReportOtherFees = monthlyReportFeeRecords.filter((fee) => {
    const statusValue = String(fee.status || "").toUpperCase();
    return !["SUBMITTED", "PAID", "PAID ONLINE", "PENDING"].includes(statusValue);
  });
  const monthlyReportTotalAmount = monthlyReportFeeRecords.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
  const monthlyReportPaidAmount = monthlyReportFeeRecords.reduce((sum, fee) => sum + getFeeAmounts(fee).paid, 0);
  const monthlyReportDueAmount = monthlyReportFeeRecords.reduce((sum, fee) => sum + getFeeAmounts(fee).dues, 0);
  const monthlyReportRows = monthlyReportEligibleStudents.flatMap((student) => {
    const studentRecords = monthlyReportFeeRecords.filter((fee) => Number(fee.student_id) === Number(student.id));
    if (studentRecords.length === 0) {
      return [{ key: `student-${student.id}-no-entry`, student, fee: null as Fee | null }];
    }
    return studentRecords.map((fee) => ({ key: `fee-${fee.id}`, student, fee: fee as Fee | null }));
  });
  const monthlyReportNoEntryCount = monthlyReportEligibleStudents.filter((student) =>
    !monthlyReportFeeRecords.some((fee) => Number(fee.student_id) === Number(student.id))
  ).length;
  const studentsWithPendingFees = new Set(
    fees.filter((fee) => String(fee.status || "").trim().toUpperCase() === "PENDING")
      .map((fee) => Number(fee.student_id))
  );
  const feeEntryStudents = allStudents.filter((student) =>
    Boolean(student.is_active) || studentsWithPendingFees.has(Number(student.id))
  );
  const monthlyReportVisibleRows = monthlyReportRows.filter((row) => {
    const statusValue = String(row.fee?.status || "").toUpperCase();
    if (monthlyReportFilter === "submitted") return ["SUBMITTED", "PAID", "PAID ONLINE"].includes(statusValue);
    if (monthlyReportFilter === "pending") return statusValue === "PENDING";
    if (monthlyReportFilter === "other") return Boolean(row.fee) && !["SUBMITTED", "PAID", "PAID ONLINE", "PENDING"].includes(statusValue);
    if (monthlyReportFilter === "missing") return !row.fee;
    return true;
  });
if (loading) {
    return (
      <main className="racer-vip-module-page racer-vip-fees-page">
        <div className="racer-vip-phone">
          <div className="racer-vip-loading-card"><div className="racer-vip-spinner" /><h2>Loading Fees Management...</h2><p>Please wait while fee records are loaded.</p></div>
        </div>
      </main>
    );
  }

  return (
    <main className="racer-vip-module-page racer-vip-fees-page">
      <div className="racer-vip-phone">

                {monthlyReportOpen && (
          <div role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setMonthlyReportOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 1000000, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px", background: "rgba(5, 20, 48, .68)", boxSizing: "border-box" }}>
            <section role="dialog" aria-modal="true" aria-labelledby="racer-monthly-report-title" style={{ width: "min(1100px, 100%)", maxHeight: "92dvh", overflow: "auto", background: "#f5f9ff", border: "1px solid #cbdcf3", borderRadius: "18px", boxShadow: "0 24px 70px rgba(0,0,0,.32)", color: "#15335e", padding: "14px", boxSizing: "border-box" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "12px" }}>
                <div><h2 id="racer-monthly-report-title" style={{ margin: 0, fontSize: "20px", fontWeight: 900 }}>Monthly-wise Fee Report</h2><p style={{ margin: "4px 0 0", color: "#637a99", fontSize: "12px" }}>All students and every fee status for the selected month</p></div>
                <button type="button" aria-label="Close monthly report" onClick={() => setMonthlyReportOpen(false)} style={{ width: "38px", height: "38px", flex: "0 0 38px", border: 0, borderRadius: "11px", background: "#e3edfb", color: "#173b70", fontSize: "23px", fontWeight: 800, cursor: "pointer" }}>×</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", marginBottom: "12px" }}>
                <label style={{ display: "grid", gap: "5px", fontSize: "12px", fontWeight: 800 }}>Select Month<select value={monthlyReportMonth} onChange={(event) => { setMonthlyReportMonth(event.target.value); setMonthlyReportFilter("all"); }} style={{ width: "100%", height: "42px", border: "1px solid #cbdcf3", borderRadius: "10px", background: "#fff", color: "#15335e", padding: "0 10px", fontWeight: 700 }}>{months.map((monthName, index) => <option key={monthName} value={index + 1}>{monthName}</option>)}</select></label>
                <label style={{ display: "grid", gap: "5px", fontSize: "12px", fontWeight: 800 }}>Select Year<select value={monthlyReportYear} onChange={(event) => { setMonthlyReportYear(event.target.value); setMonthlyReportFilter("all"); }} style={{ width: "100%", height: "42px", border: "1px solid #cbdcf3", borderRadius: "10px", background: "#fff", color: "#15335e", padding: "0 10px", fontWeight: 700 }}>{monthlyReportYears.map((yearValue) => <option key={yearValue} value={yearValue}>{yearValue}</option>)}</select></label>
              </div>
              <div style={{ fontSize: "14px", fontWeight: 900, marginBottom: "10px", color: "#0c54b8" }}>{getMonthName(Number(monthlyReportMonth))} {monthlyReportYear} · Monthly overview</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", marginBottom: "12px" }}>
                <div style={{ padding: "10px", borderRadius: "12px", border: "1px solid #c9e1ff", background: "#eaf4ff" }}><small style={{ display: "block", color: "#476c9c", fontSize: "10px", fontWeight: 800 }}>STUDENTS ENROLLED THIS MONTH</small><strong style={{ display: "block", fontSize: "23px", color: "#1557bd" }}>{monthlyReportEligibleStudents.length}</strong><small>{monthlyReportFeeRecords.length} fee records</small></div>
                <div style={{ padding: "10px", borderRadius: "12px", border: "1px solid #b9efd6", background: "#e9fff4" }}><small style={{ display: "block", color: "#287454", fontSize: "10px", fontWeight: 800 }}>PAID</small><strong style={{ display: "block", fontSize: "20px", color: "#07834c" }}>₹{monthlyReportPaidAmount.toLocaleString("en-IN")}</strong><small>{monthlyReportSubmittedFees.length} submitted records</small></div>
                <div style={{ padding: "10px", borderRadius: "12px", border: "1px solid #ffdca8", background: "#fff6e8" }}><small style={{ display: "block", color: "#a75b00", fontSize: "10px", fontWeight: 800 }}>TOTAL DUE</small><strong style={{ display: "block", fontSize: "20px", color: "#d16a00" }}>₹{monthlyReportDueAmount.toLocaleString("en-IN")}</strong><small>{monthlyReportPendingFees.length} pending records</small></div>
                <div style={{ padding: "10px", borderRadius: "12px", border: "1px solid #d8c8ff", background: "#f3edff" }}><small style={{ display: "block", color: "#7150b2", fontSize: "10px", fontWeight: 800 }}>NO FEE ENTRY</small><strong style={{ display: "block", fontSize: "23px", color: "#7041c7" }}>{monthlyReportNoEntryCount}</strong><small>Students without an entry</small></div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "10px" }}>
                {([{ key: "all", label: `All (${monthlyReportRows.length})` }, { key: "submitted", label: `Submitted / Paid (${monthlyReportSubmittedFees.length})` }, { key: "pending", label: `Pending (${monthlyReportPendingFees.length})` }, { key: "other", label: `Other (${monthlyReportOtherFees.length})` }, { key: "missing", label: `No Entry (${monthlyReportNoEntryCount})` }] as const).map((item) => <button key={item.key} type="button" onClick={() => setMonthlyReportFilter(item.key)} style={{ minHeight: "34px", padding: "6px 10px", borderRadius: "9px", border: monthlyReportFilter === item.key ? "1px solid #155bd3" : "1px solid #d1def0", background: monthlyReportFilter === item.key ? "#155bd3" : "#fff", color: monthlyReportFilter === item.key ? "#fff" : "#244b7d", fontSize: "11px", fontWeight: 800, cursor: "pointer" }}>{item.label}</button>)}
              </div>
              <div style={{ overflowX: "auto", border: "1px solid #d7e4f5", borderRadius: "12px", background: "#fff", maxHeight: "42dvh", overflowY: "auto" }}>
                <table style={{ borderCollapse: "collapse", width: "100%", minWidth: "740px", fontSize: "11px", textAlign: "left" }}>
                  <thead style={{ position: "sticky", top: 0, background: "#eaf2fc", color: "#183f75", zIndex: 1 }}><tr>{["#", "Student", "Class", "Fee", "Paid", "Due", "Status"].map((heading) => <th key={heading} style={{ padding: "9px 7px", borderBottom: "1px solid #d7e4f5", whiteSpace: "nowrap" }}>{heading}</th>)}</tr></thead>
                  <tbody>{monthlyReportVisibleRows.map((row, index) => { const statusValue = String(row.fee?.status || "NO ENTRY").toUpperCase(); const isSubmitted = ["SUBMITTED", "PAID", "PAID ONLINE"].includes(statusValue); const isPending = statusValue === "PENDING"; const amounts = row.fee ? getFeeAmounts(row.fee) : { amount: 0, paid: 0, dues: 0 }; const badgeColor = isSubmitted ? { background: "#d9f9e8", color: "#087747" } : isPending ? { background: "#fff0d8", color: "#b65d00" } : row.fee ? { background: "#e9e1ff", color: "#6542b4" } : { background: "#edf1f6", color: "#62748b" }; return <tr key={row.key} style={{ borderBottom: "1px solid #edf2f8" }}><td style={{ padding: "8px 7px" }}>{index + 1}</td><td style={{ padding: "8px 7px", fontWeight: 800, minWidth: "145px" }}>{row.student.student_name || row.student.student_username}<small style={{ display: "block", color: "#7185a0", fontWeight: 500 }}>{row.student.student_username}</small></td><td style={{ padding: "8px 7px", whiteSpace: "nowrap" }}>{getStudentClass(row.student) || "-"}</td><td style={{ padding: "8px 7px", whiteSpace: "nowrap" }}>{row.fee ? `₹${amounts.amount.toLocaleString("en-IN")}` : "—"}</td><td style={{ padding: "8px 7px", whiteSpace: "nowrap", color: "#087747" }}>₹{amounts.paid.toLocaleString("en-IN")}</td><td style={{ padding: "8px 7px", whiteSpace: "nowrap", color: amounts.dues > 0 ? "#b65d00" : "#244b7d" }}>₹{amounts.dues.toLocaleString("en-IN")}</td><td style={{ padding: "8px 7px" }}><span style={{ display: "inline-block", padding: "4px 7px", borderRadius: "999px", fontSize: "9px", fontWeight: 900, whiteSpace: "nowrap", ...badgeColor }}>{row.fee?.status || "NO ENTRY"}</span></td></tr>; })}{monthlyReportVisibleRows.length === 0 && <tr><td colSpan={7} style={{ padding: "18px", textAlign: "center", color: "#7185a0" }}>No records for this filter.</td></tr>}</tbody>
                </table>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "8px", marginTop: "12px" }}><div style={{ fontSize: "11px", color: "#617997" }}>Total recorded fee: <strong>₹{monthlyReportTotalAmount.toLocaleString("en-IN")}</strong> · Other-status amount: <strong>₹{monthlyReportOtherFees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0).toLocaleString("en-IN")}</strong></div><div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}><button type="button" onClick={downloadSelectedMonthlyFeeReportExcel} style={{ minHeight: "38px", padding: "8px 12px", border: 0, borderRadius: "10px", background: "#0c62d6", color: "#fff", fontWeight: 900, fontSize: "11px", cursor: "pointer" }}>Download Excel</button><button type="button" onClick={() => setMonthlyReportOpen(false)} style={{ minHeight: "38px", padding: "8px 14px", border: "1px solid #cbdcf3", borderRadius: "10px", background: "#fff", color: "#244b7d", fontWeight: 900, fontSize: "11px", cursor: "pointer" }}>Close</button></div></div>
            </section>
          </div>
        )}{message && <div className={`racer-vip-message ${message.toLowerCase().includes("unable") || message.toLowerCase().includes("error") ? "is-error" : "is-success"}`}>{message}</div>}
        {error && <div className="racer-vip-message is-error">{error}</div>}

        <section className="racer-vip-page-heading">
          <div className="racer-vip-heading-icon"><Icon name="coins" /></div>
          <div className="racer-vip-heading-copy"><h1>FEES MANAGEMENT</h1><p>View and manage student fee records</p></div>
          <div className="racer-vip-date-tile"><span><Icon name="calendar" /></span><span><small>Date Range</small><strong>{new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} - {new Date(Number(year), Number(month), 0).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</strong></span></div>
        </section>

        <section className="racer-vip-fee-summary">
          <div className="fee-summary-card students"><span><Icon name="users" /></span><small>Total Students</small><b>{students.length}</b></div>
          <div className="fee-summary-card paid"><span><Icon name="check" /></span><small>Paid</small><b>{paidVipFees.length}</b></div>
          <div className="fee-summary-card pending"><span><Icon name="calendar" /></span><small>Pending</small><b>{pendingVipFees.length}</b></div>
          <div className="fee-summary-card collection"><span className="rupee-icon">Rs.</span><small>Collection</small><b>Rs. {vipCollectionTotal.toLocaleString("en-IN")}</b></div>
          <div className="fee-summary-card pending-amount"><span className="rupee-icon">Rs.</span><small>Pending Fees</small><b>Rs. {vipPendingFeeTotal.toLocaleString("en-IN")}</b></div>
        </section>

        <details id="racer-fee-entry" className="racer-vip-fee-entry">
          <summary><span>{editingFeeId === null ? "Add / Update Fee" : `Edit Fee History · ${getStudentName(Number(studentId))} · ${getMonthName(Number(month))} ${year}`}</span><span>+</span></summary>
          <form onSubmit={saveFee} className="racer-vip-fee-form">
            {editingFeeId !== null && <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "9px 12px", borderRadius: 10, background: "#eef5ff", color: "#244b7d", fontSize: 12, fontWeight: 800 }}>Editing saved fee history #{editingFeeId}<button type="button" onClick={() => setEditingFeeId(null)} style={{ border: "1px solid #c5d7ef", borderRadius: 8, background: "#fff", padding: "5px 9px", color: "#244b7d", fontWeight: 800, cursor: "pointer" }}>Cancel edit</button></div>}
            <div className="racer-vip-fee-form-grid">
              <label><span>Student</span><select value={studentId} onChange={(e) => { const selectedId = e.target.value; setStudentId(selectedId); const selectedStudent = allStudents.find((student) => String(student.id) === selectedId); const nextAmount = selectedStudent ? getFeeAmount(selectedStudent, Number(year), Number(month)) : 200; setAmount(String(nextAmount)); setPaidAmount("0"); setDuesAmount(String(nextAmount)); }}><option value="">Select Student</option>{feeEntryStudents.map((student) => <option key={student.id} value={student.id}>{student.student_name || student.student_username} ({student.student_username}){!student.is_active ? " · DEACTIVATED — PENDING DUES" : ""}</option>)}</select></label>
              <label><span>Month</span><select value={month} onChange={(e) => { const nextMonth = e.target.value; setMonth(nextMonth); const selectedStudent = allStudents.find((student) => String(student.id) === studentId); if (selectedStudent) { const nextAmount = getFeeAmount(selectedStudent, Number(year), Number(nextMonth)); setAmount(String(nextAmount)); setDuesAmount(String(Math.max(0, nextAmount - Number(paidAmount || 0)))); } }}>{months.map((monthName, index) => <option key={monthName} value={index + 1}>{monthName}</option>)}</select></label>
              <label><span>Year</span><input type="number" value={year} onChange={(e) => { const nextYear = e.target.value; setYear(nextYear); const selectedStudent = allStudents.find((student) => String(student.id) === studentId); if (selectedStudent) { const nextAmount = getFeeAmount(selectedStudent, Number(nextYear), Number(month)); setAmount(String(nextAmount)); setDuesAmount(String(Math.max(0, nextAmount - Number(paidAmount || 0)))); } }} /></label>
              <label><span>Monthly Fee (Amount)</span><input type="number" min="0" value={amount} onChange={(e) => { const nextAmount = e.target.value; setAmount(nextAmount); setDuesAmount(String(Math.max(0, Number(nextAmount || 0) - Number(paidAmount || 0)))); }} /></label>
              <label><span>Paid</span><input type="number" min="0" max={amount || undefined} value={paidAmount} onChange={(e) => { const nextPaid = e.target.value; setPaidAmount(nextPaid); setDuesAmount(String(Math.max(0, Number(amount || 0) - Number(nextPaid || 0)))); }} /></label>
              <label><span>Dues (Auto)</span><input type="number" min="0" value={duesAmount || "0"} readOnly /></label>
              <label><span>Status</span><select value={status} onChange={(e) => { const nextStatus = e.target.value; const selectedStudent = allStudents.find((student) => String(student.id) === studentId); setStatus(nextStatus); if (nextStatus !== "SUBMITTED") setPaymentMode(""); else if (!amount && selectedStudent) setAmount(String(getFeeAmount(selectedStudent, Number(year), Number(month)))); }}>{statuses.map((statusName) => <option key={statusName} value={statusName}>{statusName}</option>)}</select></label>
              <label><span>Payment Mode</span><select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}><option value="">Select Payment Mode</option><option value="CASH">CASH</option></select></label>
              <label><span>Payment Date</span><input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></label>
              <label><span>Transaction ID</span><input type="text" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="Optional" /></label>
              <label className="wide"><span>Remarks</span><input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional" /></label>
            </div>
            <button type="submit" disabled={saving} className="racer-vip-save-fee"><Icon name="receipt" />{saving ? "Saving..." : editingFeeId === null ? "Save Fee" : "Save Changes"}</button>
          </form>
        </details>

        <section className="racer-vip-fee-history">
          <div className="racer-vip-history-toolbar">
            <div><h2>Fee History</h2><p>Complete student fee records</p></div>
            <div className="racer-fee-export-groups">
              <div className="racer-fee-export-group">
                <h3>Excel Reports</h3>
                <div className="racer-fee-export-actions">
                  <button type="button" className="racer-vip-refresh-fee" title="Download paid fees for this month as Excel" aria-label="Paid fees, selected month, Excel" onClick={() => downloadFeeExcel("paid", "month")}>Paid · Month</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download all paid fees as Excel" aria-label="Paid fees, all months, Excel" onClick={() => downloadFeeExcel("paid", "overall")}>Paid · All</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download pending fees for this month as Excel" aria-label="Pending fees, selected month, Excel" onClick={() => downloadFeeExcel("pending", "month")}>Pending · Month</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download all pending fees as Excel" aria-label="Pending fees, all months, Excel" onClick={() => downloadFeeExcel("pending", "overall")}>Pending · All</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download pending fees with dues for this month as Excel" aria-label="Fees with dues, selected month, Excel" onClick={() => downloadFeeExcel("dues", "month")}>Dues · Month</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download all pending fees with dues as Excel" aria-label="Fees with dues, all months, Excel" onClick={() => downloadFeeExcel("dues", "overall")}>Dues · All</button>
                </div>
              </div>
              <div className="racer-fee-export-group">
                <h3>PDF Reports</h3>
                <div className="racer-fee-export-actions racer-fee-export-pdf-actions">
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download paid fees for this month as PDF" aria-label="Paid fees, selected month, PDF" onClick={() => downloadFeePdf("paid", "month")}>Paid · Month</button>
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download all paid fees as PDF" aria-label="Paid fees, all months, PDF" onClick={() => downloadFeePdf("paid", "overall")}>Paid · All</button>
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download pending fees for this month as PDF" aria-label="Pending fees, selected month, PDF" onClick={() => downloadFeePdf("pending", "month")}>Pending · Month</button>
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download all pending fees as PDF" aria-label="Pending fees, all months, PDF" onClick={() => downloadFeePdf("pending", "overall")}>Pending · All</button>
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download pending fees with dues for this month as PDF" aria-label="Fees with dues, selected month, PDF" onClick={() => downloadFeePdf("dues", "month")}>Dues · Month</button>
                  <button type="button" className="racer-vip-refresh-fee racer-vip-pdf-export" title="Download all pending fees with dues as PDF" aria-label="Fees with dues, all months, PDF" onClick={() => downloadFeePdf("dues", "overall")}>Dues · All</button>
                </div>
              </div>
              <div className="racer-fee-export-group">
                <h3>Overall Images</h3>
                <div className="racer-fee-export-actions">
                  <button type="button" className="racer-vip-refresh-fee" title="Download all paid fee report pages as stamped images" aria-label="Paid fees overall images" onClick={() => void downloadFeePdf("paid", "overall", true)}>Paid · All</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download all pending fee report pages as stamped images" aria-label="Pending fees overall images" onClick={() => void downloadFeePdf("pending", "overall", true)}>Pending · All</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Download all dues fee report pages as stamped images" aria-label="Dues fees overall images" onClick={() => void downloadFeePdf("dues", "overall", true)}>Dues · All</button>
                </div>
              </div>
              <div className="racer-fee-export-group racer-fee-export-tools">
                <h3>Other Actions</h3>
                <div className="racer-fee-export-tool-actions">
                  <button type="button" className="racer-vip-refresh-fee" title="Open monthly fee overview" onClick={() => setMonthlyReportOpen(true)}>Monthly Fee</button>
                  <button type="button" className="racer-vip-refresh-fee racer-fee-refresh-action" title="Refresh fee records" onClick={() => void loadData(true)}>↻ Refresh Fees</button>
                  <button type="button" className="racer-vip-refresh-fee" title="Open the fee entry form" onClick={() => { const entry = document.getElementById("racer-fee-entry") as HTMLDetailsElement | null; if (entry) { entry.open = true; entry.scrollIntoView({ behavior: "smooth", block: "start" }); } }}>Add Fee</button>
                </div>
              </div>
            </div>
          </div>
          <div className="racer-vip-search-wrap"><Icon name="search" /><input value={feeSearch} onChange={(e) => { setFeeSearch(e.target.value); setFeePage(1); }} placeholder="Search student by name or ID..." /></div>
          <div className="racer-vip-fee-filter-row">
            <button type="button" className={feeFilter === "all" ? "active" : ""} onClick={() => { setFeeFilter("all"); setFeePage(1); }}>All</button>
            <button type="button" className={feeFilter === "paid" ? "active" : ""} onClick={() => { setFeeFilter("paid"); setFeePage(1); }}>Paid</button>
            <button type="button" className={feeFilter === "pending" ? "active" : ""} onClick={() => { setFeeFilter("pending"); setFeePage(1); }}>Pending</button>
            <button type="button" className={feeFilter === "due" ? "active" : ""} onClick={() => { setFeeFilter("due"); setFeePage(1); }}>Dues</button>
          </div>

          {visibleVipFees.length === 0 ? (
            <div className="racer-vip-empty">No fee records found.</div>
          ) : (
            <div className="racer-vip-fee-table-wrap">
              <div className="racer-vip-fee-grid header"><span>#</span><span>Student</span><span>Class</span><span>Fee</span><span>Paid</span><span>Due</span><span>Status</span><span>Action</span></div>
              {feePageRows.map((fee, index) => {
                const normalizedStatus = String(fee.status || "").toUpperCase();
                const isPaid = normalizedStatus === "SUBMITTED" || normalizedStatus === "PAID" || normalizedStatus === "PAID ONLINE";
                const amountValue = Number(fee.amount || 0);
                const dueValue = Number(fee.dues_amount ?? (normalizedStatus === "PENDING" ? amountValue : 0));
                const paidValue = Math.max(0, amountValue - dueValue);
                const student = allStudents.find((item) => item.id === fee.student_id);
                const admissionDate = student ? getOriginalAdmissionDate(student) : "";
                const feeDate = getFeeDueDateForMonth(admissionDate, Number(fee.year), Number(fee.month));
                return (
                  <div className="racer-vip-fee-grid" key={fee.id}>
                    <span>{(safeFeePage - 1) * feePageSize + index + 1}</span>
                    <span className="fee-student"><strong><span>{getStudentName(fee.student_id)}</span><em>Admission: {formatFeeDisplayDate(parseLocalDate(admissionDate))}</em></strong><small>{getStudentUsername(fee.student_id)} - {getMonthName(fee.month)} {fee.year}</small><small className="fee-due-date">Fee date: {formatFeeDisplayDate(feeDate)}</small></span>
                    <span>{getStudentClass(allStudents.find((student) => student.id === fee.student_id) || ({} as Student)) || "-"}</span>
                    <span>Rs. {amountValue.toLocaleString("en-IN")}</span>
                    <span className="money paid">Rs. {paidValue.toLocaleString("en-IN")}</span>
                    <span className="money due">Rs. {dueValue.toLocaleString("en-IN")}</span>
                    <span><StatusBadge status={fee.status} /></span>
                    <span className="fee-actions">
                      <button type="button" title="View" onClick={() => viewFeeRecord(fee)}><Icon name="eye" /></button>
                      <button type="button" title="Edit" onClick={() => editFeeRecord(fee)}><Icon name="edit" /></button>
                      {isPaid && <button type="button" title="Receipt" onClick={() => downloadReceipt(fee)}><Icon name="receipt" /></button>}
                      <button type="button" title="Delete" onClick={() => deleteFee(fee.id)}><Icon name="trash" /></button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="racer-vip-pagination"><button type="button" disabled={safeFeePage <= 1} onClick={() => setFeePage((page) => Math.max(1, page - 1))}><Icon name="chevron-left" /></button><span>Showing {visibleVipFees.length === 0 ? 0 : (safeFeePage - 1) * feePageSize + 1}-{Math.min(safeFeePage * feePageSize, visibleVipFees.length)} of {visibleVipFees.length} records</span><button type="button" disabled={safeFeePage >= feeTotalPages} onClick={() => setFeePage((page) => Math.min(feeTotalPages, page + 1))}><Icon name="chevron-right" /></button></div>
        </section>

        <div className="racer-vip-bottom-nav"><button type="button" onClick={() => window.history.back()}><Icon name="back" />Back</button><div className="racer-vip-footer-brand"><strong>RACER ACADEMY</strong><small>TEACHER CONTROL CENTER</small></div><button type="button" onClick={() => { window.location.href = "/teacher"; }}><Icon name="home" />Dashboard</button></div>
      </div>
    </main>
  );
}

function Icon({ name }: { name: string }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "menu": return <svg {...common}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
    case "bell": return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>;
    case "calendar": return <svg {...common}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 9h18" /></svg>;
    case "coins": return <svg {...common}><circle cx="8" cy="8" r="4" /><path d="M8 4h8a4 4 0 0 1 0 8h-1M8 12v4a4 4 0 0 0 4 4h4a4 4 0 0 0 0-8h-4" /></svg>;
    case "users": return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "search": return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
    case "download": return <svg {...common}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>;
    case "eye": return <svg {...common}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>;
    case "edit": return <svg {...common}><path d="m4 20 4.2-1 9.7-9.7a2 2 0 0 0-2.8-2.8L5.4 16.2 4 20Z" /><path d="m13.5 7.5 3 3" /></svg>;
    case "trash": return <svg {...common}><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 14h10l1-14M9 7l1-3h4l1 3" /></svg>;
    case "receipt": return <svg {...common}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>;
    case "back": return <svg {...common}><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>;
    case "home": return <svg {...common}><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></svg>;
    case "chevron-left": return <svg {...common}><path d="m14 6-6 6 6 6" /></svg>;
    case "chevron-right": return <svg {...common}><path d="m10 6 6 6-6 6" /></svg>;
    case "check": return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    default: return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>;
  }
}
function SummaryCard({
  title,
  amount,
  icon,
  background,
}: {
  title: string;
  amount: number;
  icon: string;
  background: string;
}) {
  return (
    <div
      style={{
        ...styles.summaryCard,
        background,
      }}
    >

      <div
        style={
          styles.summaryIcon
        }
      >
        {icon}
      </div>

      <div
        style={
          styles.summaryTitle
        }
      >
        {title}
      </div>

      <div
        style={
          styles.summaryAmount
        }
      >
        {title ===
        "Total Records"
          ? amount
          : `${amount.toLocaleString(
              "en-IN"
            )}`}
      </div>

    </div>
  );
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const normalized =
    String(
      status || ""
    ).toUpperCase();

  const statusStyles: Record<
    string,
    React.CSSProperties
  > = {
    SUBMITTED: {
      background:
        "#dcfce7",
      color:
        "#166534",
    },

    PENDING: {
      background:
        "#fef3c7",
      color:
        "#92400e",
    },

    REFUNDED: {
      background:
        "#ede9fe",
      color:
        "#5b21b6",
    },

    CANCELLED: {
      background:
        "#fee2e2",
      color:
        "#991b1b",
    },

    PAID: {
      background:
        "#dcfce7",
      color:
        "#166534",
    },

    "PAID ONLINE": {
      background:
        "#dcfce7",
      color:
        "#166534",
    },
  };

  return (
    <span
      style={{
        ...styles.badge,
        ...(statusStyles[
          normalized
        ] ||
          statusStyles.PENDING),
      }}
    >

      {normalized ===
        "SUBMITTED" &&
        " "}

      {normalized ===
        "PENDING" &&
        " "}

      {normalized ===
        "REFUNDED" &&
        " "}

      {normalized ===
        "CANCELLED" &&
        " -  "}

      {(normalized ===
        "PAID" ||
        normalized ===
          "PAID ONLINE") &&
        " "}

      {normalized}

    </span>
  );
}

const styles: Record<
  string,
  React.CSSProperties
> = {
  page: {
    minHeight:
      "100vh",
    background:
      "linear-gradient(135deg,#eff6ff,#f8fafc)",
    padding:
      "25px 15px",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    boxSizing:
      "border-box",
  },

  container: {
    width:
      "100%",
    maxWidth:
      "1300px",
    margin:
      "0 auto",
  },

  header: {
    background:
      "white",
    padding:
      "24px",
    borderRadius:
      "18px",
    display:
      "flex",
    justifyContent:
      "space-between",
    alignItems:
      "center",
    gap:
      "15px",
    marginBottom:
      "20px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.08)",
  },

  title: {
    margin:
      0,
    color:
      "#172554",
    fontSize:
      "30px",
    fontWeight:
      800,
  },

  subtitle: {
    margin:
      "6px 0 0",
    color:
      "#64748b",
    fontSize:
      "14px",
  },

  backButton: {
    textDecoration:
      "none",
    background:
      "#1e3a8a",
    color:
      "white",
    padding:
      "12px 18px",
    borderRadius:
      "10px",
    fontWeight:
      700,
    whiteSpace:
      "nowrap",
  },

  summaryGrid: {
    display:
      "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(210px,1fr))",
    gap:
      "18px",
    marginBottom:
      "20px",
  },

  summaryCard: {
    color:
      "white",
    padding:
      "22px",
    borderRadius:
      "18px",
    boxShadow:
      "0 8px 20px rgba(15,23,42,0.12)",
  },

  summaryIcon: {
    fontSize:
      "28px",
  },

  summaryTitle: {
    marginTop:
      "10px",
    fontSize:
      "14px",
    opacity:
      0.9,
  },

  summaryAmount: {
    fontSize:
      "28px",
    fontWeight:
      800,
    marginTop:
      "5px",
  },

  card: {
    background:
      "white",
    borderRadius:
      "18px",
    padding:
      "25px",
    marginBottom:
      "20px",
    boxShadow:
      "0 8px 25px rgba(15,23,42,0.08)",
  },

  sectionTitle: {
    margin:
      0,
    color:
      "#172554",
    fontSize:
      "22px",
  },

  formGrid: {
    display:
      "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(220px,1fr))",
    gap:
      "18px",
    marginTop:
      "20px",
  },

  label: {
    display:
      "block",
    marginBottom:
      "7px",
    color:
      "#334155",
    fontWeight:
      700,
    fontSize:
      "14px",
  },

  input: {
    width:
      "100%",
    boxSizing:
      "border-box",
    padding:
      "12px",
    border:
      "1px solid #cbd5e1",
    borderRadius:
      "10px",
    fontSize:
      "15px",
    color:
      "#111827",
    background:
      "white",
  },

  saveButton: {
    marginTop:
      "22px",
    border:
      "none",
    background:
      "linear-gradient(135deg,#2563eb,#4f46e5)",
    color:
      "white",
    padding:
      "13px 24px",
    borderRadius:
      "10px",
    fontSize:
      "16px",
    fontWeight:
      700,
    cursor:
      "pointer",
  },

  success: {
    marginTop:
      "18px",
    background:
      "#dcfce7",
    color:
      "#166534",
    padding:
      "12px",
    borderRadius:
      "10px",
    fontWeight:
      600,
  },

  error: {
    marginTop:
      "18px",
    background:
      "#fee2e2",
    color:
      "#991b1b",
    padding:
      "12px",
    borderRadius:
      "10px",
    fontWeight:
      600,
  },

  historyHeader: {
    display:
      "flex",
    alignItems:
      "center",
    justifyContent:
      "space-between",
    gap:
      "15px",
    marginBottom:
      "20px",
  },

  refreshButton: {
    border:
      "none",
    background:
      "#2563eb",
    color:
      "white",
    padding:
      "11px 17px",
    borderRadius:
      "10px",
    fontWeight:
      700,
    cursor:
      "pointer",
  },

  tableWrapper: {
    width:
      "100%",
    overflowX:
      "hidden",
  },

  table: {
    width:
      "100%",
    minWidth:
      "0",
    tableLayout:
      "fixed",
    borderCollapse:
      "collapse",
  },

  th: {
    overflowWrap: "anywhere",
    whiteSpace: "normal",
    background:
      "#eff6ff",
    color:
      "#1e3a8a",
    padding:
      "13px",
    textAlign:
      "left",
    borderBottom:
      "2px solid #dbeafe",
    fontSize:
      "13px",
  },

  td: {
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    whiteSpace: "normal",
    padding:
      "13px",
    borderBottom:
      "1px solid #e2e8f0",
    color:
      "#334155",
    fontSize:
      "14px",
    verticalAlign:
      "middle",
  },

  username: {
    marginTop:
      "4px",
    color:
      "#64748b",
    fontSize:
      "12px",
  },

  badge: {
    display:
      "inline-block",
    padding:
      "7px 11px",
    borderRadius:
      "999px",
    fontWeight:
      700,
    fontSize:
      "12px",
    whiteSpace:
      "nowrap",
  },

  paymentModeBadge: {
    display:
      "inline-block",
    padding:
      "7px 11px",
    borderRadius:
      "999px",
    fontWeight:
      700,
    fontSize:
      "12px",
    whiteSpace:
      "nowrap",
  },

  notSelected: {
    color:
      "#94a3b8",
    fontSize:
      "13px",
  },

  receiptButton: {
    border:
      "none",
    background:
      "linear-gradient(135deg,#059669,#16a34a)",
    color:
      "white",
    padding:
      "9px 13px",
    borderRadius:
      "8px",
    cursor:
      "pointer",
    fontWeight:
      700,
    whiteSpace:
      "nowrap",
  },

  notAvailable: {
    color:
      "#94a3b8",
    fontSize:
      "11px",
    display:
      "inline-block",
    maxWidth:
      "100px",
  },

  deleteButton: {
    border:
      "none",
    background:
      "#dc2626",
    color:
      "white",
    padding:
      "8px 11px",
    borderRadius:
      "8px",
    cursor:
      "pointer",
    fontWeight:
      700,
  },

  empty: {
    textAlign:
      "center",
    padding:
      "40px",
    color:
      "#64748b",
  },

  loading: {
    background:
      "white",
    maxWidth:
      "450px",
    margin:
      "100px auto",
    padding:
      "40px",
    borderRadius:
      "18px",
    textAlign:
      "center",
    fontSize:
      "18px",
    fontWeight:
      700,
  },
};






