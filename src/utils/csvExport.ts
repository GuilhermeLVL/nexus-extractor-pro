/**
 * CSV seguro para exportacao de midias (openspec/changes/capture-frames-and-extension-ux).
 * - Aspas escapadas conforme RFC 4180.
 * - Celulas iniciadas por =, +, -, @, tab ou CR recebem prefixo ' (injecao de formula, OWASP CSV Injection).
 */
export type CsvCell = string | number | boolean | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvCell): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
