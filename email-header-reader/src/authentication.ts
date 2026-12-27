import { domainOf } from './domain.ts';
import type { Field } from './fields.ts';
import {
  agreedOn,
  isEmpty,
  isHidden,
  readPairs,
  valueOf,
  valuesOf,
  type Pair,
  type Value,
} from './pairs.ts';
import type { Compauth, DkimVerdict, DmarcVerdict, Result, Verdict } from './report.ts';
import { splitAtSemicolons, tokenize, unescaped, wordsOf, type Token } from './tokens.ts';

export interface Authentication {
  spf: Verdict[];
  dkim: DkimVerdict[];
  dmarc: DmarcVerdict[];
  compauth: Compauth[];
}

const RESULTS = new Map<string, Result>([
  ['pass', 'pass'],
  ['fail', 'fail'],
  ['softfail', 'softfail'],
  ['neutral', 'neutral'],
  ['none', 'none'],
  ['policy', 'policy'],
  ['temperror', 'temperror'],
  ['permerror', 'permerror'],
  ['bestguesspass', 'bestguesspass'],
  // RFC 5451, the first on these results, called SPF's `fail` so.
  ['hardfail', 'fail'],
  // Yahoo writes `perm_fail` for a DKIM signature that does not fit.
  ['permfail', 'fail'],
]);

function resultOf(word: string): Result {
  return RESULTS.get(word.toLowerCase().replaceAll('_', '')) ?? 'other';
}

interface Check {
  method: string;
  word: string;
  detail: string | null;
  statement: readonly Token[];
  properties: Pair[];
  /** The pairs in its comments, such as Gmail's `(p=REJECT sp=REJECT dis=NONE)`. */
  remarks: Pair[];
}

function readCheck(statement: readonly Token[]): Check | null {
  const properties = readPairs(statement);
  const [first] = properties;
  if (first === undefined) {
    return null;
  }
  const comments = statement.filter(({ kind }) => kind === 'comment');
  return {
    // Its version may follow, as in `dkim/1`.
    method: first.key.replace(/\/.*/, ''),
    word: first.value,
    detail: valueOf(properties, 'reason') ?? first.comment,
    statement,
    properties,
    remarks: comments.flatMap(({ text }) =>
      splitAtSemicolons(tokenize(text.replaceAll(',', ' ')).tokens).flatMap(readPairs),
    ),
  };
}

/** Reads `Authentication-Results`, as RFC 8601 describes it, and ARC's numbered copy of it. */
function readResults({ name: field, value }: Field): Authentication {
  const parts = splitAtSemicolons(tokenize(value).tokens);
  const statements = readPairs(parts[0] ?? [])[0]?.key === 'i' ? parts.slice(1) : parts;
  const checks = statements.map(readCheck);
  // Microsoft names no server, and begins with a check.
  const server = checks[0] === null ? (wordsOf(statements[0] ?? [])[0] ?? null) : null;

  const checksOf = (method: string) =>
    checks.filter((check) => check !== null).filter((check) => check.method === method);
  const verdictOn = (check: Check, key: string, fallback?: string): Verdict => {
    const { word, detail, statement, properties } = check;
    const domains = isHidden(key, statement, properties) ? [] : valuesOf(properties, key, fallback);
    const domain = agreedOn(domains, domainOf);
    return { result: resultOf(word), word, domain, detail, server, field };
  };
  return {
    spf: checksOf('spf').map((check) => verdictOn(check, 'smtp.mailfrom', 'smtp.helo')),
    dkim: checksOf('dkim').map((check) => ({
      ...verdictOn(check, 'header.d', 'header.i'),
      selector: valueOf(check.properties, 'header.s'),
    })),
    dmarc: checksOf('dmarc').map((check) => {
      const { properties, remarks } = check;
      const policy =
        valueOf(properties, 'policy.dmarc') ?? valueOf(remarks, 'p') ?? valueOf(remarks, 'policy');
      const action = valueOf(properties, 'action') ?? valueOf(remarks, 'dis');
      return {
        ...verdictOn(check, 'header.from'),
        policy: policy?.toLowerCase() ?? null,
        action: action?.toLowerCase() ?? null,
      };
    }),
    compauth: checksOf('compauth').map(({ word, properties }) => ({
      result: word.toLowerCase(),
      reason: valueOf(properties, 'reason'),
    })),
  };
}

/**
 * Reads a comment such as `mx.example.net: domain of a@example.com designates 192.0.2.1`. The words
 * around the domain differ with the server and the result, but no other word there has a dot. A
 * comment of another kind, such as `Two or more records found.`, names no sender.
 */
function readSpfComment(comment: Pick<Token, 'text' | 'runsOn'>) {
  const { tokens } = tokenize(comment.text);
  const words = tokens.filter(({ kind }) => kind === 'word');
  const first = words[0]?.text ?? '';
  const server = first.endsWith(':') ? domainOf(first.slice(0, -1)) : null;
  const [named, ...others] = words
    .slice(server === null ? 0 : 1)
    // No domain ends in a number, as an IP address does.
    .filter(({ text }) => text.includes('.') && !/\.\d+:?$/.test(text));
  const sender: Value = {
    value: named?.text.replace(/:$/, '') ?? '',
    // Where something runs on, the sender's address has a parenthesis in it.
    isWhole: ![comment, ...tokens].some(({ runsOn }) => runsOn) && others.length === 0,
  };
  const namesSender = /\b(?:(?:domain|lookup) of|designates?)\b/i.test(comment.text);
  return { server, senders: namesSender ? [sender] : [] };
}

/** Reads `Received-SPF`, as RFC 7208 §9.1 describes it. */
function readReceivedSpf({ name: field, value }: Field): Verdict[] {
  const { tokens } = tokenize(value);
  const [word] = wordsOf(tokens);
  if (word === undefined) {
    return [];
  }
  const comment = tokens.find(({ kind }) => kind === 'comment') ?? { text: '', runsOn: false };
  const named = readSpfComment(comment);
  const properties = splitAtSemicolons(tokens).flatMap(readPairs);
  const addresses = properties.filter(({ key }) => key === 'envelope-from');
  // Where an email has no envelope sender, RFC 7208 has the server check the greeting.
  const isOfHelo =
    valueOf(properties, 'identity')?.toLowerCase() === 'helo' ||
    (addresses.length > 0 && addresses.every(isEmpty));
  const checked = valuesOf(properties, isOfHelo ? 'helo' : 'envelope-from');
  const senders = isHidden('envelope-from', tokens, addresses)
    ? []
    : [...checked, ...named.senders];
  return [
    {
      result: resultOf(word),
      word,
      domain: agreedOn(senders, domainOf),
      detail: unescaped(comment.text) || null,
      server: domainOf(valueOf(properties, 'receiver')) ?? named.server,
      field,
    },
  ];
}

/** Reads the verdicts on SPF, DKIM and DMARC in a field. A field of another kind has none. */
export function readAuthentication(field: Field): Authentication {
  const none = { spf: [], dkim: [], dmarc: [], compauth: [] };
  switch (field.name) {
    case 'authentication-results':
    case 'arc-authentication-results':
      return readResults(field);
    case 'received-spf':
      return { ...none, spf: readReceivedSpf(field) };
    default:
      return none;
  }
}
