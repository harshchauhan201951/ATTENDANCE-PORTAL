import jsPDF from "jspdf";

export type FeeReceiptDetails = {
  receiptNumber: string;
  studentName: string;
  username: string;
  className: string;
  rollNumber: string;
  fatherName: string;
  motherName: string;
  feePeriod: string;
  amount: number;
  paid: number;
  dues: number;
  paymentStatus: string;
  paymentMode: string;
  paymentDate: string;
  transactionId: string;
  remarks: string;
  previousDues: number;
  previousDueMonths: string[];
  currentMonthFee: number;
  totalPayable: number;
  totalAmountPaid: number;
  remainingDues: number;
  portalUrl: string;
};

async function loadReceiptImageDataUrl(path: string, description: string) {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error(`RACER ACADEMY ${description} could not be loaded.`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

function fitText(doc: jsPDF, value: string, maxWidth: number, startSize: number, minSize = 6.2) {
  let size = startSize;
  doc.setFontSize(size);
  while (size > minSize && doc.getTextWidth(value) > maxWidth) {
    size = Math.max(minSize, size - 0.25);
    doc.setFontSize(size);
  }
  return size;
}

function drawSectionBar(doc: jsPDF, title: string, x: number, y: number, width: number) {
  doc.setFillColor(12, 48, 91);
  doc.roundedRect(x, y, width, 9, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title, x + 5, y + 6.3);
}

function drawPair(doc: jsPDF, label: string, value: string, x: number, y: number, valueWidth: number, valueSize = 9) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(25, 37, 58);
  doc.text(label, x, y);
  doc.text(":", x + 51, y);
  const cleanValue = String(value || "—").replace(/\s+/g, " ").trim();
  doc.setFont("helvetica", "bold");
  fitText(doc, cleanValue, valueWidth, valueSize);
  doc.setTextColor(15, 35, 68);
  doc.text(cleanValue, x + 59, y, { maxWidth: valueWidth });
}

function drawSummaryRow(doc: jsPDF, label: string, value: string, x: number, y: number, valueX: number, valueWidth: number, color: [number, number, number] = [16, 31, 57]) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.1);
  doc.setTextColor(24, 37, 61);
  doc.text(label, x, y);
  doc.text(":", valueX - 5, y);
  doc.setTextColor(...color);
  fitText(doc, value, valueWidth, 8.5, 6.5);
  doc.text(value, valueX, y, { maxWidth: valueWidth });
}

