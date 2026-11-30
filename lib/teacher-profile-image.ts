import { supabase } from "./supabase";

const PROFILE_BUCKET = "student-profiles";

export function getTeacherIdFromStorage(): string | null {
  if (typeof window === "undefined") return null;

  const directId =
    sessionStorage.getItem("attendance_teacher_id") ||
    localStorage.getItem("attendance_teacher_id") ||
    sessionStorage.getItem("teacher_id") ||
    localStorage.getItem("teacher_id") ||
    localStorage.getItem("teacherId");
  if (directId) return directId;

  try {
    const teacher = JSON.parse(localStorage.getItem("teacher") || "null");
    return teacher?.id == null ? null : String(teacher.id);
  } catch {
    return null;
  }
}

function getObjectPath(teacherId: string) {
  return `student-profiles/teachers/${encodeURIComponent(teacherId)}/profile`;
}

export function getTeacherProfileImageUrl(teacherId: string | null, version?: number) {
  if (!teacherId) return null;
  const { data } = supabase.storage
    .from(PROFILE_BUCKET)
    .getPublicUrl(getObjectPath(teacherId));
  return version ? `${data.publicUrl}?v=${version}` : data.publicUrl;
}

export async function uploadTeacherProfileImage(teacherId: string, file: File) {
  const objectPath = getObjectPath(teacherId);
  const { error } = await supabase.storage.from(PROFILE_BUCKET).upload(objectPath, file, {
    cacheControl: "0",
    contentType: file.type,
    upsert: true,
  });
  if (error) throw error;
  return getTeacherProfileImageUrl(teacherId, Date.now());
}

export async function removeTeacherProfileImage(teacherId: string) {
  const { error } = await supabase.storage
    .from(PROFILE_BUCKET)
    .remove([getObjectPath(teacherId)]);
  if (error) throw error;
}

export function notifyTeacherProfileImageUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("teacher-profile-image-updated"));
  }
}
