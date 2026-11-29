export type MonthlyFeePeriod = {
  month: number;
  year: number;
};

/** Current month's fee, plus next month's fee during the two days before it starts. */
export function getAutomaticMonthlyFeePeriods(now: Date): MonthlyFeePeriod[] {
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const upcomingFeeWindowStart = new Date(
    nextMonthStart.getFullYear(),
    nextMonthStart.getMonth(),
    nextMonthStart.getDate() - 2,
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const periods: MonthlyFeePeriod[] = [
    { month: currentMonthStart.getMonth() + 1, year: currentMonthStart.getFullYear() },
  ];

  if (today >= upcomingFeeWindowStart && today < nextMonthStart) {
    periods.push({ month: nextMonthStart.getMonth() + 1, year: nextMonthStart.getFullYear() });
  }

  return periods;
}
