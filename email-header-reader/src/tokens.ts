export interface Token {
  kind: 'word' | 'comment' | 'semicolon';
  /** Without the parentheses around a comment, and without the quotes in a word. */
  text: string;
  /** A word without what stands in quotes. */
  unquoted: string;
  /** Whether more follows it, with no space and no semicolon between. */
  runsOn: boolean;
}

export interface Tokens {
  tokens: Token[];
  /** Whether each quote and each comment closes. */
  isWhole: boolean;
}

const SPACE = /\s/;
const END_OF_WORD = /[\s;(]/;
const BREAK = /[\s;]/;

// Both give one past the end of the text where nothing closes the quote or the comment.
function pastQuote(value: string, start: number): number {
  let at = start + 1;
  while (at < value.length && value[at] !== '"') {
    at += value[at] === '\\' ? 2 : 1;
  }
  return Math.min(at, value.length) + 1;
}

// A receiver may repeat the sender's address in a comment, and a quoted address can hold a
// parenthesis. So a quote that closes counts here too, though RFC 5322 gives it no meaning.
function pastComment(value: string, start: number): number {
  let depth = 1;
  let at = start + 1;
  while (at < value.length && depth > 0) {
    const character = value[at];
    if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    }
    const afterQuote = character === '"' ? pastQuote(value, at) : Infinity;
    at = afterQuote <= value.length ? afterQuote : at + (character === '\\' ? 2 : 1);
  }
  return depth === 0 ? at : value.length + 1;
}

function readToken(value: string, start: number): { token: Omit<Token, 'runsOn'>; end: number } {
  if (value[start] === ';') {
    return { token: { kind: 'semicolon', text: ';', unquoted: ';' }, end: start + 1 };
  }
  if (value[start] === '(') {
    const end = pastComment(value, start);
    const text = value.slice(start + 1, end - 1);
    return { token: { kind: 'comment', text, unquoted: text }, end };
  }
  let text = '';
  let unquoted = '';
  let at = start;
  while (at < value.length && !END_OF_WORD.test(value.charAt(at))) {
    if (value[at] === '"') {
      const end = pastQuote(value, at);
      text += value.slice(at + 1, end - 1).replaceAll(/\\(.)/g, '$1');
      at = end;
    } else {
      text += value.charAt(at);
      unquoted += value.charAt(at);
      at += 1;
    }
  }
  return { token: { kind: 'word', text, unquoted }, end: at };
}

/** Splits a field into words, comments and semicolons, as RFC 5322 does. */
export function tokenize(value: string): Tokens {
  const tokens: Token[] = [];
  let at = 0;
  while (at < value.length) {
    if (SPACE.test(value.charAt(at))) {
      at += 1;
    } else {
      const { token, end } = readToken(value, at);
      tokens.push({ ...token, runsOn: end < value.length && !BREAK.test(value.charAt(end)) });
      at = end;
    }
  }
  return { tokens, isWhole: at === value.length };
}

/** The words among some tokens. Given a comment, the words in it, without the comments in those. */
export function wordsOf(source: readonly Token[] | string): string[] {
  const tokens = typeof source === 'string' ? tokenize(source).tokens : source;
  return tokens.filter(({ kind }) => kind === 'word').map(({ text }) => text);
}

/** The text of a comment, without the backslashes that let it hold a parenthesis. */
export function unescaped(comment: string): string {
  return comment.replaceAll(/\\(.)/g, '$1');
}

/** Splits tokens at each semicolon, which stands outside all quotes and comments. */
export function splitAtSemicolons(tokens: readonly Token[]): Token[][] {
  const parts: Token[][] = [[]];
  for (const token of tokens) {
    if (token.kind === 'semicolon') {
      parts.push([]);
    } else {
      parts.at(-1)?.push(token);
    }
  }
  return parts;
}
