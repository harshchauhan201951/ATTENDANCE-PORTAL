"use client";

import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type LoginType = "student" | "teacher";
type FeeMedium = "Hindi Medium" | "English Medium";
type FeeDuration = "one-hour" | "one-half-hour";

type AcademyProfile = {
  academy_name: string;
  tagline: string;
  about_text: string;
  classes_text: string;
  facilities_text: string;
  timings_text: string;
  faculty_text: string;
  achievements_text: string;
  why_choose_us: string;
  rules_text: string;
  contact_text: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  admission_text: string;
  gallery_text: string;
};

type AcademyFee = {
  id: number;
  class_name: string;
  subject_name: string;
  fee_amount: number;
  fee_period: string;
  description: string;
};

type AcademyFacility = {
  id: number;
  title: string;
  description: string;
  icon: string;
};

type AcademyTiming = {
  id: number;
  title: string;
  days: string;
  start_time: string;
  end_time: string;
  description: string;
};

type AcademyFaculty = {
  id: number;
  teacher_name: string;
  subject: string;
  qualification: string;
  experience: string;
  photo_url: string;
  description: string;
};

type AcademyAnnouncement = {
  id: number;
  title: string;
  content: string;
  announcement_date: string;
};

type InfoModal =
  | "fees"
  | "classes"
  | "timings"
  | "facilities"
  | "faculty"
  | "achievements"
  | "rules"
  | "gallery"
  | "contact"
  | "about"
  | null;

const defaultAcademyProfile: AcademyProfile = {
  academy_name: "RACER ACADEMY",
  tagline: "Learn · Grow · Achieve",

  about_text:
    "Welcome to RACER ACADEMY. We provide focused academic support and tuition for students from Nursery to Class 10. We focus on concept clarity, regular practice, doubt solving, discipline and individual attention so every child can learn with confidence.",

  classes_text:
    "Nursery to Class 10\nHindi Medium · English Medium\nSubjects: Hindi, English, Mathematics, Science, Social Science and General Knowledge.\nRegular practice, doubt solving, revision and tests.",

  facilities_text:
    " ·  Child-friendly learning environment\n ·  Individual attention\n ·  Regular tests and revision\n ·  Doubt-solving support\n ·  Homework and practice guidance\n ·  Progress monitoring\n ·  Parent-friendly academic communication",

  timings_text:
    "Monday-Saturday\nHindi: 04:00 PM - 05:00 PM\nEnglish: 05:00 PM - 06:00 PM\nMathematics: 06:00 PM - 07:00 PM\nAdditional 1.5-hour subject sessions can be arranged at 50% additional fee.",

  faculty_text:
    "Dedicated, experienced and supportive faculty focused on concept clarity, regular practice, student confidence and individual progress.",

  achievements_text:
    "Our students have achieved good academic improvement and strong results after studying at RACER ACADEMY. We focus on helping every child improve concepts, confidence, discipline and performance.",

  why_choose_us:
    "We do not run after fees or profit; we run after the child and the child's learning. Our focus is teaching, concept clarity, personal attention, regular practice and real academic improvement.",

  rules_text:
    "Every student has the right to ask questions freely and without hesitation. Students are encouraged to clear every doubt. Classes are conducted in a quiet, disciplined environment without unnecessary noise or activities. Students should attend regularly, respect teachers and complete assigned work.",

  contact_text:
    "Use the phone, WhatsApp, email and contact links below for admission enquiries, batch details and academic guidance.",

  address: "",
  phone: "",
  whatsapp: "",
  email: "",

  admission_text:
    "Admissions are open for Nursery to Class 10. Contact the academy for available batches, subjects, medium and fee details. Email, phone number, WhatsApp and teacher contact details can be updated below.",

  gallery_text:
    "Child-friendly academy environment, classroom learning, practice sessions, student activities and academic growth moments.",
};

const defaultGalleryImages = [
  {
    src: "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=80",
    title: "Learning Environment",
  },
  {
    src: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=80",
    title: "Students Learning",
  },
  {
    src: "https://images.unsplash.com/photo-1529390079861-591de354faf5?auto=format&fit=crop&w=1200&q=80",
    title: "Academic Growth",
  },
];

const defaultSubjects = [
  "Hindi",
  "English",
  "Mathematics",
  "Science",
  "Social Science",
  "General Knowledge",
];

const defaultClassNames = [
  "Nursery",
  "LKG",
  "UKG",
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
];

const defaultMediums: FeeMedium[] = [
  "Hindi Medium",
  "English Medium",
];

function getDefaultFeeAmount(
  className: string,
  medium: FeeMedium
) {
  if (
    className === "Nursery" ||
    className === "LKG" ||
    className === "UKG"
  ) {
    return 200;
  }

  const classNumber = Number(className.replace("Class ", ""));

  if (classNumber >= 1 && classNumber <= 5) {
    return medium === "English Medium" ? 220 : 200;
  }

  if (classNumber >= 6 && classNumber <= 8) {
    return medium === "English Medium" ? 270 : 250;
  }

  if (classNumber >= 9 && classNumber <= 10) {
    return medium === "English Medium" ? 350 : 300;
  }

  return 200;
}

const defaultAcademyFees: AcademyFee[] = defaultClassNames.flatMap(
  (className, classIndex) =>
    defaultMediums.flatMap(
      (medium, mediumIndex) =>
        defaultSubjects.map(
          (subject, subjectIndex) => ({
            id:
              100000 +
              classIndex * 1000 +
              mediumIndex * 100 +
              subjectIndex,

            class_name: `${className} - ${medium}`,

            subject_name: subject,

            fee_amount: getDefaultFeeAmount(
              className,
              medium
            ),

            fee_period: "Monthly",

            description:
              "Per subject  ·  1 hour session  ·  1.5 hour session available at 50% additional fee  ·  No admission fee  ·  No yearly charge",
          })
        )
    )
);

const defaultFacilities: AcademyFacility[] = [
  {
    id: 1,
    title: "Child-Friendly Learning Environment",
    description:
      "Safe, positive and comfortable atmosphere for students.",
    icon: "",
  },
  {
    id: 2,
    title: "Individual Attention",
    description:
      "Focused support according to each student's learning needs.",
    icon: "Teacher ",
  },
  {
    id: 3,
    title: "Regular Tests & Revision",
    description:
      "Regular practice, tests and revision to strengthen concepts.",
    icon: "📝",
  },
  {
    id: 4,
    title: "Doubt Solving",
    description:
      "Students can ask questions freely and clear doubts without hesitation.",
    icon: "💡",
  },
  {
    id: 5,
    title: "Homework & Practice Support",
    description:
      "Guidance for homework, practice and daily improvement.",
    icon: "📚",
  },
  {
    id: 6,
    title: "Quiet & Disciplined Classes",
    description:
      "Focused classes without unnecessary noise or activities.",
    icon: "🤫",
  },
];

const defaultTimings: AcademyTiming[] = [
  {
    id: 1,
    title: "HINDI",
    days: "MONDAY-SATURDAY",
    start_time: "04:00 PM",
    end_time: "05:00 PM",
    description:
      "1 hour session  ·  Monthly  ·  1.5 hour session available at 50% additional fee.",
  },
  {
    id: 2,
    title: "ENGLISH",
    days: "MONDAY-SATURDAY",
    start_time: "05:00 PM",
    end_time: "06:00 PM",
    description:
      "1 hour session  ·  Monthly  ·  1.5 hour session available at 50% additional fee.",
  },
  {
    id: 3,
    title: "MATHEMATICS",
    days: "MONDAY-SATURDAY",
    start_time: "06:00 PM",
    end_time: "07:00 PM",
    description:
      "1 hour session  ·  Monthly  ·  1.5 hour session available at 50% additional fee.",
  },
];

const defaultFaculty: AcademyFaculty[] = [
  {
    id: 1,
    teacher_name: "Experienced Faculty Team",
    subject: "Academic Support",
    qualification:
      "Qualified & Supportive Teaching Team",
    experience: "Focused on student progress",
    photo_url: defaultGalleryImages[0].src,
    description:
      "Good, experienced and supportive faculty focused on concept clarity, regular practice, confidence and individual attention.",
  },
];

function getClassNameFromFee(
  fee: AcademyFee
) {
  const rawClassName = (
    fee.class_name || ""
  ).trim();

  for (const className of defaultClassNames) {
    if (
      rawClassName === className ||
      rawClassName.startsWith(
        `${className} - `
      )
    ) {
      return className;
    }
  }

  return rawClassName
    .replace(/\s*-\s*Hindi Medium/i, "")
    .replace(/\s*-\s*English Medium/i, "")
    .trim();
}

function getMediumFromFee(
  fee: AcademyFee
): FeeMedium | null {
  const value = (
    fee.class_name || ""
  ).toLowerCase();

  if (value.includes("hindi medium")) {
    return "Hindi Medium";
  }

  if (value.includes("english medium")) {
    return "English Medium";
  }

  return null;
}

function getComboFee(
  className: string,
  medium: FeeMedium
) {
  const oneSubjectFee =
    getDefaultFeeAmount(
      className,
      medium
    );

  return Math.round(
    oneSubjectFee * 2.5
  );
}

function withoutPasswordFields(value: any): any {
  if (Array.isArray(value)) return value.map(withoutPasswordFields);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !key.toLowerCase().includes("password"))
    .map(([key, nested]) => [key, withoutPasswordFields(nested)]));
}

type BuddyMood = "welcome" | "id-ready" | "password" | "checking" | "oops" | "success";

