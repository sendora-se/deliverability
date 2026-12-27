import type { Field } from './fields.ts';
import type { SpamVerdict } from './report.ts';
import { splitAtSemicolons, tokenize } from './tokens.ts';

type Finding = Omit<SpamVerdict, 'field'>;

function numberOf(text = ''): number | null {
  return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}

/** Reads `X-Spam-Flag` and `X-Spam`, which say `Yes` or `No` and no more. */
function readFlag(value: string): Finding | null {
  const [flag] = /^(?:yes|no)\b/i.exec(value) ?? [];
  return flag === undefined
    ? null
    : { isSpam: flag.toLowerCase() === 'yes', score: null, threshold: null, rules: [] };
}

/** Reads `tests=A,B, C` as SpamAssassin writes it, and `tests=[A=0.1, B=2]` as amavis does. */
function readTests(value: string): Finding['rules'] {
  const [, list = ''] = value.split(/\btests=/, 2);
  const [bracketed] = list.startsWith('[') ? list.slice(1).split(']', 1) : [];
  // Each comma may have a space after it, so the list ends with the first word that has no comma.
  const words = list.split(' ');
  const end = words.findIndex((word) => !word.endsWith(','));
  const tests = bracketed ?? words.slice(0, end === -1 ? undefined : end + 1).join('');
  return tests.split(',').flatMap((test) => {
    const [name = '', score] = test.trim().split('=', 2);
    return name === '' || name === 'none' ? [] : [{ name, score: numberOf(score) }];
  });
}

/** Reads `X-Spam-Status`, such as `Yes, score=7.1 required=5.0 tests=A,B`. */
function readStatus(value: string): Finding | null {
  const flag = readFlag(value);
  const [, score] = /\b(?:score|hits)=([\d.-]+)/.exec(value) ?? [];
  const [, threshold] = /\brequired=([\d.-]+)/.exec(value) ?? [];
  return flag === null
    ? null
    : {
        isSpam: flag.isSpam,
        score: numberOf(score),
        threshold: numberOf(threshold),
        rules: readTests(value),
      };
}

/** Reads `X-Spamd-Result`, such as `default: False [7.10 / 15.00]; A(5.00)[option]; B(2.10)[]`. */
function readRspamd(value: string): Finding | null {
  const [verdict, flag, score, threshold] =
    /^\w+: (true|false) \[([\d.-]+) \/ ([\d.-]+)\]/i.exec(value) ?? [];
  if (verdict === undefined) {
    return null;
  }
  // An option can hold the sender's address, and so a semicolon in quotes.
  const [, ...symbols] = splitAtSemicolons(tokenize(value).tokens);
  return {
    // `True` is an email that Rspamd would refuse. It may call one with a lower score spam too.
    isSpam: flag?.toLowerCase() === 'true' ? true : null,
    score: numberOf(score),
    threshold: numberOf(threshold),
    rules: symbols.flatMap(([name, points]) =>
      name?.kind === 'word' && points?.kind === 'comment'
        ? [{ name: name.text, score: numberOf(points.text) }]
        : [],
    ),
  };
}

const READERS = new Map([
  ['x-spam', readFlag],
  ['x-spam-flag', readFlag],
  ['x-spam-status', readStatus],
  ['x-spamd-result', readRspamd],
]);

/** Reads the verdicts of SpamAssassin, amavis and Rspamd. */
export function readSpam(fields: readonly Field[]): SpamVerdict[] {
  const verdicts = fields.flatMap(({ name: field, value }) => {
    const finding = READERS.get(field)?.(value) ?? null;
    return finding === null ? [] : [{ ...finding, field }];
  });
  // The status says what a flag beside it does, and more.
  const hasStatus = verdicts.some(({ field }) => field === 'x-spam-status');
  return verdicts.filter(({ field }) => !hasStatus || READERS.get(field) !== readFlag);
}
