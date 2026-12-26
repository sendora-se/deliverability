import { refusals, type Provider, type Refusal } from './refusals.ts';

// Google's page says that Gmail adds one of these to every reply.
const GMAIL = /\b(?:gsmtp|gcdp)\b/;

// Outlook.com limits a server with codes that Microsoft's page lists for
// Microsoft 365. Its marks then have three or four digits, and Microsoft 365's
// have five. Microsoft documents neither, but senders have posted both.
const OUTLOOK = /\(S\d{3,4}\)/;

// Each line of a reply may repeat both codes. The lookarounds keep out a part
// of an IP address.
const ENHANCED_CODES = /(?:\b[45]\d\d[- ])?(?<![\d.])([45]\.\d{1,3}\.\d{1,3})(?![\d.]*\d)/g;
const SMTP_CODES = /^[ \t]*[45]\d\d(?:[- ]|$)/gm;

// IANA registers no code whose last number has three digits, so such a code is
// the provider's own.
const OWN_CODE = /\.\d{3}$/;

// Providers answer these to many different things.
const CATCH_ALL = /\.0$|\.7\.1$/;

// Any server may use a sentence of fewer words, such as "Syntax error".
const FEWEST_WORDS = 5;

const FIRST_TO_LAST_LETTER = /[\p{L}\p{N}…](?:.*[\p{L}\p{N}…])?/u;

const sentences = new Map(refusals.map((refusal) => [refusal, sentenceOf(refusal.reply ?? '')]));

function providerShownIn(reply: string): Provider | undefined {
  if (GMAIL.test(reply)) {
    return 'Gmail';
  }
  return OUTLOOK.test(reply) ? 'Outlook.com' : undefined;
}

// A reply may say "mail" where the provider's page says "email", and "and/or"
// where it says "or".
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replaceAll('’', "'")
    .replaceAll('and/or', 'or')
    .replaceAll(/\(?\be\)?-?mail/g, 'mail')
    .split(/\s+/)
    .flatMap((word) => FIRST_TO_LAST_LETTER.exec(word) ?? []);
}

function sentenceOf(reply: string): string[] {
  const words = wordsOf(reply);
  return words.slice(words[0] === '…' ? 1 : 0, words.at(-1) === '…' ? -1 : undefined);
}

function startIn(words: string[], sentence: string[]): number {
  return words.findIndex((_, start) =>
    sentence.every((word, index) => {
      const found = words[start + index];
      return word === '…' ? found !== undefined : found === word;
    }),
  );
}

function covers(range: string, code: string): boolean {
  const [first = '', last] = range.split('-');
  if (last === undefined) {
    return code === first;
  }
  const at = first.lastIndexOf('.') + 1;
  const number = Number(code.slice(at));
  return (
    code.startsWith(first.slice(0, at)) &&
    number >= Number(first.slice(at)) &&
    number <= Number(last)
  );
}

function byMarker(candidates: readonly Refusal[], reply: string): Refusal | undefined {
  return candidates.find(({ marker }) => {
    if (marker === undefined) {
      return false;
    }
    // Yahoo writes its marks in brackets, such as [TS04].
    const pattern = marker.endsWith('*') ? `\\[${marker.slice(0, -1)}\\w*\\]` : `\\b${marker}\\b`;
    return new RegExp(pattern).test(reply);
  });
}

function bySentence(
  candidates: readonly Refusal[],
  words: string[],
  fewestWords: number,
): Refusal | undefined {
  let best: { refusal: Refusal; start: number; length: number } | undefined;
  for (const refusal of candidates) {
    const sentence = sentences.get(refusal) ?? [];
    const start = sentence.length < fewestWords ? -1 : startIn(words, sentence);
    const isBetter =
      best === undefined ||
      start < best.start ||
      (start === best.start && sentence.length > best.length);
    if (start !== -1 && isBetter) {
      best = { refusal, start, length: sentence.length };
    }
  }
  return best?.refusal;
}

function byCode(candidates: readonly Refusal[]): Refusal | undefined {
  const [first, ...others] = candidates.filter(
    ({ enhancedCode }) => enhancedCode !== undefined && !CATCH_ALL.test(enhancedCode),
  );
  return others.every(({ kind }) => kind === first?.kind) ? first : undefined;
}

/**
 * What a reply such as `550 5.1.1 The email account that you tried to reach does not exist.` means,
 * or undefined for a reply that the data lacks. The reply may have several lines.
 *
 * It looks for a marker, and then for a sentence with its code. If the words are new, it goes by
 * the code alone, and only where all the provider's refusals with that code are of one kind. It
 * then returns the most general of them, whose `reply` differs from yours. It never goes by a code
 * that ends in `.0` or `.7.1` alone, since providers use it for many things.
 *
 * Give `providers` if you know who replied, for example from the domain's MX record. Without them,
 * a short sentence or a common code gives undefined, since any server could have written it. Some
 * replies show who wrote them, such as Gmail's with `gsmtp`. It then looks at that provider alone,
 * unless your list lacks it.
 */
export function decodeRefusal(reply: string, providers?: readonly Provider[]): Refusal | undefined {
  const shown = providerShownIn(reply);
  const from = shown !== undefined && (providers?.includes(shown) ?? true) ? [shown] : providers;
  const theirs = refusals.filter(({ provider }) => from?.includes(provider) ?? true);
  const codes = Array.from(reply.matchAll(ENHANCED_CODES), ([, code = '']) => code);
  const withTheCode = theirs.filter(
    ({ enhancedCode }) =>
      enhancedCode === undefined || codes.some((code) => covers(enhancedCode, code)),
  );
  const isKnown = from !== undefined || codes.some((code) => OWN_CODE.test(code));
  const words = wordsOf(reply.replaceAll(ENHANCED_CODES, ' ').replaceAll(SMTP_CODES, ''));
  return (
    byMarker(theirs, reply) ??
    bySentence(withTheCode, words, isKnown ? 1 : FEWEST_WORDS) ??
    (isKnown ? byCode(withTheCode) : undefined)
  );
}
