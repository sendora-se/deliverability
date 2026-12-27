import type { Problem } from './report.ts';

export interface Field {
  /** In lower case. */
  name: string;
  /** Its lines, joined with a space. */
  value: string;
}

// Exchange takes a header of at most 256 KB, unless its administrator allows more.
const LONGEST = 256 * 1024;

// A direction mark or a zero-width space can make one domain look like another, and a carriage
// return alone can make the sender's words look like a new line. Each becomes a visible character.
const HIDDEN = /(?![\t\n])[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu;

const FIELD = /^([!-9;-~]+)[ \t]*:(.*)$/;

// Without its indentation, a line such as `10:11:12 +0000`, `CIP:192.0.2.1;` or
// `Subject:Date:To` looks like a field, though it belongs to the one above.
const CERTAIN_FIELD = /^([a-z\d][\w.-]*):(?:[ \t](.*))?$/i;

// An mbox file has a line such as `From info@example.com Fri Dec 25 10:11:12 2026` above each mail.
const SEPARATOR = 'From ';

function linesOf(text: string): string[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .replaceAll(/\p{Zs}/gu, ' ')
    .replaceAll(HIDDEN, '\uFFFD')
    .split('\n');
  const first = lines.find((line) => line.trim() !== '') ?? '';
  const indentation = first.slice(0, first.length - first.trimStart().length);
  return CERTAIN_FIELD.test(first.trim())
    ? lines.map((line) => (line.startsWith(indentation) ? line.slice(indentation.length) : line))
    : lines;
}

function isIndented(line: string): boolean {
  return line.startsWith(' ') || line.startsWith('\t');
}

function joinLines(header: readonly string[], pattern: RegExp): Field[] {
  const fields: { name: string; lines: string[] }[] = [];
  for (const line of header) {
    const [, name, value = ''] = isIndented(line) ? [] : (pattern.exec(line) ?? []);
    if (name === undefined) {
      fields.at(-1)?.lines.push(line.trim());
    } else {
      fields.push({ name: name.toLowerCase(), lines: [value.trim()] });
    }
  }
  return fields.map(({ name, lines }) => ({ name, value: lines.join(' ').trim() }));
}

/**
 * Reads the fields from the first line that begins one to the next empty line. The body follows,
 * where a sender could have written a whole header, so nothing there is read.
 */
export function readFields(text: string): { fields: Field[]; problems: Problem[] } {
  const isLong = text.length > LONGEST;
  const lines = linesOf(text.slice(0, LONGEST));
  if (isLong) {
    // It may be half a line, and an empty half would look like the end of the header.
    lines.pop();
  }
  const start = lines.findIndex((line) => CERTAIN_FIELD.test(line));
  if (start === -1) {
    return { fields: [], problems: ['no-fields'] };
  }
  const end = lines.findIndex((line, index) => index > start && line.trim() === '');
  const header = end === -1 ? lines.slice(start) : lines.slice(start, end);

  const problems: Problem[] = [];
  const above = lines[start - 1] ?? '';
  if (above.trim() !== '' && !above.startsWith(SEPARATOR)) {
    problems.push('top-missing');
  }
  const isRewrapped = header.some((line) => !isIndented(line) && !FIELD.test(line));
  if (isRewrapped) {
    problems.push('lines-rewrapped');
  }
  const fields = joinLines(header, isRewrapped ? CERTAIN_FIELD : FIELD);
  if (isLong && end === -1) {
    problems.push('too-long');
    fields.pop();
  }
  return { fields, problems };
}
