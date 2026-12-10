function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  // Prevent CSV formula injection in Excel
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",;\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(";");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(";"));
  // UTF-8 BOM so Excel in pt-BR opens accents and semicolons properly
  return "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
}
