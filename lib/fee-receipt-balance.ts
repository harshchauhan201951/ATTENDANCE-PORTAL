import { getFeeAmounts } from "./fee-amounts";

type FeeReceiptBalanceRow = {
  month: number;
  year: number;
  amount: number;
  dues_amount?: number | null;
  status?: string | null;
};

export function getFeeReceiptBalance(fees: FeeReceiptBalanceRow[], currentFee: FeeReceiptBalanceRow, monthLabel: (month: number) => string) {
  const currentPeriod = Number(currentFee.year) * 12 + Number(currentFee.month);
  const previousDueFees = fees.filter((fee) => {
    const period = Number(fee.year) * 12 + Number(fee.month);
    return period < currentPeriod && getFeeAmounts(fee).dues > 0;
  });
  const currentAmounts = getFeeAmounts(currentFee);
  const previousDues = previousDueFees.reduce((sum, fee) => sum + getFeeAmounts(fee).dues, 0);
  const totalPayable = previousDues + currentAmounts.amount;
  const totalAmountPaid = currentAmounts.paid;

  return {
    previousDues,
    previousDueMonths: previousDueFees.map((fee) => `${monthLabel(Number(fee.month))} ${fee.year}`),
    currentMonthFee: currentAmounts.amount,
    totalPayable,
    totalAmountPaid,
    remainingDues: Math.max(0, totalPayable - totalAmountPaid),
  };
}
