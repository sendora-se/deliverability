import { describe, expect, it } from 'vitest';
import { readHeaders } from '../src/index.ts';

// Each takes about a tenth of this. The test counts the processor's time, which a busy machine
// stretches far less than the clock.
const READ_WITHIN_MS = 1_000;

const SIZE = 255_000;
const fill = (unit: string) => unit.repeat(SIZE / unit.length);

const beginnings = [
  'Authentication-Results: x; dkim=pass ',
  'Authentication-Results: x; dmarc=pass (',
  'Received: from a (b [',
  'Received: from a by b with ',
  'Received: from a by b with SMTP id a ',
  'Received: from a by b; ',
  'Received-SPF: pass ',
  'Received-SPF: pass (domain of ',
  'X-Spam-Status: Yes, tests=',
  'X-Spamd-Result: default: True [1 / 2]; ',
  'X-Forefront-Antispam-Report: ',
  'From: ',
];

const units = [
  'a',
  'a. ',
  '\\"',
  '(',
  '(")',
  ';',
  ' ',
  '[192.0.2.1]',
  '<a@',
  'A=1, ',
  'by ',
  '; dkim=a header.d=b',
];

// The field stands between two of the receiver's own lines, so that every part reads it.
const above = 'Received: by 2002:a05:1:1:b0:1:1:1 with SMTP id a; 1 Jan 99 1:11 Z\n';
const below = '\nReceived: from a by b; 1 Jan 99 1:11 Z';

const lines: Record<string, string> = {
  'empty lines': fill('\n'),
  'line ends of three kinds': fill('\r\n\r\n\n'),
  'lines of spaces': fill(`${' '.repeat(99)}\n`),
  'lines without a colon': `a: b\n${fill('c\n')}`,
  'the shortest fields': `a: b\n${fill('a:\n')}`,
  'one field over many lines': `a: b\n${fill(' c\n')}`,
  'spaces between two words': `a: b${fill(' ')}c`,
  'characters that nobody sees': `a: ${fill('\u202E')}`,
  'steps inside the receiver': fill('Received: by a with LMTP\n'),
  'a text far over the limit': fill('a: b\n').repeat(100),
};

/** Lines whose clocks make the search for the hops that agree as long as it can be. */
const clocks = Array.from({ length: 7_000 }, (_, index) => {
  const time = index < 3_500 ? 40_000 - index : 80_000 - index;
  const [hour, minute, second] = [time / 3_600, (time / 60) % 60, time % 60].map((part) =>
    String(Math.floor(part)).padStart(2, '0'),
  );
  return `Received: ;1 Jan 99 ${String(hour)}:${String(minute)}:${String(second)} Z\n`;
});

const shapes: [string, string][] = [
  ...beginnings.flatMap((start) =>
    units.map((unit): [string, string] => [
      `${start}${unit}…`,
      `${above}${start}${fill(unit)}${below}`,
    ]),
  ),
  ...Object.entries(lines),
  ['clocks that disagree', clocks.join('')],
];

describe('readHeaders', () => {
  it.each(shapes)('is quick with %s', (_, text) => {
    const before = process.threadCpuUsage();
    readHeaders(text);
    const { user, system } = process.threadCpuUsage(before);
    expect((user + system) / 1_000).toBeLessThan(READ_WITHIN_MS);
  });
});
