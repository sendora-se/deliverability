import { domainOf } from './domain.ts';
import type { Field } from './fields.ts';
import { readReceived, type Received } from './received.ts';
import type { Problem } from './report.ts';
import { tokenize } from './tokens.ts';

export interface Proof {
  /** What the server that took the email from outside calls itself. */
  server: string | null;
  /** The fields that only the receiving server can have written. */
  fields: ReadonlySet<Field>;
  problems: Problem[];
}

// An email comes with these, so they stand below what each server on the way has added.
const SENDERS_FIELDS = new Set(['date', 'from', 'subject', 'to']);

// Microsoft renames or removes any of these that come with an email.
const MICROSOFTS_FIELDS = new Set([
  'x-forefront-antispam-report',
  'x-microsoft-antispam',
  'x-microsoft-antispam-mailbox-delivery',
  'x-ms-exchange-organization-scl',
]);

// LMTP takes an email from a server to its own mailboxes. RFC 2033 keeps it off the public network.
function isLmtp({ protocol }: Received): boolean {
  return /^(?:utf8)?lmtps?a?$/i.test(protocol ?? '');
}

// Google names no sender where it is Google itself, and writes its private addresses, which are in
// 10.0.0.0/8, as if they were IPv6.
function isGoogles({ hasFrom, by, protocol }: Received): boolean {
  return !hasFrom && /^2002:a[\da-f]{2}:/i.test(by ?? '') && protocol === 'SMTP';
}

// Email from outside comes in at a server that Yahoo names by its private address alone. A user's
// own is handed in over HTTP too, at a server with another name.
function isYahoos({ helo, by, protocol }: Received): boolean {
  return protocol === 'HTTP'
    ? helo === '127.0.0.1' && /\.omega\.yahoo\.com$/i.test(by ?? '')
    : protocol === 'HTTPS' && helo?.startsWith('10.') === true && /\.yahoo\.com$/i.test(by ?? '');
}

// Every customer's email leaves through `outbound.protection.outlook.com`, a fraudster's too, and
// comes in at `mail.protection.outlook.com`. So neither is a step inside.
function isMicrosofts({ helo, address, by, protocol }: Received): boolean {
  if (
    !/\.(?:outlook|office365|prod\.exchangelabs)\.com$/i.test(by ?? '') ||
    /\.mail\.protection\.outlook\.com$/i.test(by ?? '') ||
    /\.outbound\.protection\.outlook\.com$/i.test(helo ?? '')
  ) {
    return false;
  }
  // No customer of Azure can get an address in 2603:1080::/25, which Microsoft keeps for its own
  // services.
  const isOnItsNetwork = /^2603:10[89a-f][\da-f]:/i.test(address ?? '');
  // The last step, to the mailbox, may stay on one server. Any other email from ::1 is a new one,
  // such as one that a customer's rule sends on.
  return protocol === 'HTTPS'
    ? isOnItsNetwork || address === '::1'
    : isOnItsNetwork && protocol === 'Microsoft SMTP Server';
}

/**
 * Whether a line shows a step between two of the receiver's own servers. Add a kind of step only if
 * nobody else can hand in an email there, or a sender's own lines count as the receiver's. A
 * private address shows nothing, since a server behind a router sees one for everybody.
 */
function isInternal(line: Received): boolean {
  return isLmtp(line) || isGoogles(line) || isYahoos(line) || isMicrosofts(line);
}

/**
 * The `Received` lines that the receiving server wrote, from the top down to the one where it took
 * the email from outside. Each server adds its line above all that it was given.
 */
function receiversLines(fields: readonly Field[]): { index: number; line: Received }[] {
  const lines = [];
  for (const [index, { name, value }] of fields.entries()) {
    if (SENDERS_FIELDS.has(name)) {
      break;
    }
    if (name === 'received') {
      const line = readReceived(value);
      lines.push({ index, line });
      if (!isInternal(line)) {
        break;
      }
    }
  }
  return lines;
}

/**
 * The fields that Microsoft adds at the end, below the sender's and after a `Return-Path` of its
 * own. If the end was not read, the last `Return-Path` may be one that the sender wrote.
 */
function microsoftsBlock(
  fields: readonly Field[],
  [top]: readonly { line: Received }[],
  problems: readonly Problem[],
): Field[] {
  const start = fields.findLastIndex(({ name }) => name === 'return-path');
  const isThere = top !== undefined && isMicrosofts(top.line) && !problems.includes('too-long');
  return isThere && start !== -1
    ? fields.slice(start).filter(({ name }) => MICROSOFTS_FIELDS.has(name))
    : [];
}

/** Tells the fields of the receiving server from those that anyone can have written. */
export function findReceiver(fields: readonly Field[], problems: readonly Problem[]): Proof {
  const nothing = (...more: Problem[]): Proof => {
    return { server: null, fields: new Set(), problems: [...problems, ...more] };
  };
  if (problems.some((problem) => problem !== 'too-long')) {
    return nothing();
  }
  const lines = receiversLines(fields);
  const border = lines.at(-1)?.index;
  if (border === undefined) {
    const isSorted = fields.some(({ name }) => name === 'received');
    return nothing(isSorted ? 'fields-reordered' : 'no-received');
  }
  // Where a quote or a comment does not close, the next line may be the rest of it, and only look
  // like a field.
  if (fields.slice(0, border).some(({ value }) => !tokenize(value).isWhole)) {
    return nothing('lines-rewrapped');
  }
  const names = lines.map(({ line }) => line.by).filter((by) => domainOf(by) !== null);
  return {
    server: names.at(-1) ?? null,
    fields: new Set([...fields.slice(0, border + 1), ...microsoftsBlock(fields, lines, problems)]),
    problems: [...problems],
  };
}
