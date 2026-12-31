"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { AdmissionDateTimeline } from "../../../components/admission-date-timeline";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type Student = {
  id: number;
  student_username: string;
  password_hash: string | null;
  created_at: string | null;
  student_name: string | null;
  roll_number: string | null;
  school_name: string | null;
  admission_date: string | null;
  admission_history?: AdmissionHistoryEntry[];
  date_of_birth: string | null;
  father_name: string | null;
  mother_name: string | null;
  address: string | null;
  student_mobile: string | null;
  father_mobile: string | null;
  mother_mobile: string | null;
  class_name: string | null;
  section: string | null;
  gender: string | null;
  blood_group: string | null;
  email: string | null;
  notes: string | null;
  father_phone: string | null;
  mother_phone: string | null;
  city: string | null;
  profile_image_url: string | null;
  is_active: boolean;
};

type AdmissionHistoryEntry = {
  date: string;
  type: "Initial admission" | "Re-admission" | "Deactivation";
  recordedAt?: string;
};

export default function TeacherStudentsPage() {
  const router = useRouter();

  const [students, setStudents] = useState<Student[]>([]);
  const [rollNumberSchemaReady, setRollNumberSchemaReady] = useState(false);
  const [schoolNameSchemaReady, setSchoolNameSchemaReady] = useState(false);
  const [admissionHistoryMigrationMissing, setAdmissionHistoryMigrationMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [exportingDirectory, setExportingDirectory] = useState<"pdf" | "excel" | "images" | null>(null);

  async function exportDirectory(format: "pdf" | "excel" | "images") {
    if (!students.length || exportingDirectory) return;
    setExportingDirectory(format);
    setError("");
    try {
      const exports = await import("../../../lib/student-directory-export");
      if (format === "excel") exports.downloadStudentDirectoryExcel(students);
      else await exports.downloadStudentDirectoryReport(students, format === "images");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Student download could not be prepared.");
    } finally {
      setExportingDirectory(null);
    }
  }

  const [editingStudent, setEditingStudent] =
    useState<Student | null>(null);

  const [showAddStudent, setShowAddStudent] =
    useState(false);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(
    null
  );

  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);
  const [statusStudent, setStatusStudent] = useState<Student | null>(null);
  const [statusDate, setStatusDate] = useState("");
  const statusDateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!statusStudent) return;
    const input = statusDateInput.current;
    input?.focus();
    try { input?.showPicker?.(); } catch { /* The date field remains available to open the calendar. */ }
  }, [statusStudent]);

  function openStatusDate(student: Student) {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    setStatusDate(today);
    setStatusStudent(student);
  }

  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editAdmissionDate, setEditAdmissionDate] =
    useState("");
  const [editDateOfBirth, setEditDateOfBirth] = useState("");

  const [editFatherName, setEditFatherName] = useState("");
  const [editMotherName, setEditMotherName] = useState("");

  const [editStudentMobile, setEditStudentMobile] =
    useState("");
  const [editFatherMobile, setEditFatherMobile] =
    useState("");
  const [editMotherMobile, setEditMotherMobile] =
    useState("");

  const [editFatherPhone, setEditFatherPhone] =
    useState("");
  const [editMotherPhone, setEditMotherPhone] =
    useState("");

  const [editRollNumber, setEditRollNumber] = useState("");
  const [editSchoolName, setEditSchoolName] = useState("");
  const [editClassName, setEditClassName] = useState("");
  const [editSection, setEditSection] = useState("");
  const [editGender, setEditGender] = useState("");
  const [editBloodGroup, setEditBloodGroup] = useState("");

  const [editEmail, setEditEmail] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editProfileImageUrl, setEditProfileImageUrl] =
    useState("");

  const [addName, setAddName] = useState("");
  const [addUsername, setAddUsername] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [addAdmissionDate, setAddAdmissionDate] =
    useState("");
  const [addDateOfBirth, setAddDateOfBirth] = useState("");

  const [addFatherName, setAddFatherName] = useState("");
  const [addMotherName, setAddMotherName] = useState("");

  const [addStudentMobile, setAddStudentMobile] =
    useState("");
  const [addFatherMobile, setAddFatherMobile] =
    useState("");
  const [addMotherMobile, setAddMotherMobile] =
    useState("");

  const [addFatherPhone, setAddFatherPhone] =
    useState("");
  const [addMotherPhone, setAddMotherPhone] =
    useState("");

  const [addClassName, setAddClassName] = useState("");
  const [addSection, setAddSection] = useState("");
  const [addGender, setAddGender] = useState("");
  const [addBloodGroup, setAddBloodGroup] = useState("");
  const [addSchoolName, setAddSchoolName] = useState("");

  const [addEmail, setAddEmail] = useState("");
  const [addCity, setAddCity] = useState("");
  const [addAddress, setAddAddress] = useState("");
  const [addNotes, setAddNotes] = useState("");
  const [addProfileImageUrl, setAddProfileImageUrl] =
    useState("");

  useEffect(() => {
    loadStudents();
  }, []);

  async function loadStudents() {
    setLoading(true);
    setError("");

    try {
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

      let studentQuery = supabase.from("students").select(`
        id,
        student_username,
        password_hash,
        created_at,
        student_name,
        admission_date,
        date_of_birth,
        father_name,
        mother_name,
        address,
        student_mobile,
        father_mobile,
        mother_mobile,
        class_name,
        section,
        gender,
        blood_group,
        email,
        notes,
        father_phone,
        mother_phone,
        city,
        profile_image_url,
        is_active
      `).order("id", { ascending: true });

      if (savedTeacherId !== 1) {
        if (assignedStudentIds.length === 0) {
          setStudents([]);
          return;
        }
        studentQuery = studentQuery.in("id", assignedStudentIds);
      }

      const { data, error } = await studentQuery;
      if (error) throw new Error(error.message);
      const studentRows = (data || []) as Student[];
      if (studentRows.length === 0) {
        const [rollNumberSchema, schoolNameSchema] = await Promise.all([
          supabase.from("students").select("roll_number").limit(1),
          supabase.from("students").select("school_name").limit(1),
        ]);
        setRollNumberSchemaReady(!rollNumberSchema.error);
        setSchoolNameSchemaReady(!schoolNameSchema.error);
        setStudents([]);
        return;
      }
      const rollNumberQuery = await supabase
        .from("students")
        .select("id,roll_number")
        .in("id", studentRows.map((student) => student.id));
      const rollNumberById = new Map<number, string>();
      if (!rollNumberQuery.error) {
        setRollNumberSchemaReady(true);
        (rollNumberQuery.data || []).forEach((row: { id: number; roll_number: string | null }) => {
          if (row.roll_number) rollNumberById.set(Number(row.id), row.roll_number);
        });
      } else {
        setRollNumberSchemaReady(false);
      }
      const schoolNameQuery = await supabase.from("students").select("id,school_name").in("id", studentRows.map((student) => student.id));
      const schoolNameById = new Map<number, string | null>();
      setSchoolNameSchemaReady(!schoolNameQuery.error);
      (schoolNameQuery.data || []).forEach((row: { id: number; school_name: string | null }) => schoolNameById.set(Number(row.id), row.school_name || null));
      const historyQuery = await supabase
        .from("students")
        .select("id,admission_history")
        .in("id", studentRows.map((student) => student.id));
      const historyById = new Map<number, AdmissionHistoryEntry[]>();
      if (!historyQuery.error) {
        setAdmissionHistoryMigrationMissing(false);
        (historyQuery.data || []).forEach((row: { id: number; admission_history: unknown }) => {
          const history = Array.isArray(row.admission_history)
            ? row.admission_history.filter((entry): entry is AdmissionHistoryEntry => Boolean(entry && typeof entry === "object" && typeof (entry as AdmissionHistoryEntry).date === "string"))
            : [];
          historyById.set(Number(row.id), history);
        });
      } else {
        setAdmissionHistoryMigrationMissing(/admission_history/i.test(historyQuery.error.message));
      }
      setStudents(studentRows.map((student) => ({ ...student, roll_number: rollNumberById.get(student.id) || null, school_name: schoolNameById.get(student.id) || null, admission_history: historyById.get(student.id) || [] })));
    } catch (error) {
      console.error("Students loading error:", error);
      setError(error instanceof Error ? error.message : "Unable to load students.");
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }
  function resetAddForm() {
    setAddName("");
    setAddUsername("");
    setAddPassword("");
    setAddAdmissionDate("");
    setAddDateOfBirth("");
    setAddFatherName("");
    setAddMotherName("");
    setAddStudentMobile("");
    setAddFatherMobile("");
    setAddMotherMobile("");
    setAddFatherPhone("");
    setAddMotherPhone("");
    setAddClassName("");
    setAddSection("");
    setAddGender("");
    setAddBloodGroup("");
    setAddSchoolName("");
    setAddEmail("");
    setAddCity("");
    setAddAddress("");
    setAddNotes("");
    setAddProfileImageUrl("");
  }

  function closeAddStudent() {
    if (saving) return;

    setShowAddStudent(false);
    resetAddForm();
  }

  function getNextStudentUsername() {
    const usedNumbers = students
      .map((student) => {
        const match =
          student.student_username?.match(
            /^STU(\d+)$/
          );

        return match ? Number(match[1]) : null;
      })
      .filter(
        (number): number is number =>
          number !== null && Number.isFinite(number)
      );

    let nextNumber = 1001;

    while (usedNumbers.includes(nextNumber)) {
      nextNumber++;
    }

    return `STU${nextNumber}`;
  }

  function getNextRollNumber(studentName: string) {
    const nameParts = studentName.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
    const initials = nameParts.length > 1 ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}` : (nameParts[0] || "ST").slice(0, 2).padEnd(2, "X");
    const prefix = `RACER-${initials}`;
    const highest = students.reduce((max, student) => {
      const match = student.roll_number?.match(new RegExp(`^${prefix}(\\d+)$`, "i"));
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `${prefix}${String(highest + 1).padStart(2, "0")}`;
  }

  function openAddStudent() {
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
    if (teacherId !== 1) {
      setError("Only the Main Teacher can add new students.");
      return;
    }
    setEditingStudent(null);
    setError("");
    setSuccess("");

    resetAddForm();

    setAddAdmissionDate(
      new Date().toISOString().split("T")[0]
    );

    setAddUsername(getNextStudentUsername());

    setShowAddStudent(true);
  }

  async function addStudent(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!addName.trim()) {
      setError("Student name cannot be empty.");
      return;
    }

    if (!addUsername.trim()) {
      setError("Username cannot be empty.");
      return;
    }

    if (!addPassword.trim()) {
      setError("Password cannot be empty.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const username = addUsername.trim();

    const { data: existingStudent, error: checkError } =
      await supabase
        .from("students")
        .select("id")
        .eq("student_username", username)
        .maybeSingle();

    if (checkError) {
      console.error(
        "Username check error:",
        checkError
      );
      setError(checkError.message);
      setSaving(false);
      return;
    }

    if (existingStudent) {
      setError(
        `Username ${username} already exists. Please use another username.`
      );
      setSaving(false);
      return;
    }

    const insertData: Partial<Student> = {
        student_username: username,
        password_hash: addPassword.trim(),
        student_name: addName.trim(),
        roll_number: rollNumberSchemaReady ? getNextRollNumber(addName.trim()) : null,
        school_name: schoolNameSchemaReady ? addSchoolName.trim() || null : null,
        admission_date:
          addAdmissionDate.trim() || null,
        date_of_birth:
          addDateOfBirth.trim() || null,
        father_name:
          addFatherName.trim() || null,
        mother_name:
          addMotherName.trim() || null,
        student_mobile:
          addStudentMobile.trim() || null,
        father_mobile:
          addFatherMobile.trim() || null,
        mother_mobile:
          addMotherMobile.trim() || null,
        father_phone:
          addFatherPhone.trim() || null,
        mother_phone:
          addMotherPhone.trim() || null,
        class_name:
          addClassName.trim() || null,
        section:
          addSection.trim() || null,
        gender:
          addGender.trim() || null,
        blood_group:
          addBloodGroup.trim() || null,
        email:
          addEmail.trim() || null,
        city:
          addCity.trim() || null,
        address:
          addAddress.trim() || null,
        notes:
          addNotes.trim() || null,
        profile_image_url:
          addProfileImageUrl.trim() || null,
      };
    if (!rollNumberSchemaReady) delete insertData.roll_number;
    if (!schoolNameSchemaReady) delete insertData.school_name;

    const { error: insertError } = await supabase.from("students").insert(insertData);

    if (insertError) {
      console.error(
        "Student insert error:",
        insertError
      );
      setError(insertError.message);
      setSaving(false);
      return;
    }

    const studentName = addName.trim();

    await loadStudents();

    setShowAddStudent(false);
    resetAddForm();

    setSuccess(
      `${studentName} added successfully. Login ID ${username} is ready.`
    );

    setSaving(false);

    setTimeout(() => {
      setSuccess("");
    }, 5000);
  }

  function openEdit(student: Student) {
    setEditingStudent(student);
    setShowAddStudent(false);

    setEditName(student.student_name || "");
    setEditUsername(student.student_username || "");
    setEditPassword("");

    setEditAdmissionDate(
      student.admission_date || ""
    );
    setEditDateOfBirth(
      student.date_of_birth || ""
    );

    setEditFatherName(student.father_name || "");
    setEditMotherName(student.mother_name || "");

    setEditStudentMobile(
      student.student_mobile || ""
    );
    setEditFatherMobile(
      student.father_mobile || ""
    );
    setEditMotherMobile(
      student.mother_mobile || ""
    );

    setEditFatherPhone(
      student.father_phone || ""
    );
    setEditMotherPhone(
      student.mother_phone || ""
    );

    setEditRollNumber(student.roll_number || "");
    setEditSchoolName(student.school_name || "");
    setEditClassName(student.class_name || "");
    setEditSection(student.section || "");
    setEditGender(student.gender || "");
    setEditBloodGroup(
      student.blood_group || ""
    );

    setEditEmail(student.email || "");
    setEditCity(student.city || "");
    setEditAddress(student.address || "");
    setEditNotes(student.notes || "");
    setEditProfileImageUrl(
      student.profile_image_url || ""
    );

    setError("");
    setSuccess("");
  }

  function closeEdit() {
    if (saving) return;

    setEditingStudent(null);

    setEditName("");
    setEditUsername("");
    setEditPassword("");
    setEditAdmissionDate("");
    setEditDateOfBirth("");
    setEditFatherName("");
    setEditMotherName("");
    setEditStudentMobile("");
    setEditFatherMobile("");
    setEditMotherMobile("");
    setEditFatherPhone("");
    setEditMotherPhone("");
    setEditRollNumber("");
    setEditSchoolName("");
    setEditClassName("");
    setEditSection("");
    setEditGender("");
    setEditBloodGroup("");
    setEditEmail("");
    setEditCity("");
    setEditAddress("");
    setEditNotes("");
    setEditProfileImageUrl("");
  }

  async function saveStudent(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!editingStudent) return;

    if (!editName.trim()) {
      setError("Student name cannot be empty.");
      return;
    }

    if (!editUsername.trim()) {
      setError("Username cannot be empty.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const currentTeacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
    if (!Number.isInteger(currentTeacherId) || currentTeacherId <= 0) {
      setError("Teacher ID was not found. Please login again as a teacher.");
      setSaving(false);
      return;
    }

    if (currentTeacherId !== 1) {
      const { data: assignedData, error: assignedError } = await supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: currentTeacherId });
      if (assignedError) {
        setError(assignedError.message);
        setSaving(false);
        return;
      }
      const isAssigned = (assignedData || []).some((row: { student_id: number }) => Number(row.student_id) === Number(editingStudent.id));
      if (!isAssigned) {
        setError("You can only edit students assigned to you.");
        setSaving(false);
        return;
      }
    }

    const updateData: Partial<Student> = {
      student_name: editName.trim(),
      student_username: editUsername.trim(),
      admission_date:
        editAdmissionDate.trim() || null,
      date_of_birth:
        editDateOfBirth.trim() || null,
      father_name:
        editFatherName.trim() || null,
      mother_name:
        editMotherName.trim() || null,
      student_mobile:
        editStudentMobile.trim() || null,
      father_mobile:
        editFatherMobile.trim() || null,
      mother_mobile:
        editMotherMobile.trim() || null,
      father_phone:
        editFatherPhone.trim() || null,
      mother_phone:
        editMotherPhone.trim() || null,
      roll_number:
        editRollNumber.trim().toUpperCase() || null,
      school_name:
        editSchoolName.trim() || null,
      class_name:
        editClassName.trim() || null,
      section:
        editSection.trim() || null,
      gender:
        editGender.trim() || null,
      blood_group:
        editBloodGroup.trim() || null,
      email:
        editEmail.trim() || null,
      city:
        editCity.trim() || null,
      address:
        editAddress.trim() || null,
      notes:
        editNotes.trim() || null,
      profile_image_url:
        editProfileImageUrl.trim() || null,
    };

    if (!rollNumberSchemaReady) delete updateData.roll_number;
    if (!schoolNameSchemaReady) delete updateData.school_name;

    if (editPassword.trim()) {
      updateData.password_hash =
        editPassword.trim();
    }

    const { error } = await supabase
      .from("students")
      .update(updateData)
      .eq("id", editingStudent.id);

    if (error) {
      console.error(
        "Student update error:",
        error
      );
      setError(error.message);
      setSaving(false);
      return;
    }

    const updatedName = editName.trim();

    await loadStudents();

    setEditingStudent(null);

    setEditName("");
    setEditUsername("");
    setEditPassword("");
    setEditAdmissionDate("");
    setEditDateOfBirth("");
    setEditFatherName("");
    setEditMotherName("");
    setEditStudentMobile("");
    setEditFatherMobile("");
    setEditMotherMobile("");
    setEditFatherPhone("");
    setEditMotherPhone("");
    setEditRollNumber("");
    setEditSchoolName("");
    setEditClassName("");
    setEditSection("");
    setEditGender("");
    setEditBloodGroup("");
    setEditEmail("");
    setEditCity("");
    setEditAddress("");
    setEditNotes("");
    setEditProfileImageUrl("");

    setSuccess(rollNumberSchemaReady
      ? `${updatedName} profile updated successfully.`
      : `${updatedName} profile updated, but the roll number was not saved. Apply the student roll-number database migration first.`);

    setSaving(false);

    setTimeout(() => {
      setSuccess("");
    }, 4000);
  }

  async function toggleStudentStatus(student: Student) {
    setError("");
    setSuccess("");
    const teacherId = Number(localStorage.getItem("attendance_teacher_id") || "0");
    if (!Number.isInteger(teacherId) || teacherId <= 0) {
      setError("Teacher session not found. Please login again.");
      return;
    }
    try {
      if (teacherId !== 1) {
        const { data: assignedData, error: assignedError } = await supabase.rpc("get_teacher_assigned_student_ids", { p_teacher_id: teacherId });
        if (assignedError) throw new Error(assignedError.message);
        const assigned = (assignedData || []).some((row: { student_id: number }) => Number(row.student_id) === Number(student.id));
        if (!assigned) { setError("You can only change status for students assigned to you."); return; }
      }
      setStatusUpdatingId(student.id);
      const nextStatus = !Boolean(student.is_active);
      const response = await fetch("/api/teacher/students/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId, studentId: student.id, isActive: nextStatus, effectiveDate: statusDate }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || "Unable to update account status.");
      setStudents((current) => current.map((item) => item.id === student.id ? {
        ...item,
        is_active: Boolean(result.student.is_active),
        admission_date: result.student.admission_date ?? item.admission_date,
        admission_history: Array.isArray(result.student.admission_history) ? result.student.admission_history : item.admission_history || [],
      } : item));
      setSuccess(nextStatus
        ? `${student.student_name || "Student"} re-admitted. The re-admission date is now the current admission date.`
        : `${student.student_name || "Student"} account deactivated successfully.`);
      setStatusStudent(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to update account status.");
    } finally {
      setStatusUpdatingId(null);
    }
  }

  async function deleteStudent(student: Student) {
    const studentName =
      student.student_name ||
      student.student_username;

    const confirmed = window.confirm(
      `Are you sure you want to delete ${studentName}?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(student.id);
    setError("");
    setSuccess("");

    const storedTeacherId =
      localStorage.getItem("attendance_teacher_id") ||
      localStorage.getItem("teacher_id") ||
      "";

    const teacherId = Number(storedTeacherId);

    if (!Number.isInteger(teacherId) || teacherId <= 0) {
      setError("Teacher ID was not found. Please login again as a teacher.");
      setDeletingId(null);
      return;
    }

    try {
      const response = await fetch("/api/teacher/students/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ teacherId, studentId: student.id }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success === false) {
        throw new Error(
          data?.error || data?.message || "Unable to delete student."
        );
      }
    } catch (deleteError) {
      console.error("Student delete error:", deleteError);
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete student."
      );
      setDeletingId(null);
      return;
    }

    setStudents((current) =>
      current.filter(
        (item) => item.id !== student.id
      )
    );

    setDeletingId(null);

    setSuccess(
      `${studentName} has been deleted successfully.`
    );

    setTimeout(() => {
      setSuccess("");
    }, 4000);
  }

  function logout() {
    localStorage.removeItem(
      "teacherLoggedIn"
    );
    localStorage.removeItem(
      "teacherName"
    );
    localStorage.removeItem(
      "teacher_name"
    );
    localStorage.removeItem(
      "teacher_username"
    );

    sessionStorage.clear();

    router.push("/");
  }

  return (
    <main
      className="students-management-page racer-module-page racer-students-page"
      style={styles.page}
    >
      <div
        className="students-management-container"
        style={styles.container}
      >
        <header
          className="students-header"
          style={styles.header}
        >
          <div style={styles.headerLeft}>
            <div style={styles.iconBox}></div>

            <div style={styles.headerText}>
              <h1 style={styles.title}>
                Students Management
              </h1>

              <p style={styles.subtitle}>
                Manage complete student profiles
              </p>
            </div>
          </div>

          <div
            className="students-header-buttons"
            style={styles.headerButtons}
          >
            <button
              type="button"
              onClick={() =>
                router.push("/teacher")
              }
              style={
                styles.dashboardButton
              }
            >
               Teacher Dashboard
            </button>

            <button
              type="button"
              onClick={() =>
                router.push(
                  "/teacher/settings"
                )
              }
              style={
                styles.settingsButton
              }
            >
              Settings
            </button>

            <button
              type="button"
              onClick={logout}
              style={styles.logoutButton}
            >
              Logout
            </button>
          </div>
        </header>

        {error && (
          <div style={styles.error}>
             {error}
          </div>
        )}

        {success && (
          <div style={styles.success}>
            {success}
          </div>
        )}

        <section style={styles.summaryCard}>
          <div style={styles.summaryIcon}>
            
          </div>

          <div style={styles.summaryText}>
            <p style={styles.summaryLabel}>
              Total Students
            </p>

            <h2 style={styles.summaryNumber}>
              {students.length}
            </h2>
          </div>
        </section>

        <section style={styles.card}>
          <div
            className="students-card-header"
            style={styles.cardHeader}
          >
            <div style={styles.cardIcon}></div>

            <div style={styles.cardHeaderText}>
              <h2 style={styles.sectionTitle}>
                All Students
              </h2>

              <p
                style={
                  styles.sectionSubtitle
                }
              >
                Edit complete profiles or
                delete student accounts
              </p>
            </div>

            <button
              type="button"
              onClick={openAddStudent}
              style={styles.addButton}
            >
              Add Students
            </button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 12px 14px" }} aria-label="Download student directory">
            {(["pdf", "excel", "images"] as const).map((format) => (
              <button key={format} type="button" disabled={loading || !students.length || exportingDirectory !== null}
                onClick={() => void exportDirectory(format)}
                style={{ border: 0, borderRadius: 9, padding: "9px 13px", fontSize: 12, fontWeight: 800, background: format === "excel" ? "#176b45" : format === "images" ? "#6043a5" : "#164b8c", color: "#fff", cursor: loading || !students.length || exportingDirectory ? "wait" : "pointer", opacity: loading || !students.length || exportingDirectory ? 0.7 : 1 }}>
                {exportingDirectory === format ? "Preparing…" : `↓ Download ${format === "pdf" ? "PDF" : format === "excel" ? "Excel" : "Images"}`}
              </button>
            ))}
          </div>

          {admissionHistoryMigrationMissing && (
            <div className="students-history-migration-note" role="status">
              Re-admission dates need a one-time database update. Run <code>database/migrations/20261018_student_admission_history.sql</code> in the academy&apos;s Supabase SQL Editor; re-admission is disabled until then.
            </div>
          )}

          {loading ? (
            <div style={styles.loading}>
              Loading students...
            </div>
          ) : students.length === 0 ? (
            <div style={styles.empty}>
              <div
                style={styles.emptyIcon}
              >
                
              </div>

              <h3
                style={styles.emptyTitle}
              >
                No Students Found
              </h3>

              <p
                style={styles.emptyText}
              >
                There are currently no
                students in the database.
              </p>

              <button
                type="button"
                onClick={openAddStudent}
                style={styles.emptyAddButton}
              >
                Add First Student
              </button>
            </div>
          ) : (
            <div
              className="students-table-wrapper"
              style={styles.tableWrapper}
            >
              <table className="students-table" style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>
                      ID
                    </th>

                    <th style={styles.th}>
                      Student Name
                    </th>

                    <th style={styles.th}>
                      RACER ACADEMY STUDENTS ROLL NUMBERS
                    </th>

                    <th style={styles.th}>
                      Username
                    </th>

                    <th style={styles.th}>
                      Admission Dates
                    </th>

                    <th style={styles.th}>
                      Account Status
                    </th>
                    <th style={styles.th}>
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {students.map(
                    (student) => (
                      <tr
                        className="students-table-row"
                        key={
                          student.id
                        }
                      >
                        <td
                          className="students-cell students-cell-id"
                          data-label="Student ID"
                          style={styles.td}
                        >
                          <span
                            style={
                              styles.idBadge
                            }
                          >
                            {
                              student.student_username
                            }
                          </span>
                        </td>

                        <td
                          className="students-cell students-cell-name"
                          data-label="Student name"
                          style={styles.td}
                        >
                          <div
                            style={
                              styles.studentName
                            }
                          >
                            {student.student_name ||
                              "Unnamed Student"}
                          </div>
                        </td>

                        <td className="students-cell students-cell-roll-number" data-label="RACER ACADEMY STUDENTS ROLL NUMBERS" style={styles.td}>
                          <strong>{student.roll_number || "—"}</strong>
                        </td>

                        <td
                          className="students-cell students-cell-username"
                          data-label="Username"
                          style={styles.td}
                        >
                          {
                            student.student_username
                          }
                        </td>

                        <td
                          className="students-cell students-cell-admission"
                          data-label="Admission history"
                          style={styles.td}
                        >
                          <AdmissionDateTimeline currentDate={student.admission_date} history={student.admission_history} isActive={student.is_active} />
                        </td>

                        <td
                          className="students-cell students-cell-status"
                          data-label="Account status"
                          style={styles.td}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "center" }}>
                            <span style={{ padding: "4px 8px", borderRadius: "999px", fontSize: "10px", fontWeight: 800, background: student.is_active ? "#dcfce7" : "#fee2e2", color: student.is_active ? "#166534" : "#991b1b" }}>
                              {student.is_active ? "ACTIVE" : "DEACTIVATED"}
                            </span>
                            <button className="students-status-action" type="button" onClick={() => openStatusDate(student)} disabled={statusUpdatingId === student.id || admissionHistoryMigrationMissing} title={admissionHistoryMigrationMissing ? "Apply the admission history database migration first." : undefined} style={{ border: 0, borderRadius: "7px", padding: "5px 8px", fontSize: "9px", fontWeight: 800, cursor: "pointer", background: student.is_active ? "#fee2e2" : "#dcfce7", color: student.is_active ? "#991b1b" : "#166534" }}>{statusUpdatingId === student.id ? "Saving..." : student.is_active ? "DEACTIVATE" : "RE-ADMIT"} <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ verticalAlign: "middle" }}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg></button>
                          </div>
                        </td>

                        <td
                          className="students-cell students-cell-actions"
                          data-label="Actions"
                          style={styles.td}
                        >
                          <div
                            style={
                              styles.actionButtons
                            }
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openEdit(
                                  student
                                )
                              }
                              style={
                                styles.editButton
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                deleteStudent(
                                  student
                                )
                              }
                              disabled={
                                deletingId ===
                                student.id
                              }
                              style={{
                                ...styles.deleteButton,
                                opacity:
                                  deletingId ===
                                  student.id
                                    ? 0.6
                                    : 1,
                              }}
                            >
                              {deletingId ===
                              student.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {showAddStudent && (
          <div
            className="students-modal-overlay"
            style={
              styles.modalOverlay
            }
          >
            <div
              className="students-modal"
              style={styles.modal}
            >
              <div
                style={
                  styles.modalHeader
                }
              >
                <div
                  style={
                    styles.modalHeaderText
                  }
                >
                  <h2
                    style={
                      styles.modalTitle
                    }
                  >
                    Add Student
                  </h2>

                  <p
                    style={
                      styles.modalSubtitle
                    }
                  >
                    Create a new student
                    account and complete
                    profile
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    closeAddStudent
                  }
                  disabled={saving}
                  style={
                    styles.closeButton
                  }
                >
                  
                </button>
              </div>

              <form
                onSubmit={addStudent}
                style={styles.modalForm}
              >
                <div
                  style={
                    styles.modalBody
                  }
                >
                  <div
                    style={
                      styles.loginReadyBox
                    }
                  >
                    <div>
                      <strong>
                        Login ID
                      </strong>

                      <span>
                        {addUsername ||
                          "Generating..."}
                      </span>
                    </div>

                    <p>
                      This ID will be used by
                      the student to login.
                    </p>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Account Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label style={styles.label}>School Name</label>
                        <input type="text" value={addSchoolName} onChange={(e) => setAddSchoolName(e.target.value)} placeholder="Enter the student's school" style={styles.input} />
                        {!schoolNameSchemaReady && <span style={styles.helpText}>Apply the student school-name database migration to save this field.</span>}
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Username / Student ID *
                        </label>

                        <input
                          type="text"
                          value={
                            addUsername
                          }
                          onChange={(e) =>
                            setAddUsername(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                          required
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Password *
                        </label>

                        <input
                          type="text"
                          value={
                            addPassword
                          }
                          onChange={(e) =>
                            setAddPassword(
                              e.target.value
                            )
                          }
                          placeholder="Create login password"
                          style={
                            styles.input
                          }
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Basic Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Student Name *
                        </label>

                        <input
                          type="text"
                          value={
                            addName
                          }
                          onChange={(e) =>
                            setAddName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                          required
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Date of Birth
                        </label>

                        <input
                          type="date"
                          value={
                            addDateOfBirth
                          }
                          onChange={(e) =>
                            setAddDateOfBirth(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Admission Date
                        </label>

                        <input
                          type="date"
                          value={
                            addAdmissionDate
                          }
                          onChange={(e) =>
                            setAddAdmissionDate(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Gender
                        </label>

                        <select
                          value={
                            addGender
                          }
                          onChange={(e) =>
                            setAddGender(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        >
                          <option value="">
                            Select Gender
                          </option>

                          <option value="Male">
                            Male
                          </option>

                          <option value="Female">
                            Female
                          </option>

                          <option value="Other">
                            Other
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Parent Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father&apos;s Name
                        </label>

                        <input
                          type="text"
                          value={
                            addFatherName
                          }
                          onChange={(e) =>
                            setAddFatherName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother&apos;s Name
                        </label>

                        <input
                          type="text"
                          value={
                            addMotherName
                          }
                          onChange={(e) =>
                            setAddMotherName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father&apos;s Phone
                        </label>

                        <input
                          type="tel"
                          value={
                            addFatherPhone
                          }
                          onChange={(e) =>
                            setAddFatherPhone(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother&apos;s Phone
                        </label>

                        <input
                          type="tel"
                          value={
                            addMotherPhone
                          }
                          onChange={(e) =>
                            setAddMotherPhone(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            addFatherMobile
                          }
                          onChange={(e) =>
                            setAddFatherMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            addMotherMobile
                          }
                          onChange={(e) =>
                            setAddMotherMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Contact Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Student Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            addStudentMobile
                          }
                          onChange={(e) =>
                            setAddStudentMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Email
                        </label>

                        <input
                          type="email"
                          value={
                            addEmail
                          }
                          onChange={(e) =>
                            setAddEmail(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Academic Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Class
                        </label>

                        <input
                          type="text"
                          value={
                            addClassName
                          }
                          onChange={(e) =>
                            setAddClassName(
                              e.target.value
                            )
                          }
                          placeholder="Example: B.Tech CSE-AIML"
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Section
                        </label>

                        <input
                          type="text"
                          value={
                            addSection
                          }
                          onChange={(e) =>
                            setAddSection(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Blood Group
                        </label>

                        <select
                          value={
                            addBloodGroup
                          }
                          onChange={(e) =>
                            setAddBloodGroup(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        >
                          <option value="">
                            Select Blood Group
                          </option>

                          <option value="A+">
                            A+
                          </option>

                          <option value="A-">
                            A-
                          </option>

                          <option value="B+">
                            B+
                          </option>

                          <option value="B-">
                            B-
                          </option>

                          <option value="AB+">
                            AB+
                          </option>

                          <option value="AB-">
                            AB-
                          </option>

                          <option value="O+">
                            O+
                          </option>

                          <option value="O-">
                            O-
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Address Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          City
                        </label>

                        <input
                          type="text"
                          value={
                            addCity
                          }
                          onChange={(e) =>
                            setAddCity(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.fullWidthField
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Complete Address
                        </label>

                        <textarea
                          value={
                            addAddress
                          }
                          onChange={(e) =>
                            setAddAddress(
                              e.target.value
                            )
                          }
                          rows={4}
                          style={
                            styles.textarea
                          }
                          placeholder="Enter complete address"
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Other Information
                    </h3>

                    <div
                      style={
                        styles.fullWidthField
                      }
                    >
                      <label
                        style={
                          styles.label
                        }
                      >
                        Profile Image URL
                      </label>

                      <input
                        type="url"
                        value={
                          addProfileImageUrl
                        }
                        onChange={(e) =>
                          setAddProfileImageUrl(
                            e.target.value
                          )
                        }
                        style={
                          styles.input
                        }
                        placeholder="https://..."
                      />
                    </div>

                    <div
                      style={
                        styles.notesField
                      }
                    >
                      <label
                        style={
                          styles.label
                        }
                      >
                        Notes
                      </label>

                      <textarea
                        value={addNotes}
                        onChange={(e) =>
                          setAddNotes(
                            e.target.value
                          )
                        }
                        rows={4}
                        style={
                          styles.textarea
                        }
                        placeholder="Additional notes about the student"
                      />
                    </div>
                  </div>
                </div>

                <div
                  style={
                    styles.modalFooter
                  }
                >
                  <button
                    type="button"
                    onClick={
                      closeAddStudent
                    }
                    disabled={saving}
                    style={
                      styles.cancelButton
                    }
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      ...styles.saveButton,
                      opacity:
                        saving
                          ? 0.6
                          : 1,
                    }}
                  >
                    {saving
                      ? " Adding..."
                      : " Add Student & Create Login"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editingStudent && (
          <div
            className="students-modal-overlay"
            style={
              styles.modalOverlay
            }
          >
            <div
              className="students-modal"
              style={styles.modal}
            >
              <div
                style={
                  styles.modalHeader
                }
              >
                <div
                  style={
                    styles.modalHeaderText
                  }
                >
                  <h2
                    style={
                      styles.modalTitle
                    }
                  >
                    Edit Student Profile
                  </h2>

                  <p
                    style={
                      styles.modalSubtitle
                    }
                  >
                    Update complete student
                    information
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeEdit}
                  disabled={saving}
                  style={
                    styles.closeButton
                  }
                >
                  
                </button>
              </div>

              <form
                onSubmit={saveStudent}
                style={styles.modalForm}
              >
                <div
                  style={
                    styles.modalBody
                  }
                >
                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Account Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Username
                        </label>

                        <input
                          type="text"
                          value={
                            editUsername
                          }
                          onChange={(e) =>
                            setEditUsername(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          New Password
                        </label>

                        <input
                          type="text"
                          value={
                            editPassword
                          }
                          onChange={(e) =>
                            setEditPassword(
                              e.target.value
                            )
                          }
                          placeholder="Leave blank to keep current password"
                          style={
                            styles.input
                          }
                        />

                        <p
                          style={
                            styles.helpText
                          }
                        >
                          Enter a password only
                          if you want to change
                          it.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Basic Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Student Name *
                        </label>

                        <input
                          type="text"
                          value={
                            editName
                          }
                          onChange={(e) =>
                            setEditName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                          required
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Date of Birth
                        </label>

                        <input
                          type="date"
                          value={
                            editDateOfBirth
                          }
                          onChange={(e) =>
                            setEditDateOfBirth(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Admission Date
                        </label>

                        <input
                          type="date"
                          value={
                            editAdmissionDate
                          }
                          onChange={(e) =>
                            setEditAdmissionDate(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Gender
                        </label>

                        <select
                          value={
                            editGender
                          }
                          onChange={(e) =>
                            setEditGender(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        >
                          <option value="">
                            Select Gender
                          </option>

                          <option value="Male">
                            Male
                          </option>

                          <option value="Female">
                            Female
                          </option>

                          <option value="Other">
                            Other
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Parent Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father&apos;s Name
                        </label>

                        <input
                          type="text"
                          value={
                            editFatherName
                          }
                          onChange={(e) =>
                            setEditFatherName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother&apos;s Name
                        </label>

                        <input
                          type="text"
                          value={
                            editMotherName
                          }
                          onChange={(e) =>
                            setEditMotherName(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father&apos;s Phone
                        </label>

                        <input
                          type="tel"
                          value={
                            editFatherPhone
                          }
                          onChange={(e) =>
                            setEditFatherPhone(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother&apos;s Phone
                        </label>

                        <input
                          type="tel"
                          value={
                            editMotherPhone
                          }
                          onChange={(e) =>
                            setEditMotherPhone(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Father Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            editFatherMobile
                          }
                          onChange={(e) =>
                            setEditFatherMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Mother Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            editMotherMobile
                          }
                          onChange={(e) =>
                            setEditMotherMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Contact Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Student Mobile
                        </label>

                        <input
                          type="tel"
                          value={
                            editStudentMobile
                          }
                          onChange={(e) =>
                            setEditStudentMobile(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Email
                        </label>

                        <input
                          type="email"
                          value={
                            editEmail
                          }
                          onChange={(e) =>
                            setEditEmail(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Academic Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label style={styles.label}>School Name</label>
                        <input type="text" value={editSchoolName} onChange={(e) => setEditSchoolName(e.target.value)} placeholder="Enter the student's school" style={styles.input} />
                        {!schoolNameSchemaReady && <span style={styles.helpText}>Apply the student school-name database migration to save this field.</span>}
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label style={styles.label}>
                          RACER ACADEMY STUDENTS ROLL NUMBERS
                        </label>

                        <input
                          type="text"
                          value={editRollNumber}
                          onChange={(e) => setEditRollNumber(e.target.value)}
                          style={styles.input}
                        />
                        {!rollNumberSchemaReady && (
                          <span style={styles.helpText}>
                            Apply the student roll-number database migration before saving this value or auto-generating rolls.
                          </span>
                        )}
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Class
                        </label>

                        <input
                          type="text"
                          value={
                            editClassName
                          }
                          onChange={(e) =>
                            setEditClassName(
                              e.target.value
                            )
                          }
                          placeholder="Example: B.Tech CSE-AIML"
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Section
                        </label>

                        <input
                          type="text"
                          value={
                            editSection
                          }
                          onChange={(e) =>
                            setEditSection(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Blood Group
                        </label>

                        <select
                          value={
                            editBloodGroup
                          }
                          onChange={(e) =>
                            setEditBloodGroup(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        >
                          <option value="">
                            Select Blood Group
                          </option>

                          <option value="A+">
                            A+
                          </option>

                          <option value="A-">
                            A-
                          </option>

                          <option value="B+">
                            B+
                          </option>

                          <option value="B-">
                            B-
                          </option>

                          <option value="AB+">
                            AB+
                          </option>

                          <option value="AB-">
                            AB-
                          </option>

                          <option value="O+">
                            O+
                          </option>

                          <option value="O-">
                            O-
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                      Address Details
                    </h3>

                    <div
                      style={
                        styles.formGrid
                      }
                    >
                      <div
                        style={
                          styles.field
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          City
                        </label>

                        <input
                          type="text"
                          value={
                            editCity
                          }
                          onChange={(e) =>
                            setEditCity(
                              e.target.value
                            )
                          }
                          style={
                            styles.input
                          }
                        />
                      </div>

                      <div
                        style={
                          styles.fullWidthField
                        }
                      >
                        <label
                          style={
                            styles.label
                          }
                        >
                          Complete Address
                        </label>

                        <textarea
                          value={
                            editAddress
                          }
                          onChange={(e) =>
                            setEditAddress(
                              e.target.value
                            )
                          }
                          rows={4}
                          style={
                            styles.textarea
                          }
                          placeholder="Enter complete address"
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    style={
                      styles.formSection
                    }
                  >
                    <h3
                      style={
                        styles.formSectionTitle
                      }
                    >
                       Other Information
                    </h3>

                    <div
                      style={
                        styles.fullWidthField
                      }
                    >
                      <label
                        style={
                          styles.label
                        }
                      >
                        Profile Image URL
                      </label>

                      <input
                        type="url"
                        value={
                          editProfileImageUrl
                        }
                        onChange={(e) =>
                          setEditProfileImageUrl(
                            e.target.value
                          )
                        }
                        style={
                          styles.input
                        }
                        placeholder="https://..."
                      />
                    </div>

                    <div
                      style={
                        styles.notesField
                      }
                    >
                      <label
                        style={
                          styles.label
                        }
                      >
                        Notes
                      </label>

                      <textarea
                        value={
                          editNotes
                        }
                        onChange={(e) =>
                          setEditNotes(
                            e.target.value
                          )
                        }
                        rows={4}
                        style={
                          styles.textarea
                        }
                        placeholder="Additional notes about the student"
                      />
                    </div>
                  </div>
                </div>

                <div
                  style={
                    styles.modalFooter
                  }
                >
                  <button
                    type="button"
                    onClick={closeEdit}
                    disabled={saving}
                    style={
                      styles.cancelButton
                    }
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      ...styles.saveButton,
                      opacity:
                        saving
                          ? 0.6
                          : 1,
                    }}
                  >
                    {saving
                      ? " Saving..."
                      : "Save Complete Profile"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <footer style={styles.footer}>
          <strong>
            Attendance Portal
          </strong>

          <span>
            Students Management - 2026
          </span>
        </footer>
      </div>

      <style jsx global>{`
        html,
        body {
          width: 100%;
          max-width: 100%;
          margin: 0;
          padding: 0;
          overflow-x: hidden !important;
        }

        *,
        *::before,
        *::after {
          box-sizing: border-box;
        }

        button,
        input,
        select,
        textarea {
          max-width: 100%;
        }

        .students-management-page {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          overflow-x: hidden !important;
        }

        .students-management-container {
          width: 100% !important;
          max-width: 1200px !important;
          min-width: 0 !important;
        }

        .students-management-page h1,
        .students-management-page h2,
        .students-management-page h3,
        .students-management-page p,
        .students-management-page span,
        .students-management-page label,
        .students-management-page strong {
          max-width: 100%;
        }

        .students-management-page
          .students-header
          > div:first-child {
          min-width: 0;
        }

        .students-management-page
          .students-header-buttons
          button {
          max-width: 100%;
        }

        .students-management-page
          .students-card-header
          > * {
          min-width: 0;
        }

        .students-management-page
          .formGrid
          > * {
          min-width: 0;
        }

        .students-management-page
          .formSection {
          overflow: hidden;
        }

        .students-management-page
          input,
        .students-management-page
          select,
        .students-management-page
          textarea {
          min-width: 0 !important;
        }

        .students-management-page
          textarea,
        .students-management-page
          input[type="url"],
        .students-management-page
          input[type="email"] {
          overflow-wrap: anywhere;
        }

        .students-management-page
          .students-table-wrapper {
          width: 100% !important;
          max-width: 100% !important;
          overflow-x: auto !important;
          overflow-y: hidden !important;
          -webkit-overflow-scrolling: touch;
        }

        .students-management-page
          .students-modal-overlay {
          overflow-x: hidden !important;
          overflow-y: auto !important;
        }

        .students-management-page
          .students-modal {
          min-width: 0 !important;
          width: 100% !important;
        }

        @media (max-width: 900px) {
          .students-management-page {
            padding: 14px !important;
          }

          .students-management-page
            .students-header {
            padding: 17px !important;
            gap: 14px !important;
          }

          .students-management-page
            .students-header
            > div:first-child {
            width: 100%;
            flex: 1 1 100% !important;
          }

          .students-management-page
            .students-header-buttons {
            width: 100%;
            display: grid !important;
            grid-template-columns:
              repeat(3, minmax(0, 1fr));
            gap: 8px !important;
          }

          .students-management-page
            .students-header-buttons
            button {
            width: 100%;
            min-width: 0;
            white-space: normal !important;
            padding: 10px 8px !important;
            line-height: 1.25;
          }

          .students-management-page
            .summaryCard {
            width: 100%;
          }

          .students-management-page
            .card {
            padding: 19px !important;
          }

          .students-management-page
            .students-card-header {
            align-items: flex-start !important;
          }

          .students-management-page
            .students-card-header
            > div:nth-child(2) {
            flex: 1 1 250px !important;
          }

          .students-management-page
            .students-card-header
            button {
            margin-left: auto;
          }

          .students-management-page
            .formGrid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr)) !important;
          }

          .students-management-page
            .modalOverlay {
            padding: 14px !important;
          }

          .students-management-page
            .students-modal {
            max-width: 700px !important;
            max-height: 94vh !important;
          }
        }

        @media (max-width: 640px) {
          .students-management-page {
            padding: 10px !important;
          }

          .students-management-page
            .students-header {
            border-radius: 15px !important;
            padding: 15px !important;
            margin-bottom: 14px !important;
          }

          .students-management-page
            .students-header
            > div:first-child {
            gap: 10px !important;
          }

          .students-management-page
            .students-header
            .iconBox {
            width: 46px !important;
            height: 46px !important;
            min-width: 46px !important;
            font-size: 23px !important;
            border-radius: 12px !important;
          }

          .students-management-page
            .students-header
            h1 {
            font-size: 21px !important;
            line-height: 1.2 !important;
          }

          .students-management-page
            .students-header
            p {
            font-size: 11px !important;
          }

          .students-management-page
            .students-header-buttons {
            grid-template-columns: 1fr !important;
          }

          .students-management-page
            .students-header-buttons
            button {
            min-height: 42px;
          }

          .students-management-page
            .summaryCard {
            padding: 15px !important;
            border-radius: 15px !important;
            margin-bottom: 14px !important;
          }

          .students-management-page
            .summaryIcon {
            width: 48px !important;
            height: 48px !important;
            min-width: 48px !important;
            font-size: 24px !important;
          }

          .students-management-page
            .summaryLabel {
            font-size: 11px !important;
          }

          .students-management-page
            .summaryNumber {
            font-size: 25px !important;
          }

          .students-management-page
            .card {
            padding: 14px !important;
            border-radius: 16px !important;
            margin-bottom: 14px !important;
          }

          .students-management-page
            .students-card-header {
            gap: 10px !important;
            margin-bottom: 15px !important;
          }

          .students-management-page
            .students-card-header
            .cardIcon {
            width: 42px !important;
            height: 42px !important;
            min-width: 42px !important;
            font-size: 21px !important;
          }

          .students-management-page
            .students-card-header
            > div:nth-child(2) {
            flex: 1 1 calc(100% - 55px) !important;
          }

          .students-management-page
            .sectionTitle {
            font-size: 18px !important;
          }

          .students-management-page
            .sectionSubtitle {
            font-size: 11px !important;
          }

          .students-management-page
            .students-card-header
            > button {
            width: 100%;
            margin-left: 0 !important;
            padding: 11px 14px !important;
          }

          .students-management-page
            .formGrid {
            grid-template-columns:
              minmax(0, 1fr) !important;
            gap: 12px !important;
          }

          .students-management-page
            .formSection {
            padding: 13px !important;
            border-radius: 13px !important;
          }

          .students-management-page
            .formSectionTitle {
            font-size: 14px !important;
            margin-bottom: 12px !important;
          }

          .students-management-page
            .label {
            font-size: 12px !important;
          }

          .students-management-page
            .input,
          .students-management-page
            .textarea {
            font-size: 14px !important;
            padding: 10px 11px !important;
          }

          .students-management-page
            .modalOverlay {
            align-items: flex-start !important;
            justify-content: center !important;
            padding: 8px !important;
          }

          .students-management-page
            .students-modal {
            width: 100% !important;
            max-width: 100% !important;
            max-height: calc(100vh - 16px) !important;
            border-radius: 15px !important;
          }

          .students-management-page
            .modalHeader {
            padding: 14px !important;
            gap: 10px !important;
          }

          .students-management-page
            .modalTitle {
            font-size: 18px !important;
          }

          .students-management-page
            .modalSubtitle {
            font-size: 11px !important;
          }

          .students-management-page
            .modalBody {
            padding: 12px !important;
            gap: 12px !important;
          }

          .students-management-page
            .loginReadyBox {
            padding: 12px !important;
            font-size: 12px;
          }

          .students-management-page
            .modalFooter {
            padding: 12px !important;
            display: grid !important;
            grid-template-columns:
              1fr !important;
            gap: 8px !important;
          }

          .students-management-page
            .modalFooter
            button {
            width: 100%;
            min-height: 42px;
            white-space: normal !important;
          }

          .students-management-page
            .empty {
            padding: 35px 12px !important;
          }

          .students-management-page
            .loading {
            padding: 35px 12px !important;
          }

          .students-management-page
            .footer {
            padding: 20px 5px 8px !important;
            flex-direction: column !important;
          }
        }

        @media (max-width: 430px) {
          .students-management-page {
            padding: 7px !important;
          }

          .students-management-page
            .students-header {
            padding: 13px !important;
            border-radius: 13px !important;
          }

          .students-management-page
            .students-header
            h1 {
            font-size: 19px !important;
          }

          .students-management-page
            .students-header
            p {
            font-size: 10px !important;
          }

          .students-management-page
            .summaryCard {
            padding: 13px !important;
          }

          .students-management-page
            .card {
            padding: 11px !important;
            border-radius: 14px !important;
          }

          .students-management-page
            .cardHeader {
            gap: 8px !important;
          }

          .students-management-page
            .cardIcon {
            width: 38px !important;
            height: 38px !important;
            min-width: 38px !important;
            font-size: 19px !important;
          }

          .students-management-page
            .sectionTitle {
            font-size: 17px !important;
          }

          .students-management-page
            .sectionSubtitle {
            font-size: 10px !important;
          }

          .students-management-page
            .addButton {
            font-size: 12px !important;
          }

          .students-management-page
            .students-table-wrapper {
            border-radius: 10px !important;
          }

          .students-management-page
            .table {
            min-width: 760px !important;
          }

          .students-management-page
            .th {
            padding: 11px 10px !important;
            font-size: 11px !important;
          }

          .students-management-page
            .td {
            padding: 11px 10px !important;
            font-size: 12px !important;
          }

          .students-management-page
            .editButton,
          .students-management-page
            .deleteButton {
            padding: 8px 10px !important;
            font-size: 11px !important;
          }

          .students-management-page
            .modalOverlay {
            padding: 5px !important;
          }

          .students-management-page
            .students-modal {
            max-height: calc(100vh - 10px) !important;
            border-radius: 13px !important;
          }

          .students-management-page
            .modalHeader {
            padding: 12px !important;
          }

          .students-management-page
            .modalBody {
            padding: 10px !important;
          }

          .students-management-page
            .formSection {
            padding: 11px !important;
          }

          .students-management-page
            .formSectionTitle {
            font-size: 13px !important;
          }
        }

        @media (max-width: 360px) {
          .students-management-page {
            padding: 5px !important;
          }

          .students-management-page
            .students-header {
            padding: 11px !important;
          }

          .students-management-page
            .students-header
            h1 {
            font-size: 18px !important;
          }

          .students-management-page
            .students-header
            .iconBox {
            width: 40px !important;
            height: 40px !important;
            min-width: 40px !important;
            font-size: 20px !important;
          }

          .students-management-page
            .summaryCard {
            padding: 11px !important;
            gap: 10px !important;
          }

          .students-management-page
            .summaryIcon {
            width: 42px !important;
            height: 42px !important;
            min-width: 42px !important;
            font-size: 21px !important;
          }

          .students-management-page
            .summaryNumber {
            font-size: 23px !important;
          }

          .students-management-page
            .card {
            padding: 9px !important;
          }

          .students-management-page
            .students-card-header
            .cardIcon {
            width: 35px !important;
            height: 35px !important;
            min-width: 35px !important;
            font-size: 17px !important;
          }

          .students-management-page
            .sectionTitle {
            font-size: 16px !important;
          }

          .students-management-page
            .sectionSubtitle {
            font-size: 9px !important;
          }

          .students-management-page
            .students-header-buttons
            button {
            font-size: 11px !important;
            padding: 9px 7px !important;
          }

          .students-management-page
            .modalTitle {
            font-size: 16px !important;
          }

          .students-management-page
            .modalSubtitle {
            font-size: 10px !important;
          }

          .students-management-page
            .closeButton {
            width: 32px !important;
            height: 32px !important;
            min-width: 32px !important;
          }

          .students-management-page
            .formSectionTitle {
            font-size: 12px !important;
          }

          .students-management-page
            .label {
            font-size: 11px !important;
          }

          .students-management-page
            .input,
          .students-management-page
            .textarea {
            font-size: 13px !important;
          }
        }
      `}</style>
      {statusStudent && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#0008", display: "grid", placeItems: "center", padding: 16 }}>
          <form role="dialog" aria-modal="true" aria-labelledby="student-status-date-title" onSubmit={(event) => { event.preventDefault(); void toggleStudentStatus(statusStudent); }} style={{ width: "min(100%, 380px)", background: "white", color: "#172033", borderRadius: 16, padding: 24, display: "grid", gap: 14, boxShadow: "0 12px 40px #0003" }}>
            <h2 id="student-status-date-title" style={{ margin: 0, fontSize: 20 }}>{statusStudent.is_active ? "Deactivate student" : "Re-admit student"}</h2>
            <p style={{ margin: 0 }}>{statusStudent.student_name || "Student"}</p>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>{statusStudent.is_active ? "Deactivation date" : "Re-admission date"}
              <input ref={statusDateInput} required type="date" value={statusDate} max={new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date())} onClick={(event) => { try { event.currentTarget.showPicker?.(); } catch { /* Native picker remains available. */ } }} onChange={(event) => setStatusDate(event.target.value)} style={{ padding: 10, border: "1px solid #94a3b8", borderRadius: 8, colorScheme: "light" }} />
            </label>
            {error && <p role="alert" style={{ color: "#991b1b", margin: 0 }}>{error}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" disabled={statusUpdatingId !== null} onClick={() => setStatusStudent(null)} style={{ padding: "8px 14px" }}>Cancel</button>
              <button type="submit" disabled={statusUpdatingId !== null} style={{ padding: "8px 14px", borderRadius: 8, background: "#1d4ed8", color: "white" }}>{statusUpdatingId !== null ? "Saving..." : "Apply"}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

const styles: {
  [key: string]: React.CSSProperties;
} = {
  page: {
    minHeight: "100vh",
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    overflowX: "hidden",
    background:
      "linear-gradient(135deg, #eef2ff, #f8fafc, #eff6ff)",
    padding: "20px",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  container: {
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    boxSizing: "border-box",
    minWidth: 0,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  header: {
    width: "100%",
    boxSizing: "border-box",
    background: "white",
    borderRadius: "18px",
    padding: "18px 20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "15px",
    flexWrap: "wrap",
    boxShadow:
      "0 8px 25px rgba(15, 23, 42, 0.08)",
    marginBottom: "20px",
    minWidth: 0,
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: "13px",
    minWidth: 0,
    flex: "1 1 300px",
  },

  headerText: {
    minWidth: 0,
    flex: 1,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  iconBox: {
    width: "55px",
    height: "55px",
    minWidth: "55px",
    borderRadius: "15px",
    background:
      "linear-gradient(135deg, #2563eb, #7c3aed)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "28px",
    flexShrink: 0,
  },

  title: {
    margin: 0,
    color: "#172554",
    fontSize: "26px",
    fontWeight: "800",
    lineHeight: 1.2,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  subtitle: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "13px",
    lineHeight: 1.4,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  headerButtons: {
    display: "flex",
    gap: "9px",
    flexWrap: "wrap",
    flexShrink: 0,
    minWidth: 0,
  },

  dashboardButton: {
    border: "none",
    background: "#1e3a8a",
    color: "white",
    padding: "11px 15px",
    borderRadius: "10px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  settingsButton: {
    border: "none",
    background: "#475569",
    color: "white",
    padding: "11px 15px",
    borderRadius: "10px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  logoutButton: {
    border: "none",
    background: "#dc2626",
    color: "white",
    padding: "11px 15px",
    borderRadius: "10px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  error: {
    width: "100%",
    boxSizing: "border-box",
    background: "#fee2e2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    padding: "14px 16px",
    borderRadius: "12px",
    marginBottom: "20px",
    fontWeight: "700",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  success: {
    width: "100%",
    boxSizing: "border-box",
    background: "#dcfce7",
    color: "#166534",
    border: "1px solid #86efac",
    padding: "14px 16px",
    borderRadius: "12px",
    marginBottom: "20px",
    fontWeight: "700",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  summaryCard: {
    width: "100%",
    boxSizing: "border-box",
    background: "white",
    borderRadius: "18px",
    padding: "20px",
    display: "flex",
    alignItems: "center",
    gap: "15px",
    boxShadow:
      "0 8px 25px rgba(15, 23, 42, 0.07)",
    marginBottom: "20px",
    minWidth: 0,
  },

  summaryIcon: {
    width: "58px",
    height: "58px",
    minWidth: "58px",
    borderRadius: "15px",
    background: "#eff6ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "29px",
    flexShrink: 0,
  },

  summaryText: {
    minWidth: 0,
    flex: 1,
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  summaryLabel: {
    margin: 0,
    color: "#64748b",
    fontSize: "13px",
    fontWeight: "700",
    lineHeight: 1.4,
    whiteSpace: "normal",
  },

  summaryNumber: {
    margin: "3px 0 0",
    color: "#172554",
    fontSize: "28px",
    fontWeight: "800",
    lineHeight: 1.2,
  },

  card: {
    width: "100%",
    boxSizing: "border-box",
    background: "white",
    borderRadius: "20px",
    padding: "25px",
    marginBottom: "20px",
    boxShadow:
      "0 8px 25px rgba(15, 23, 42, 0.07)",
    minWidth: 0,
  },

  cardHeader: {
    display: "flex",
    alignItems: "center",
    gap: "13px",
    marginBottom: "20px",
    minWidth: 0,
    flexWrap: "wrap",
  },

  cardIcon: {
    width: "48px",
    height: "48px",
    minWidth: "48px",
    borderRadius: "14px",
    background: "#eff6ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "24px",
    flexShrink: 0,
  },

  cardHeaderText: {
    minWidth: 0,
    flex: "1 1 300px",
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  sectionTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "21px",
    fontWeight: "800",
    lineHeight: 1.3,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  sectionSubtitle: {
    margin: "4px 0 0",
    color: "#64748b",
    fontSize: "13px",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  addButton: {
    border: "none",
    background:
      "linear-gradient(135deg, #16a34a, #15803d)",
    color: "white",
    padding: "11px 17px",
    borderRadius: "10px",
    fontWeight: "800",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
    boxShadow:
      "0 5px 14px rgba(22, 163, 74, 0.2)",
  },

  emptyAddButton: {
    border: "none",
    background:
      "linear-gradient(135deg, #2563eb, #4f46e5)",
    color: "white",
    padding: "11px 17px",
    borderRadius: "10px",
    fontWeight: "800",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },

  tableWrapper: {
    width: "100%",
    maxWidth: "100%",
    overflow: "hidden",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    WebkitOverflowScrolling: "touch",
  },

  table: {
    width: "100%",
    borderCollapse: "collapse",
    minWidth: 0,
    tableLayout: "fixed",
  },

  th: {
    textAlign: "left",
    padding: "14px",
    background: "#f8fafc",
    color: "#334155",
    fontSize: "13px",
    fontWeight: "800",
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  td: {
    padding: "15px 14px",
    color: "#475569",
    fontSize: "14px",
    borderBottom: "1px solid #f1f5f9",
    whiteSpace: "normal",
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  idBadge: {
    display: "inline-block",
    background: "#dbeafe",
    color: "#1d4ed8",
    padding: "6px 9px",
    borderRadius: "8px",
    fontSize: "12px",
    fontWeight: "800",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  studentName: {
    color: "#172554",
    fontWeight: "800",
    whiteSpace: "normal",
    wordBreak: "normal",
    overflowWrap: "normal",
    lineHeight: 1.4,
  },

  actionButtons: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    minWidth: 0,
  },

  editButton: {
    border: "none",
    background: "#2563eb",
    color: "white",
    padding: "9px 12px",
    borderRadius: "8px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  deleteButton: {
    border: "none",
    background: "#dc2626",
    color: "white",
    padding: "9px 12px",
    borderRadius: "8px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  loading: {
    textAlign: "center",
    padding: "50px 20px",
    color: "#64748b",
    fontWeight: "700",
    lineHeight: 1.5,
    whiteSpace: "normal",
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  empty: {
    textAlign: "center",
    padding: "50px 20px",
  },

  emptyIcon: {
    fontSize: "45px",
    marginBottom: "10px",
  },

  emptyTitle: {
    margin: 0,
    color: "#172554",
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  emptyText: {
    color: "#64748b",
    fontSize: "14px",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  modalOverlay: {
    position: "fixed",
    inset: 0,
    width: "100%",
    height: "100%",
    background:
      "rgba(15, 23, 42, 0.55)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
    boxSizing: "border-box",
    zIndex: 1000,
    overflow: "auto",
  },

  modal: {
    width: "100%",
    maxWidth: "700px",
    maxHeight: "92vh",
    background: "white",
    borderRadius: "20px",
    boxShadow:
      "0 25px 60px rgba(15, 23, 42, 0.25)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    minWidth: 0,
  },

  modalHeader: {
    flexShrink: 0,
    padding: "20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "15px",
    borderBottom:
      "1px solid #e2e8f0",
    background: "white",
    minWidth: 0,
  },

  modalHeaderText: {
    minWidth: 0,
    flex: 1,
    wordBreak: "normal",
    overflowWrap: "normal",
  },

  modalTitle: {
    margin: 0,
    color: "#172554",
    fontSize: "21px",
    fontWeight: "800",
    lineHeight: 1.3,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  modalSubtitle: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "13px",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  closeButton: {
    border: "none",
    background: "#f1f5f9",
    color: "#475569",
    width: "35px",
    height: "35px",
    minWidth: "35px",
    borderRadius: "9px",
    cursor: "pointer",
    fontWeight: "800",
    flexShrink: 0,
  },

  modalForm: {
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    flex: 1,
    minWidth: 0,
  },

  modalBody: {
    padding: "20px",
    display: "grid",
    gap: "18px",
    overflowY: "auto",
    overflowX: "hidden",
    flex: 1,
    minHeight: 0,
    minWidth: 0,
  },

  loginReadyBox: {
    background:
      "linear-gradient(135deg, #eff6ff, #eef2ff)",
    border:
      "1px solid #bfdbfe",
    borderRadius: "14px",
    padding: "15px",
    color: "#1e3a8a",
  },

  formSection: {
    background: "#f8fafc",
    border:
      "1px solid #e2e8f0",
    borderRadius: "15px",
    padding: "17px",
    minWidth: 0,
    boxSizing: "border-box",
  },

  formSectionTitle: {
    margin: "0 0 15px",
    color: "#172554",
    fontSize: "16px",
    fontWeight: "800",
    lineHeight: 1.4,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  formGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit, minmax(min(230px, 100%), 1fr))",
    gap: "15px",
    minWidth: 0,
  },

  field: {
    minWidth: 0,
    width: "100%",
  },

  fullWidthField: {
    width: "100%",
    minWidth: 0,
    gridColumn: "1 / -1",
  },

  notesField: {
    width: "100%",
    minWidth: 0,
    marginTop: "15px",
  },

  label: {
    display: "block",
    marginBottom: "7px",
    color: "#334155",
    fontSize: "13px",
    fontWeight: "700",
    lineHeight: 1.4,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  input: {
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    border:
      "1px solid #cbd5e1",
    borderRadius: "10px",
    padding: "11px 12px",
    fontSize: "14px",
    color: "#111827",
    background: "white",
    outline: "none",
    minWidth: 0,
  },

  textarea: {
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    border:
      "1px solid #cbd5e1",
    borderRadius: "10px",
    padding: "11px 12px",
    fontSize: "14px",
    color: "#111827",
    background: "white",
    outline: "none",
    resize: "vertical",
    fontFamily:
      "Arial, Helvetica, sans-serif",
    lineHeight: 1.5,
    minWidth: 0,
  },

  helpText: {
    margin: "5px 0 0",
    color: "#64748b",
    fontSize: "11px",
    lineHeight: 1.4,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },

  modalFooter: {
    flexShrink: 0,
    padding: "16px 20px",
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    borderTop:
      "1px solid #e2e8f0",
    background: "white",
    flexWrap: "wrap",
  },

  cancelButton: {
    border:
      "1px solid #cbd5e1",
    background: "#f8fafc",
    color: "#334155",
    padding: "11px 17px",
    borderRadius: "9px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  saveButton: {
    border: "none",
    background:
      "linear-gradient(135deg, #2563eb, #4f46e5)",
    color: "white",
    padding: "11px 17px",
    borderRadius: "9px",
    fontWeight: "700",
    cursor: "pointer",
    whiteSpace: "nowrap",
    wordBreak: "normal",
  },

  footer: {
    padding: "25px 10px 10px",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    color: "#64748b",
    fontSize: "12px",
    textAlign: "center",
    lineHeight: 1.5,
    wordBreak: "normal",
    overflowWrap: "normal",
    whiteSpace: "normal",
  },
};








