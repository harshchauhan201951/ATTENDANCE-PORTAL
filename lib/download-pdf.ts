import type jsPDF from "jspdf";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";

function showDownloadNotice(message: string) {
  const id = "racer-download-notice";
  document.getElementById(id)?.remove();
  const notice = document.createElement("div");
  notice.id = id;
  notice.textContent = message;
  Object.assign(notice.style, {
    position: "fixed", zIndex: "2147483647", left: "50%", bottom: "24px",
    transform: "translateX(-50%)", maxWidth: "calc(100vw - 32px)",
    padding: "12px 18px", borderRadius: "12px", background: "#173b2d",
    color: "white", font: "600 14px Arial, sans-serif", textAlign: "center",
    boxShadow: "0 6px 22px rgba(0,0,0,.22)",
  });
  document.body.appendChild(notice);
  window.setTimeout(() => notice.remove(), 3000);
}

/** Download PDFs on web and save them in Documents on native devices without opening a share sheet. */
export function downloadPdfFile(pdf: jsPDF, filename: string) {
  const safeFilename = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
  const pdfFilename = safeFilename.toLowerCase().endsWith(".pdf")
    ? safeFilename
    : `${safeFilename}.pdf`;

  if (!Capacitor.isNativePlatform()) {
    pdf.save(pdfFilename);
    showDownloadNotice("Download started.");
    return;
  }

  void (async () => {
    try {
      const base64 = pdf.output("datauristring").split(",", 2)[1];
      if (!base64) throw new Error("The PDF could not be prepared.");
      await Filesystem.writeFile({
        path: `RACER Academy/${pdfFilename}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      showDownloadNotice(`Download done: ${pdfFilename}`);
    } catch (error) {
      console.error("Could not save PDF in the RACER ACADEMY app:", error);
      showDownloadNotice("PDF download failed. Please try again.");
    }
  })();
}
