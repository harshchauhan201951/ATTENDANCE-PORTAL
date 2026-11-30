export type AdmissionFeeCycle = {
  feeMonth: number;
  feeYear: number;
  dueDate: Date;
  triggerDate: Date;
};

function dateOnly(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day);
}

function monthlyAnniversary(admissionDate: Date, year: number, monthIndex: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return dateOnly(year, monthIndex, Math.min(admissionDate.getDate(), lastDay));
}

/** Returns the admission-month fee cycle whose completion date has not passed yet. */
export function getAdmissionFeeCycle(
  admissionDate: Date,
  today: Date,
  daysBeforeCompletion = 5,
): AdmissionFeeCycle {
  const todayOnly = dateOnly(today.getFullYear(), today.getMonth(), today.getDate());
  let cycleYear = admissionDate.getFullYear();
  let cycleMonth = admissionDate.getMonth();

  for (let attempt = 0; attempt < 2400; attempt += 1) {
    const dueYear = cycleMonth === 11 ? cycleYear + 1 : cycleYear;
    const dueMonth = (cycleMonth + 1) % 12;
    const dueDate = monthlyAnniversary(admissionDate, dueYear, dueMonth);
    if (todayOnly <= dueDate) {
      return {
        feeMonth: cycleMonth + 1,
        feeYear: cycleYear,
        dueDate,
        triggerDate: dateOnly(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate() - daysBeforeCompletion),
      };
    }
    cycleMonth += 1;
    if (cycleMonth > 11) {
      cycleMonth = 0;
      cycleYear += 1;
    }
  }

  throw new Error("Could not determine the student's monthly fee cycle.");
}

export function isAdmissionFeeVisible(admissionDate: Date, today: Date, cycle: AdmissionFeeCycle): boolean {
  const todayOnly = dateOnly(today.getFullYear(), today.getMonth(), today.getDate());
  const admittedOn = dateOnly(admissionDate.getFullYear(), admissionDate.getMonth(), admissionDate.getDate());
  return todayOnly >= admittedOn && todayOnly >= cycle.triggerDate && todayOnly <= cycle.dueDate;
}
