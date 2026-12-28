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
  totalFees: number;
  totalPaid: number;
  pendingMonths: Array<{ period: string; amount: number }>;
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

function drawSingleLineField(doc: jsPDF, label: string, value: string, x: number, labelY: number, width: number, options: { valueSize?: number; color?: [number, number, number] } = {}) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.4);
  doc.setTextColor(111, 128, 151);
  doc.text(label.toUpperCase(), x, labelY);

  const cleanValue = String(value || "—").replace(/\s+/g, " ").trim();
  let fontSize = options.valueSize ?? 8;
  doc.setFont("helvetica", "bold");
  while (fontSize > 6 && doc.getTextWidth(cleanValue) > width) {
    fontSize -= 0.25;
    doc.setFontSize(fontSize);
  }
  doc.setTextColor(...(options.color ?? [26, 48, 77]));
  doc.text(cleanValue, x, labelY + 6, { maxWidth: width });
}

function drawSection(doc: jsPDF, title: string, y: number, height: number, pageWidth: number, margin: number) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(222, 231, 242);
  doc.roundedRect(margin, y, pageWidth - margin * 2, height, 3, 3, "FD");
  doc.setTextColor(20, 54, 96);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.text(title, margin + 8, y + 9);
  doc.setDrawColor(230, 236, 244);
  doc.line(margin + 8, y + 13, pageWidth - margin - 8, y + 13);
}

