import { Platform } from "react-native";

/**
 * Creates a PDF using the native Expo print/share APIs. On web, opens the
 * browser print dialog so the user can choose "Save as PDF".
 */
export async function downloadPdf(title: string, html: string) {
  const documentHtml = `<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>${escapeHtml(title)}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, Helvetica, sans-serif; color: #172033; margin: 0; padding: 32px; }
        h1 { margin: 0 0 6px; font-size: 25px; }
        h2 { margin: 26px 0 10px; font-size: 16px; }
        p { color: #64748b; margin: 5px 0; font-size: 12px; }
        .brand { color: #c84b00; font-weight: 800; letter-spacing: .5px; margin-bottom: 22px; }
        .meta { display: flex; flex-wrap: wrap; gap: 12px 28px; margin: 18px 0 24px; }
        .meta div { min-width: 130px; }
        .label { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: .6px; }
        .value { font-size: 13px; font-weight: 700; margin-top: 5px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { padding: 11px 9px; border-bottom: 1px solid #e5eaf3; text-align: left; font-size: 11px; }
        th { background: #f4f6fb; color: #475569; font-weight: 700; }
        .right { text-align: right; }
        .total { margin: 18px 0 0 auto; width: 240px; padding: 15px; background: #fff0e3; border-radius: 8px; }
        .total strong { color: #c84b00; font-size: 20px; }
        .note { margin-top: 32px; border-top: 1px solid #e5eaf3; padding-top: 12px; font-size: 10px; }
        @media print { body { padding: 12px; } }
      </style>
    </head>
    <body>${html}</body>
  </html>`;

  if (Platform.OS === "web") {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      throw new Error("Please allow pop-ups to download the PDF.");
    }
    printWindow.onload = () => printWindow.print();
    printWindow.document.open();
    printWindow.document.write(documentHtml);
    printWindow.document.close();
    return;
  }

  const Print = await import("expo-print");
  const Sharing = await import("expo-sharing");
  const file = await Print.printToFileAsync({ html: documentHtml });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      dialogTitle: title,
      UTI: "com.adobe.pdf",
    });
  } else {
    throw new Error(`PDF created at ${file.uri}, but sharing is unavailable on this device.`);
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function formatPdfMoney(value: unknown): string {
  return `₹${Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
