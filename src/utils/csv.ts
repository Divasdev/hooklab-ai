/** Reading spreadsheet files in the browser. Nothing is uploaded. */

export const fileLimits = {
  bytes: 2_000_000,
  rows: 1000,
  columns: 80,
  cell: 5000,
} as const;

export type TableResult =
  | {
      /** The first one holds the headings. All are equally long. */
      rows: string[][];
      /** The number each row has in a spreadsheet, where empty rows count. */
      lines: number[];
    }
  | { problem: string };

const startsWith = (bytes: Uint8Array, ...codes: number[]): boolean =>
  codes.every((code, index) => bytes[index] === code);

/** The text of a file, whichever way a spreadsheet program saved it. */
export const decodeText = (bytes: Uint8Array): string | null => {
  // Excel files, and the zip YouTube Studio gives, start with "PK".
  if (startsWith(bytes, 0x50, 0x4b, 0x03, 0x04)) return null;
  if (startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0)) return null;
  const read = (name: string, fatal = false): string =>
    new TextDecoder(name, { fatal }).decode(bytes);
  if (startsWith(bytes, 0xff, 0xfe)) return read('utf-16le');
  if (startsWith(bytes, 0xfe, 0xff)) return read('utf-16be');
  try {
    return read('utf-8', true);
  } catch {
    // Older Excel versions save Western letters their own way.
    return read('windows-1252');
  }
};

/** The mark that splits the first line into the most cells. */
const findSeparator = (text: string): string => {
  const counts = new Map([',', ';', '\t'].map((mark) => [mark, 0]));
  let quoted = false;
  for (const letter of text) {
    if (letter === '"') quoted = !quoted;
    else if (!quoted && letter === '\n') break;
    else if (!quoted && counts.has(letter)) {
      counts.set(letter, (counts.get(letter) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
};

/** Splits the text into cells. Quotes may hold commas, line breaks and "". */
export const parseTable = (source: string): TableResult => {
  let text = source.replace(/^\uFEFF/, '');
  const named = text.match(/^sep=(.)\r?\n/i);
  if (named) text = text.slice(named[0].length);
  const separator = named?.[1] ?? findSeparator(text);

  const rows: string[][] = [];
  const lines: number[] = [];
  let line = 0;
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = (): void => {
    row.push(cell.slice(0, fileLimits.cell).trim());
    cell = '';
  };
  const endRow = (): void => {
    endCell();
    line += 1;
    if (row.some(Boolean)) {
      rows.push(row);
      lines.push(line);
    }
    row = [];
  };
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (letter === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (letter === separator) endCell();
    else if (letter === '\n') endRow();
    else if (letter === '\r') {
      if (text[at + 1] !== '\n') endRow();
    } else cell += letter;
    // One more than fits is enough to know that it doesn't.
    if (rows.length > fileLimits.rows + 1) break;
  }
  if (quoted) {
    return {
      problem:
        "A quotation mark in this file is never closed, so its rows can't be told apart. Save it as CSV again.",
    };
  }
  endRow();

  if (rows.length === 0) return { problem: 'This file is empty.' };
  if (rows.length === 1) {
    return { problem: 'This file has headings but no rows under them.' };
  }
  if (rows.length > fileLimits.rows + 1) {
    return {
      problem: `This file has more than ${fileLimits.rows} rows. Split it, or export a shorter period.`,
    };
  }
  const width = Math.max(...rows.map((cells) => cells.length));
  if (width < 2) {
    return {
      problem:
        "This doesn't look like a table: there is only one column. Save it as CSV.",
    };
  }
  if (width > fileLimits.columns) {
    return {
      problem: `This file has ${width} columns. ${fileLimits.columns} is the most that can be read.`,
    };
  }
  return {
    rows: rows.map((cells) =>
      Array.from({ length: width }, (_, index) => cells[index] ?? ''),
    ),
    lines,
  };
};

/** Everything that can be said about a file before looking at its columns. */
export const readTable = async (file: File): Promise<TableResult> => {
  if (file.size > fileLimits.bytes) {
    return {
      problem: 'This file is over 2 MB. Export a shorter period, or split it.',
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { problem: "This file couldn't be opened. Try it once more." };
  }
  const text = decodeText(bytes);
  if (text === null) {
    return {
      problem: /\.zip$/i.test(file.name)
        ? 'This is a zip file. Open it first, then choose the table inside (YouTube Studio calls it “Table data.csv”).'
        : 'This is an Excel file. Open it and save it as CSV, then choose that file.',
    };
  }
  if (text.includes('\u0000')) {
    return { problem: "This isn't a table. Choose a CSV file." };
  }
  return parseTable(text);
};
