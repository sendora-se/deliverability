import { readDate } from './date.ts';
import { domainOf } from './domain.ts';
import { splitAtSemicolons, tokenize, wordsOf, type Token } from './tokens.ts';

interface Peer {
  /** What the sending server called itself. */
  helo: string | null;
  /** The name that the receiving server found for the address, in lower case. */
  host: string | null;
  /** The address that the receiving server saw. */
  address: string | null;
}

export interface Received extends Peer {
  /** Whether it says at all where the email came from. */
  hasFrom: boolean;
  by: string | null;
  protocol: string | null;
  /** In milliseconds since 1970. */
  time: number | null;
}

const HELO = /^(?:helo|ehlo|lhlo)(?:=(.*))?$/i;
const IPV4 = /^((?:\d{1,3}\.){3}\d{1,3})(?::\d+)?$/;
const IPV6 = /^[\da-f:.]{2,45}$/i;
const AFTER_PROTOCOL = new Set(['by', 'for', 'from', 'id', 'tls', 'via', 'with']);

/** Reads `[192.0.2.1]:25`, `[IPv6:2001:db8::1]`, `2001:db8::1%eth0` or `user@192.0.2.1`. */
function addressOf(word: string): string | null {
  const start = Math.max(word.lastIndexOf('['), word.lastIndexOf('@')) + 1;
  const [inner = ''] = word.slice(start).split(/[\]%]/, 1);
  const [, short] = IPV4.exec(inner) ?? [];
  const long = inner.replace(/^ipv6:/i, '');
  const isLong = IPV6.test(long) && (long.includes('::') || long.split(':').length === 8);
  return short ?? (isLong ? long : null);
}

/** Takes the name that the sender gave itself out of the words, as in `(HELO x)` and `(helo=x)`. */
function takeHelo(words: string[]): string | null {
  const at = words.findIndex((word) => HELO.test(word));
  if (at === -1) {
    return null;
  }
  const [, value] = HELO.exec(words[at] ?? '') ?? [];
  const [, next] = words.splice(at, value === undefined ? 2 : 1);
  return value ?? next ?? null;
}

function readComment(comment: string): Peer {
  const words = wordsOf(comment);
  const helo = takeHelo(words);
  // The sender may choose what stands in `ident=x` and in `<x@[192.0.2.1]>`.
  const at = words.findLastIndex((word) => !/[=<]/.test(word) && addressOf(word) !== null);
  return at === -1
    ? { helo, host: null, address: null }
    : { helo, host: domainOf(words[at - 1]), address: addressOf(words[at] ?? '') };
}

function readPeer(tokens: readonly Token[]): Peer {
  const first = tokens[0]?.kind === 'word' ? tokens[0].text : null;
  const comments = tokens
    .filter(({ kind }) => kind === 'comment')
    .map(({ text }) => readComment(text));
  // A server may write the name that the sender gave itself as it is. A comment inside
  // that name comes before those that the server adds, so the last one counts.
  const seen = comments.findLast(({ address }) => address !== null);
  const host = seen?.host ?? null;
  const address = seen?.address ?? null;
  const helo = comments.find((comment) => comment.helo !== null)?.helo ?? null;
  return helo === null
    ? { helo: first, host, address }
    : { helo, host: domainOf(first) ?? host, address: address ?? addressOf(first ?? '') };
}

function isWord(token: Token | undefined, text: string): boolean {
  return token?.kind === 'word' && token.text.toLowerCase() === text;
}

function readProtocol(tokens: readonly Token[]): string | null {
  const start = tokens.findIndex((token) => isWord(token, 'with'));
  const after = start === -1 ? [] : tokens.slice(start + 1);
  const end = after.findIndex(
    ({ kind, text }) => kind !== 'word' || AFTER_PROTOCOL.has(text.toLowerCase()),
  );
  return wordsOf(end === -1 ? after : after.slice(0, end)).join(' ') || null;
}

/**
 * Whether the word `by` stands twice in a line, in quotes and comments too. With a quote or a
 * parenthesis in its greeting, a sender can hide the server's own, and then write another.
 */
function saysByTwice(value: string): boolean {
  const words = value
    .replaceAll(/["\\]/g, '')
    .toLowerCase()
    .split(/[\s();]/);
  return words.indexOf('by') !== words.lastIndexOf('by');
}

// Servers of SendGrid and Salesforce write no semicolon before the time. It then follows the id or
// the address, and only what stands after both is surely the server's own.
function timeAtEnd(tokens: readonly Token[]): number | null {
  const words = wordsOf(tokens);
  const last = words.findLastIndex(
    (word, index) => word.endsWith('>') || words[index - 1] === 'id',
  );
  return readDate(words.slice(last + 1).join(' '));
}

/** Reads the line that a server adds when it takes an email, as RFC 5321 §4.4 describes it. */
export function readReceived(value: string): Received {
  const { tokens } = tokenize(value);
  const [line = [], ...rest] = splitAtSemicolons(tokens);
  const hasFrom = isWord(line[0], 'from');
  // The word after `from` is the sender's own, and may be `by` too.
  const by = line.findIndex((token, index) => isWord(token, 'by') && !(hasFrom && index === 1));
  const peer = hasFrom ? line.slice(1, by === -1 ? undefined : by) : [];
  const [receiver, ...after] = by === -1 || saysByTwice(value) ? [] : line.slice(by + 1);
  // The first date counts, so that nothing written after it can change the time.
  const times = rest.map((part) => readDate(wordsOf(part).join(' ')));
  return {
    hasFrom,
    ...readPeer(peer),
    by: receiver?.kind === 'word' ? receiver.text : null,
    protocol: readProtocol(after),
    time: rest.length === 0 ? timeAtEnd(after) : (times.find((time) => time !== null) ?? null),
  };
}
