/** sheet.ts: runs results-sheet/Code.gs outside Google, with a small stand-in for Google Sheets. */
import code from "../results-sheet/Code.gs?raw";

type Cell = string | number;
class Sheet {
  rows: Cell[][] = [];
  maxRows = 5; maxColumns = 5;
  getLastRow = () => this.rows.length;
  getMaxRows = () => this.maxRows;
  getMaxColumns = () => this.maxColumns;
  insertRowsAfter = (_after: number, n: number) => { this.maxRows += n; };
  insertColumnsAfter = (_after: number, n: number) => { this.maxColumns += n; };
  setFrozenRows = () => {};
  clearContents = () => { this.rows = []; };
  getRange(row: number, column: number, height: number, width: number) {
    const range = {
      getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => this.rows[row - 1 + r]?.[column - 1 + c] ?? "")),
      setValues: (values: Cell[][]) => {
        if (row - 1 + height > this.maxRows) throw new Error("outside the sheet");
        values.forEach((line, r) => line.forEach((value, c) => {
          if (typeof value === "string" && /^[=+]/.test(value)) throw new Error(`would run as a formula: ${value}`);
          // Like Google Sheets, take a leading ' as "this is text" and do not show it.
          (this.rows[row - 1 + r] ??= [])[column - 1 + c] = typeof value === "string" ? value.replace(/^'/, "") : value;
        }));
        return range;
      },
      setFontWeight: () => range,
    };
    return range;
  }
}

export function openSheet() {
  const sheets = new Map<string, Sheet>();
  const book = { getSheetByName: (n: string) => sheets.get(n) ?? null, insertSheet: (n: string) => { const s = new Sheet(); if (n === "Events") s.maxColumns = 26; sheets.set(n, s); return s; } };
  const script = new Function("SpreadsheetApp", "LockService", "ContentService", `${code}; return { doPost, doGet, updatePlayers };`)(
     { getActiveSpreadsheet: () => book, flush: () => {} },
    { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    { MimeType: { JSON: "json" }, createTextOutput: (text: string) => ({ setMimeType: () => ({ text }) }) },
  ) as { doPost(e: unknown): { text: string }; doGet(e: unknown): { text: string }; updatePlayers(): void };
  return {
    post: (body: string) => JSON.parse(script.doPost({ postData: { contents: body } }).text),
    get: (parameter: Record<string, string> = {}) => JSON.parse(script.doGet({ parameter }).text),
    events: () => sheets.get("Events")?.rows.slice(1) ?? [],
    players: (): Record<string, Cell>[] => {
      script.updatePlayers();
      const [header, ...rows] = sheets.get("Players")!.rows;
      return rows.map((r) => Object.fromEntries(header!.map((name, i) => [name, r[i]!])));
    },
  };
}
