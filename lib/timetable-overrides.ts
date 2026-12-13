const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function getIndiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** The next date on which this weekly timetable day occurs (today when it matches). */
export function getNextIndiaDateForWeekday(weekday: string, date = new Date()) {
  const todayKey = getIndiaDateKey(date);
  const currentDay = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Kolkata" }).format(date);
  const offset = (DAYS.indexOf(weekday) - DAYS.indexOf(currentDay) + 7) % 7;
  const [year, month, day] = todayKey.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1, day + offset, 12));
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(target.getUTCDate()).padStart(2, "0")}`;
}
