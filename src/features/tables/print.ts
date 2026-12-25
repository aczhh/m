import QRCode from "qrcode";
import type { TableRow } from "@/shared/types/db";
import { formatTableQr } from "./qr";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * HTML mandiri untuk `expo-print`: setiap meja satu halaman A4, QR disematkan
 * sebagai inline SVG. Tidak ada file lokal/remote yang dirujuk, jadi aman di
 * iOS maupun Android.
 */
export async function buildTablesPdfHtml(
  tables: TableRow[],
  stallName?: string,
): Promise<string> {
  const points = await Promise.all(
    tables.map((table) =>
      QRCode.toString(formatTableQr(table.qr_identifier), {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 1,
        width: 512,
      }),
    ),
  );

  const title = stallName?.trim()
    ? escapeHtml(stallName.trim())
    : "KantekMu";

  const pages = tables
    .map((table, index) => {
      const svg = points[index];
      return `
      <section class="page">
        <header>
          <p class="brand">${title}</p>
          <h1>Meja ${table.table_number}</h1>
        </header>
        <div class="qr">${svg}</div>
        <p class="instruction">Scan QR ini untuk mulai memesan</p>
        <p class="hint">Satu meja bisa dipakai beberapa orang.<br/>Setiap tamu memesan sendiri lewat ponselnya.</p>
      </section>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      * { box-sizing: border-box; }
      @page { size: A4 portrait; margin: 0; }
      html, body { margin: 0; padding: 0; background: #ffffff; color: #1f2937; }
      body { font-family: Helvetica, Arial, sans-serif; }
      .page {
        width: 210mm;
        height: 296mm;
        padding: 22mm 18mm;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        page-break-after: always;
        break-after: page;
      }
      .page:last-child { page-break-after: auto; break-after: auto; }
      .brand {
        margin: 0 0 6mm;
        font-size: 13pt;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #c2410c;
        font-weight: 700;
      }
      h1 { margin: 0 0 12mm; font-size: 34pt; line-height: 1.1; }
      .qr {
        width: 120mm;
        height: 120mm;
        padding: 6mm;
        border: 2px solid #d4a373;
        border-radius: 8mm;
        background: #ffffff;
      }
      .qr svg { width: 100%; height: 100%; display: block; }
      .instruction { margin: 12mm 0 4mm; font-size: 17pt; font-weight: 700; }
      .hint { margin: 0; font-size: 11pt; line-height: 1.6; color: #6b7280; }
    </style>
  </head>
  <body>${pages}</body>
</html>`;
}

/**
 * Cetak/unduh PDF lalu buka dialog berbagi (WhatsApp, Files, dsb).
 * Import dinamis supaya render statis web tidak menyentuh modul native.
 */
export async function shareTablesPdf(
  tables: TableRow[],
  stallName?: string,
): Promise<{ uri: string; numberOfPages?: number } | null> {
  if (tables.length === 0) {
    throw new Error("Belum ada meja yang bisa dicetak.");
  }

  const html = await buildTablesPdfHtml(tables, stallName);
  const Print = await import("expo-print");
  const { uri, numberOfPages } = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
  });

  const Sharing = await import("expo-sharing");
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      dialogTitle: "Bagikan QR meja",
      UTI: "com.adobe.pdf",
    });
  }

  return { uri, numberOfPages };
}