export async function buildFeeReceiptPdf(details: FeeReceiptDetails) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const academyMark = await loadReceiptImageDataUrl("/racer-academy-official-seal.png", "official academy mark");

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, "F");
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(1.05);
  doc.roundedRect(3.5, 3.5, pageWidth - 7, pageHeight - 7, 7, 7, "S");

  // Academy heading and receipt identification.
  doc.addImage(academyMark, "PNG", 8, 8, 37, 37);
  doc.setTextColor(12, 48, 91);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("RACER ACADEMY", 149, 17, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("LEARN  ·  GROW  ·  ACHIEVE", 149, 24, { align: "center", charSpace: 2.1 });
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(0.55);
  doc.line(69, 23, 101, 23);
  doc.line(197, 23, 229, 23);
  doc.setFillColor(12, 48, 91);
  doc.roundedRect(91, 29, 116, 11, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text("FEE PAYMENT RECEIPT", 149, 36.7, { align: "center" });
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.5);
  doc.setTextColor(16, 31, 57);
  doc.text("Computer-Generated Official Receipt", 149, 45, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(12, 30, 59);
  doc.text(`Receipt No.: ${details.receiptNumber}`, 233, 19);
  doc.text(`Receipt Date: ${new Date().toLocaleDateString("en-IN")}`, 233, 27);

  // Gold and blue corner accents echo the academy stationery.
  doc.setFillColor(233, 175, 42);
  doc.triangle(253, 4, 276, 4, 293, 18, "F");
  doc.setFillColor(12, 48, 91);
  doc.triangle(266, 4, 293, 4, 293, 24, "F");
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(0.7);
  doc.line(7, 49, 290, 49);

  // Student information block with the academy mission artwork alongside it.
  drawSectionBar(doc, "STUDENT DETAILS", 7, 52, 73);
  const studentRows = [
    ["Student Name", details.studentName],
    ["Class", details.className],
    ["Father's Name", details.fatherName],
    ["Roll No.", details.rollNumber],
    ["Student ID / Username", details.username],
  ] as const;
  studentRows.forEach(([label, value], index) => drawPair(doc, label, value, 10, 67 + index * 8.2, 67, 9.3));

  doc.setFont("helvetica", "italic");
  doc.setFontSize(19);
  doc.setTextColor(12, 48, 91);
  doc.text("Your Success", 200, 73, { align: "center" });
  doc.text("Our Mission...", 200, 84, { align: "center" });
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(1.1);
  doc.lines([[12, -2], [18, -5], [18, -2]], 177, 91, [1, 1], "S", false);

  // A clean vector trophy keeps the reference's celebratory mark crisp in print.
  doc.setDrawColor(220, 157, 27);
  doc.setFillColor(238, 177, 49);
  doc.setLineWidth(1.6);
  doc.roundedRect(264, 62, 15, 13, 2, 2, "FD");
  doc.setLineWidth(2.3);
  doc.ellipse(262, 68, 4, 5, "S");
  doc.ellipse(281, 68, 4, 5, "S");
  doc.setLineWidth(1.5);
  doc.rect(270, 75, 3, 8, "F");
  doc.roundedRect(265, 83, 13, 3, 1, 1, "F");
  doc.roundedRect(261, 87, 21, 4, 1, 1, "FD");
  doc.setDrawColor(220, 157, 27);
  doc.setLineWidth(0.8);
  doc.ellipse(271.5, 68, 20, 14, "S");
  doc.setDrawColor(12, 48, 91);
  doc.line(7, 106, 290, 106);

  // Payment facts and outstanding balance appear side by side, as in the reference.
  drawSectionBar(doc, "PAYMENT DETAILS", 7, 109, 73);
  const paymentRows = [
    ["Fee Period", details.feePeriod],
    ["Monthly Fee", `INR ${Number(details.amount || 0).toLocaleString("en-IN")}`],
    ["Payment Status", details.paymentStatus.toUpperCase()],
    ["Amount Paid", `INR ${Number(details.paid || 0).toLocaleString("en-IN")}`],
    ["Payment Mode", details.paymentMode],
    ["Payment Date", details.paymentDate],
    ["Transaction ID", details.transactionId],
    ["Remarks", details.remarks],
  ] as const;
  paymentRows.forEach(([label, value], index) => drawPair(doc, label, value, 10, 124 + index * 8, 67, 8.7));

  doc.setFillColor(247, 250, 255);
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(0.45);
  doc.roundedRect(151, 109, 139, 80, 4, 4, "FD");
  drawSectionBar(doc, "OUTSTANDING FEE DETAILS", 153, 111, 92);
  drawSummaryRow(doc, "Previous Pending Dues", `INR ${Number(details.previousDues || 0).toLocaleString("en-IN")}`, 158, 130, 234, 48);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.1);
  doc.setTextColor(24, 37, 61);
  doc.text("Previous Due Months", 158, 138);
  doc.text(":", 229, 138);
  const dueMonthText = details.previousDueMonths.length ? details.previousDueMonths.join(", ") : "None";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(24, 37, 61);
  doc.text(doc.splitTextToSize(dueMonthText, 53).slice(0, 2), 234, 138);
  drawSummaryRow(doc, "Current Month Fee", `INR ${Number(details.currentMonthFee || 0).toLocaleString("en-IN")}`, 158, 150, 234, 48);
  drawSummaryRow(doc, "Total Amount Payable", `INR ${Number(details.totalPayable || 0).toLocaleString("en-IN")}`, 158, 158, 234, 48);

  doc.setFillColor(218, 247, 228);
  doc.roundedRect(155, 161, 131, 9, 3, 3, "F");
  drawSummaryRow(doc, "Total Amount Paid", `INR ${Number(details.totalAmountPaid || 0).toLocaleString("en-IN")}`, 159, 167, 234, 48, [6, 104, 61]);
  doc.setDrawColor(18, 48, 91);
  doc.setLineWidth(0.4);
  doc.line(159, 171, 282, 171);
  doc.setFillColor(255, 226, 230);
  doc.roundedRect(155, 173, 131, 9, 3, 3, "F");
  drawSummaryRow(doc, "Remaining Dues", `INR ${Number(details.remainingDues || 0).toLocaleString("en-IN")}`, 159, 179, 234, 48, [174, 31, 31]);
  const isDue = Number(details.remainingDues || 0) > 0;
  doc.setFillColor(...(isDue ? [199, 25, 25] as [number, number, number] : [14, 128, 78] as [number, number, number]));
  doc.roundedRect(196, 183, 49, 7, 3.5, 3.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(isDue ? "PENDING" : "PAID", 220.5, 188, { align: "center" });

  // Three-part closing footer mirrors the stationery without pretending to be a hand-signed receipt.
  doc.setDrawColor(12, 48, 91);
  doc.setLineWidth(0.65);
  doc.line(7, 193, 290, 193);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(11);
  doc.setTextColor(12, 48, 91);
  doc.text("Thank you for being a part of", 10, 199);
  doc.text("RACER ACADEMY!", 23, 205);
  doc.setDrawColor(12, 48, 91);
  doc.line(106, 195, 106, 207);
  doc.line(196, 195, 196, 207);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text("RACER ACADEMY", 151, 200, { align: "center" });
  doc.setFontSize(8.5);
  doc.text("OFFICIAL FEE RECORD", 151, 205, { align: "center" });
  doc.setFillColor(12, 48, 91);
  doc.roundedRect(211, 195, 76, 12, 3, 3, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.3);
  doc.setTextColor(255, 255, 255);
  doc.textWithLink("AUTHORIZED SYSTEM", 249, 200, { align: "center", url: details.portalUrl });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("(No Signature Required)", 249, 205, { align: "center" });

  return doc;
}
