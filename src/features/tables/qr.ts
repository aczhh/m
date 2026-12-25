export const TABLE_QR_PREFIX = "KANTEKMU:TABLE:";

/** Nilai QR kanonik yang dicetak dan ditempel di meja. */
export function formatTableQr(qrIdentifier: string): string {
  return `${TABLE_QR_PREFIX}${qrIdentifier}`;
}

/**
 * Parser toleran untuk hasil scan. Format resmi tetap
 * `KANTEKMU:TABLE:<qr_identifier>`, tetapi QR lama/URL yang memuat kode yang
 * sama tetap diterima. Validasi akhir selalu ke database lewat
 * `resolveTableByCode`.
 */
export function parseTableQr(payload: string): string | null {
  const raw = payload.trim();
  if (!raw) return null;

  if (raw.toUpperCase().startsWith(TABLE_QR_PREFIX)) {
    const code = raw.slice(TABLE_QR_PREFIX.length).trim();
    return code || null;
  }

  // Identifier yang sudah dikenal (mis. KT-TABLE-03-xxxx).
  const known = raw.match(/KT-TABLE-[A-Za-z0-9-]+/);
  if (known) return known[0];

  // URL/teks lain: ambil segmen terakhir, lalu biarkan DB yang memutuskan.
  const segments = raw.split(/[/?#\s]+/).filter(Boolean);
  return segments.at(-1) ?? raw;
}