export async function buildFeeReceiptPdf(details: FeeReceiptDetails) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const [seal, digitalMark] = await Promise.all([
    loadReceiptImageDataUrl("/racer-academy-official-seal.png", "official seal"),
    loadReceiptImageDataUrl("/racer-academy-digital-mark.png", "digital mark"),
  ]);

  doc.setFillColor(246, 249, 253);
  doc.rect(0, 0, pageWidth, 297, "F");
  doc.setFillColor(12, 48, 91);
  doc.rect(0, 0, pageWidth, 36, "F");
  doc.setFillColor(224, 178, 65);
  doc.rect(0, 34, pageWidth, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("RACER ACADEMY", margin, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(210, 225, 245);
  doc.text("LEARN  ·  GROW  ·  ACHIEVE", margin, 23);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text("OFFICIAL FEE RECEIPT", margin, 31);

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(139, 7, 59, 22, 2.5, 2.5, "F");
  doc.setTextColor(103, 121, 145);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.text("RECEIPT NUMBER", 145, 14);
  doc.setTextColor(20, 54, 96);
  doc.setFontSize(9);
  doc.text(details.receiptNumber, 145, 21, { maxWidth: 47 });

  const normalizedStatus = details.paymentStatus.toUpperCase();
  const statusColor: [number, number, number] = normalizedStatus.includes("REFUND") ? [155, 66, 76] : [28, 125, 91];

  // Compact identity strip: all student details remain on one clear row.
  drawSection(doc, "STUDENT DETAILS", 43, 36, pageWidth, margin);
  drawSingleLineField(doc, "Student Name", details.studentName, 20, 61, 31, { valueSize: 7.7 });
  drawSingleLineField(doc, "Father's Name", details.fatherName, 54, 61, 34, { valueSize: 7.7 });
  drawSingleLineField(doc, "Mother's Name", details.motherName, 91, 61, 34, { valueSize: 7.7 });
  drawSingleLineField(doc, "Class", details.className, 128, 61, 12, { valueSize: 7.7 });
  drawSingleLineField(doc, "Roll No.", details.rollNumber, 144, 61, 25, { valueSize: 7.7 });
  drawSingleLineField(doc, "Student ID", details.username, 173, 61, 22, { valueSize: 7.7 });

  // Payment facts use two compact rows with consistent label/value alignment.
  drawSection(doc, "PAYMENT DETAILS", 87, 71, pageWidth, margin);
  drawSingleLineField(doc, "Fee Period", details.feePeriod, 20, 111, 35, { valueSize: 8.3 });
  drawSingleLineField(doc, "Monthly Fee", Number(details.amount || 0).toLocaleString("en-IN"), 59, 111, 21, { valueSize: 8.3 });
  drawSingleLineField(doc, "Amount Paid", `INR ${Number(details.paid || 0).toLocaleString("en-IN")}`, 84, 111, 29, { valueSize: 10, color: [12, 67, 126] });
  drawSingleLineField(doc, "Dues", `INR ${Number(details.dues || 0).toLocaleString("en-IN")}`, 117, 111, 26, { valueSize: 8.3 });

  doc.setTextColor(111, 128, 151);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.4);
  doc.text("STATUS", 147, 111);
  doc.setFillColor(normalizedStatus.includes("REFUND") ? 255 : 232, normalizedStatus.includes("REFUND") ? 239 : 248, normalizedStatus.includes("REFUND") ? 240 : 240);
  doc.roundedRect(147, 114, 47, 8, 4, 4, "F");
  doc.setTextColor(...statusColor);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(normalizedStatus || "PAID", 170.5, 119.5, { align: "center", maxWidth: 43 });

  drawSingleLineField(doc, "Payment Mode", details.paymentMode, 20, 137, 26, { valueSize: 8 });
  drawSingleLineField(doc, "Payment Date", details.paymentDate, 50, 137, 34, { valueSize: 8 });
  drawSingleLineField(doc, "Transaction ID", details.transactionId, 88, 137, 58, { valueSize: 8 });
  drawSingleLineField(doc, "Receipt Date", new Date().toLocaleDateString("en-IN"), 150, 137, 44, { valueSize: 8 });

  const outstanding = details.pendingMonths.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  drawSection(doc, "ACCOUNT SUMMARY", 166, 42, pageWidth, margin);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(54, 72, 95);
  doc.text(`TOTAL FEES  INR ${Number(details.totalFees || 0).toLocaleString("en-IN")}`, 20, 188);
  doc.text(`PAID  INR ${Number(details.totalPaid || 0).toLocaleString("en-IN")}`, 80, 188);
  doc.setTextColor(outstanding > 0 ? 169 : 28, outstanding > 0 ? 103 : 125, outstanding > 0 ? 0 : 91);
  doc.text(`OUTSTANDING  INR ${outstanding.toLocaleString("en-IN")}`, 132, 188);
  const pendingText = details.pendingMonths.length
    ? details.pendingMonths.map((item) => `${item.period} (INR ${Number(item.amount || 0).toLocaleString("en-IN")})`).join("  ·  ")
    : "No pending months";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(80, 98, 123);
  doc.text(doc.splitTextToSize(`Pending months: ${pendingText}`, 170).slice(0, 3), 20, 196);

  const hasRemarks = Boolean(details.remarks && details.remarks !== "—");
  if (hasRemarks) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(222, 231, 242);
    doc.roundedRect(margin, 214, pageWidth - margin * 2, 21, 3, 3, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(111, 128, 151);
    doc.text("REMARKS", 20, 222);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(54, 72, 95);
    doc.text(doc.splitTextToSize(details.remarks, 165).slice(0, 2), 20, 229);
  }

  // Academy branding and portal link sit in a separate signature footer.
  doc.addImage(digitalMark, "PNG", 20, 252, 48, 16);
  doc.setTextColor(91, 108, 131);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(5.8);
  doc.text("COMPUTER-GENERATED ACADEMY MARK", 44, 272, { align: "center" });
  doc.addImage(seal, "PNG", 168, 247, 23, 23);
  doc.text("OFFICIAL ACADEMY SEAL", 179.5, 272, { align: "center" });
  doc.setTextColor(20, 80, 145);
  doc.setFontSize(7);
  doc.textWithLink("OPEN RACER ACADEMY STUDENT PORTAL", 79, 261, { url: details.portalUrl });

  doc.setDrawColor(220, 229, 240);
  doc.line(margin, 283, pageWidth - margin, 283);
  doc.setTextColor(117, 132, 151);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.text("Computer-generated one-page receipt · RACER ACADEMY", pageWidth / 2, 289, { align: "center" });
  return doc;
}
