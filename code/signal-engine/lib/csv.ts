export type CsvCell = string | number | boolean | null | undefined;

/** Spreadsheet apps run text that starts with = + - @ as a formula. Signal
 * titles come from third-party pages, so a hostile one could otherwise
 * execute in the owner's Excel. A leading apostrophe makes it plain text. */
function cell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns: string[], rows: CsvCell[][]): string {
  return [columns, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