function LearningBuddy({ mood }: { mood: BuddyMood }) {
  const gradientId = `racer-buddy-${useId().replace(/:/g, "")}`;
  return (
    <svg className="learning-buddy" data-expression={mood} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <ellipse cx="60" cy="106" rx="31" ry="7" fill="#171A5C" fillOpacity=".2" />
      {mood === "checking" && <circle className="buddy-scan-ring" cx="60" cy="57" r="31" stroke="#A8F3E1" strokeWidth="2" strokeDasharray="6 6" />}
      <path d="M59 8c-14 12-24 31-24 53 0 21 11 34 26 34s26-13 26-34C87 39 75 17 59 8Z" fill={`url(#${gradientId})`} stroke="white" strokeOpacity=".88" strokeWidth="2" />
      <path d="M37 62 20 78c-3 3-1 8 3 8h16m47-24 16 16c3 3 1 8-3 8H83" fill="#63CFE5" stroke="white" strokeOpacity=".72" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 87 39 101c-2 4 0 7 4 7h12l5-13m8-8 9 14c2 4 0 7-4 7H61l-4-13" fill="#5181D8" stroke="white" strokeOpacity=".72" strokeWidth="2" strokeLinejoin="round" />
      <path d="M59 8V2m0 0c-5 0-8 4-8 8h16c0-4-3-8-8-8Z" fill="#FFD86E" stroke="white" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="61" cy="57" rx="18" ry="16" fill="#FFFDF8" />
      <ellipse className="buddy-pupil" cx="54" cy="55" rx="2.6" ry="3.6" fill="#25345F" />
      <ellipse className="buddy-pupil" cx="68" cy="55" rx="2.6" ry="3.6" fill="#25345F" />
      {mood === "success" ? <ellipse cx="61" cy="64" rx="4" ry="5" fill="#E97872" /> : <path className="buddy-mouth" d={mood === "oops" ? "M54 66c4-5 10-5 14 0" : "M54 63c4 6 10 6 14 0"} stroke="#E97872" strokeWidth="2.7" strokeLinecap="round" />}
      <ellipse cx="48" cy="61" rx="3" ry="1.8" fill="#FF9F9D" fillOpacity=".8" />
      <ellipse cx="74" cy="61" rx="3" ry="1.8" fill="#FF9F9D" fillOpacity=".8" />
      <path d="m96 23 2.3 5.7L104 31l-5.7 2.3L96 39l-2.3-5.7L88 31l5.7-2.3L96 23Z" fill="#FFE487" stroke="white" strokeOpacity=".8" />
      <path d="m25 34 1.6 3.9 3.9 1.6-3.9 1.6-1.6 3.9-1.6-3.9-3.9-1.6 3.9-1.6 1.6-3.9Z" fill="#A8F3E1" />
      {mood === "success" && <g className="buddy-thumbs-up" stroke="white" strokeWidth="1.6" strokeLinejoin="round"><path d="M89 51v-9c0-2 2-3 3-5l2-5c.5-1.3 2.5-1 2.7.5.2 1.4-.4 3.2-1 5.3h7c1.7 0 2.7 1.4 2.4 3l-1.6 9.4a3 3 0 0 1-3 2.5h-8.5c-1.7 0-3-1-3-2.7Z" fill="#32B981" /><path d="M86 43h3v10h-3a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 86 43Z" fill="#FFFDF8" /></g>}
      <defs><linearGradient id={gradientId} x1="37" y1="14" x2="84" y2="88" gradientUnits="userSpaceOnUse"><stop stopColor="#9B8BFF" /><stop offset=".55" stopColor="#6559DB" /><stop offset="1" stopColor="#414DB3" /></linearGradient></defs>
    </svg>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [sessionChecked, setSessionChecked] = useState(false);

  const [loginType, setLoginType] =
    useState<LoginType>("student");

  const [username, setUsername] = useState("STU10");
  const [password, setPassword] = useState("");
  const studentUsernamePrefix = "STU10";
  const [showPassword, setShowPassword] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [loginVerified, setLoginVerified] = useState(false);
  const [welcomeName, setWelcomeName] = useState("");
  const [error, setError] = useState("");
  const buddyMood: BuddyMood = loginVerified ? "success" : loading ? "checking" : error ? "oops" : password ? "password" : loginType === "student" && username.trim().length >= studentUsernamePrefix.length + 2 ? "id-ready" : "welcome";

  const [academy, setAcademy] =
    useState<AcademyProfile>(
      defaultAcademyProfile
    );

  const [fees, setFees] =
    useState<AcademyFee[]>(
      defaultAcademyFees
    );

  const [facilities, setFacilities] =
    useState<AcademyFacility[]>(
      defaultFacilities
    );

  const [timings, setTimings] =
    useState<AcademyTiming[]>(
      defaultTimings
    );

  const [faculty, setFaculty] =
    useState<AcademyFaculty[]>(
      defaultFaculty
    );

  const [announcements, setAnnouncements] =
    useState<AcademyAnnouncement[]>([]);

  const [activeModal, setActiveModal] =
    useState<InfoModal>(null);

  const [showAcademyInfo, setShowAcademyInfo] = useState(false);

  const [selectedMedium, setSelectedMedium] =
    useState<FeeMedium>("Hindi Medium");
  const [selectedFeeDuration, setSelectedFeeDuration] =
    useState<FeeDuration>("one-hour");

  const selectedMediumFees = useMemo(
    () =>
      fees.filter(
        (fee) =>
          getMediumFromFee(fee) ===
          selectedMedium
      ),
    [fees, selectedMedium]
  );

  useEffect(() => {
    const teacherLoggedIn =
      localStorage.getItem("teacherLoggedIn") === "true" ||
      sessionStorage.getItem("teacherLoggedIn") === "true";
    const teacherId =
      localStorage.getItem("teacherId") ||
      localStorage.getItem("teacher_id");

    if (teacherLoggedIn && teacherId) {
      router.replace("/teacher");
      return;
    }

    const studentLoggedIn =
      localStorage.getItem("studentLoggedIn") === "true" ||
      sessionStorage.getItem("studentLoggedIn") === "true";
    const studentId =
      localStorage.getItem("studentId") ||
      localStorage.getItem("attendance_student_id");

    if (studentLoggedIn && studentId) {
      router.replace("/student/dashboard");
      return;
    }

    // Remove legacy app-managed account chips. Browser password managers handle credentials.
    localStorage.removeItem("racer_saved_students");
    localStorage.removeItem("racer_saved_teachers");
    setSessionChecked(true);
  }, [router]);
  useEffect(() => {
    async function loadAcademyData() {
      try {
        const [
          profileResult,
          feesResult,
          facilitiesResult,
          timingsResult,
          facultyResult,
          announcementsResult,
        ] = await Promise.all([
          supabase
            .from("academy_profile")
            .select("*")
            .limit(1)
            .maybeSingle(),

          supabase
            .from("academy_subject_fees")
            .select(
              "id,class_name,subject_name,fee_amount,fee_period,description"
            )
            .order("display_order", {
              ascending: true,
            }),

          supabase
            .from("academy_facilities")
            .select(
              "id,title,description,icon"
            )
            .eq("is_active", true)
            .order("display_order", {
              ascending: true,
            }),

          supabase
            .from("academy_timings")
            .select(
              "id,title,days,start_time,end_time,description"
            )
            .eq("is_active", true)
            .order("display_order", {
              ascending: true,
            }),

          supabase
            .from("academy_faculty")
            .select(
              "id,teacher_name,subject,qualification,experience,photo_url,description"
            )
            .eq("is_active", true)
            .order("display_order", {
              ascending: true,
            }),

          supabase
            .from("academy_announcements")
            .select(
              "id,title,content,announcement_date"
            )
            .eq("is_active", true)
            .order("display_order", {
              ascending: true,
            }),
        ]);

        if (
          profileResult.data &&
          !profileResult.error
        ) {
          setAcademy({
            ...defaultAcademyProfile,
            ...profileResult.data,
          });
        }

        if (
          feesResult.data &&
          !feesResult.error &&
          feesResult.data.length > 0
        ) {
          const databaseFees =
            feesResult.data as AcademyFee[];

          const hasMediumData =
            databaseFees.some(
              (fee) =>
                getMediumFromFee(fee) !== null
            );

          if (hasMediumData) {
            setFees(databaseFees);
          } else {
            setFees(defaultAcademyFees);
          }
        }

        if (
          facilitiesResult.data &&
          !facilitiesResult.error &&
          facilitiesResult.data.length > 0
        ) {
          setFacilities(
            facilitiesResult.data
          );
        }

        if (
          timingsResult.data &&
          !timingsResult.error &&
          timingsResult.data.length > 0
        ) {
          setTimings(
            timingsResult.data
          );
        }

        if (
          facultyResult.data &&
          !facultyResult.error &&
          facultyResult.data.length > 0
        ) {
          setFaculty(
            facultyResult.data
          );
        }

        if (
          announcementsResult.data &&
          !announcementsResult.error
        ) {
          setAnnouncements(
            announcementsResult.data
          );
        }
      } catch (err) {
        console.error(
          "Academy profile loading error:",
          err
        );
      }
    }

    loadAcademyData();
  }, []);

  async function offerBrowserPasswordSave(
    accountType: LoginType,
    accountUsername: string,
    accountPassword: string
  ) {
    try {
      const credentialWindow = window as Window & {
        PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
      };
      const credentialContainer = navigator.credentials as CredentialsContainer & {
        store?: (credential: Credential) => Promise<Credential | null>;
      };
      if (!credentialWindow.PasswordCredential || !credentialContainer.store) return;
      const credential = new credentialWindow.PasswordCredential({
        id: accountUsername,
        password: accountPassword,
        name: `RACER ACADEMY ${accountType}`,
      });
      // The browser owns the native Save password? prompt and secure credential storage.
      await credentialContainer.store(credential);
    } catch {
      // Unsupported browsers can still offer native saving from the semantic login form.
    }
  }

  const handleLogin = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (loading) {
      return;
    }

    setError("");
    setLoginVerified(false);
    setWelcomeName("");

    const cleanUsername = username.trim();
    const cleanPassword = password;

    if (
      !cleanUsername ||
      !cleanPassword.trim()
    ) {
      setError(
        "Please enter username and password."
      );
      return;
    }

    try {
      setLoading(true);

      // =========================================================
      // STUDENT LOGIN
      // =========================================================

      if (loginType === "student") {
        const {
          data,
          error: loginError,
        } = await supabase.rpc(
          "student_login",
          {
            p_username:
              cleanUsername,
            p_password:
              cleanPassword,
          }
        );

        if (loginError) {
          console.error(
            "Student login RPC error:",
            loginError
          );

          setError(
            `Student Login Error: ${loginError.message}`
          );
          return;
        }

        if (
          !data ||
          !Array.isArray(data) ||
          data.length === 0
        ) {
          setError(
            "Student Login Error: Invalid username or password."
          );
          return;
        }

        const userData = data[0];

        const secureSessionResponse = await fetch("/api/student/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: cleanUsername, password: cleanPassword }),
        });
        const secureSessionResult = await secureSessionResponse.json().catch(() => null);
        if (!secureSessionResponse.ok || !secureSessionResult?.success) {
          setError(secureSessionResult?.error || "Secure student sign-in could not be started. Please try again.");
          return;
        }

        void offerBrowserPasswordSave("student", cleanUsername, cleanPassword);

        const currentStudentId =
          Number(userData.id);

        if (
          Number.isInteger(
            currentStudentId
          ) &&
          currentStudentId > 0
        ) {
          if (!secureSessionResult?.activityRecorded) {
            const { error: activityError } = await supabase
              .from("student_login_activity")
              .insert({ student_id: currentStudentId, login_at: new Date().toISOString() });
            if (activityError) console.error("Student login activity error:", activityError);
          }

          void fetch("/api/teacher/notifications/ingest", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              eventType: "student_login",
              studentId: currentStudentId,
              deviceType: /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
            }),
          }).catch((notificationError) => console.error("Teacher student-login notification error:", notificationError));
        }

        const safeUserData = withoutPasswordFields(userData);
        localStorage.setItem(
          "racer_academy_student",
          JSON.stringify(safeUserData)
        );

        localStorage.setItem(
          "student",
          JSON.stringify(safeUserData)
        );

        localStorage.setItem(
          "studentLoggedIn",
          "true"
        );

        localStorage.setItem(
          "studentId",
          String(
            userData.id || ""
          )
        );

        localStorage.setItem(
          "studentName",
          userData.student_name ||
            "Student"
        );

        localStorage.setItem(
          "student_name",
          userData.student_name ||
            "Student"
        );

        setWelcomeName(String(userData.student_name || "Student").trim());

        localStorage.setItem(
          "student_username",
          userData.student_username ||
            ""
        );

        localStorage.setItem(
          "studentUsername",
          userData.student_username ||
            ""
        );

        setLoginVerified(true);
        await new Promise((resolve) => window.setTimeout(resolve, 2400));
        setPassword("");
        router.push(
          "/student/dashboard"
        );

        return;
      }

      // =========================================================
      // TEACHER LOGIN
      // =========================================================

      console.log(
        "Starting teacher login:",
        cleanUsername
      );

      const {
        data: teacherData,
        error: teacherLoginError,
      } = await supabase.rpc(
        "teacher_login",
        {
          p_username:
            cleanUsername,
          p_password:
            cleanPassword,
        }
      );

      console.log(
        "Teacher RPC response:",
        teacherData
      );

      if (teacherLoginError) {
        console.error(
          "Teacher login RPC error:",
          teacherLoginError
        );

        setError(
          `Teacher Login Error: ${teacherLoginError.message}`
        );
        return;
      }

      if (
        !teacherData ||
        !Array.isArray(teacherData) ||
        teacherData.length === 0
      ) {
        console.error(
          "Teacher login returned no rows:",
          teacherData
        );

        setError(
          "Teacher Login Error: Invalid username or password."
        );
        return;
      }

      const userData =
        teacherData[0];

      console.log(
        "Teacher user data:",
        userData
      );

      if (
        !userData ||
        userData.id === null ||
        userData.id === undefined ||
        !userData.teacher_username
      ) {
        console.error(
          "Invalid teacher RPC response:",
          teacherData
        );

        setError(
          "Teacher Login Error: Teacher account data was not returned correctly."
        );
        return;
      }

      const teacherUsername =
        String(
          userData.teacher_username
        ).trim();

      setWelcomeName(String(userData.teacher_name || userData.name || teacherUsername || "Teacher").trim());

      void offerBrowserPasswordSave("teacher", cleanUsername, cleanPassword);

      const teacherId =
        String(userData.id);

      // =========================================================
      // SAVE TEACHER DATA IN LOCAL STORAGE
      // =========================================================

      const safeUserData = withoutPasswordFields(userData);
      localStorage.setItem(
        "racer_academy_teacher",
        JSON.stringify(safeUserData)
      );

      localStorage.setItem(
        "teacher",
        JSON.stringify(safeUserData)
      );

      sessionStorage.setItem(
        "teacherLoggedIn",
        "true"
      );

      // Persist the teacher session through browser/tab restarts. The explicit
      // Logout controls clear this key from both storage areas.
      localStorage.setItem("teacherLoggedIn", "true");

      localStorage.setItem(
        "teacherUsername",
        teacherUsername
      );

      localStorage.setItem(
        "teacher_username",
        teacherUsername
      );

      localStorage.setItem(
        "teacherName",
        teacherUsername || "Teacher"
      );

      localStorage.setItem(
        "teacher_name",
        teacherUsername || "Teacher"
      );

      localStorage.setItem(
        "teacherId",
        teacherId
      );

      localStorage.setItem(
        "teacher_id",
        teacherId
      );

      localStorage.setItem(
        "attendance_role",
        "teacher"
      );

      localStorage.setItem(
        "attendance_username",
        teacherUsername
      );

      localStorage.setItem(
        "attendance_teacher_id",
        teacherId
      );

      // =========================================================
      // ALSO SAVE TEACHER SESSION DATA
      // Some teacher pages may read sessionStorage instead
      // of localStorage.
      // =========================================================

      sessionStorage.setItem(
        "teacherLoggedIn",
        "true"
      );

      sessionStorage.setItem(
        "teacherUsername",
        teacherUsername
      );

      sessionStorage.setItem(
        "teacher_username",
        teacherUsername
      );

      sessionStorage.setItem(
        "teacherName",
        teacherUsername || "Teacher"
      );

      sessionStorage.setItem(
        "teacher_name",
        teacherUsername || "Teacher"
      );

      sessionStorage.setItem(
        "teacherId",
        teacherId
      );

      sessionStorage.setItem(
        "teacher_id",
        teacherId
      );

      sessionStorage.setItem(
        "attendance_role",
        "teacher"
      );

      sessionStorage.setItem(
        "attendance_username",
        teacherUsername
      );

      sessionStorage.setItem(
        "attendance_teacher_id",
        teacherId
      );

      console.log(
        "Teacher login data saved:",
        {
          teacherId,
          teacherUsername,
          teacherLoggedIn:
            localStorage.getItem(
              "teacherLoggedIn"
            ),
          attendanceRole:
            localStorage.getItem(
              "attendance_role"
            ),
        }
      );

      // =========================================================
      // Navigate directly to the teacher dashboard without a full page reload.
      // =========================================================

      setLoginVerified(true);
      await new Promise((resolve) => window.setTimeout(resolve, 2400));
      setPassword("");
      router.replace("/teacher/dashboard");

      return;
    } catch (err) {
      console.error(
        "UNEXPECTED LOGIN ERROR:",
        err
      );

      const errorMessage =
        err instanceof Error
          ? err.message
          : String(err);

      setError(
        `${
          loginType === "student"
            ? "Student"
            : "Teacher"
        } Login Error: ${errorMessage}`
      );
    } finally {
      setLoading(false);
    }
  };

  const switchLoginType = (
    type: LoginType
  ) => {
    setLoginType(type);
    setUsername(type === "student" ? studentUsernamePrefix : "");
    setPassword("");
    setError("");
    setLoginVerified(false);
    setShowPassword(false);
  };

  const openModal = (
    modal: InfoModal
  ) => {
    setActiveModal(modal);

    if (modal === "fees") {
      setSelectedMedium("Hindi Medium");
      setSelectedFeeDuration("one-hour");
    }
  };

  const closeModal = () => {
    setActiveModal(null);
  };

  const getModalTitle = () => {
    switch (activeModal) {
      case "fees":
        return "Fee Structure";
      case "classes":
        return "Classes & Subjects";
      case "timings":
        return "Batch Timings";
      case "facilities":
        return "Our Facilities";
      case "faculty":
        return "Our Faculty";
      case "achievements":
        return "Achievements";
      case "rules":
        return "Academy Rules";
      case "gallery":
        return "Academy Gallery";
      case "contact":
        return "Contact & Admissions";
      case "about":
        return "About RACER ACADEMY";
      default:
        return "";
    }
  };

  const modalContent = () => {
    if (activeModal === "fees") {
      const currentFees =
        selectedMediumFees;

      return (
        <div className="modal-fees">
          <div className="fee-intro">
            <div>
              <div className="fee-intro-label">
                RACER ACADEMY
              </div>

              <h3>
                Monthly Fee Structure
              </h3>

              <p>
                Select a medium, then view
                every class separately.
              </p>
            </div>

            <div className="fee-intro-badge">
              Per Subject
            </div>
          </div>

          <div className="medium-selector">
            <button
              type="button"
              className={
                selectedMedium ===
                "Hindi Medium"
                  ? "medium-option active hindi-medium"
                  : "medium-option hindi-medium"
              }
              onClick={() =>
                setSelectedMedium(
                  "Hindi Medium"
                )
              }
            >
              <span className="medium-icon">
                🇮🇳
              </span>

              <span>
                <strong>
                  Hindi Medium
                </strong>

                <small>
                  हिंदी माध्यम
                </small>
              </span>

              <b>
                {selectedMedium ===
                "Hindi Medium"
                  ? "✓"
                  : ""}
              </b>
            </button>

            <button
              type="button"
              className={
                selectedMedium ===
                "English Medium"
                  ? "medium-option active english-medium"
                  : "medium-option english-medium"
              }
              onClick={() =>
                setSelectedMedium(
                  "English Medium"
                )
              }
            >
              <span className="medium-icon">
                🇬🇧
              </span>

              <span>
                <strong>
                  English Medium
                </strong>

                <small>
                  English
                </small>
              </span>

              <b>
                {selectedMedium ===
                "English Medium"
                  ? "✓"
                  : ""}
              </b>
            </button>
          </div>

          <div className="selected-medium-heading">
            <div>
              <span>{selectedMedium === "Hindi Medium" ? "🇮🇳" : "🇬🇧"}</span>
              <div>
                <strong>{selectedMedium}</strong>
                <small>Choose a class to view monthly fees per subject</small>
              </div>
            </div>
            <span>{defaultClassNames.length} classes</span>
          </div>

          <div className="fee-duration-selector" role="group" aria-label="Choose class duration">
            <button type="button" className={selectedFeeDuration === "one-hour" ? "fee-duration-option active" : "fee-duration-option"} onClick={() => setSelectedFeeDuration("one-hour")} aria-pressed={selectedFeeDuration === "one-hour"}>
              <span className="fee-duration-icon">◷</span>
              <span><strong>1 Hour</strong><small>Standard monthly class</small></span>
              <b>{selectedFeeDuration === "one-hour" ? "✓" : "→"}</b>
            </button>
            <button type="button" className={selectedFeeDuration === "one-half-hour" ? "fee-duration-option active extended" : "fee-duration-option extended"} onClick={() => setSelectedFeeDuration("one-half-hour")} aria-pressed={selectedFeeDuration === "one-half-hour"}>
              <span className="fee-duration-icon">◴</span>
              <span><strong>1.5 Hours</strong><small>Standard fee + 50%</small></span>
              <b>{selectedFeeDuration === "one-half-hour" ? "✓" : "→"}</b>
            </button>
          </div>

          <div className="fee-class-list-heading"><div><strong>{selectedFeeDuration === "one-hour" ? "1-hour classes" : "1.5-hour classes"}</strong><span>Tap a class to see its subject-wise fee</span></div><span>Monthly · Per subject</span></div>
          <div className="class-fee-list">
            {defaultClassNames.map((className, classIndex) => {
              const classFees = currentFees.filter((fee) => getClassNameFromFee(fee) === className);
              const rows = defaultSubjects.map((subject, subjectIndex) => {
                const databaseFee = classFees.find((item) => item.subject_name.trim().toLowerCase() === subject.trim().toLowerCase());
                return databaseFee || {
                  id: 900000 + classIndex * 100 + subjectIndex,
                  class_name: `${className} - ${selectedMedium}`,
                  subject_name: subject,
                  fee_amount: getDefaultFeeAmount(className, selectedMedium),
                  fee_period: "Monthly",
                  description: "Per subject",
                };
              });
              const baseAmount = Number(rows[0]?.fee_amount) || getDefaultFeeAmount(className, selectedMedium);
              const shownFrom = selectedFeeDuration === "one-hour" ? baseAmount : Math.round(baseAmount * 1.5);
              return (
                <details className="class-fee-accordion" key={`${selectedMedium}-${selectedFeeDuration}-${className}`}>
                  <summary>
                    <span className="fee-class-index">{String(classIndex + 1).padStart(2, "0")}</span>
                    <span className="fee-class-name"><strong>{className}</strong><small>{selectedMedium} · {selectedFeeDuration === "one-hour" ? "1 hour" : "1.5 hours"}</small></span>
                    <span className="fee-class-starting"><small>Starting at</small><strong>₹{shownFrom.toLocaleString("en-IN")}</strong></span>
                    <span className="fee-class-chevron" aria-hidden="true">⌄</span>
                  </summary>
                  <div className="fee-class-detail">
                    <div className="fee-detail-caption"><span>SUBJECT</span><span>MONTHLY FEE</span></div>
                    {rows.map((fee) => {
                      const amount = Number(fee.fee_amount) || getDefaultFeeAmount(className, selectedMedium);
                      const displayAmount = selectedFeeDuration === "one-hour" ? amount : Math.round(amount * 1.5);
                      return <div className="subject-fee-row" key={`${selectedMedium}-${className}-${selectedFeeDuration}-${fee.subject_name}`}><span>{fee.subject_name}</span><strong>₹{displayAmount.toLocaleString("en-IN")}</strong></div>;
                    })}
                    <p className="fee-detail-footnote">Per subject · No admission fee · No yearly charge</p>
                  </div>
                </details>
              );
            })}
          </div>

          <div className="combo-offer-section">
            <div className="combo-offer-heading">
              <div>
                <span className="combo-offer-icon">
                  🎁
                </span>

                <div>
                  <small>
                    SPECIAL MONTHLY OFFER
                  </small>

                  <h3>
                    Any 2 Subjects  ·  2 Hours
                  </h3>

                  <p>
                    Choose any two subjects
                    together under the special
                    combo plan.
                  </p>
                </div>
              </div>

              <span className="combo-medium-badge">
                {selectedMedium}
              </span>
            </div>

            <div className="combo-grid">
              {defaultClassNames.map(
                (
                  className,
                  classIndex
                ) => {
                  const comboFee =
                    getComboFee(
                      className,
                      selectedMedium
                    );

                  return (
                    <div
                      className="combo-class-card"
                      key={`combo-${selectedMedium}-${className}`}
                    >
                      <div className="combo-class-top">
                        <span>
                          {String(
                            classIndex + 1
                          ).padStart(
                            2,
                            "0"
                          )}
                        </span>

                        <strong>
                          {className}
                        </strong>
                      </div>

                      <div className="combo-price">
                        <span>
                          ₹
                        </span>

                        {comboFee.toLocaleString(
                          "en-IN"
                        )}

                        <small>
                          /month
                        </small>
                      </div>

                      <div className="combo-detail">
                        Any 2 subjects  ·
                        2 total hours
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            <div className="combo-bottom-note">
              <span>
                ⭐
              </span>

              <strong>
                {selectedMedium ===
                "Hindi Medium"
                  ? "Starts from ₹500/month"
                  : "Starts from ₹550/month"}
              </strong>

              <span>
                Any 2 subjects  ·  2 hours
                total  ·  Monthly
              </span>
            </div>
          </div>
        </div>
      );
    }

    if (activeModal === "classes") {
      return (
        <div className="modal-section">
          <div className="big-info-icon">
            📚
          </div>

          <h3>
            Nursery to Class 10
          </h3>

          <p className="modal-main-text">
            Hindi Medium and English Medium
          </p>

          <div className="subject-grid">
            {defaultSubjects.map(
              (subject) => (
                <div
                  className="subject-pill"
                  key={subject}
                >
                  <span>✓</span>
                  {subject}
                </div>
              )
            )}
          </div>

          <div className="modal-text-box">
            {academy.classes_text}
          </div>
        </div>
      );
    }

    if (activeModal === "timings") {
      return (
        <div className="timing-modal-grid">
          {timings.length > 0 ? (
            timings.map((timing) => (
              <div
                className="timing-modal-card"
                key={timing.id}
              >
                <div className="timing-icon">
                  🕒
                </div>

                <h3>
                  {timing.title}
                </h3>

                <div className="timing-time">
                  {timing.start_time} –{" "}
                  {timing.end_time}
                </div>

                <div className="timing-days">
                  {timing.days}
                </div>

                {timing.description && (
                  <p>
                    {timing.description}
                  </p>
                )}
              </div>
            ))
          ) : (
            <div className="modal-text-box">
              {academy.timings_text}
            </div>
          )}
        </div>
      );
    }

    if (activeModal === "facilities") {
      return (
        <div className="modal-card-grid">
          {facilities.length > 0 ? (
            facilities.map((facility) => (
              <div
                className="info-modal-card"
                key={facility.id}
              >
                <div className="info-card-icon">
                  {facility.icon || "⭐"}
                </div>

                <h3>
                  {facility.title}
                </h3>

                <p>
                  {facility.description}
                </p>
              </div>
            ))
          ) : (
            <div className="modal-text-box">
              {academy.facilities_text}
            </div>
          )}
        </div>
      );
    }

    if (activeModal === "faculty") {
      return (
        <div className="faculty-modal-grid">
          {faculty.length > 0 ? (
            faculty.map((teacher) => (
              <div
                className="faculty-modal-card"
                key={teacher.id}
              >
                {teacher.photo_url ? (
                  <img
                    src={teacher.photo_url}
                    alt={
                      teacher.teacher_name
                    }
                  />
                ) : (
                  <div className="faculty-placeholder">
                    Teacher
                  </div>
                )}

                <div className="faculty-modal-body">
                  <h3>
                    {teacher.teacher_name}
                  </h3>

                  <strong>
                    {teacher.subject}
                  </strong>

                  {teacher.qualification && (
                    <p>
                      {
                        teacher.qualification
                      }
                    </p>
                  )}

                  {teacher.experience && (
                    <p>
                      {teacher.experience}
                    </p>
                  )}

                  {teacher.description && (
                    <p>
                      {teacher.description}
                    </p>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="modal-text-box">
              {academy.faculty_text}
            </div>
          )}
        </div>
      );
    }

    if (activeModal === "achievements") {
      return (
        <div className="simple-detail-modal achievement-modal">
          <div className="large-detail-icon">
            🏅
          </div>

          <h3>
            Academic Growth & Achievement
          </h3>

          <p>
            {academy.achievements_text}
          </p>

          <div className="achievement-points">
            <div>
              <span>✓</span>
              Regular academic practice
            </div>

            <div>
              <span>✓</span>
              Tests and revision
            </div>

            <div>
              <span>✓</span>
              Individual progress
            </div>

            <div>
              <span>✓</span>
              Confidence and concept
              building
            </div>
          </div>
        </div>
      );
    }

    if (activeModal === "rules") {
      return (
        <div className="simple-detail-modal">
          <div className="large-detail-icon">
            📋
          </div>

          <h3>
            A child should always feel
            free to ask.
          </h3>

          <p>
            {academy.rules_text}
          </p>

          <div className="rule-highlight">
            <strong>
              “Free to Ask”
            </strong>

            <span>
              Every student can ask questions
              without hesitation.
            </span>
          </div>
        </div>
      );
    }

    if (activeModal === "gallery") {
      return (
        <div className="gallery-modal-grid">
          {defaultGalleryImages.map(
            (image) => (
              <div
                className="gallery-modal-card"
                key={image.src}
              >
                <img
                  src={image.src}
                  alt={image.title}
                />

                <div>
                  {image.title}
                </div>
              </div>
            )
          )}

          <p className="gallery-description">
            {academy.gallery_text}
          </p>
        </div>
      );
    }

    if (activeModal === "contact") {
      const cleanWhatsapp =
        academy.whatsapp.replace(
          /[^0-9]/g,
          ""
        );

      const phoneHref =
        academy.phone.startsWith("http")
          ? academy.phone
          : `tel:${academy.phone}`;

      const whatsappHref =
        academy.whatsapp.startsWith(
          "http"
        )
          ? academy.whatsapp
          : `https://wa.me/${cleanWhatsapp}`;

      const emailHref =
        academy.email.startsWith("http")
          ? academy.email
          : `mailto:${academy.email}`;

      return (
        <div className="contact-modal-grid">
          <div className="contact-detail-card">
            <span>📍</span>

            <h3>
              Address
            </h3>

            <p>
              {academy.address ||
                "RACER ACADEMY"}
            </p>
          </div>

          <div className="contact-detail-card">
            <span>📞</span>

            <h3>
              Phone
            </h3>

            {academy.phone ? (
              <a href={phoneHref}>
                {academy.phone}
              </a>
            ) : (
              <p>
                Contact academy
              </p>
            )}
          </div>

          <div className="contact-detail-card">
            <span>💬</span>

            <h3>
              WhatsApp
            </h3>

            {academy.whatsapp ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                {academy.whatsapp}
              </a>
            ) : (
              <p>
                Available on request
              </p>
            )}
          </div>

          <div className="contact-detail-card">
            <span>✉</span>

            <h3>
              Email
            </h3>

            {academy.email ? (
              <a href={emailHref}>
                {academy.email}
              </a>
            ) : (
              <p>
                Email coming soon
              </p>
            )}
          </div>

          <div className="contact-admission-box">
            <strong>
               Admissions
            </strong>

            <p>
              {academy.admission_text}
            </p>
          </div>
        </div>
      );
    }

    if (activeModal === "about") {
      return (
        <div className="simple-detail-modal">
          <div className="about-modal-image">
            <img
              src={
                defaultGalleryImages[0].src
              }
              alt="RACER ACADEMY"
            />
          </div>

          <h3>
            {academy.academy_name}
          </h3>

          <p className="about-tagline">
            {academy.tagline}
          </p>

          <p>
            {academy.about_text}
          </p>

          <div className="why-box">
            <strong>
              Why RACER ACADEMY?
            </strong>

            <span>
              {academy.why_choose_us}
            </span>
          </div>
        </div>
      );
    }

    return null;
  };

  if (!sessionChecked) {
    return (
      <main className="racer-login-boot" aria-live="polite" aria-busy="true">
        <div className="racer-login-boot-mark" aria-hidden="true">RA</div>
        <strong>RACER ACADEMY</strong>
        <span>Preparing your latest academy page…</span>
        <i aria-hidden="true" />
      </main>
    );
  }

  return (
    <>
      <main className="racer-login-page">
        <div className="background-orb orb-one" />
        <div className="background-orb orb-two" />
        <div className="background-grid" />

        <div className="page-shell"><section className={`main-layout${showAcademyInfo ? "" : " login-only-layout"}`}>
            {showAcademyInfo && (<div className="academy-side">
              <div className="academy-hero">
                <div className="hero-glow hero-glow-one" />
                <div className="hero-glow hero-glow-two" />

                <div className="hero-content">
                  <div className="welcome-pill">
                    WELCOME TO RACER ACADEMY
                  </div>

                  <h1>
                    Learn. Grow. <span>Achieve.</span>
                  </h1>

                  <p className="hero-description">
                    {academy.about_text ||
                      defaultAcademyProfile.about_text}
                  </p>

                  <div className="hero-mini-stats">
                    <div>
                      <strong>
                        Nursery–10
                      </strong>

                      <span>
                        Classes
                      </span>
                    </div>

                    <div>
                      <strong>
                        2
                      </strong>

                      <span>
                        Mediums
                      </span>
                    </div>

                    <div>
                      <strong>
                        6+
                      </strong>

                      <span>
                        Subjects
                      </span>
                    </div>
                  </div>
                </div>

                <div className="hero-image-wrap">
                  <img
                    src={
                      defaultGalleryImages[0]
                        .src
                    }
                    alt="RACER ACADEMY learning environment"
                  />

                  <div className="image-badge">
                    <span>⭐</span>
                    Child-Friendly Learning
                  </div>
                </div>
              </div>

              <div className="basic-info-card">
                <div className="section-small-title">RACER ACADEMY · LEARN WITH CONFIDENCE</div>

                <h2>Explore the Academy</h2>

                <p>Choose a section to see classes, fees, facilities and more.</p>

                <div className="option-grid">
                  <button
                    type="button"
                    onClick={() =>
                      openModal("about")
                    }
                    className="option-card option-blue"
                  >
                    <span className="option-icon">✦</span>

                    <span>
                      <strong>
                        About Academy
                      </strong>

                      <small>
                        Know more about us
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("classes")
                    }
                    className="option-card option-purple"
                  >
                    <span className="option-icon">
                      📚
                    </span>

                    <span>
                      <strong>
                        Classes & Subjects
                      </strong>

                      <small>
                        Nursery to Class 10
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("fees")
                    }
                    className="option-card option-green"
                  >
                    <span className="option-icon">
                      💰
                    </span>

                    <span>
                      <strong>
                        Fee Structure
                      </strong>

                      <small>
                        Hindi or English · Class-wise
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("timings")
                    }
                    className="option-card option-orange"
                  >
                    <span className="option-icon">
                      🕒
                    </span>

                    <span>
                      <strong>
                        Batch Timings
                      </strong>

                      <small>
                        Monday–Saturday
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("facilities")
                    }
                    className="option-card option-pink"
                  >
                    <span className="option-icon">
                      ⭐
                    </span>

                    <span>
                      <strong>
                        Facilities
                      </strong>

                      <small>
                        Student-focused
                        support
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("faculty")
                    }
                    className="option-card option-indigo"
                  >
                    <span className="option-icon">👩‍🏫</span>

                    <span>
                      <strong>
                        Our Faculty
                      </strong>

                      <small>
                        Experienced
                        guidance
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal(
                        "achievements"
                      )
                    }
                    className="option-card option-yellow"
                  >
                    <span className="option-icon">
                      🏅
                    </span>

                    <span>
                      <strong>
                        Achievements
                      </strong>

                      <small>
                        Student progress
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openModal("rules")
                    }
                    className="option-card option-cyan"
                  >
                    <span className="option-icon">
                      📋
                    </span>

                    <span>
                      <strong>
                        Academy Rules
                      </strong>

                      <small>
                        Learn with discipline
                      </small>
                    </span>

                    <b>

                    </b>
                  </button>
                </div>
              </div>

              <div className="highlight-strip">
                <div>
                  <span></span>

                  <strong>
                    Nursery – Class 10
                  </strong>
                </div>

                <div>
                  <span>🗣</span>

                  <strong>
                    Free to Ask
                  </strong>
                </div>

                <div>
                  <span>📈</span>

                  <strong>
                    Progress Focused
                  </strong>
                </div>
              </div>

              <div className="bottom-options">
                <button
                  type="button"
                  onClick={() =>
                    openModal("gallery")
                  }
                >
                  📸 Gallery
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openModal("contact")
                  }
                >
                  📞 Contact & Admission
                </button>
              </div>
            </div>
            )}
            <aside className="login-side">
              <section className={`racer-login-card racer-login-card--${loginType}`}>
                <div className="login-top-decoration" />

                <div className="login-logo">
                  <div className="login-logo-icon">
                    <Image src="/racer-academy-login-icon.png" alt="Racer Academy app icon" width={58} height={58} priority />
                  </div>

                  <div>
                    <div className="login-brand">
                      RACER
                      <span>
                        ACADEMY
                      </span>
                    </div>

                    <div className="login-subtitle">
                      Student & Teacher Portal
                    </div>
                  </div>
                </div>

                <div className={`mobile-welcome-panel mobile-welcome-${loginType}`}>
                  <div className="mobile-welcome-copy">
                    <strong>
                      {loginType === "student"
                        ? error ? "No worries, superstar!" : password ? "Secret password time!" : username.trim().length >= studentUsernamePrefix.length + 2 ? "Looking sharp!" : "Ready, superstar?"
                        : error ? "Let’s try that again." : password ? "Almost there, teacher!" : "Your students are ready to shine."}
                    </strong>
                    <span>
                      {loginType === "student"
                        ? error ? "Check your details and give it another go." : password ? "Our buddy is cheering you on." : username.trim().length >= studentUsernamePrefix.length + 2 ? "Nice! Now enter your password." : "Big ideas, brave questions and fun learning start here."
                        : error ? "Double-check your details and try once more." : password ? "Your classroom is nearly ready." : "Make every class count, wherever you are."}
                    </span>
                  </div>
                  <div className="mobile-welcome-art" aria-hidden="true">
                    <Image src="/racer-academy-login-icon.png" alt="" width={112} height={112} priority />
                  </div>
                </div>

                <div className="login-switch">
                  <button
                    type="button"
                    className={
                      loginType ===
                      "student"
                        ? "switch-button active"
                        : "switch-button"
                    }
                    onClick={() =>
                      switchLoginType(
                        "student"
                      )
                    }
                    disabled={loading}
                  >
                    <span aria-hidden="true">🎓</span>

                    STUDENT
                  </button>

                  <button
                    type="button"
                    className={
                      loginType ===
                      "teacher"
                        ? "switch-button active"
                        : "switch-button"
                    }
                    onClick={() =>
                      switchLoginType(
                        "teacher"
                      )
                    }
                    disabled={loading}
                  >
                    <span aria-hidden="true">🧑‍🏫</span>
                    TEACHER
                  </button>
                </div>

                <div className="login-heading">
                  <div className="portal-badge">
                    {loginType ===
                    "student"
                      ? "STUDENT PORTAL"
                      : "TEACHER PORTAL"}
                  </div>

                  <h2>
                    Welcome Back
                  </h2>

                  <p>
                    {loginType ===
                    "student"
                      ? "Login to continue to your student dashboard."
                      : "Login to continue to your teacher dashboard."}
                  </p>
                </div>

                <form
                  onSubmit={handleLogin}
                  className="racer-form"
                 name="racer-login" autoComplete="on">
                  <div className="input-group">
                    <label htmlFor="username">
                      Username
                    </label>

                    <div className="input-box login-field">
                      <span className="login-field-icon" aria-hidden="true">{loginType === "student" ? "♙" : "♧"}</span>
                      {loginType === "student" && <span className="student-id-prefix" aria-hidden="true">STU10</span>}
                      <input
                        id="username"
                        name="username"
                        type="text"
                        value={loginType === "student" ? username.slice(studentUsernamePrefix.length) : username}
                        onChange={(event) => {
                          const typedValue = event.target.value;
                          if (loginType === "student") {
                            const suffix = typedValue.toUpperCase().startsWith(studentUsernamePrefix)
                              ? typedValue.slice(studentUsernamePrefix.length)
                              : typedValue.replace(/^STU10/i, "");
                            setUsername(studentUsernamePrefix + suffix);
                          } else {
                            setUsername(typedValue);
                          }
                        }}
                        onKeyDown={(event) => {
                          if (loginType === "student" && event.key === "Backspace" && event.currentTarget.selectionStart === studentUsernamePrefix.length && event.currentTarget.selectionEnd === studentUsernamePrefix.length) event.preventDefault();
                        }}
                        className="login-field-control"
                        aria-label={loginType === "student" ? "Username, STU10 is fixed" : "Teacher username"}
                        placeholder={loginType === "student" ? "Enter your student ID" : "Enter your username"}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        disabled={
                          loading
                        }
                      />
                    </div>
                    <small className="credential-hint">{loginType === "student" ? "Apne student ID ke baaki characters likhein" : "Apna teacher username likhein"}</small>
                    {loginType === "student" && username.trim().length >= studentUsernamePrefix.length + 2 && (
                      <div className="student-id-reveal" aria-live="polite">
                        <span>STUDENT ID</span>
                        <strong>{username.trim().toUpperCase()}</strong>
                        <i aria-hidden="true">✓</i>
                      </div>
                    )}
                  </div>

                  <div className="input-group">
                    <label htmlFor="password">
                      Password
                    </label>

                    <div className="input-box login-field">
                      <span className="login-field-icon login-field-icon--password" aria-hidden="true">✦</span>
                      <input
                        id="password"
                        name="password"
                        type={
                          showPassword
                            ? "text"
                            : "password"
                        }
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="login-field-control"
                        aria-label="Password"
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        disabled={
                          loading
                        }
                      />

                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() =>
                          setShowPassword(
                            (
                              previous
                            ) =>
                              !previous
                          )
                        }
                        disabled={
                          loading
                        }
                        aria-label={
                          showPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        aria-pressed={showPassword}
                      >
                        {showPassword
                          ? "🙈"
                          : "👁"}
                      </button>
                    </div>
                    <small className="credential-hint">👁 par tap karke password ko dekh sakte hain</small>
                  </div>

                  {error && (
                    <div className="login-error">
                      <span>
                        ⚠
                      </span>

                      <span>
                        {error}
                      </span>
                    </div>
                  )}

                  {loginVerified && (
                    <div className="login-verified" role="status" aria-live="polite">
                      <span className="login-verified-mark" aria-hidden="true">✓</span>
                      <span className="login-verified-copy"><strong>Verified successfully</strong><small>Opening your {loginType} dashboard…</small></span>
                      <span className="login-verified-pill">VERIFIED</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="login-button"
                    disabled={loading}
                  >
                    {loading ? (
                      loginVerified ? <><span className="login-button-check" aria-hidden="true">✓</span> Verified · Opening dashboard…</> : <><span className="spinner" />Signing in...</>
                    ) : (
                      <>
                        Login as{" "}
                        {loginType ===
                        "student"
                          ? "Student"
                          : "Teacher"}

                        <span>

                        </span>
                      </>
                    )}
                  </button>
                </form>

                <div className="secure-footer">
                  <span>
                     Secure Login
                  </span>

                  <span className="footer-separator">
                     ·
                  </span>

                  <span>
                     Fast & Reliable
                  </span>
                </div>

                <div className="login-help">
                  {loginType ===
                  "student"
                    ? "Students: use the username and password provided by RACER ACADEMY."
                    : "Teachers: use your academy teacher credentials."}
                </div>

                <button type="button" className="academy-more-link" onClick={() => setShowAcademyInfo((previous) => !previous)}>{showAcademyInfo ? "Back to Login" : "Know more about RACER ACADEMY  →"}</button>

                <a
                  className="main-app-download"
                  href="/downloads/racer-academy.apk"
                  download="RACER-ACADEMY.apk"
                  aria-label="Download the RACER ACADEMY Android app"
                >
                  <span className="main-app-download-icon" aria-hidden="true">↓</span>
                  <span className="main-app-download-copy">
                    <strong>Download Main App</strong>
                    <small>RACER ACADEMY · Android</small>
                  </span>
                  <span className="main-app-download-arrow" aria-hidden="true">↗</span>
                </a>
              </section>

              {showAcademyInfo && announcements.length > 0 && (
                <div className="announcement-mini">
                  <span>
                    📢
                  </span>

                  <div>
                    <strong>
                      Latest Update
                    </strong>

                    <p>
                      {
                        announcements[0]
                          .title
                      }
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      openModal(
                        "contact"
                      )
                    }
                  >

                  </button>
                </div>
              )}
            </aside>
          </section>

          <footer className="page-footer">
            <span>
              ©{" "}
              {new Date().getFullYear()}{" "}
              RACER ACADEMY
            </span>

            <span>
              Learn  ·  Grow  ·  Achieve
            </span>
          </footer>
        </div>
        {loading && !loginVerified && (
          <div className="login-fetch-overlay" role="status" aria-live="polite" aria-busy="true">
            <div className="login-fetch-card">
              <div className="fetch-buddy-stage"><LearningBuddy mood="checking" /></div>
              <div className="login-fetch-brand"><Image src="/racer-academy-login-icon.png" alt="" width={38} height={38} priority /><span>RACER <b>ACADEMY</b></span></div>
              <h2>Let’s check that, {loginType === "student" ? "superstar" : "teacher"}!</h2>
              <p>Securely checking your details and fetching your profile from RACER ACADEMY.</p>
              <div className="fetch-activity"><i /><i /><i /><span>CONNECTING TO RACER ACADEMY</span></div>
              <small>Your password stays private.</small>
            </div>
          </div>
        )}
        {loginVerified && (
          <div className={`login-success-overlay login-success-overlay--${loginType}`} role="status" aria-live="assertive">
            <div className="login-success-card">
              <div className="login-success-spark login-success-spark--one" aria-hidden="true">✦</div>
              <div className="login-success-spark login-success-spark--two" aria-hidden="true">✧</div>
              <div className="login-success-logo"><Image src="/racer-academy-login-icon.png" alt="" width={82} height={82} priority /></div>
              <span className="login-success-eyebrow">RACER ACADEMY · VERIFIED</span>
              <h1>WOW, {welcomeName || (loginType === "student" ? "Superstar" : "Teacher")}!</h1>
              <p>Welcome to RACER ACADEMY. Your next great {loginType === "student" ? "learning adventure" : "classroom moment"} starts now.</p>
              <div className="login-success-vip"><span aria-hidden="true">✦</span>{loginType === "student" ? "VIP LEARNER" : "VIP EDUCATOR"}<span aria-hidden="true">✦</span></div>
              <div className="login-success-progress"><i /></div>
              <small>Opening your {loginType} dashboard…</small>
            </div>
          </div>
        )}
      </main>

      {activeModal && (
        <div
          className="modal-overlay"
          onMouseDown={(e) => {
            if (
              e.target ===
              e.currentTarget
            ) {
              closeModal();
            }
          }}
        >
          <div className="details-modal">
            <div className="modal-header">
              <div>
                <div className="modal-small-title">
                  RACER ACADEMY
                </div>

                <h2>
                  {getModalTitle()}
                </h2>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              {modalContent()}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={closeModal}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        * {
          box-sizing: border-box;
        }

        .racer-login-page {
          min-height: 100vh;
          width: 100%;
          overflow-x: hidden;
          background:
            radial-gradient(
              circle at 10% 10%,
              rgba(99, 102, 241, 0.16),
              transparent 28%
            ),
            radial-gradient(
              circle at 90% 20%,
              rgba(14, 165, 233, 0.13),
              transparent 28%
            ),
            #f8fafc;
          position: relative;
          padding: 18px;
          color: #0f172a;
          font-family:
            Inter, ui-sans-serif,
            system-ui, -apple-system,
            BlinkMacSystemFont,
            "Segoe UI", sans-serif;
        }

        .background-grid {
          position: fixed;
          inset: 0;
          pointer-events: none;
          opacity: 0.35;
          background-image:
            linear-gradient(
              rgba(15, 23, 42, 0.025) 1px,
              transparent 1px
            ),
            linear-gradient(
              90deg,
              rgba(15, 23, 42, 0.025) 1px,
              transparent 1px
            );
          background-size: 32px 32px;
        }

        .background-orb {
          position: fixed;
          width: 280px;
          height: 280px;
          border-radius: 50%;
          filter: blur(3px);
          pointer-events: none;
          opacity: 0.45;
        }

        .orb-one {
          background: #c7d2fe;
          top: -150px;
          left: -100px;
        }

        .orb-two {
          background: #bae6fd;
          bottom: -150px;
          right: -100px;
        }

        .page-shell {
          position: relative;
          z-index: 2;
          width: 100%;
          max-width: 1440px;
          margin: 0 auto;
        }

        .top-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 0 auto 18px;
          max-width: 1380px;
        }

        .brand-mark {
          width: 48px;
          height: 48px;
          border-radius: 15px;
          display: flex;
          align-items: center;
          justify-content: center;
          background:
            linear-gradient(
              135deg,
              #4f46e5,
              #7c3aed
            );
          color: white;
          font-size: 24px;
          box-shadow:
            0 10px 25px
              rgba(79, 70, 229, 0.25);
        }

        .brand-name {
          font-size: 18px;
          font-weight: 950;
          letter-spacing: 0.4px;
          color: #0f172a;
        }

        .brand-tagline {
          font-size: 12px;
          color: #475569;
          margin-top: 2px;
          font-weight: 600;
        }

        .main-layout {
          width: 100%;
          display: grid;
          grid-template-columns:
            minmax(0, 1.45fr)
            minmax(390px, 0.72fr);
          gap: 22px;
          align-items: start;
        }

        .main-layout.login-only-layout { grid-template-columns: minmax(0, 620px); justify-content: center; }

        .academy-more-link { width: 100%; margin-top: 14px; padding: 9px 8px; border: 0; background: transparent; color: #4f46e5; font-size: 11px; font-weight: 850; cursor: pointer; text-decoration: none; }

        .academy-more-link:hover { color: #3730a3; text-decoration: underline; }

        .main-layout.login-only-layout { grid-template-columns: minmax(0, 620px); justify-content: center; }

        .academy-more-link { width: 100%; margin-top: 14px; padding: 9px 8px; border: 0; background: transparent; color: #4f46e5; font-size: 11px; font-weight: 850; cursor: pointer; text-decoration: none; }

        .academy-more-link:hover { color: #3730a3; text-decoration: underline; }

        .academy-side {
          min-width: 0;
        }

        .academy-hero {
          min-height: 365px;
          border-radius: 30px;
          overflow: hidden;
          position: relative;
          display: grid;
          grid-template-columns:
            minmax(0, 1.05fr)
            minmax(280px, 0.75fr);
          background:
            linear-gradient(
              135deg,
              #0f172a 0%,
              #1e3a8a 55%,
              #312e81 100%
            );
          color: white;
          box-shadow:
            0 22px 60px
              rgba(15, 23, 42, 0.18);
        }

        .hero-glow {
          position: absolute;
          border-radius: 50%;
          pointer-events: none;
        }

        .hero-glow-one {
          width: 340px;
          height: 340px;
          background: rgba(
            255,
            255,
            255,
            0.07
          );
          right: -130px;
          top: -150px;
        }

        .hero-glow-two {
          width: 220px;
          height: 220px;
          background: rgba(
            125,
            211,
            252,
            0.1
          );
          left: -100px;
          bottom: -130px;
        }

        .hero-content {
          position: relative;
          z-index: 2;
          padding: 38px;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }

        .welcome-pill {
          align-self: flex-start;
          display: inline-flex;
          padding: 7px 12px;
          border-radius: 999px;
          background: rgba(
            255,
            255,
            255,
            0.12
          );
          border: 1px solid rgba(
            255,
            255,
            255,
            0.12
          );
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1px;
          margin-bottom: 18px;
        }

        .hero-content h1 {
          margin: 0;
          font-size: clamp(
            40px,
            5vw,
            68px
          );
          line-height: 0.96;
          letter-spacing: -2.5px;
          font-weight: 950;
        }

        .hero-content h1 span {
          color: #93c5fd;
        }

        .hero-description {
          max-width: 620px;
          margin: 20px 0 0;
          color: #dbeafe;
          font-size: 15px;
          line-height: 1.7;
        }

        .hero-mini-stats {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 25px;
          max-width: 540px;
        }

        .hero-mini-stats div {
          padding: 12px;
          border-radius: 15px;
          background: rgba(
            255,
            255,
            255,
            0.09
          );
          border: 1px solid rgba(
            255,
            255,
            255,
            0.1
          );
        }

        .hero-mini-stats strong,
        .hero-mini-stats span {
          display: block;
        }

        .hero-mini-stats strong {
          font-size: 16px;
          color: white;
        }

        .hero-mini-stats span {
          margin-top: 3px;
          color: #bfdbfe;
          font-size: 11px;
        }

        .hero-image-wrap {
          min-height: 365px;
          position: relative;
          overflow: hidden;
        }

        .hero-image-wrap::after {
          content: "";
          position: absolute;
          inset: 0;
          background:
            linear-gradient(
              90deg,
              #1e3a8a 0%,
              rgba(
                30,
                58,
                138,
                0.25
              )
                28%,
              transparent 65%
            );
        }

        .hero-image-wrap img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .image-badge {
          position: absolute;
          z-index: 3;
          left: 22px;
          bottom: 22px;
          right: 22px;
          padding: 11px 14px;
          border-radius: 14px;
          background: rgba(
            15,
            23,
            42,
            0.76
          );
          backdrop-filter: blur(12px);
          color: white;
          font-size: 12px;
          font-weight: 800;
        }

        .image-badge span {
          margin-right: 6px;
        }

        .basic-info-card {
          margin-top: 18px;
          padding: 25px;
          border-radius: 24px;
          background: white;
          border: 1px solid #e2e8f0;
          box-shadow:
            0 10px 35px
              rgba(15, 23, 42, 0.07);
          color: #0f172a;
        }

        .section-small-title {
          color: #4f46e5;
          font-size: 10px;
          letter-spacing: 1.3px;
          font-weight: 950;
          margin-bottom: 6px;
        }

        .basic-info-card h2 {
          margin: 0;
          font-size: 27px;
          line-height: 1.15;
          letter-spacing: -0.7px;
          color: #0f172a;
        }

        .basic-info-card h2 span {
          color: #4f46e5;
        }

        .basic-info-card > p {
          color: #475569;
          font-size: 14px;
          line-height: 1.6;
          max-width: 850px;
          margin: 10px 0 20px;
        }

        .option-grid {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 10px;
        }

        .option-card {
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 13px;
          background: #ffffff;
          color: #0f172a;
          display: grid;
          grid-template-columns:
            42px minmax(0, 1fr) 20px;
          align-items: center;
          gap: 10px;
          text-align: left;
          cursor: pointer;
          transition:
            transform 0.18s ease,
            box-shadow 0.18s ease,
            border-color 0.18s ease;
        }

        .option-card:hover {
          transform: translateY(-2px);
          box-shadow:
            0 9px 22px
              rgba(15, 23, 42, 0.08);
          border-color: #c7d2fe;
        }

        .option-icon {
          width: 42px;
          height: 42px;
          border-radius: 13px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 21px;
        }

        .option-card strong,
        .option-card small {
          display: block;
        }

        .option-card strong {
          color: #0f172a !important;
          font-size: 13px;
          font-weight: 900;
        }

        .option-card small {
          margin-top: 3px;
          color: #64748b !important;
          font-size: 11px;
        }

        .option-card b {
          color: #475569 !important;
          font-size: 18px;
        }

        .option-blue .option-icon {
          background: #dbeafe;
        }

        .option-purple .option-icon {
          background: #ede9fe;
        }

        .option-green .option-icon {
          background: #dcfce7;
        }

        .option-orange .option-icon {
          background: #ffedd5;
        }

        .option-pink .option-icon {
          background: #fce7f3;
        }

        .option-indigo .option-icon {
          background: #e0e7ff;
        }

        .option-yellow .option-icon {
          background: #fef3c7;
        }

        .option-cyan .option-icon {
          background: #cffafe;
        }

        .highlight-strip {
          display: grid;
          grid-template-columns:
            repeat(3, 1fr);
          gap: 10px;
          margin-top: 18px;
        }

        .highlight-strip div {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 13px;
          border-radius: 15px;
          background: rgba(
            255,
            255,
            255,
            0.85
          );
          border: 1px solid #e2e8f0;
          color: #334155;
          font-size: 12px;
        }

        .highlight-strip span {
          font-size: 20px;
        }

        .bottom-options {
          display: flex;
          gap: 10px;
          margin-top: 12px;
        }

        .bottom-options button {
          flex: 1;
          border: 1px solid #dbe3ef;
          background: white;
          border-radius: 14px;
          padding: 12px;
          cursor: pointer;
          color: #334155;
          font-weight: 800;
          font-size: 12px;
        }

        .bottom-options button:hover {
          background: #f8fafc;
        }

        .login-side {
          position: sticky;
          top: 18px;
          min-width: 0;
        }

        .racer-login-card {
          position: relative;
          overflow: hidden;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 27px;
          padding: 27px;
          box-shadow:
            0 20px 55px
              rgba(15, 23, 42, 0.12);
          color: #0f172a;
        }

        .login-top-decoration {
          position: absolute;
          left: 0;
          right: 0;
          top: 0;
          height: 5px;
          background:
            linear-gradient(
              90deg,
              #4f46e5,
              #7c3aed,
              #0ea5e9
            );
        }

        .login-logo {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 20px;
        }

        .login-logo-icon {
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 15px;
          background:
            linear-gradient(
              135deg,
              #4f46e5,
              #7c3aed
            );
          font-size: 23px;
          box-shadow:
            0 8px 20px
              rgba(79, 70, 229, 0.22);
        }

        .login-brand {
          font-size: 21px;
          line-height: 1;
          font-weight: 950;
          color: #0f172a;
        }

        .login-brand span {
          display: block;
          color: #4f46e5;
          font-size: 13px;
          letter-spacing: 2px;
          margin-top: 4px;
        }

        .login-subtitle {
          margin-top: 5px;
          font-size: 10px;
          color: #64748b;
          font-weight: 700;
        }

        .login-switch {
          display: grid;
          grid-template-columns: 1fr 1fr;
          padding: 4px;
          border-radius: 14px;
          background: #f1f5f9;
          gap: 4px;
        }

        .switch-button {
          border: 0;
          background: transparent;
          color: #475569 !important;
          padding: 11px 8px;
          border-radius: 11px;
          font-weight: 850;
          font-size: 13px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .switch-button.active {
          background: white;
          color: #4f46e5 !important;
          box-shadow:
            0 4px 12px
              rgba(15, 23, 42, 0.08);
        }

        .login-heading {
          margin: 24px 0 19px;
        }

        .portal-badge {
          display: inline-flex;
          padding: 6px 9px;
          border-radius: 8px;
          background: #eef2ff;
          color: #4f46e5 !important;
          font-size: 9px;
          font-weight: 950;
          letter-spacing: 1px;
        }

        .login-heading h2 {
          margin: 10px 0 5px;
          font-size: 25px;
          letter-spacing: -0.6px;
          color: #0f172a !important;
        }

        .login-heading p {
          margin: 0;
          color: #475569 !important;
          font-size: 12px;
          line-height: 1.5;
        }

        .racer-form {
          display: grid;
          gap: 15px;
        }

        .input-group label {
          display: block;
          margin-bottom: 6px;
          color: #334155 !important;
          font-size: 11px;
          font-weight: 850;
        }

        .input-box {
          min-height: 48px;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 0 12px;
          border: 1px solid #dbe3ef;
          border-radius: 13px;
          background: #f8fafc;
          transition:
            border-color 0.18s ease,
            box-shadow 0.18s ease;
        }

        .input-box:focus-within {
          border-color: #818cf8;
          background: white;
          box-shadow:
            0 0 0 3px
              rgba(99, 102, 241, 0.1);
        }

        .input-box > span {
          font-size: 17px;
        }

        .input-box input {
          flex: 1;
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: #0f172a !important;
          font-size: 13px;
          font-family: inherit;
        }

        .input-box input::placeholder {
          color: #64748b !important;
          opacity: 1;
        }

        .password-toggle {
          border: 0;
          background: transparent;
          color: #334155 !important;
          cursor: pointer;
          padding: 4px;
          font-size: 15px;
        }

        .login-error {
          display: flex;
          gap: 8px;
          align-items: flex-start;
          padding: 10px 11px;
          border-radius: 11px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c !important;
          font-size: 11px;
          line-height: 1.45;
          word-break: break-word;
        }

        .login-button {
          min-height: 50px;
          border: 0;
          border-radius: 13px;
          background:
            linear-gradient(
              135deg,
              #4f46e5,
              #7c3aed
            );
          color: white !important;
          font-weight: 900;
          font-size: 13px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          box-shadow:
            0 10px 24px
              rgba(79, 70, 229, 0.22);
          transition:
            transform 0.18s ease,
            box-shadow 0.18s ease;
        }

        .login-button:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow:
            0 13px 28px
              rgba(79, 70, 229, 0.28);
        }

        .login-button:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        .spinner {
          width: 16px;
          height: 16px;
          border: 2px solid
            rgba(255, 255, 255, 0.35);
          border-top-color: white;
          border-radius: 50%;
          animation:
            racer-spin 0.7s linear infinite;
        }

        @keyframes racer-spin {
          to {
            transform: rotate(360deg);
          }
        }

        .secure-footer {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          margin-top: 17px;
          color: #475569 !important;
          font-size: 10px;
          font-weight: 700;
        }

        .footer-separator {
          color: #cbd5e1;
        }

        .login-help {
          margin-top: 14px;
          padding-top: 13px;
          border-top: 1px solid #eef2f7;
          text-align: center;
          color: #64748b !important;
          font-size: 9px;
          line-height: 1.5;
        }

        .main-app-download {
          display: flex;
          align-items: center;
          gap: 11px;
          width: 100%;
          min-height: 56px;
          margin-top: 14px;
          padding: 9px 13px;
          border: 1px solid #315fc8 !important;
          border-radius: 15px;
          background: linear-gradient(115deg, #3479e8 0%, #5864df 54%, #7650cf 100%) !important;
          color: #fff !important;
          text-decoration: none;
          box-sizing: border-box;
          box-shadow: 0 10px 24px rgba(67, 91, 199, 0.2) !important;
          transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
        }

        .main-app-download:hover {
          transform: translateY(-1px);
          border-color: #244fae !important;
          background: linear-gradient(115deg, #286bdb 0%, #4d57d0 54%, #6843c0 100%) !important;
        }

        .main-app-download:focus-visible {
          outline: 3px solid #f1c75f;
          outline-offset: 3px;
        }

        .main-app-download-icon {
          display: grid;
          width: 34px;
          height: 34px;
          flex: 0 0 34px;
          place-items: center;
          border-radius: 11px;
          background: linear-gradient(135deg, #ffe28d, #f1bb43) !important;
          color: #18315f !important;
          font-size: 20px;
          font-weight: 900;
        }

        .main-app-download-copy {
          display: grid;
          flex: 1;
          gap: 2px;
        }

        .main-app-download-copy strong {
          color: #fff !important;
          font-size: 12px;
          font-weight: 850;
        }

        .main-app-download-copy small {
          color: #eef3ff !important;
          font-size: 9px;
        }

        .main-app-download-arrow {
          color: #fff !important;
          font-size: 18px;
          font-weight: 900;
        }

        .announcement-mini {
          margin-top: 12px;
          display: grid;
          grid-template-columns:
            34px minmax(0, 1fr) 30px;
          align-items: center;
          gap: 9px;
          padding: 12px;
          border-radius: 15px;
          background: white;
          border: 1px solid #e2e8f0;
        }

        .announcement-mini > span {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #fef3c7;
        }

        .announcement-mini strong {
          display: block;
          font-size: 10px;
          color: #4f46e5 !important;
        }

        .announcement-mini p {
          margin: 2px 0 0;
          font-size: 11px;
          font-weight: 800;
          color: #334155 !important;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .announcement-mini button {
          width: 30px;
          height: 30px;
          border: 0;
          border-radius: 9px;
          background: #eef2ff;
          color: #4f46e5 !important;
          cursor: pointer;
          font-weight: 900;
        }

        .page-footer {
          display: flex;
          justify-content: space-between;
          gap: 15px;
          padding: 18px 4px 5px;
          color: #64748b !important;
          font-size: 10px;
          font-weight: 700;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 1000;
          background: rgba(
            15,
            23,
            42,
            0.68
          );
          backdrop-filter: blur(7px);
          padding: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .details-modal {
          width: 100%;
          max-width: 1120px;
          max-height: 92vh;
          overflow: hidden;
          border-radius: 25px;
          background: #ffffff !important;
          color: #0f172a !important;
          box-shadow:
            0 30px 90px
              rgba(0, 0, 0, 0.3);
          display: flex;
          flex-direction: column;
        }

        .modal-header {
          flex-shrink: 0;
          padding: 20px 22px;
          border-bottom: 1px solid #e2e8f0;
          background: #ffffff !important;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
        }

        .modal-small-title {
          color: #4f46e5 !important;
          font-size: 9px;
          font-weight: 950;
          letter-spacing: 1.2px;
        }

        .modal-header h2 {
          margin: 3px 0 0;
          font-size: 23px;
          color: #0f172a !important;
          font-weight: 900;
        }

        .modal-close {
          width: 38px;
          height: 38px;
          border: 0;
          border-radius: 11px;
          background: #f1f5f9;
          color: #0f172a !important;
          font-size: 25px;
          cursor: pointer;
          font-weight: 700;
        }

        .modal-close:hover {
          background: #e2e8f0;
        }

        .modal-body {
          overflow-y: auto;
          padding: 22px;
          background: #ffffff !important;
          color: #334155 !important;
        }

        .modal-body,
        .modal-body div,
        .modal-body p,
        .modal-body span,
        .modal-body strong,
        .modal-body h3,
        .modal-body td,
        .modal-body th,
        .modal-body a {
          color: #334155 !important;
        }

        .modal-body h3 {
          color: #0f172a !important;
        }

        .modal-body strong {
          color: #0f172a !important;
        }

        .modal-body a {
          color: #4338ca !important;
        }

        .modal-body .modal-main-text,
        .modal-body .timing-time,
        .modal-body .about-tagline {
          color: #4f46e5 !important;
        }

        .modal-footer {
          flex-shrink: 0;
          display: flex;
          justify-content: flex-end;
          padding: 13px 20px;
          border-top: 1px solid #e2e8f0;
          background: #ffffff !important;
        }

        .modal-footer button {
          border: 0;
          border-radius: 10px;
          background: #0f172a;
          color: #ffffff !important;
          padding: 9px 18px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 800;
        }

        .modal-fees {
          width: 100%;
        }

        .fee-intro {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 18px;
          margin-bottom: 14px;
          border-radius: 18px;
          background:
            linear-gradient(
              135deg,
              #eef2ff,
              #eff6ff 50%,
              #ecfdf5
            );
          border: 1px solid #dbeafe;
        }

        .fee-intro-label {
          color: #4f46e5 !important;
          font-size: 9px;
          font-weight: 950;
          letter-spacing: 1.4px;
          margin-bottom: 4px;
        }

        .fee-intro h3 {
          margin: 0;
          font-size: 22px;
          color: #0f172a !important;
        }

        .fee-intro p {
          margin: 5px 0 0;
          color: #475569 !important;
          font-size: 12px;
        }

        .fee-intro-badge {
          flex-shrink: 0;
          padding: 9px 13px;
          border-radius: 999px;
          background: white;
          border: 1px solid #c7d2fe;
          color: #4338ca !important;
          font-size: 10px;
          font-weight: 900;
        }

        .medium-selector {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 15px;
        }

        .medium-option {
          position: relative;
          display: grid;
          grid-template-columns:
            48px minmax(0, 1fr) 28px;
          align-items: center;
          gap: 11px;
          min-height: 78px;
          padding: 12px 14px;
          border-radius: 18px;
          border: 2px solid #e2e8f0;
          background: #ffffff;
          color: #0f172a !important;
          cursor: pointer;
          text-align: left;
          transition:
            transform 0.18s ease,
            border-color 0.18s ease,
            box-shadow 0.18s ease;
        }

        .medium-option:hover {
          transform: translateY(-2px);
          box-shadow:
            0 10px 25px
              rgba(15, 23, 42, 0.08);
        }

        .medium-option.active.hindi-medium {
          border-color: #f59e0b;
          background:
            linear-gradient(
              135deg,
              #fff7ed,
              #ffffff
            );
          box-shadow:
            0 10px 28px
              rgba(245, 158, 11, 0.13);
        }

        .medium-option.active.english-medium {
          border-color: #4f46e5;
          background:
            linear-gradient(
              135deg,
              #eef2ff,
              #ffffff
            );
          box-shadow:
            0 10px 28px
              rgba(79, 70, 229, 0.13);
        }

        .medium-icon {
          width: 48px;
          height: 48px;
          border-radius: 15px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f8fafc;
          font-size: 27px;
        }

        .medium-option strong {
          display: block;
          font-size: 15px;
          color: #0f172a !important;
          font-weight: 950;
        }

        .medium-option small {
          display: block;
          margin-top: 3px;
          font-size: 11px;
          color: #64748b !important;
          font-weight: 700;
        }

        .medium-option b {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border-radius: 9px;
          background: #f1f5f9;
          color: #475569 !important;
          font-size: 14px;
        }

        .medium-option.active.hindi-medium b {
          background: #f59e0b;
          color: #ffffff !important;
        }

        .medium-option.active.english-medium b {
          background: #4f46e5;
          color: #ffffff !important;
        }

        .selected-medium-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 13px 15px;
          margin-bottom: 12px;
          border-radius: 14px;
          background: #0f172a;
          color: white !important;
        }

        .selected-medium-heading > div {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .selected-medium-heading > div > span {
          font-size: 24px;
        }

        .selected-medium-heading strong {
          display: block;
          color: #ffffff !important;
          font-size: 14px;
        }

        .selected-medium-heading small {
          display: block;
          margin-top: 2px;
          color: #cbd5e1 !important;
          font-size: 10px;
        }

        .selected-medium-heading > span {
          padding: 7px 10px;
          border-radius: 999px;
          background: rgba(
            255,
            255,
            255,
            0.1
          );
          color: #dbeafe !important;
          font-size: 9px;
          font-weight: 900;
          white-space: nowrap;
        }

        .fee-info-strip {
          display: grid;
          grid-template-columns:
            repeat(3, 1fr);
          gap: 9px;
          margin-bottom: 12px;
        }

        .fee-info-strip > div {
          padding: 11px;
          border-radius: 13px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        .fee-info-strip strong,
        .fee-info-strip span {
          display: block;
        }

        .fee-info-strip strong {
          color: #4f46e5 !important;
          font-size: 10px;
          font-weight: 950;
        }

        .fee-info-strip span {
          margin-top: 3px;
          color: #64748b !important;
          font-size: 9px;
          line-height: 1.4;
        }

        .fee-notice-card {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 13px;
          margin-bottom: 16px;
          border-radius: 14px;
          background:
            linear-gradient(
              135deg,
              #eff6ff,
              #eef2ff
            );
          border: 1px solid #dbeafe;
        }

        .fee-notice-icon {
          width: 35px;
          height: 35px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #ffffff;
          font-size: 18px;
          flex-shrink: 0;
        }

        .fee-notice-card strong,
        .fee-notice-card span {
          display: block;
        }

        .fee-notice-card strong {
          color: #1e3a8a !important;
          font-size: 10px;
        }

        .fee-notice-card span {
          margin-top: 2px;
          color: #475569 !important;
          font-size: 9px;
          line-height: 1.45;
        }

        .class-fee-list {
          display: grid;
          gap: 14px;
        }

        .class-fee-card {
          overflow: hidden;
          border: 1px solid #dbe3ef;
          border-radius: 18px;
          background: #ffffff;
          box-shadow:
            0 6px 20px
              rgba(15, 23, 42, 0.045);
        }

        .class-fee-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 13px 15px;
          background:
            linear-gradient(
              90deg,
              #f8fafc,
              #eef2ff
            );
          border-bottom: 1px solid #e2e8f0;
        }

        .class-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .class-number {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #4f46e5;
          color: white !important;
          font-size: 11px;
          font-weight: 950;
        }

        .class-fee-card-header strong,
        .class-fee-card-header small {
          display: block;
        }

        .class-fee-card-header strong {
          color: #0f172a !important;
          font-size: 15px;
          font-weight: 950;
        }

        .class-fee-card-header small {
          margin-top: 2px;
          color: #64748b !important;
          font-size: 10px;
          font-weight: 700;
        }

        .class-header-price {
          text-align: right;
        }

        .class-header-price span {
          display: block;
          color: #64748b !important;
          font-size: 8px;
          font-weight: 700;
        }

        .class-header-price strong {
          display: block;
          color: #047857 !important;
          font-size: 15px;
          font-weight: 950;
        }

        .fee-session-grid {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 12px;
          padding: 12px;
        }

        .fee-session-card {
          border: 1px solid #e2e8f0;
          border-radius: 15px;
          overflow: hidden;
          background: #ffffff;
        }

        .fee-session-card.one-hour {
          border-color: #bbf7d0;
        }

        .fee-session-card.one-half-hour {
          border-color: #ddd6fe;
        }

        .fee-session-heading {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 11px 12px;
          border-bottom: 1px solid #e2e8f0;
        }

        .one-hour .fee-session-heading {
          background: #f0fdf4;
        }

        .one-half-hour .fee-session-heading {
          background: #f5f3ff;
        }

        .fee-session-heading > span {
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 9px;
          background: white;
          font-size: 17px;
        }

        .fee-session-heading strong,
        .fee-session-heading small {
          display: block;
        }

        .fee-session-heading strong {
          color: #0f172a !important;
          font-size: 10px;
          font-weight: 950;
        }

        .fee-session-heading small {
          margin-top: 2px;
          color: #64748b !important;
          font-size: 9px;
        }

        .subject-fee-list {
          padding: 5px 10px 8px;
        }

        .subject-fee-row {
          min-height: 35px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          border-bottom: 1px dashed #e2e8f0;
          color: #334155 !important;
          font-size: 10px;
        }

        .subject-fee-row:last-child {
          border-bottom: 0;
        }

        .subject-fee-row span {
          color: #475569 !important;
          font-weight: 700;
        }

        .subject-fee-row strong {
          color: #047857 !important;
          font-size: 11px;
          font-weight: 950;
        }

        .one-half-hour
          .subject-fee-row
          strong {
          color: #7c3aed !important;
        }

        .class-fee-note {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 9px 13px;
          background: #f8fafc;
          border-top: 1px solid #e2e8f0;
          color: #64748b !important;
          font-size: 9px;
        }

        .class-fee-note span:first-child {
          color: #16a34a !important;
          font-weight: 950;
        }

        .combo-offer-section {
          margin-top: 18px;
          padding: 17px;
          border-radius: 20px;
          background:
            linear-gradient(
              135deg,
              #fff7ed,
              #fffbeb 45%,
              #f5f3ff
            );
          border: 2px solid #fed7aa;
        }

        .combo-offer-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .combo-offer-heading > div {
          display: flex;
          align-items: center;
          gap: 11px;
        }

        .combo-offer-icon {
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 15px;
          background: #ffffff;
          box-shadow:
            0 6px 16px
              rgba(245, 158, 11, 0.12);
          font-size: 25px;
          flex-shrink: 0;
        }

        .combo-offer-heading small {
          color: #c2410c !important;
          font-size: 8px;
          font-weight: 950;
          letter-spacing: 1px;
        }

        .combo-offer-heading h3 {
          margin: 2px 0 0;
          color: #0f172a !important;
          font-size: 18px;
        }

        .combo-offer-heading p {
          margin: 3px 0 0;
          color: #64748b !important;
          font-size: 10px;
        }

        .combo-medium-badge {
          padding: 7px 10px;
          border-radius: 999px;
          background: #ffffff;
          border: 1px solid #ddd6fe;
          color: #4f46e5 !important;
          font-size: 9px;
          font-weight: 950;
          white-space: nowrap;
        }

        .combo-grid {
          display: grid;
          grid-template-columns:
            repeat(4, minmax(0, 1fr));
          gap: 9px;
        }

        .combo-class-card {
          padding: 12px;
          border-radius: 14px;
          background: rgba(
            255,
            255,
            255,
            0.92
          );
          border: 1px solid #e5e7eb;
          box-shadow:
            0 4px 14px
              rgba(15, 23, 42, 0.04);
        }

        .combo-class-top {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .combo-class-top span {
          color: #94a3b8 !important;
          font-size: 8px;
          font-weight: 900;
        }

        .combo-class-top strong {
          color: #334155 !important;
          font-size: 10px;
          font-weight: 900;
        }

        .combo-price {
          margin-top: 8px;
          color: #7c3aed !important;
          font-size: 21px;
          font-weight: 950;
          letter-spacing: -0.5px;
        }

        .combo-price span {
          color: #7c3aed !important;
          font-size: 13px;
        }

        .combo-price small {
          color: #64748b !important;
          font-size: 8px;
          font-weight: 800;
          margin-left: 2px;
        }

        .combo-detail {
          margin-top: 3px;
          color: #64748b !important;
          font-size: 8px;
          font-weight: 700;
          line-height: 1.4;
        }

        .combo-bottom-note {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 12px;
          padding: 10px 12px;
          border-radius: 12px;
          background: rgba(
            255,
            255,
            255,
            0.8
          );
          border: 1px solid #fed7aa;
        }

        .combo-bottom-note span:first-child {
          font-size: 15px;
        }

        .combo-bottom-note strong {
          color: #c2410c !important;
          font-size: 10px;
        }

        .combo-bottom-note span:last-child {
          color: #64748b !important;
          font-size: 9px;
        }

        .modal-section {
          text-align: center;
          color: #334155;
        }

        .big-info-icon,
        .large-detail-icon {
          width: 58px;
          height: 58px;
          border-radius: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 12px;
          background: #eef2ff;
          font-size: 29px;
        }

        .modal-section h3,
        .simple-detail-modal h3 {
          margin: 0 0 6px;
          font-size: 20px;
          color: #0f172a !important;
        }

        .modal-main-text {
          color: #4f46e5 !important;
          font-weight: 850;
          margin: 0;
        }

        .subject-grid {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin: 20px 0;
        }

        .subject-pill {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 12px;
          border-radius: 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #334155 !important;
          font-size: 12px;
          font-weight: 800;
        }

        .subject-pill span {
          color: #16a34a !important;
        }

        .modal-text-box {
          padding: 15px;
          border-radius: 13px;
          background: #f8fafc;
          color: #334155 !important;
          line-height: 1.7;
          white-space: pre-line;
          text-align: left;
          font-size: 13px;
          border: 1px solid #e2e8f0;
        }

        .timing-modal-grid,
        .modal-card-grid,
        .faculty-modal-grid,
        .contact-modal-grid {
          display: grid;
          grid-template-columns:
            repeat(2, minmax(0, 1fr));
          gap: 13px;
        }

        .timing-modal-card,
        .info-modal-card,
        .contact-detail-card {
          padding: 17px;
          border-radius: 15px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #334155 !important;
        }

        .timing-icon,
        .info-card-icon {
          font-size: 25px;
          margin-bottom: 7px;
        }

        .timing-modal-card h3,
        .info-modal-card h3,
        .contact-detail-card h3 {
          margin: 0 0 6px;
          font-size: 15px;
          color: #0f172a !important;
        }

        .timing-time {
          color: #4f46e5 !important;
          font-weight: 900;
          font-size: 14px;
        }

        .timing-days {
          color: #475569 !important;
          font-size: 11px;
          margin-top: 3px;
          font-weight: 700;
        }

        .timing-modal-card p,
        .info-modal-card p,
        .contact-detail-card p {
          margin: 8px 0 0;
          color: #475569 !important;
          line-height: 1.5;
          font-size: 12px;
        }

        .faculty-modal-card {
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          overflow: hidden;
          background: #f8fafc;
        }

        .faculty-modal-card img,
        .faculty-placeholder {
          width: 100%;
          height: 170px;
          object-fit: cover;
          display: block;
        }

        .faculty-placeholder {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 60px;
          background:
            linear-gradient(
              135deg,
              #dbeafe,
              #ede9fe
            );
        }

        .faculty-modal-body {
          padding: 14px;
        }

        .faculty-modal-body h3 {
          margin: 0 0 4px;
          font-size: 16px;
          color: #0f172a !important;
        }

        .faculty-modal-body strong {
          color: #4f46e5 !important;
          font-size: 12px;
        }

        .faculty-modal-body p {
          margin: 6px 0 0;
          color: #475569 !important;
          font-size: 11px;
          line-height: 1.45;
        }

        .simple-detail-modal {
          text-align: center;
          max-width: 720px;
          margin: 0 auto;
          color: #334155;
        }

        .simple-detail-modal > p {
          color: #475569 !important;
          line-height: 1.7;
          white-space: pre-line;
          font-size: 13px;
        }

        .achievement-points {
          display: grid;
          grid-template-columns:
            repeat(2, 1fr);
          gap: 10px;
          margin-top: 18px;
          text-align: left;
        }

        .achievement-points div {
          padding: 12px;
          background: #f8fafc;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
          color: #334155 !important;
          font-size: 12px;
          font-weight: 700;
        }

        .achievement-points span {
          color: #16a34a !important;
          margin-right: 7px;
        }

        .rule-highlight,
        .why-box {
          margin-top: 18px;
          padding: 15px;
          border-radius: 14px;
          background:
            linear-gradient(
              135deg,
              #eef2ff,
              #ecfdf5
            );
          border: 1px solid #dbeafe;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .rule-highlight strong,
        .why-box strong {
          color: #4f46e5 !important;
        }

        .rule-highlight span,
        .why-box span {
          color: #475569 !important;
          font-size: 12px;
          line-height: 1.5;
        }

        .gallery-modal-grid {
          display: grid;
          grid-template-columns:
            repeat(3, minmax(0, 1fr));
          gap: 13px;
        }

        .gallery-modal-card {
          position: relative;
          height: 210px;
          overflow: hidden;
          border-radius: 15px;
        }

        .gallery-modal-card img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .gallery-modal-card div {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          padding: 30px 12px 11px;
          color: white !important;
          font-size: 12px;
          font-weight: 900;
          background:
            linear-gradient(
              transparent,
              rgba(0, 0, 0, 0.75)
            );
        }

        .gallery-description {
          grid-column: 1 / -1;
          color: #475569 !important;
          font-size: 12px;
          line-height: 1.6;
        }

        .contact-detail-card span {
          font-size: 25px;
        }

        .contact-detail-card a {
          display: block;
          margin-top: 8px;
          color: #4338ca !important;
          font-size: 12px;
          font-weight: 800;
          word-break: break-word;
          text-decoration: none;
        }

        .contact-detail-card a:hover {
          text-decoration: underline;
        }

        .contact-admission-box {
          grid-column: 1 / -1;
          padding: 16px;
          border-radius: 15px;
          background:
            linear-gradient(
              135deg,
              #eef2ff,
              #ecfdf5
            );
          border: 1px solid #dbeafe;
        }

        .contact-admission-box strong {
          color: #4f46e5 !important;
          font-size: 14px;
        }

        .contact-admission-box p {
          margin: 7px 0 0;
          color: #475569 !important;
          line-height: 1.6;
          font-size: 12px;
        }

        .about-modal-image {
          width: 100%;
          height: 190px;
          overflow: hidden;
          border-radius: 16px;
          margin-bottom: 16px;
        }

        .about-modal-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .about-tagline {
          color: #4f46e5 !important;
          font-weight: 850;
        }

        .empty-modal {
          text-align: center;
          padding: 40px 20px;
          color: #334155;
        }

        .empty-icon {
          font-size: 45px;
          margin-bottom: 10px;
        }

        .empty-modal h3 {
          margin: 0 0 5px;
          color: #0f172a !important;
        }

        .empty-modal p {
          color: #475569 !important;
          font-size: 13px;
        }

        @media (max-width: 1120px) {
          .main-layout {
            grid-template-columns:
              minmax(0, 1.25fr)
              minmax(350px, 0.75fr);
          }

          .academy-hero {
            grid-template-columns: 1fr;
          }

          .hero-image-wrap {
            display: none;
          }

          .hero-content {
            min-height: 365px;
          }

          .combo-grid {
            grid-template-columns:
              repeat(3, minmax(0, 1fr));
          }
        }

        @media (max-width: 900px) {
          .racer-login-page {
            padding: 12px;
          }

          .main-layout {
            grid-template-columns: 1fr;
          }

          .login-side {
            position: static;
          }

          .academy-hero {
            min-height: auto;
          }

          .hero-content {
            min-height: auto;
            padding: 32px;
          }

          .option-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

          .fee-session-grid {
            grid-template-columns: 1fr;
          }

          .combo-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 640px) {
          .racer-login-page {
            padding: 8px;
          }

          .top-brand {
            margin-bottom: 10px;
          }

          .brand-mark {
            width: 42px;
            height: 42px;
            font-size: 20px;
          }

          .brand-name {
            font-size: 15px;
          }

          .academy-hero {
            border-radius: 22px;
          }

          .hero-content {
            padding: 25px 20px;
          }

          .hero-content h1 {
            font-size: 45px;
          }

          .hero-description {
            font-size: 13px;
          }

          .hero-mini-stats {
            gap: 7px;
          }

          .hero-mini-stats div {
            padding: 9px;
          }

          .hero-mini-stats strong {
            font-size: 12px;
          }

          .hero-mini-stats span {
            font-size: 9px;
          }

          .basic-info-card {
            padding: 17px;
            border-radius: 19px;
          }

          .basic-info-card h2 {
            font-size: 23px;
          }

          .option-grid {
            grid-template-columns: 1fr;
          }

          .highlight-strip {
            grid-template-columns: 1fr;
          }

          .bottom-options {
            flex-direction: column;
          }

          .racer-login-card {
            padding: 20px 16px;
            border-radius: 21px;
          }

          .login-heading h2 {
            font-size: 22px;
          }

          .page-footer {
            flex-direction: column;
            text-align: center;
          }

          .modal-overlay {
            padding: 8px;
          }

          .details-modal {
            max-height: 94vh;
            border-radius: 20px;
          }

          .modal-header {
            padding: 16px;
          }

          .modal-body {
            padding: 15px;
          }

          .fee-intro {
            flex-direction: column;
            align-items: flex-start;
          }

          .medium-selector {
            grid-template-columns: 1fr;
          }

          .selected-medium-heading {
            align-items: flex-start;
            flex-direction: column;
          }

          .selected-medium-heading > span {
            align-self: flex-start;
          }

          .fee-info-strip {
            grid-template-columns: 1fr;
          }

          .class-fee-card-header {
            align-items: flex-start;
          }

          .class-header-price {
            min-width: 55px;
          }

          .fee-session-grid {
            grid-template-columns: 1fr;
          }

          .combo-offer-heading {
            align-items: flex-start;
            flex-direction: column;
          }

          .combo-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

          .subject-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }

          .timing-modal-grid,
          .modal-card-grid,
          .faculty-modal-grid,
          .contact-modal-grid {
            grid-template-columns: 1fr;
          }

          .achievement-points {
            grid-template-columns: 1fr;
          }

          .gallery-modal-grid {
            grid-template-columns: 1fr;
          }

          .gallery-modal-card {
            height: 190px;
          }

          .contact-admission-box {
            grid-column: auto;
          }
        }

        @media (max-width: 390px) {
          .login-switch {
            grid-template-columns: 1fr;
          }

          .hero-mini-stats {
            grid-template-columns: 1fr;
          }

          .hero-content h1 {
            font-size: 39px;
          }

          .secure-footer {
            flex-wrap: wrap;
          }

          .combo-grid {
            grid-template-columns: 1fr;
          }

          .medium-option {
            grid-template-columns:
              42px minmax(0, 1fr) 25px;
          }

          .medium-icon {
            width: 42px;
            height: 42px;
          }

          .class-fee-card-header {
            flex-direction: column;
            gap: 8px;
          }

          .class-header-price {
            text-align: left;
            align-self: flex-start;
          }
        }


/* RACER ACADEMY PREMIUM MOBILE LOGIN 2026-09-30 */
@media (max-width:700px){
.racer-login-page{min-height:100vh!important;padding:10px!important;background:radial-gradient(circle at 50% 0%,rgba(38,105,210,.26),transparent 38%),linear-gradient(180deg,#020b18 0%,#071b31 52%,#0a2038 100%)!important}.login-side{position:static!important;max-width:430px!important;margin:0 auto!important}.racer-login-card{position:relative!important;overflow:hidden!important;border:1px solid rgba(239,191,74,.34)!important;border-radius:24px!important;padding:18px 15px 15px!important;color:#fff!important;background:linear-gradient(180deg,rgba(7,23,43,.98),rgba(4,16,31,.98))!important;box-shadow:0 24px 60px rgba(0,0,0,.38)!important;backdrop-filter:blur(16px)!important}.racer-login-card:before{content:"";position:absolute;inset:-45% -20% auto auto;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(70,137,255,.28),transparent 68%);pointer-events:none}.racer-login-card:after{content:"";position:absolute;left:-50px;bottom:-70px;width:240px;height:180px;border-radius:50%;background:radial-gradient(circle,rgba(236,177,52,.13),transparent 68%);pointer-events:none}.login-top-decoration{display:none!important}.login-logo{position:relative;z-index:1;align-items:center!important;gap:10px!important;padding-bottom:13px!important;border-bottom:1px solid rgba(255,255,255,.08)!important}.login-logo-icon{width:48px!important;height:48px!important;border-radius:15px!important;background:linear-gradient(145deg,#f6cf66,#d89b26)!important;border:1px solid rgba(255,255,255,.34)!important;box-shadow:0 10px 22px rgba(228,169,48,.18)!important}.login-brand{color:#fff!important;font-size:22px!important;letter-spacing:1.2px!important}.login-brand span{color:#f5c754!important}.login-subtitle{color:#8eabcf!important;font-size:8px!important}.login-switch{position:relative;z-index:1!important;gap:5px!important;padding:5px!important;margin:12px 0 13px!important;border-radius:13px!important;background:rgba(255,255,255,.05)!important;border:1px solid rgba(255,255,255,.08)!important}.switch-button{min-height:40px!important;border:1px solid transparent!important;background:transparent!important;color:#8ea5c4!important;border-radius:10px!important;font-size:9px!important;font-weight:900!important}.switch-button span{font-size:13px!important}.switch-button.active{background:linear-gradient(135deg,#245dc9,#173b83)!important;color:#fff!important;border-color:rgba(255,255,255,.14)!important;box-shadow:0 6px 16px rgba(26,84,183,.22)!important}.racer-login-card:has(.switch-button:nth-child(2).active){border-color:rgba(245,199,84,.48)!important}.racer-login-card:has(.switch-button:nth-child(2).active) .switch-button.active{background:linear-gradient(135deg,#dba92f,#9e6811)!important;color:#fff!important;box-shadow:0 6px 16px rgba(214,160,37,.22)!important}.login-heading{position:relative;z-index:1!important;margin-bottom:12px!important}.portal-badge{display:inline-flex!important;padding:5px 7px!important;border-radius:999px!important;background:rgba(91,141,235,.12)!important;border:1px solid rgba(121,169,255,.16)!important;color:#8fc0ff!important;font-size:6.5px!important;letter-spacing:1px!important}.racer-login-card:has(.switch-button:nth-child(2).active) .portal-badge{background:rgba(238,189,67,.12)!important;border-color:rgba(238,189,67,.18)!important;color:#ffd76f!important}.login-heading h2{margin:8px 0 4px!important;color:#fff!important;font-size:21px!important;letter-spacing:-.3px!important}.login-heading p{margin:0!important;color:#91a8c8!important;font-size:8.5px!important;line-height:1.45!important}.racer-form{position:relative;z-index:1!important;gap:11px!important}.input-group label{margin-bottom:5px!important;color:#b6c7dd!important;font-size:7px!important;letter-spacing:.4px!important}.input-box{min-height:45px!important;padding:0 10px!important;border:1px solid rgba(145,174,213,.18)!important;border-radius:12px!important;background:rgba(255,255,255,.055)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04)!important}.input-box:focus-within{border-color:rgba(103,166,255,.75)!important;background:rgba(255,255,255,.075)!important;box-shadow:0 0 0 3px rgba(58,132,237,.13)!important}.input-box>span{font-size:14px!important}.input-box input{font-size:10px!important;color:#fff!important}.input-box input::placeholder{color:#6f87a9!important}.password-toggle{color:#b4c6de!important;font-size:13px!important}.login-error{background:rgba(153,34,34,.18)!important;border-color:rgba(248,113,113,.25)!important;color:#ffb8b8!important;font-size:8px!important;padding:8px 9px!important}.login-button{min-height:46px!important;border-radius:12px!important;background:linear-gradient(135deg,#f6cd59,#d99d22)!important;color:#101a29!important;font-size:10px!important;box-shadow:0 10px 22px rgba(224,171,49,.18)!important}.login-button span{color:#101a29!important}.secure-footer{position:relative;z-index:1!important;margin-top:11px!important;color:#7590b0!important;font-size:7px!important}.footer-separator{color:#3d5573!important}.login-help{position:relative;z-index:1!important;margin-top:10px!important;padding-top:10px!important;border-top-color:rgba(255,255,255,.08)!important;color:#6e86a6!important;font-size:7px!important}.academy-more-link{display:none!important}.announcement-mini{display:none!important}
}

.mobile-welcome-panel { display: none; }

/* Mobile login is a dedicated layout; desktop styles above remain unchanged. */
@media (max-width: 700px) {
  .racer-login-page { min-height: 100svh !important; padding: 18px 14px 28px !important; display: flex !important; align-items: flex-start !important; justify-content: center !important; background: linear-gradient(180deg, #edf3f8 0%, #f7f9fb 45%, #eef3f7 100%) !important; }
  .background-orb, .background-grid { display: none !important; }
  .page-shell, .main-layout.login-only-layout { width: 100% !important; max-width: 480px !important; margin: 0 auto !important; }
  .main-layout.login-only-layout { display: grid !important; grid-template-columns: minmax(0, 1fr) !important; gap: 14px !important; }
  .login-side { width: 100% !important; max-width: none !important; margin: 0 !important; }
  .racer-login-card { padding: 22px 18px 18px !important; overflow: hidden !important; color: #172d44 !important; background: #fff !important; border: 1px solid #e1e8ef !important; border-radius: 24px !important; box-shadow: 0 18px 48px rgba(24, 51, 78, .12) !important; }
  .racer-login-card::before, .racer-login-card::after, .login-top-decoration { display: none !important; }
  .login-logo { gap: 11px !important; padding: 0 0 17px !important; border-bottom: 1px solid #edf1f4 !important; }
  .login-logo-icon { display: grid !important; width: 44px !important; height: 44px !important; flex: 0 0 44px !important; place-items: center !important; border: 0 !important; border-radius: 14px !important; background: #e66b2e !important; box-shadow: 0 7px 16px rgba(230, 107, 46, .2) !important; }
  .login-logo-icon::after { content: "R"; color: #fff; font-size: 22px; font-weight: 800; line-height: 1; }
  .login-brand { color: #172d44 !important; font-size: 18px !important; letter-spacing: .7px !important; }
  .login-brand span { color: #e66b2e !important; }
  .login-subtitle { margin-top: 3px !important; color: #758495 !important; font-size: 10px !important; }
  .mobile-welcome-panel { position: relative !important; display: flex !important; min-height: 148px !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; overflow: hidden !important; margin: 17px 0 18px !important; padding: 22px 18px !important; border-radius: 19px !important; color: #fff !important; background: linear-gradient(135deg, #102641 0%, #1d4165 100%) !important; }
  .mobile-welcome-panel::after { position: absolute; top: -40px; right: -24px; width: 140px; height: 140px; border: 1px solid rgba(255,255,255,.12); border-radius: 50%; content: ""; box-shadow: 0 0 0 23px rgba(255,255,255,.035), 0 0 0 48px rgba(255,255,255,.025); pointer-events: none; }
  .mobile-welcome-copy { position: relative !important; z-index: 1 !important; display: grid !important; max-width: 270px !important; gap: 9px !important; }
  .mobile-welcome-copy strong { color: #fff !important; font-size: 22px !important; font-weight: 750 !important; line-height: 1.16 !important; letter-spacing: -.4px !important; }
  .mobile-welcome-copy span { color: #d2dfe9 !important; font-size: 13px !important; line-height: 1.45 !important; }
  .mobile-welcome-art { position: relative !important; z-index: 1 !important; display: grid !important; width: 52px !important; height: 52px !important; flex: 0 0 52px !important; place-items: center !important; border-radius: 16px !important; color: #fff !important; background: #e66b2e !important; font-size: 27px !important; }
  .login-switch { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 5px !important; margin: 0 0 19px !important; padding: 5px !important; border: 1px solid #e5ebf0 !important; border-radius: 14px !important; background: #f1f4f7 !important; }
  .switch-button { min-width: 0 !important; min-height: 46px !important; border: 0 !important; border-radius: 10px !important; color: #718293 !important; background: transparent !important; font-size: 12px !important; font-weight: 750 !important; }
  .switch-button.active, .racer-login-card:has(.switch-button:nth-child(2).active) .switch-button.active { color: #17334d !important; background: #fff !important; box-shadow: 0 2px 8px rgba(24,51,78,.10) !important; }
  .login-heading { margin: 0 0 17px !important; }
  .portal-badge { padding: 5px 9px !important; border: 1px solid #e7eef4 !important; border-radius: 99px !important; color: #42627d !important; background: #f1f6fa !important; font-size: 9px !important; letter-spacing: .8px !important; }
  .login-heading h2 { margin: 10px 0 5px !important; color: #172d44 !important; font-size: 25px !important; letter-spacing: -.5px !important; }
  .login-heading p { color: #758495 !important; font-size: 13px !important; line-height: 1.5 !important; }
  .saved-students { margin: 0 0 17px !important; padding: 13px !important; border: 1px solid #e5ebf0 !important; border-radius: 14px !important; color: #30465b !important; background: #f7f9fb !important; }
  .saved-students-heading, .saved-student-text strong { color: #30465b !important; }
  .saved-student-button { min-height: 54px !important; border-color: #e5ebf0 !important; border-radius: 11px !important; color: #30465b !important; background: #fff !important; }
  .racer-form { gap: 15px !important; }
  .input-group label { margin-bottom: 7px !important; color: #30465b !important; font-size: 12px !important; letter-spacing: 0 !important; }
  .input-box { min-height: 56px !important; padding: 0 14px !important; border: 1px solid #dce4eb !important; border-radius: 12px !important; background: #fff !important; box-shadow: none !important; }
  .input-box:focus-within { border-color: #6f9cbd !important; background: #fff !important; box-shadow: 0 0 0 3px rgba(67, 117, 154, .12) !important; }
  .input-box input { color: #172d44 !important; font-size: 16px !important; }
  .input-box input::placeholder { color: #9aa7b4 !important; }
  .password-toggle { color: #60768a !important; }
  .login-error { padding: 10px 12px !important; border-radius: 11px !important; color: #9b2c2c !important; background: #fff1f0 !important; font-size: 12px !important; }
  .login-button { min-height: 56px !important; border-radius: 13px !important; color: #fff !important; background: #e66b2e !important; box-shadow: 0 8px 18px rgba(230,107,46,.2) !important; font-size: 15px !important; font-weight: 750 !important; }
  .login-button span { color: #fff !important; }
  .secure-footer { margin-top: 16px !important; color: #718293 !important; font-size: 10px !important; }
  .footer-separator { color: #b2bdc7 !important; }
  .login-help { margin-top: 13px !important; padding-top: 13px !important; border-top: 1px solid #edf1f4 !important; color: #718293 !important; font-size: 11px !important; line-height: 1.55 !important; }
  .academy-more-link { display: inline-flex !important; min-height: 42px !important; align-items: center !important; justify-content: center !important; margin: 8px auto 0 !important; color: #42627d !important; background: transparent !important; font-size: 12px !important; }
  .announcement-mini { display: flex !important; }
  .page-footer { display: none !important; }
}

@media (max-width: 700px) and (max-height: 760px) {
  .racer-login-page { min-height: 100svh !important; padding: 5px 10px 7px !important; align-items: center !important; }
  .racer-login-card { padding: 10px 12px 8px !important; border-radius: 18px !important; }
  .login-logo { padding-bottom: 6px !important; gap: 8px !important; }
  .login-logo-icon { width: 34px !important; height: 34px !important; flex-basis: 34px !important; border-radius: 11px !important; }
  .login-brand { font-size: 14px !important; }
  .login-subtitle { font-size: 8px !important; }
  .mobile-welcome-panel { min-height: 58px !important; margin: 6px 0 7px !important; padding: 8px 11px !important; border-radius: 13px !important; }
  .mobile-welcome-copy { gap: 0 !important; }
  .mobile-welcome-copy strong { font-size: 16px !important; }
  .mobile-welcome-copy span { display: none !important; }
  .mobile-welcome-art { width: 34px !important; height: 34px !important; flex-basis: 34px !important; border-radius: 10px !important; font-size: 18px !important; }
  .login-switch { min-height: 36px !important; margin-bottom: 7px !important; padding: 3px !important; }
  .switch-button { min-height: 28px !important; font-size: 10px !important; }
  .login-heading { margin-bottom: 7px !important; }
  .portal-badge { display: none !important; }
  .login-heading h2 { margin: 0 !important; font-size: 19px !important; }
  .login-heading p { display: none !important; }
  .racer-form { gap: 7px !important; }
  .input-group label { margin-bottom: 3px !important; font-size: 10px !important; }
  .input-box { min-height: 40px !important; padding: 0 11px !important; }
  .login-button { min-height: 44px !important; }
  .secure-footer, .login-help, .academy-more-link { display: none !important; }
  .saved-students { display: flex !important; align-items: center !important; gap: 8px !important; margin-bottom: 7px !important; padding: 4px 7px !important; }
  .saved-students-heading { display: none !important; }
  .saved-student-list { display: flex !important; min-width: 0 !important; max-height: 36px !important; flex: 1 !important; gap: 6px !important; overflow-x: auto !important; overflow-y: hidden !important; }
  .saved-student-button { width: auto !important; min-width: max-content !important; min-height: 34px !important; height: 34px !important; padding: 4px 7px !important; border-radius: 9px !important; }
  .saved-student-avatar, .saved-student-arrow { display: none !important; }
  .saved-student-text { display: flex !important; align-items: center !important; gap: 5px !important; }
  .saved-student-text strong, .saved-student-text small { font-size: 9px !important; }
  .academy-more-link { display: inline-flex !important; min-height: 32px !important; margin-top: 3px !important; }
}

.credential-box { position: relative !important; display: flex !important; align-items: center !important; gap: 6px !important; overflow: hidden !important; }
.credential-box > span { flex: 0 0 0 !important; }
.credential-cells { display: flex !important; min-width: 0 !important; flex: 1 1 auto !important; align-items: center !important; gap: 4px !important; overflow-x: auto !important; overflow-y: hidden !important; scrollbar-width: none !important; pointer-events: none !important; }
.credential-cells::-webkit-scrollbar { display: none !important; }
.credential-cell { display: grid !important; width: 26px !important; height: 31px !important; flex: 0 0 26px !important; place-items: center !important; border: 1px solid rgba(90, 120, 152, .24) !important; border-radius: 7px !important; color: #18344d !important; background: linear-gradient(180deg, #fff, #f4f7fa) !important; font-size: 13px !important; font-weight: 800 !important; line-height: 1 !important; box-shadow: inset 0 1px 2px rgba(25, 52, 77, .04) !important; }
.credential-cell.is-hint { color: #6c8195 !important; border-style: dashed !important; background: #f0f4f8 !important; }
.credential-native-input { position: absolute !important; z-index: 2 !important; inset: 0 !important; width: 100% !important; height: 100% !important; padding: 0 !important; border: 0 !important; opacity: .015 !important; color: transparent !important; -webkit-text-fill-color: transparent !important; caret-color: transparent !important; background: transparent !important; cursor: text !important; }
.credential-box .password-toggle { position: relative !important; z-index: 4 !important; flex: 0 0 auto !important; }
@media (max-width: 700px) {
  .credential-cells { gap: 3px !important; }
  .credential-cell { width: 24px !important; height: 29px !important; flex-basis: 24px !important; border-radius: 6px !important; font-size: 12px !important; }
}

.credential-hint { display:block!important; margin:5px 2px 0!important; color:#90a7c4!important; font-size:10px!important; line-height:1.35!important; }
.credential-cell.is-fixed { color:#fff!important; border-color:rgba(255,255,255,.42)!important; background:linear-gradient(150deg,#3275e8,#2147a0)!important; box-shadow:0 5px 12px rgba(31,93,194,.24)!important; }
.credential-cells--student .credential-cell:not(.is-fixed):not(:empty) { color:#fff!important; border-color:rgba(255,255,255,.42)!important; background:linear-gradient(150deg,#3275e8,#2147a0)!important; box-shadow:0 5px 12px rgba(31,93,194,.2)!important; }
.credential-cells--teacher .credential-cell:not(:empty) { color:#fff!important; border-color:rgba(255,255,255,.42)!important; background:linear-gradient(150deg,#3275e8,#2147a0)!important; box-shadow:0 5px 12px rgba(31,93,194,.2)!important; }
.credential-cells--password .credential-cell { color:#6c4c09!important; border-color:rgba(210,158,37,.45)!important; background:linear-gradient(155deg,#fff6d7,#f8dc84)!important; box-shadow:inset 0 1px 2px rgba(155,105,10,.08),0 3px 9px rgba(183,135,29,.12)!important; }
.credential-cells--password .credential-cell:not(:empty) { border-color:#e6bd50!important; background:linear-gradient(155deg,#ffe99e,#f4c94e)!important; }
.credential-box:focus-within .credential-cell:not(.is-fixed) { border-color:rgba(103,166,255,.62)!important; }
.login-logo-icon { overflow:hidden!important; padding:0!important; }
.login-logo-icon img { display:block!important; width:100%!important; height:100%!important; object-fit:cover!important; border-radius:inherit!important; }
.login-logo-icon::after { content:none!important; }
.login-side { max-width:940px!important; width:100%!important; }
.racer-login-card { display:grid!important; grid-template-columns:minmax(280px,.92fr) minmax(360px,1.08fr)!important; grid-template-rows:auto auto auto auto auto auto auto!important; column-gap:34px!important; row-gap:0!important; padding:28px!important; border-radius:30px!important; }
.login-logo { grid-column:1/-1!important; grid-row:1!important; margin-bottom:24px!important; }
.mobile-welcome-panel { grid-column:1!important; grid-row:2/8!important; display:flex!important; min-height:100%!important; flex-direction:column!important; align-items:flex-start!important; justify-content:space-between!important; gap:22px!important; margin:0!important; padding:30px!important; border:1px solid rgba(255,255,255,.13)!important; border-radius:24px!important; background:radial-gradient(circle at 15% 10%,rgba(255,255,255,.2),transparent 32%),linear-gradient(150deg,#2c75ed,#142f76 66%,#101d4e)!important; }
.mobile-welcome-student::before,.mobile-welcome-teacher::before { content:"RACER ACADEMY  /  LEARNING PORTAL"; position:relative; z-index:1; color:rgba(255,255,255,.68); font-size:10px; font-weight:900; letter-spacing:1.5px; }
.mobile-welcome-copy { max-width:100%!important; gap:12px!important; }
.mobile-welcome-copy strong { font-size:clamp(27px,3vw,40px)!important; line-height:1.12!important; }
.mobile-welcome-copy span { font-size:15px!important; }
.mobile-welcome-art { width:112px!important; height:112px!important; flex-basis:112px!important; align-self:flex-end!important; border:1px solid rgba(255,255,255,.6)!important; border-radius:30px!important; background:#101957!important; box-shadow:0 16px 35px rgba(3,11,38,.3)!important; }
.mobile-welcome-art img { width:100%!important;height:100%!important;object-fit:cover!important;border-radius:inherit!important; }
.login-switch { grid-column:2!important;grid-row:2!important;margin:0 0 19px!important; }
.login-heading { grid-column:2!important;grid-row:3!important; }
.racer-form { grid-column:2!important;grid-row:4!important; }
.secure-footer { grid-column:2!important;grid-row:5!important; }
.login-help { grid-column:2!important;grid-row:6!important; }
.academy-more-link { grid-column:2!important;grid-row:7!important; }
.racer-login-card--student { border-color:rgba(80,139,249,.44)!important; }
.racer-login-card--teacher { border-color:rgba(245,199,84,.5)!important; }
.racer-login-card--teacher .mobile-welcome-panel { background:radial-gradient(circle at 15% 10%,rgba(255,255,255,.18),transparent 32%),linear-gradient(150deg,#234566,#122d49 68%,#101a32)!important; }
.racer-login-card--teacher .mobile-welcome-art { border-color:rgba(245,199,84,.68)!important; box-shadow:0 16px 35px rgba(3,11,38,.3),0 0 28px rgba(245,199,84,.12)!important; }
.racer-login-card--teacher .credential-cell.is-fixed { background:linear-gradient(150deg,#d7a936,#9c6f19)!important; }

@media (max-width:700px) {
  .racer-login-page { padding:14px 12px 24px!important; align-items:center!important; background:radial-gradient(circle at 0% 0%,rgba(51,119,231,.18),transparent 35%),linear-gradient(180deg,#07172a,#0a203a)!important; }
  .page-shell,.main-layout.login-only-layout { width:100%!important;max-width:500px!important; }
  .main-layout.login-only-layout { display:block!important; }
  .login-side { width:100%!important;max-width:none!important; }
  .racer-login-card { display:flex!important;flex-direction:column!important;gap:0!important;padding:18px 16px!important;border-radius:25px!important; }
  .login-logo { margin-bottom:14px!important;padding-bottom:13px!important; }
  .login-brand { font-size:19px!important; }
  .login-subtitle { font-size:9px!important; }
  .mobile-welcome-panel { display:flex!important;min-height:116px!important;flex-direction:row!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;margin:0 0 17px!important;padding:17px!important;border-radius:19px!important; }
  .mobile-welcome-student::before,.mobile-welcome-teacher::before { display:none!important; }
  .mobile-welcome-copy { max-width:calc(100% - 66px)!important;gap:6px!important; }
  .mobile-welcome-copy strong { font-size:20px!important; }
  .mobile-welcome-copy span { display:block!important;font-size:11px!important;line-height:1.4!important; }
  .mobile-welcome-art { width:60px!important;height:60px!important;flex:0 0 60px!important;border-radius:17px!important; }
  .racer-login-card--teacher .mobile-welcome-panel { background:radial-gradient(circle at 15% 10%,rgba(255,255,255,.18),transparent 32%),linear-gradient(150deg,#31566f,#142f49 68%,#101a32)!important; }
  .login-switch { margin:0 0 17px!important; }
  .login-heading { margin-bottom:14px!important; }
  .login-heading p { display:block!important;font-size:11px!important; }
  .portal-badge { font-size:8px!important; }
  .login-heading h2 { font-size:25px!important; }
  .racer-form { gap:12px!important; }
  .input-group label { font-size:10px!important; }
  .input-box { min-height:48px!important; }
  .credential-cell { width:25px!important;height:31px!important;flex-basis:25px!important; }
  .credential-hint { font-size:9px!important; }
  .login-button { min-height:48px!important;font-size:12px!important; }
  .racer-login-card--student .login-button { color:#fff!important;background:linear-gradient(135deg,#3177ef,#2448be)!important;box-shadow:0 9px 20px rgba(39,91,202,.23)!important; }
  .racer-login-card--student .login-button span { color:#fff!important; }
  .racer-login-card--teacher .login-button { color:#18263a!important;background:linear-gradient(135deg,#f4ce69,#d9a32f)!important;box-shadow:0 9px 20px rgba(193,145,39,.22)!important; }
  .racer-login-card--teacher .login-button span { color:#18263a!important; }
  .racer-login-card--student .switch-button.active { color:#fff!important;background:linear-gradient(135deg,#3177ef,#2448be)!important; }
  .racer-login-card--teacher .switch-button.active { color:#202b3a!important;background:linear-gradient(135deg,#f4ce69,#d9a32f)!important; }
  .secure-footer { display:block!important;font-size:9px!important; }
  .login-help { display:block!important;font-size:9px!important; }
  .academy-more-link { display:none!important; }
}
@media (max-width:380px) {
  .racer-login-card { padding:15px 12px!important; }
  .credential-cell { width:22px!important;height:29px!important;flex-basis:22px!important; }
  .credential-cells { gap:2px!important; }
  .mobile-welcome-copy strong { font-size:18px!important; }
}
@media (min-width:701px) {
  .racer-login-page { display:flex!important;align-items:center!important;justify-content:center!important;min-height:100vh!important;min-height:100svh!important;padding:44px!important;overflow-x:hidden!important; }
  .page-shell { width:100%!important;max-width:1280px!important;margin:auto!important; }
  .main-layout.login-only-layout { display:grid!important;width:100%!important;max-width:1280px!important;grid-template-columns:minmax(0,1fr)!important;justify-content:center!important;gap:0!important;margin:auto!important; }
  .login-side { position:static!important;width:100%!important;max-width:1180px!important;margin:0 auto!important; }
  .racer-login-card { width:100%!important;min-width:0!important;max-width:1180px!important;margin:0 auto!important;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr)!important;column-gap:clamp(30px,4vw,64px)!important;padding:clamp(32px,4vw,58px)!important;border-radius:32px!important; }
  .mobile-welcome-panel .mobile-welcome-copy strong { color:#fff!important; }
  .mobile-welcome-panel .mobile-welcome-copy span { color:rgba(255,255,255,.82)!important; }
}

/* Keep login controls fixed to the form width as the character cells grow. */
.racer-login-card .racer-form { width:100%!important; min-width:0!important; }
.racer-login-card .racer-form > .input-group,
.racer-login-card .racer-form > .login-button,
.racer-login-card .racer-form > .login-error { width:100%!important; min-width:0!important; max-width:100%!important; box-sizing:border-box!important; }
.racer-login-card .input-box { width:100%!important; min-width:0!important; max-width:100%!important; box-sizing:border-box!important; }
.racer-login-card .credential-cells { min-width:0!important; max-width:100%!important; }

/* Premium login finish: richer desktop split panel, touch-friendly mobile form. */
.racer-login-page {
  isolation:isolate!important;
  background:
    radial-gradient(ellipse at 14% 14%,rgba(37,99,235,.23),transparent 34%),
    radial-gradient(ellipse at 88% 82%,rgba(212,164,59,.12),transparent 31%),
    linear-gradient(135deg,#061326 0%,#0a1d35 52%,#101b34 100%)!important;
}
.racer-login-page:before,.racer-login-page:after {
  position:fixed;z-index:-1;border:1px solid rgba(232,193,97,.13);border-radius:50%;content:"";pointer-events:none;
}
.racer-login-page:before { top:-260px;right:-150px;width:620px;height:620px;box-shadow:0 0 0 26px rgba(232,193,97,.025),0 0 0 54px rgba(232,193,97,.02),0 0 110px rgba(41,114,220,.14); }
.racer-login-page:after { bottom:-330px;left:-220px;width:660px;height:660px;box-shadow:0 0 0 25px rgba(113,164,235,.025),0 0 0 52px rgba(113,164,235,.02); }
.background-grid { opacity:.16!important;background-size:42px 42px!important; }
.orb-one { background:#1c63c4!important;opacity:.17!important;filter:blur(34px)!important; }
.orb-two { background:#b98220!important;opacity:.12!important;filter:blur(42px)!important; }
.page-shell { max-width:1280px!important; }
.racer-login-card {
  border:1px solid rgba(229,190,94,.38)!important;
  border-radius:32px!important;
  background:linear-gradient(145deg,rgba(9,26,48,.97),rgba(5,17,33,.985))!important;
  box-shadow:0 34px 90px rgba(0,0,0,.46),0 0 0 7px rgba(255,255,255,.018),inset 0 1px rgba(255,255,255,.09)!important;
}
.racer-login-card:before { inset:-38% -10% auto auto!important;width:390px!important;height:390px!important;background:radial-gradient(circle,rgba(60,132,232,.25),rgba(62,120,205,.08) 38%,transparent 69%)!important; }
.racer-login-card:after { width:340px!important;height:250px!important;background:radial-gradient(circle,rgba(226,180,72,.16),transparent 70%)!important; }
.login-logo { align-items:center!important; }
.login-logo-icon { border-radius:17px!important;box-shadow:0 0 0 4px rgba(232,190,89,.1),0 12px 28px rgba(222,169,50,.22)!important; }
.login-brand { letter-spacing:1.5px!important; }
.login-subtitle { color:#9db3d0!important;letter-spacing:.35px!important; }
.mobile-welcome-panel {
  position:relative!important;isolation:isolate!important;overflow:hidden!important;
  border:1px solid rgba(255,255,255,.18)!important;
  background:radial-gradient(circle at 20% 14%,rgba(255,255,255,.17),transparent 34%),radial-gradient(circle at 100% 100%,rgba(36,199,218,.22),transparent 38%),linear-gradient(145deg,#2364cd 0%,#183f91 52%,#111f58 100%)!important;
  box-shadow:inset 0 1px rgba(255,255,255,.18),0 20px 48px rgba(0,0,0,.2)!important;
}
.mobile-welcome-panel:after { z-index:-1!important;top:auto!important;right:-58px!important;bottom:-110px!important;width:310px!important;height:310px!important;border-color:rgba(255,226,152,.28)!important;box-shadow:0 0 0 18px rgba(255,226,152,.045),0 0 0 39px rgba(255,226,152,.035),0 0 65px rgba(64,170,239,.16)!important; }
.mobile-welcome-panel:before { position:relative!important;z-index:1!important;color:#ffe9ad!important;font-size:10px!important;font-weight:950!important;letter-spacing:1.7px!important; }
.mobile-welcome-copy { position:relative!important;z-index:1!important; }
.mobile-welcome-copy strong { text-wrap:balance!important;text-shadow:0 4px 18px rgba(2,15,50,.2)!important; }
.mobile-welcome-art { position:relative!important;overflow:hidden!important;border:1px solid rgba(255,233,175,.66)!important;box-shadow:0 0 0 7px rgba(255,255,255,.06),0 20px 44px rgba(0,0,0,.28)!important; }
.mobile-welcome-art:after { position:absolute;inset:0;border-radius:inherit;background:linear-gradient(145deg,rgba(255,255,255,.22),transparent 48%);content:"";pointer-events:none; }
.mobile-welcome-art { perspective:700px!important;transform-style:preserve-3d!important;background:linear-gradient(145deg,#f9e8ae,#d2a43d 48%,#fff1b8)!important;animation:ra-logo-float 4s ease-in-out infinite!important; }
.mobile-welcome-art img { transform:translateZ(10px) rotateY(-9deg) rotateX(5deg) scale(.88)!important;filter:drop-shadow(0 12px 10px rgba(10,20,48,.42))!important; }
.mobile-welcome-art:before { position:absolute!important;inset:-40% auto -40% -65%!important;z-index:2!important;width:38%!important;transform:rotate(20deg)!important;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent)!important;content:""!important;animation:ra-logo-shine 4.5s ease-in-out infinite!important;pointer-events:none!important; }
@keyframes ra-logo-float { 0%,100%{transform:translateY(0) rotateY(0)} 50%{transform:translateY(-4px) rotateY(4deg)} }
@keyframes ra-logo-shine { 0%,30%{left:-65%;opacity:0} 46%{opacity:1} 70%,100%{left:135%;opacity:0} }
.racer-login-card--student .mobile-welcome-panel { background:radial-gradient(circle at 20% 14%,rgba(255,255,255,.17),transparent 34%),radial-gradient(circle at 100% 100%,rgba(36,199,218,.22),transparent 38%),linear-gradient(145deg,#2364cd 0%,#183f91 52%,#111f58 100%)!important; }
.racer-login-card--teacher .mobile-welcome-panel { background:radial-gradient(circle at 20% 14%,rgba(255,255,255,.15),transparent 34%),radial-gradient(circle at 100% 100%,rgba(235,178,62,.2),transparent 38%),linear-gradient(145deg,#45647e 0%,#203c57 52%,#111f35 100%)!important; }
.login-switch { border:1px solid rgba(255,255,255,.1)!important;background:rgba(255,255,255,.045)!important;box-shadow:inset 0 1px rgba(255,255,255,.035)!important; }
.switch-button { transition:background .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease!important; }
.switch-button:not(.active):hover { color:#e9f2ff!important;background:rgba(255,255,255,.06)!important; }
.racer-login-card--student .switch-button.active { background:linear-gradient(135deg,#347bea,#2250b7)!important;box-shadow:0 8px 22px rgba(35,102,214,.27),inset 0 1px rgba(255,255,255,.18)!important; }
.racer-login-card--teacher .switch-button.active { background:linear-gradient(135deg,#f3d17b,#c48a21)!important;box-shadow:0 8px 22px rgba(205,151,37,.2),inset 0 1px rgba(255,255,255,.28)!important; }
.portal-badge { padding:6px 10px!important;border-color:rgba(138,183,249,.25)!important;background:rgba(63,120,206,.13)!important;color:#b4d4ff!important; }
.racer-login-card--teacher .portal-badge { border-color:rgba(244,206,111,.25)!important;background:rgba(196,141,32,.13)!important;color:#ffdf91!important; }
.login-heading h2 { letter-spacing:-.8px!important; }
.login-heading p { color:#a2b4cd!important; }
.input-group label { color:#d5e1f0!important;font-size:10px!important;letter-spacing:.65px!important; }
.input-box { border-color:rgba(157,184,219,.24)!important;background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.035))!important;box-shadow:inset 0 1px rgba(255,255,255,.045)!important; }
.input-box:focus-within { border-color:rgba(113,176,255,.85)!important;box-shadow:0 0 0 4px rgba(54,127,226,.15),inset 0 1px rgba(255,255,255,.08)!important; }
.credential-cell { border-color:rgba(161,187,219,.28)!important;background:linear-gradient(180deg,rgba(28,53,82,.92),rgba(12,31,54,.94))!important;color:#d8e7fa!important; }
.credential-cell.is-fixed,.credential-cells--student .credential-cell:not(.is-fixed):not(:empty),.credential-cells--teacher .credential-cell:not(:empty) { border-color:rgba(132,183,255,.65)!important;background:linear-gradient(150deg,#4388ed,#2458b4)!important;box-shadow:0 4px 12px rgba(35,103,210,.22)!important; }
.credential-cells--password .credential-cell { border-color:rgba(238,202,119,.4)!important;background:linear-gradient(155deg,rgba(107,84,34,.72),rgba(65,48,22,.82))!important;color:#ffe5a2!important; }
.credential-cells--password .credential-cell:not(:empty) { border-color:#f0cd72!important;background:linear-gradient(155deg,#ffe7a1,#dca83d)!important;color:#29200f!important; }
.credential-hint { color:#8ea5c3!important;font-size:10px!important; }
.login-button { position:relative!important;overflow:hidden!important;min-height:54px!important;border:1px solid rgba(255,235,183,.56)!important;border-radius:15px!important;background:linear-gradient(115deg,#ffe39a 0%,#e8bb56 48%,#ca8f29 100%)!important;color:#162238!important;font-size:14px!important;letter-spacing:.2px!important;box-shadow:0 12px 28px rgba(201,147,39,.23),inset 0 1px rgba(255,255,255,.48)!important;transition:transform .18s ease,filter .18s ease,box-shadow .18s ease!important; }
.login-button:after { position:absolute;top:-80%;left:-30%;width:22%;height:260%;transform:rotate(22deg);background:linear-gradient(90deg,transparent,rgba(255,255,255,.38),transparent);content:"";transition:left .55s ease; }
.login-button:hover:not(:disabled) { transform:translateY(-2px)!important;filter:brightness(1.04)!important;box-shadow:0 16px 30px rgba(201,147,39,.3),inset 0 1px rgba(255,255,255,.5)!important; }
.login-button:hover:not(:disabled):after { left:115%; }
.racer-login-card--student .login-button { color:#fff!important;border-color:rgba(153,196,255,.56)!important;background:linear-gradient(115deg,#4d94ff,#3470df 52%,#2447ac)!important;box-shadow:0 12px 28px rgba(38,99,212,.28),inset 0 1px rgba(255,255,255,.23)!important; }
.racer-login-card--student .login-button span { color:#fff!important; }
.racer-login-card--student .login-button:hover:not(:disabled) { box-shadow:0 16px 30px rgba(38,99,212,.36),inset 0 1px rgba(255,255,255,.25)!important; }
.secure-footer { color:#a1b5d1!important;letter-spacing:.2px!important; }
.login-help { border-top-color:rgba(255,255,255,.11)!important;color:#8da3c1!important; }
.academy-more-link { color:#d0b46d!important; }
.academy-more-link:hover { color:#ffe49c!important; }
.page-footer { color:#a2b6d2!important; }
.login-error { border-color:rgba(255,133,133,.3)!important;background:rgba(123,31,42,.25)!important;backdrop-filter:blur(10px)!important; }
.racer-login-card :is(button,input):focus-visible { outline:3px solid rgba(135,190,255,.82)!important;outline-offset:3px!important; }
@media(min-width:701px) {
  .racer-login-page { padding:clamp(28px,5vw,72px)!important; }
  .racer-login-card { min-height:600px!important;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr)!important;column-gap:clamp(36px,5vw,76px)!important;padding:clamp(36px,5vw,68px)!important; }
  .login-logo { margin-bottom:30px!important;padding-bottom:19px!important; }
  .mobile-welcome-panel { min-height:490px!important;padding:clamp(30px,4vw,48px)!important;border-radius:28px!important; }
  .mobile-welcome-copy { align-self:flex-start!important;margin-top:auto!important;margin-bottom:auto!important; }
  .mobile-welcome-copy strong { font-size:clamp(34px,4vw,52px)!important; }
  .mobile-welcome-copy span { max-width:330px!important;font-size:16px!important;line-height:1.65!important; }
  .mobile-welcome-art { width:126px!important;height:126px!important;flex-basis:126px!important;border-radius:34px!important; }
  .login-switch { margin-bottom:24px!important; }
  .switch-button { min-height:52px!important;font-size:12px!important; }
  .login-heading { margin-bottom:20px!important; }
  .portal-badge { font-size:9px!important; }
  .login-heading h2 { font-size:clamp(30px,3vw,38px)!important; }
  .login-heading p { font-size:14px!important; }
  .racer-form { gap:17px!important; }
  .input-box { min-height:58px!important; }
  .credential-cell { width:30px!important;height:36px!important;flex-basis:30px!important;border-radius:9px!important;font-size:14px!important; }
}
@media(max-width:700px) {
  .racer-login-page { min-height:100svh!important;padding:14px 13px calc(20px + env(safe-area-inset-bottom))!important;background:radial-gradient(ellipse at 0% 0%,rgba(44,111,227,.21),transparent 42%),radial-gradient(ellipse at 100% 100%,rgba(213,157,43,.1),transparent 34%),linear-gradient(160deg,#061326,#0b203a 55%,#101a33)!important; }
  .racer-login-card { border-radius:27px!important;padding:20px 17px 18px!important;box-shadow:0 24px 60px rgba(0,0,0,.38),0 0 0 5px rgba(255,255,255,.018),inset 0 1px rgba(255,255,255,.09)!important; }
  .login-logo { margin-bottom:16px!important;padding-bottom:14px!important; }
  .login-logo-icon { width:46px!important;height:46px!important;flex-basis:46px!important; }
  .mobile-welcome-panel { min-height:126px!important;margin-bottom:17px!important;padding:17px!important;border-radius:20px!important; }
  .mobile-welcome-copy { gap:7px!important; }
  .mobile-welcome-copy strong { font-size:clamp(19px,5vw,23px)!important; }
  .mobile-welcome-copy span { max-width:235px!important;font-size:12px!important; }
  .mobile-welcome-art { width:62px!important;height:62px!important;flex-basis:62px!important;border-radius:18px!important; }
  .login-switch { margin-bottom:18px!important; }
  .switch-button { min-height:46px!important;font-size:11px!important; }
  .login-heading { margin-bottom:15px!important; }
  .login-heading h2 { font-size:26px!important; }
  .login-heading p { font-size:12px!important; }
  .racer-form { gap:14px!important; }
  .input-group label { font-size:11px!important; }
  .input-box { min-height:52px!important;border-radius:14px!important; }
  .credential-cell { width:25px!important;height:32px!important;flex-basis:25px!important; }
  .login-button { min-height:52px!important;font-size:13px!important; }
  .secure-footer { margin-top:15px!important;font-size:9px!important; }
  .login-help { margin-top:13px!important;padding-top:12px!important;font-size:9px!important; }
  .page-footer { display:flex!important;gap:4px!important;padding:13px 4px 0!important;font-size:9px!important; }
}
@media(max-width:380px) {
  .racer-login-page { padding-right:10px!important;padding-left:10px!important; }
  .racer-login-card { padding:17px 13px!important; }
  .mobile-welcome-panel { min-height:112px!important;padding:14px!important; }
  .mobile-welcome-art { width:54px!important;height:54px!important;flex-basis:54px!important; }
  .credential-cell { width:22px!important;height:29px!important;flex-basis:22px!important; }
}
@media(max-width:700px) and (max-height:760px) {
  .racer-login-page { align-items:flex-start!important;padding-top:8px!important; }
  .racer-login-card { padding:13px 14px!important; }
  .mobile-welcome-panel { min-height:74px!important;margin-bottom:10px!important;padding:10px 13px!important; }
  .mobile-welcome-copy span { display:block!important; }
  .mobile-welcome-art { width:42px!important;height:42px!important;flex-basis:42px!important; }
  .login-logo { margin-bottom:10px!important;padding-bottom:9px!important; }
  .login-switch { margin-bottom:10px!important; }
  .login-heading { margin-bottom:9px!important; }
  .login-heading p { display:block!important; }
  .racer-form { gap:9px!important; }
  .input-box { min-height:44px!important; }
  .login-button { min-height:46px!important; }
}
@media(prefers-reduced-motion:reduce) {
  .login-button,.switch-button { transition:none!important; }
  .login-button:after { display:none!important; }
}

/* Bright, colorful academy palette requested for the login screen. */
.racer-login-page {
  background:
    radial-gradient(ellipse at 12% 10%,rgba(255,196,113,.29),transparent 31%),
    radial-gradient(ellipse at 88% 17%,rgba(124,143,255,.25),transparent 34%),
    radial-gradient(ellipse at 76% 92%,rgba(92,221,212,.2),transparent 32%),
    linear-gradient(135deg,#f8fbff 0%,#eef5ff 52%,#fff8ef 100%)!important;
  color:#17324d!important;
}
.racer-login-page:before,.racer-login-page:after { border-color:rgba(70,128,225,.12)!important;box-shadow:0 0 0 26px rgba(109,151,235,.035),0 0 0 54px rgba(245,171,76,.03)!important; }
.background-grid { opacity:.11!important;background-image:linear-gradient(rgba(38,76,122,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(38,76,122,.035) 1px,transparent 1px)!important; }
.orb-one { background:#99baff!important;opacity:.3!important; }
.orb-two { background:#ffd28a!important;opacity:.28!important; }
.racer-login-card {
  border:1px solid rgba(77,122,188,.17)!important;
  background:rgba(255,255,255,.96)!important;
  box-shadow:0 30px 85px rgba(42,78,122,.17),0 0 0 7px rgba(255,255,255,.5),inset 0 1px #fff!important;
  color:#183650!important;
}
.racer-login-card:before { background:radial-gradient(circle,rgba(111,162,255,.18),rgba(255,207,133,.08) 45%,transparent 70%)!important; }
.racer-login-card:after { background:radial-gradient(circle,rgba(255,187,99,.17),transparent 70%)!important; }
.login-logo { border-bottom:1px solid #edf1f7!important; }
.login-logo-icon { border-color:#fff!important;box-shadow:0 0 0 4px rgba(86,133,228,.08),0 12px 25px rgba(77,120,203,.2)!important; }
.login-brand { color:#163b62!important; }
.login-brand span { color:#4a78df!important; }
.login-subtitle { color:#72859b!important; }
.mobile-welcome-panel {
  border-color:rgba(255,255,255,.65)!important;
  background:radial-gradient(circle at 17% 12%,rgba(255,255,255,.38),transparent 34%),radial-gradient(circle at 93% 92%,rgba(255,220,118,.55),transparent 34%),linear-gradient(135deg,#458ef0 0%,#675cde 56%,#a64fb7 100%)!important;
  box-shadow:inset 0 1px rgba(255,255,255,.52),0 20px 45px rgba(76,103,193,.2)!important;
}
.mobile-welcome-panel:after { border-color:rgba(255,255,255,.38)!important;box-shadow:0 0 0 18px rgba(255,255,255,.1),0 0 0 39px rgba(255,224,144,.12),0 0 65px rgba(255,255,255,.22)!important; }
.mobile-welcome-panel:before { color:#fff2c8!important;text-shadow:0 2px 12px rgba(59,43,127,.25)!important; }
.mobile-welcome-copy strong { color:#fff!important;text-shadow:0 3px 16px rgba(53,51,130,.18)!important; }
.mobile-welcome-copy span { color:rgba(255,255,255,.91)!important; }
.mobile-welcome-art { border-color:rgba(255,255,255,.82)!important;background:linear-gradient(145deg,#263f91,#572f9a)!important;box-shadow:0 0 0 7px rgba(255,255,255,.18),0 18px 36px rgba(50,45,115,.25)!important; }
.racer-login-card--student .mobile-welcome-panel { background:radial-gradient(circle at 17% 12%,rgba(255,255,255,.38),transparent 34%),radial-gradient(circle at 93% 92%,rgba(255,224,128,.55),transparent 34%),linear-gradient(135deg,#438ef2 0%,#5969e7 53%,#8248c8 100%)!important; }
.racer-login-card--teacher .mobile-welcome-panel { background:radial-gradient(circle at 17% 12%,rgba(255,255,255,.42),transparent 34%),radial-gradient(circle at 92% 92%,rgba(255,236,146,.56),transparent 35%),linear-gradient(135deg,#ffad51 0%,#f07869 50%,#ad5fc4 100%)!important; }
.racer-login-card--teacher .mobile-welcome-art { background:linear-gradient(145deg,#a44e9c,#693eae)!important; }
.login-switch { border-color:#e8edf5!important;background:#f4f6fb!important;box-shadow:inset 0 1px #fff!important; }
.switch-button { color:#71839a!important; }
.switch-button:not(.active):hover { color:#31577f!important;background:rgba(83,123,185,.07)!important; }
.racer-login-card--student .switch-button.active { color:#fff!important;background:linear-gradient(120deg,#4e91f2,#6759da)!important;box-shadow:0 8px 18px rgba(76,112,216,.2),inset 0 1px rgba(255,255,255,.28)!important; }
.racer-login-card--teacher .switch-button.active { color:#fff!important;background:linear-gradient(120deg,#ffad55,#ed776b)!important;box-shadow:0 8px 18px rgba(229,131,88,.2),inset 0 1px rgba(255,255,255,.32)!important; }
.portal-badge { border-color:#dce8ff!important;background:#eff5ff!important;color:#4d73bf!important; }
.racer-login-card--teacher .portal-badge { border-color:#ffe3cd!important;background:#fff4e9!important;color:#c06c3c!important; }
.login-heading h2 { color:#183650!important; }
.login-heading p { color:#71849a!important; }
.input-group label { color:#405b76!important; }
.input-box { border-color:#dce5f0!important;background:linear-gradient(135deg,#fff,#f8fbff)!important;box-shadow:inset 0 1px #fff!important; }
.input-box:focus-within { border-color:#7da7ed!important;box-shadow:0 0 0 4px rgba(91,142,224,.12),inset 0 1px #fff!important; }
.input-box input { color:#193c5d!important; }
.input-box input::placeholder { color:#a0afc0!important; }
.password-toggle { color:#607890!important; }
.credential-cell { border-color:#d5e0ed!important;background:linear-gradient(180deg,#fff,#f1f6fc)!important;color:#294865!important;box-shadow:inset 0 1px 2px rgba(25,52,77,.035)!important; }
.credential-cell.is-fixed,.credential-cells--student .credential-cell:not(.is-fixed):not(:empty),.credential-cells--teacher .credential-cell:not(:empty) { border-color:#9ebcf4!important;background:linear-gradient(150deg,#82b7ff,#547ee2)!important;color:#fff!important;box-shadow:0 4px 10px rgba(64,110,211,.16)!important; }
.credential-cell.is-student-entry { border-color:#9ebcf4!important;background:linear-gradient(150deg,#82b7ff,#547ee2)!important;color:#fff!important;box-shadow:0 4px 10px rgba(64,110,211,.16)!important; }
.credential-cells--teacher .credential-cell:not(:empty) { border-color:#ffc991!important;background:linear-gradient(150deg,#ffbe7b,#ee876d)!important; }
.credential-cells--teacher .credential-cell.is-teacher-entry,.credential-cells--teacher .credential-cell:not(:empty) { border-color:#9ebcf4!important;background:linear-gradient(150deg,#82b7ff,#547ee2)!important;color:#fff!important;box-shadow:0 4px 10px rgba(64,110,211,.16)!important; }
.credential-cells--password .credential-cell { border-color:#f5d999!important;background:linear-gradient(155deg,#fff8e3,#ffecbd)!important;color:#8b6416!important; }
.credential-cells--password .credential-cell:not(:empty) { border-color:#edc86d!important;background:linear-gradient(155deg,#ffe79a,#ffc965)!important;color:#5d4110!important; }
.credential-hint { color:#8495a8!important; }
.login-button { color:#fff!important;border-color:rgba(255,255,255,.76)!important;background:linear-gradient(110deg,#ffb454 0%,#f78a68 48%,#dc69a1 100%)!important;box-shadow:0 12px 25px rgba(230,126,102,.22),inset 0 1px rgba(255,255,255,.45)!important; }
.login-button span { color:#fff!important; }
.login-button:hover:not(:disabled) { box-shadow:0 16px 30px rgba(230,126,102,.27),inset 0 1px rgba(255,255,255,.5)!important; }
.racer-login-card--student .login-button { color:#fff!important;border-color:rgba(255,255,255,.72)!important;background:linear-gradient(110deg,#4b95f4,#596fe7 52%,#7854d3)!important;box-shadow:0 12px 25px rgba(82,113,219,.23),inset 0 1px rgba(255,255,255,.34)!important; }
.racer-login-card--student .login-button span { color:#fff!important; }
.racer-login-card--student .login-button:hover:not(:disabled) { box-shadow:0 16px 30px rgba(82,113,219,.3),inset 0 1px rgba(255,255,255,.4)!important; }
.secure-footer { display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;text-align:center!important;color:#6e859c!important; }
.footer-separator { color:#d1a04a!important; }
.login-help { border-top-color:#edf1f6!important;color:#7d8fa3!important; }
.academy-more-link,.academy-more-link:hover { color:#5878ca!important; }
.page-footer { color:#70859a!important; }
.login-error { border-color:#ffd1cf!important;background:#fff4f2!important;color:#a44642!important;box-shadow:0 5px 14px rgba(176,69,59,.07)!important; }
.racer-login-card :is(button,input):focus-visible { outline:3px solid rgba(91,142,224,.55)!important;outline-offset:3px!important; }
.login-logo { justify-content:center!important;text-align:center!important; }
.login-logo > div:last-child { display:grid!important;justify-items:center!important;gap:5px!important; }
.login-brand { white-space:nowrap!important; }
.login-brand span { display:inline!important;margin-left:5px!important;font-size:.76em!important;letter-spacing:1.45px!important;vertical-align:baseline!important; }
.login-subtitle { margin-top:0!important;text-align:center!important; }
.login-verified { display:flex!important;align-items:center!important;gap:10px!important;width:100%!important;padding:11px 13px!important;border:1px solid #bce9d1!important;border-radius:14px!important;background:linear-gradient(110deg,#f0fff6,#e5fbef)!important;color:#145d3a!important;box-shadow:0 5px 14px rgba(28,133,79,.07)!important; }
.login-verified-mark { display:grid!important;width:30px!important;height:30px!important;flex:0 0 30px!important;place-items:center!important;border-radius:50%!important;background:linear-gradient(140deg,#35bd7b,#178a5a)!important;color:#fff!important;font-size:17px!important;font-weight:1000!important;box-shadow:0 4px 10px rgba(27,144,87,.2)!important; }
.login-verified-copy { display:grid!important;min-width:0!important;gap:2px!important; }
.login-verified-copy strong { color:#145d3a!important;font-size:12px!important;font-weight:950!important; }
.login-verified-copy small { color:#468065!important;font-size:10px!important; }
.login-verified-pill { margin-left:auto!important;padding:5px 8px!important;border:1px solid #b4e5ca!important;border-radius:999px!important;background:#fff!important;color:#168153!important;font-size:8px!important;font-weight:1000!important;letter-spacing:.7px!important; }
.login-button-check { display:inline-grid!important;width:22px!important;height:22px!important;place-items:center!important;margin-right:7px!important;border:1px solid rgba(255,255,255,.55)!important;border-radius:50%!important;background:rgba(255,255,255,.18)!important;color:inherit!important;font-size:14px!important;font-weight:1000!important; }
@media(max-width:700px) {
  .racer-login-page { background:radial-gradient(ellipse at 4% 2%,rgba(255,193,113,.3),transparent 35%),radial-gradient(ellipse at 100% 18%,rgba(117,144,255,.22),transparent 40%),linear-gradient(165deg,#f7faff,#f0f5ff 56%,#fff8ef)!important; }
  .racer-login-card { border-color:rgba(88,126,184,.17)!important;background:rgba(255,255,255,.97)!important;box-shadow:0 24px 60px rgba(55,86,129,.16),0 0 0 5px rgba(255,255,255,.58),inset 0 1px #fff!important; }
  .login-verified { gap:8px!important;padding:10px!important; }
  .login-verified-pill { padding:4px 6px!important;font-size:7px!important; }
  .login-logo { border-bottom-color:#edf1f7!important; }
  .page-footer { color:#73879d!important; }
}
@media(max-width:700px) and (max-height:760px) {
  .racer-login-page { background:linear-gradient(160deg,#f4f8ff,#edf3ff 58%,#fff7eb)!important; }
}

.student-id-reveal { display:flex!important;align-items:center!important;gap:7px!important;width:max-content!important;max-width:100%!important;margin:8px 2px 0!important;padding:6px 9px!important;border:1px solid #cfe8db!important;border-radius:999px!important;background:linear-gradient(110deg,#f0fff7,#ecf7ff)!important;color:#597487!important;animation:student-id-slide .42s cubic-bezier(.2,.8,.2,1) both; }
.student-id-reveal span { color:#719080!important;font-size:8px!important;font-weight:900!important;letter-spacing:.65px!important; }
.student-id-reveal strong { color:#234a67!important;font-size:11px!important;font-weight:950!important;letter-spacing:.55px!important; }
.student-id-reveal i { display:grid!important;width:16px!important;height:16px!important;place-items:center!important;border-radius:50%!important;background:#2cab72!important;color:#fff!important;font-size:10px!important;font-style:normal!important;font-weight:900!important; }
.login-success-overlay { position:fixed!important;inset:0!important;z-index:99999!important;display:grid!important;place-items:center!important;padding:22px!important;background:radial-gradient(ellipse at 50% 0%,rgba(255,226,142,.38),transparent 43%),rgba(20,35,78,.48)!important;backdrop-filter:blur(18px) saturate(135%)!important;animation:login-success-fade .28s ease-out both; }
.login-success-card { position:relative!important;display:flex!important;width:min(440px,100%)!important;flex-direction:column!important;align-items:center!important;overflow:hidden!important;padding:34px 28px 27px!important;border:1px solid rgba(255,255,255,.9)!important;border-radius:32px!important;background:radial-gradient(circle at 50% 0%,rgba(255,239,194,.58),transparent 35%),linear-gradient(150deg,#fff 0%,#f6f9ff 55%,#fff9ee 100%)!important;box-shadow:0 40px 100px rgba(8,20,61,.32),0 0 0 8px rgba(255,255,255,.2),inset 0 1px #fff!important;text-align:center!important;animation:login-success-pop .6s cubic-bezier(.16,1.12,.38,1) both; }
.login-success-card:before { position:absolute;inset:0 0 auto;height:6px;background:linear-gradient(90deg,#4b9af6,#7860e5,#ffac63,#54c8ae);content:""; }
.login-success-logo { display:grid!important;width:86px!important;height:86px!important;place-items:center!important;overflow:hidden!important;margin:4px 0 17px!important;border:3px solid #fff!important;border-radius:26px!important;background:linear-gradient(145deg,#ffe494,#f3b938)!important;box-shadow:0 0 0 5px rgba(239,189,76,.16),0 16px 30px rgba(95,79,173,.2)!important;transform:rotate(-5deg)!important; }
.login-success-logo img { width:100%!important;height:100%!important;object-fit:cover!important; }
.login-success-eyebrow { color:#667da5!important;font-size:9px!important;font-weight:950!important;letter-spacing:1.5px!important; }
.login-success-card h1 { margin:11px 0 6px!important;color:#273c71!important;font-size:clamp(29px,7vw,42px)!important;font-weight:950!important;line-height:1.08!important;letter-spacing:-1.1px!important;overflow-wrap:anywhere!important; }
.login-success-card p { max-width:330px!important;margin:5px 0 17px!important;color:#65758f!important;font-size:14px!important;line-height:1.55!important; }
.login-success-vip { display:flex!important;align-items:center!important;gap:9px!important;padding:9px 15px!important;border:1px solid #f4daa0!important;border-radius:999px!important;background:linear-gradient(110deg,#fff5d6,#ffedbd)!important;color:#895e12!important;font-size:10px!important;font-weight:950!important;letter-spacing:1px!important;box-shadow:0 7px 16px rgba(213,164,54,.13)!important; }
.login-success-vip span { color:#dc9f22!important;font-size:14px!important; }
.login-success-progress { width:min(250px,88%)!important;height:5px!important;overflow:hidden!important;margin-top:22px!important;border-radius:99px!important;background:#e7edf8!important; }
.login-success-progress i { display:block!important;width:0;height:100%;border-radius:inherit;background:linear-gradient(90deg,#4b94f2,#7960df,#f2aa4d);animation:login-success-progress 2.4s linear forwards; }
.login-success-card > small { margin-top:9px!important;color:#8795aa!important;font-size:10px!important;font-weight:700!important; }
.login-success-spark { position:absolute!important;color:#f1b83f!important;text-shadow:0 4px 12px rgba(220,158,37,.28)!important;animation:login-spark-pop 1.8s ease-in-out infinite alternate; }
.login-success-spark--one { top:42px!important;left:35px!important;font-size:26px!important; }
.login-success-spark--two { top:77px!important;right:36px!important;color:#5d91ed!important;font-size:20px!important;animation-delay:-.8s; }
.login-success-overlay--teacher .login-success-vip { border-color:#ffd7b5!important;background:linear-gradient(110deg,#fff0df,#ffe3cc)!important;color:#9a5531!important; }
@keyframes student-id-slide { from{opacity:0;transform:translateY(-7px) scale(.96)} to{opacity:1;transform:translateY(0) scale(1)} }
@keyframes login-success-fade { from{opacity:0} to{opacity:1} }
@keyframes login-success-pop { from{opacity:0;transform:translateY(18px) scale(.9) rotateX(8deg)} to{opacity:1;transform:translateY(0) scale(1) rotateX(0)} }
@keyframes login-success-progress { to{width:100%} }
@keyframes login-spark-pop { from{opacity:.45;transform:scale(.8) rotate(-10deg)} to{opacity:1;transform:scale(1.15) rotate(10deg)} }
@media(prefers-reduced-motion:reduce) { .student-id-reveal,.login-success-overlay,.login-success-card,.login-success-spark,.login-success-progress i { animation:none!important; } .login-success-progress i { width:100%!important; } }

.learning-buddy { overflow:visible!important;transform-origin:center; }
.learning-buddy .buddy-pupil { transform-box:fill-box;transform-origin:center;transition:transform .24s ease; }
.learning-buddy[data-expression="id-ready"] .buddy-pupil { transform:translate(2px,1px); }
.learning-buddy[data-expression="password"] .buddy-pupil { transform:translate(-1px,-2px) scale(.92); }
.learning-buddy[data-expression="checking"] { animation:buddy-check-bob .9s ease-in-out infinite alternate!important; }
.learning-buddy[data-expression="checking"] .buddy-pupil { animation:buddy-eye-scan 1.15s ease-in-out infinite alternate; }
.learning-buddy[data-expression="checking"] .buddy-scan-ring { transform-origin:60px 57px;animation:buddy-scan 2s linear infinite; }
.learning-buddy[data-expression="oops"] { animation:buddy-oops .55s ease-in-out both; }
.learning-buddy[data-expression="success"] { animation:buddy-celebrate .45s cubic-bezier(.2,1.3,.5,1) both; }
.buddy-thumbs-up { transform-origin:96px 45px;animation:buddy-thumb-pop .45s cubic-bezier(.2,1.3,.5,1) both; }
.mobile-welcome-art img { transform:translate3d(0,-3px,10px) rotateY(-6deg) rotateX(4deg) scale(.9)!important; }
.mobile-welcome-art { animation:ra-logo-float 4.5s ease-in-out infinite!important; }
.login-fetch-overlay { position:fixed!important;inset:0!important;z-index:99998!important;display:grid!important;place-items:center!important;padding:22px!important;background:radial-gradient(circle at 50% 12%,rgba(120,155,255,.38),transparent 40%),rgba(19,35,80,.58)!important;backdrop-filter:blur(20px) saturate(135%)!important;animation:login-success-fade .22s ease-out both; }
.login-fetch-card { display:flex!important;width:min(390px,100%)!important;flex-direction:column!important;align-items:center!important;padding:25px 24px 22px!important;border:1px solid rgba(255,255,255,.86)!important;border-radius:30px!important;background:linear-gradient(150deg,#fff,#f1f5ff 65%,#fff9ed)!important;box-shadow:0 38px 100px rgba(4,14,48,.38),0 0 0 8px rgba(255,255,255,.16),inset 0 1px #fff!important;text-align:center!important;animation:login-success-pop .48s cubic-bezier(.16,1.12,.38,1) both; }
.fetch-buddy-stage { display:grid!important;width:144px!important;height:128px!important;place-items:center!important;margin:-2px 0 8px!important;border:1px solid rgba(130,161,226,.2)!important;border-radius:28px!important;background:radial-gradient(circle at 50% 20%,#fff,#eaf2ff 72%)!important;box-shadow:inset 0 1px #fff,0 10px 24px rgba(83,108,166,.1)!important; }
.fetch-buddy-stage .learning-buddy { width:116px!important;height:116px!important;filter:drop-shadow(0 10px 8px rgba(42,52,119,.25)); }
.login-fetch-brand { display:flex!important;align-items:center!important;gap:9px!important;color:#24416e!important;font-size:14px!important;font-weight:950!important;letter-spacing:.45px!important; }
.login-fetch-brand img { display:block!important;width:38px!important;height:38px!important;border-radius:12px!important;box-shadow:0 5px 12px rgba(57,87,147,.18)!important; }
.login-fetch-brand b { color:#637de0!important; }
.login-fetch-card h2 { margin:15px 0 5px!important;color:#263b70!important;font-size:clamp(20px,6vw,25px)!important;font-weight:950!important;letter-spacing:-.4px!important; }
.login-fetch-card p { max-width:300px!important;margin:0!important;color:#647692!important;font-size:12px!important;line-height:1.5!important; }
.fetch-activity { display:flex!important;align-items:center!important;gap:5px!important;margin-top:19px!important;color:#6680b7!important;font-size:8px!important;font-weight:950!important;letter-spacing:.9px!important; }
.fetch-activity i { display:block!important;width:6px!important;height:6px!important;border-radius:50%!important;background:#59bda2!important;animation:fetch-pulse .9s ease-in-out infinite alternate; }
.fetch-activity i:nth-child(2) { animation-delay:.2s; }.fetch-activity i:nth-child(3) { animation-delay:.4s;margin-right:5px!important; }
.login-fetch-card > small { margin-top:9px!important;color:#8a98ac!important;font-size:9px!important; }
.academy-more-link { position:relative!important;z-index:2!important;display:inline-flex!important;width:100%!important;min-height:38px!important;align-items:center!important;justify-content:center!important;margin:10px 0 0!important;padding:8px 12px!important;border:1px solid rgba(91,130,196,.2)!important;border-radius:11px!important;background:linear-gradient(120deg,rgba(232,241,255,.9),rgba(255,249,231,.88))!important;color:#45659a!important;font-size:11px!important;font-weight:850!important;letter-spacing:.15px!important;text-decoration:none!important;cursor:pointer!important;transition:transform .18s ease,box-shadow .18s ease,background .18s ease!important; }
.academy-more-link:hover { transform:translateY(-1px)!important;background:#fff!important;box-shadow:0 6px 14px rgba(50,82,137,.1)!important;color:#244d8e!important;text-decoration:none!important; }
@keyframes buddy-check-bob { to{transform:translateY(-4px) rotate(2deg)} }
@keyframes buddy-eye-scan { from{transform:translateX(-2px)} to{transform:translateX(2px)} }
@keyframes buddy-scan { to{transform:rotate(360deg)} }
@keyframes buddy-oops { 0%{transform:rotate(0)} 35%{transform:rotate(-7deg)} 70%{transform:rotate(5deg)} 100%{transform:rotate(0)} }
@keyframes buddy-celebrate { 0%{transform:scale(.88) rotate(-8deg)} 65%{transform:scale(1.14) rotate(5deg)} 100%{transform:scale(1) rotate(0)} }
@keyframes buddy-thumb-pop { from{opacity:0;transform:scale(.25) translateY(12px)} to{opacity:1;transform:scale(1) translateY(0)} }
@keyframes fetch-pulse { from{opacity:.3;transform:scale(.75)} to{opacity:1;transform:scale(1.35)} }
@media(prefers-reduced-motion:reduce) { .mobile-welcome-art,.learning-buddy,.learning-buddy[data-expression],.learning-buddy .buddy-pupil,.learning-buddy .buddy-scan-ring,.buddy-thumbs-up,.fetch-activity i { animation:none!important;transition:none!important; } }

        /* Compact academy overview and fee explorer */
        .page-shell{width:min(1320px,calc(100% - 32px))!important;max-width:1320px!important}
        .main-layout:not(.login-only-layout){width:100%!important;max-width:1320px!important;grid-template-columns:minmax(0,1.12fr) minmax(330px,.88fr)!important;align-items:start!important;gap:18px!important}
        .academy-side{min-width:0!important;display:flex!important;flex-direction:column!important;gap:12px!important}
        .academy-hero{min-height:245px!important;grid-template-columns:minmax(0,1.15fr) minmax(130px,.58fr)!important;border-radius:22px!important;overflow:hidden!important}
        .hero-content{padding:22px!important}
        .welcome-pill{margin-bottom:9px!important;padding:6px 10px!important;font-size:9px!important}
        .hero-content h1{font-size:clamp(30px,3.2vw,45px)!important;line-height:1.05!important;letter-spacing:-1.6px!important}
        .hero-description{display:-webkit-box!important;overflow:hidden!important;-webkit-box-orient:vertical!important;-webkit-line-clamp:2!important;margin-top:10px!important;font-size:12px!important;line-height:1.45!important}
        .hero-mini-stats{gap:7px!important;margin-top:14px!important}
        .hero-mini-stats div{padding:8px 9px!important;border-radius:11px!important}
        .hero-mini-stats strong{font-size:13px!important}.hero-mini-stats span{font-size:9px!important}
        .hero-image-wrap{min-height:210px!important;max-height:245px!important}
        .image-badge{left:10px!important;right:10px!important;bottom:10px!important;padding:8px!important;font-size:9px!important}
        .basic-info-card{margin:0!important;padding:16px!important;border-radius:18px!important}
        .section-small-title{margin-bottom:3px!important;font-size:8px!important;letter-spacing:1px!important}
        .basic-info-card h2{font-size:20px!important;line-height:1.2!important;letter-spacing:-.3px!important}
        .basic-info-card>p{margin:4px 0 12px!important;font-size:10px!important;line-height:1.4!important}
        .option-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}
        .option-card{min-width:0!important;min-height:68px!important;justify-content:flex-start!important;gap:9px!important;padding:9px!important;border-radius:13px!important}
        .option-icon{width:32px!important;height:32px!important;flex:0 0 32px!important;border-radius:10px!important;font-size:16px!important}
        .option-card strong{font-size:10px!important;line-height:1.2!important}.option-card small{font-size:8px!important;line-height:1.25!important}
        .highlight-strip{gap:7px!important;padding:9px!important}.highlight-strip>div{min-height:34px!important;padding:6px!important;font-size:9px!important}
        .bottom-options{gap:8px!important;margin-top:8px!important}.bottom-options button{min-height:36px!important;padding:7px 10px!important;font-size:9px!important}
        .announcement-mini{margin-top:0!important;padding:9px 11px!important;border-radius:13px!important}
        .modal-overlay{padding:14px!important}
        .details-modal{width:min(760px,100%)!important;max-height:min(88dvh,850px)!important;border:1px solid #e3eaf3!important;border-radius:22px!important;box-shadow:0 28px 90px rgba(13,28,55,.3)!important}
        .modal-header{padding:13px 17px!important}.modal-header h2{font-size:19px!important}.modal-body{min-height:0!important;overflow:auto!important;padding:14px 16px!important}.modal-footer{padding:8px 16px!important}
        .modal-fees{max-width:680px!important;margin:0 auto!important}.fee-intro{min-height:70px!important;gap:10px!important;padding:10px 13px!important;margin-bottom:10px!important;border-radius:15px!important}.fee-intro-label{font-size:8px!important;letter-spacing:1px!important}.fee-intro h3{font-size:17px!important}.fee-intro p{margin-top:3px!important;font-size:10px!important}.fee-intro-badge{padding:7px 10px!important;font-size:9px!important}
        .medium-selector{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;margin-bottom:10px!important}
        .medium-option{grid-template-columns:34px minmax(0,1fr) 22px!important;min-height:62px!important;gap:8px!important;padding:8px 10px!important;border-width:1px!important;border-radius:14px!important}
        .medium-icon{width:34px!important;height:34px!important;border-radius:10px!important;font-size:20px!important}.medium-option strong{font-size:11px!important}.medium-option small{font-size:9px!important}.medium-option b{width:22px!important;height:22px!important}
        .selected-medium-heading{min-height:52px!important;flex-direction:row!important;align-items:center!important;gap:8px!important;padding:9px 11px!important;margin-bottom:9px!important;border-radius:12px!important}.selected-medium-heading>div{gap:8px!important}.selected-medium-heading>div>span{font-size:19px!important}.selected-medium-heading strong{font-size:11px!important}.selected-medium-heading small{font-size:8px!important}.selected-medium-heading>span{padding:5px 8px!important;font-size:8px!important}
        .fee-duration-selector{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;margin:0 0 11px!important}
        .fee-duration-option{display:grid!important;grid-template-columns:31px minmax(0,1fr) 18px!important;align-items:center!important;gap:8px!important;min-height:62px!important;padding:8px 10px!important;border:1px solid #dce5ef!important;border-radius:13px!important;background:#fff!important;color:#263b55!important;text-align:left!important;cursor:pointer!important;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease!important}
        .fee-duration-option:hover{transform:translateY(-1px)!important;box-shadow:0 7px 18px rgba(19,45,81,.08)!important}.fee-duration-option.active{border-color:#2367cb!important;background:linear-gradient(130deg,#eef5ff,#fff)!important;box-shadow:0 5px 16px rgba(35,103,203,.1)!important}.fee-duration-option.extended.active{border-color:#8056d9!important;background:linear-gradient(130deg,#f5f0ff,#fff)!important}
        .fee-duration-icon{display:grid!important;width:31px!important;height:31px!important;place-items:center!important;border-radius:10px!important;background:#edf4ff!important;color:#2769c7!important;font-size:19px!important}.fee-duration-option.extended .fee-duration-icon{background:#f2ecff!important;color:#7650cb!important}.fee-duration-option strong,.fee-duration-option small{display:block!important}.fee-duration-option strong{font-size:11px!important;color:#1b2e49!important}.fee-duration-option small{margin-top:2px!important;color:#75849a!important;font-size:8px!important;line-height:1.3!important}.fee-duration-option>b{color:#2468ca!important;font-size:12px!important}
        .fee-class-list-heading{display:flex!important;align-items:end!important;justify-content:space-between!important;gap:8px!important;margin:2px 1px 7px!important}.fee-class-list-heading strong,.fee-class-list-heading span{display:block!important}.fee-class-list-heading strong{color:#182d4a!important;font-size:12px!important}.fee-class-list-heading div>span{margin-top:2px!important;color:#7b899d!important;font-size:8px!important}.fee-class-list-heading>span{color:#7b899d!important;font-size:8px!important}
        .class-fee-list{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;align-items:start!important;gap:7px!important}
        .class-fee-accordion{min-width:0!important;overflow:hidden!important;border:1px solid #e1e8f1!important;border-radius:12px!important;background:#fff!important;box-shadow:0 3px 9px rgba(27,50,79,.035)!important}
        .class-fee-accordion[open]{grid-column:span 2!important;border-color:#9ab9e5!important;box-shadow:0 8px 22px rgba(35,83,144,.08)!important}
        .class-fee-accordion summary{display:grid!important;grid-template-columns:25px minmax(0,1fr) auto 12px!important;align-items:center!important;gap:7px!important;min-height:54px!important;padding:7px 9px!important;list-style:none!important;cursor:pointer!important}.class-fee-accordion summary::-webkit-details-marker{display:none!important}
        .fee-class-index{display:grid!important;width:24px!important;height:24px!important;place-items:center!important;border-radius:8px!important;background:#edf4ff!important;color:#2867bd!important;font-size:8px!important;font-weight:900!important}
        .fee-class-name{min-width:0!important}.fee-class-name strong,.fee-class-name small,.fee-class-starting small,.fee-class-starting strong{display:block!important}.fee-class-name strong{overflow:hidden!important;color:#243954!important;font-size:10px!important;text-overflow:ellipsis!important;white-space:nowrap!important}.fee-class-name small{margin-top:2px!important;color:#8693a5!important;font-size:7px!important}
        .fee-class-starting{text-align:right!important}.fee-class-starting small{color:#8491a3!important;font-size:7px!important}.fee-class-starting strong{margin-top:1px!important;color:#137957!important;font-size:10px!important}.fee-class-chevron{color:#7890ad!important;font-size:15px!important;transition:transform .16s ease!important}.class-fee-accordion[open] .fee-class-chevron{transform:rotate(180deg)!important}
        .fee-class-detail{padding:0 10px 9px!important;border-top:1px solid #edf1f6!important}.fee-detail-caption{display:flex!important;justify-content:space-between!important;padding:8px 1px 4px!important;color:#8a96a7!important;font-size:7px!important;font-weight:900!important;letter-spacing:.55px!important}.fee-class-detail .subject-fee-row{min-height:28px!important;font-size:9px!important}.fee-class-detail .subject-fee-row strong{font-size:10px!important}.fee-detail-footnote{margin:7px 0 0!important;padding-top:6px!important;border-top:1px dashed #e2e8ef!important;color:#8491a2!important;font-size:7px!important}
        .combo-offer-section{margin-top:11px!important;padding:12px!important;border-radius:15px!important}.combo-offer-heading h3{font-size:13px!important}.combo-offer-section p,.combo-offer-section span{font-size:9px!important}
        .timing-modal-grid,.modal-card-grid,.faculty-modal-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:9px!important}.timing-modal-card,.info-modal-card,.faculty-modal-card{min-width:0!important;padding:12px!important;border:1px solid #e5ebf3!important;border-radius:14px!important;background:linear-gradient(145deg,#fff,#f7faff)!important;box-shadow:0 5px 16px rgba(22,48,82,.055)!important}.info-card-icon{width:34px!important;height:34px!important;display:grid!important;place-items:center!important;border-radius:11px!important;background:#eff5ff!important;font-size:18px!important}.info-modal-card h3,.timing-modal-card h3,.faculty-modal-body h3{margin:7px 0 4px!important;font-size:12px!important;color:#1e3552!important}.info-modal-card p,.timing-modal-card p,.faculty-modal-body p{margin:4px 0 0!important;font-size:9px!important;line-height:1.45!important;color:#67788e!important}.timing-time{font-size:12px!important;color:#2365bd!important}.timing-days{margin-top:5px!important;font-size:8px!important}.faculty-modal-card{padding:0!important;overflow:hidden!important}.faculty-modal-card>img,.faculty-placeholder{width:100%!important;height:118px!important;object-fit:cover!important}.faculty-placeholder{display:grid!important;place-items:center!important;background:linear-gradient(135deg,#edf4ff,#e6eafe)!important;color:#5272a0!important;font-size:11px!important}.faculty-modal-body{padding:10px!important}.faculty-modal-body>strong{font-size:9px!important;color:#5a4dc3!important}
        .simple-detail-modal{padding:18px!important;border:1px solid #e4ebf3!important;border-radius:17px!important;background:linear-gradient(145deg,#fff,#f6f9ff)!important}.simple-detail-modal h3{font-size:17px!important}.simple-detail-modal>p{font-size:11px!important;line-height:1.6!important}.achievement-points{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}.achievement-points div{padding:9px!important;border-radius:11px!important;background:#fff!important;font-size:9px!important}.rule-highlight,.why-box{padding:12px!important;border-radius:13px!important}
        @media(max-width:900px){.main-layout:not(.login-only-layout){grid-template-columns:minmax(0,1fr)!important;max-width:720px!important}.academy-hero{min-height:210px!important}.hero-content{padding:18px!important}.hero-image-wrap{min-height:190px!important;max-height:210px!important}.option-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important}}
        @media(max-width:600px){.page-shell{width:calc(100% - 16px)!important}.main-layout:not(.login-only-layout){gap:10px!important}.academy-side{gap:9px!important}.academy-hero{min-height:0!important;grid-template-columns:minmax(0,1fr) 92px!important;border-radius:17px!important}.hero-content{padding:13px!important}.welcome-pill{padding:5px 8px!important;margin-bottom:7px!important;font-size:7px!important}.hero-content h1{font-size:clamp(22px,7vw,30px)!important;letter-spacing:-1px!important}.hero-description{margin-top:7px!important;font-size:9px!important;line-height:1.35!important;-webkit-line-clamp:2!important}.hero-mini-stats{gap:4px!important;margin-top:9px!important}.hero-mini-stats div{padding:6px!important;border-radius:8px!important}.hero-mini-stats strong{font-size:10px!important}.hero-mini-stats span{font-size:7px!important}.hero-image-wrap{min-height:130px!important;max-height:150px!important}.image-badge{left:5px!important;right:5px!important;bottom:5px!important;padding:5px!important;font-size:6px!important}.basic-info-card{padding:12px!important;border-radius:15px!important}.basic-info-card h2{font-size:17px!important}.basic-info-card>p{margin:3px 0 9px!important;font-size:9px!important}.option-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}.option-card{min-height:57px!important;gap:7px!important;padding:7px!important;border-radius:11px!important}.option-icon{width:28px!important;height:28px!important;flex-basis:28px!important;font-size:14px!important}.option-card strong{font-size:9px!important}.option-card small{font-size:7px!important}.highlight-strip{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important}.highlight-strip>div{font-size:7px!important}.details-modal{max-height:90dvh!important;border-radius:17px!important}.modal-header{padding:10px 12px!important}.modal-header h2{font-size:16px!important}.modal-body{padding:10px!important}.modal-footer{padding:7px 10px!important}.fee-intro{min-height:58px!important;padding:8px 10px!important;margin-bottom:7px!important}.fee-intro h3{font-size:14px!important}.fee-intro p{font-size:8px!important}.fee-intro-badge{padding:5px 7px!important;font-size:7px!important}.medium-selector{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}.medium-option{grid-template-columns:27px minmax(0,1fr)!important;min-height:54px!important;gap:6px!important;padding:6px!important;border-radius:11px!important}.medium-option>b{display:none!important}.medium-icon{width:27px!important;height:27px!important;font-size:16px!important}.medium-option strong{font-size:9px!important}.medium-option small{font-size:7px!important}.selected-medium-heading{min-height:44px!important;margin-bottom:7px!important;padding:7px 9px!important}.selected-medium-heading strong{font-size:9px!important}.selected-medium-heading small{font-size:7px!important}.selected-medium-heading>span{font-size:7px!important}.fee-duration-selector{gap:6px!important;margin-bottom:8px!important}.fee-duration-option{grid-template-columns:25px minmax(0,1fr)!important;min-height:52px!important;gap:6px!important;padding:6px!important;border-radius:10px!important}.fee-duration-option>b{display:none!important}.fee-duration-icon{width:25px!important;height:25px!important;font-size:15px!important}.fee-duration-option strong{font-size:9px!important}.fee-duration-option small{font-size:7px!important}.fee-class-list-heading{align-items:start!important;margin-bottom:5px!important}.fee-class-list-heading strong{font-size:10px!important}.fee-class-list-heading div>span,.fee-class-list-heading>span{font-size:7px!important}.class-fee-list{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:5px!important}.class-fee-accordion{border-radius:9px!important}.class-fee-accordion summary{grid-template-columns:19px minmax(0,1fr) auto!important;gap:4px!important;min-height:48px!important;padding:5px!important}.fee-class-index{width:19px!important;height:19px!important;border-radius:6px!important;font-size:7px!important}.fee-class-name strong{font-size:8px!important}.fee-class-name small,.fee-class-starting small{font-size:6px!important}.fee-class-starting strong{font-size:8px!important}.fee-class-chevron{display:none!important}.class-fee-accordion[open]{grid-column:span 2!important}.class-fee-detail{padding:0 8px 7px!important}.fee-detail-caption{font-size:6px!important}.fee-class-detail .subject-fee-row{min-height:25px!important;font-size:8px!important}.fee-class-detail .subject-fee-row strong{font-size:9px!important}.fee-detail-footnote{font-size:6px!important}.timing-modal-grid,.modal-card-grid,.faculty-modal-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}.timing-modal-card,.info-modal-card{padding:9px!important;border-radius:11px!important}.info-modal-card h3,.timing-modal-card h3{font-size:10px!important}.info-modal-card p,.timing-modal-card p{font-size:8px!important}.faculty-modal-card>img,.faculty-placeholder{height:88px!important}.faculty-modal-body{padding:7px!important}.faculty-modal-body h3{font-size:10px!important}.faculty-modal-body p{font-size:7px!important}.simple-detail-modal{padding:13px!important}.simple-detail-modal h3{font-size:14px!important}.simple-detail-modal>p{font-size:9px!important}.achievement-points{gap:5px!important}.achievement-points div{padding:7px!important;font-size:7px!important}.announcement-mini{padding:7px!important}}
        @media(prefers-reduced-motion:reduce){.fee-duration-option,.class-fee-chevron{transition:none!important}}

        .login-field{position:relative!important;display:flex!important;align-items:center!important;gap:10px!important;min-height:58px!important;padding:0 15px!important;border:1px solid rgba(133,165,207,.35)!important;border-radius:17px!important;background:linear-gradient(145deg,rgba(255,255,255,.12),rgba(255,255,255,.055))!important;box-shadow:inset 0 1px rgba(255,255,255,.12),0 8px 22px rgba(0,0,0,.08)!important;transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease!important}
        .login-field:focus-within{border-color:rgba(173,193,220,.58)!important;box-shadow:inset 0 1px rgba(255,255,255,.14),0 0 0 1px rgba(173,193,220,.12)!important;transform:none!important}
        .login-field-icon{display:grid!important;width:30px!important;height:30px!important;flex:0 0 30px!important;place-items:center!important;border:1px solid rgba(133,178,246,.25)!important;border-radius:10px!important;background:rgba(65,123,215,.16)!important;color:#94baff!important;font-size:16px!important}
        .login-field-icon--password{border-color:rgba(246,207,116,.22)!important;background:rgba(224,171,65,.12)!important;color:#f0ce7f!important}
        .student-id-prefix{flex:0 0 auto!important;padding:7px 9px!important;border:1px solid rgba(119,168,244,.28)!important;border-radius:9px!important;background:rgba(71,126,221,.17)!important;color:#aac9ff!important;font-size:11px!important;font-weight:900!important;letter-spacing:.5px!important}
        .login-field-control{position:relative!important;z-index:1!important;display:block!important;width:auto!important;min-width:0!important;height:100%!important;flex:1 1 0!important;padding:0!important;border:0!important;outline:0!important;background:transparent!important;color:#fff!important;font-family:inherit!important;font-size:15px!important;font-weight:600!important;line-height:1.2!important;letter-spacing:.15px!important;box-shadow:none!important}
        .login-field-control::placeholder{color:rgba(188,205,229,.55)!important;font-weight:500!important}
        .login-field-control:focus{outline:none!important;box-shadow:none!important}
        .login-field .password-toggle{position:relative!important;z-index:4!important;display:grid!important;width:40px!important;height:40px!important;flex:0 0 40px!important;place-items:center!important;padding:0!important;border:1px solid rgba(176,194,220,.2)!important;border-radius:12px!important;background:rgba(255,255,255,.07)!important;color:#d7e2f1!important;font-size:17px!important;line-height:1!important;cursor:pointer!important;pointer-events:auto!important;touch-action:manipulation!important}
        .login-field .password-toggle:hover:not(:disabled){border-color:rgba(201,215,234,.42)!important;background:rgba(255,255,255,.13)!important}
        .login-field .password-toggle:active:not(:disabled){transform:scale(.96)!important}
        .racer-login-card--teacher .student-id-prefix{border-color:rgba(241,196,91,.28)!important;background:rgba(224,171,65,.12)!important;color:#f3d58f!important}
        @media(max-width:700px){.login-field{min-height:52px!important;padding:0 12px!important;border-radius:14px!important}.login-field-icon{width:27px!important;height:27px!important;flex-basis:27px!important;border-radius:9px!important;font-size:14px!important}.student-id-prefix{padding:6px 7px!important;font-size:10px!important}.login-field-control{font-size:14px!important}.login-field .password-toggle{width:42px!important;height:42px!important;flex-basis:42px!important;border-radius:12px!important}}
        @media(prefers-reduced-motion:reduce){.login-field{transition:none!important}}

        .login-logo-icon{position:relative!important;display:flex!important;flex:0 0 48px!important;width:48px!important;height:48px!important;overflow:hidden!important;box-sizing:border-box!important;padding:0!important}
        .login-logo-icon img{display:block!important;width:100%!important;height:100%!important;flex:none!important;object-fit:contain!important;border-radius:inherit!important}
        .mobile-welcome-art{display:grid!important;place-items:center!important;overflow:hidden!important;box-sizing:border-box!important;padding:clamp(3px,.7vw,8px)!important;perspective:none!important;transform-style:flat!important}
        .mobile-welcome-art img{position:relative!important;z-index:1!important;display:block!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;object-fit:contain!important;border-radius:22px!important;transform:none!important;filter:none!important}
        .mobile-welcome-art:before,.mobile-welcome-art:after{display:none!important}

`}</style>
    </>
  );
}













