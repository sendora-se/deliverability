import { describe, expect, it } from 'vitest';
import { tokenize } from '../src/tokens.ts';

function read(value: string): string[] {
  return tokenize(value).tokens.map(({ kind, text }) => (kind === 'comment' ? `(${text})` : text));
}

describe('tokenize', () => {
  it('splits a field into words, comments and semicolons', () => {
    expect(read('from a.example (b.example [192.0.2.1])\t by c.example;Fri, 25 Dec')).toEqual([
      'from',
      'a.example',
      '(b.example [192.0.2.1])',
      'by',
      'c.example',
      ';',
      'Fri,',
      '25',
      'Dec',
    ]);
    expect(read('dmarc=pass(p=REJECT) header.from=example.com')).toEqual([
      'dmarc=pass',
      '(p=REJECT)',
      'header.from=example.com',
    ]);
  });

  it('keeps a comment inside a comment, and an escaped parenthesis', () => {
    expect(read(String.raw`a (b (c) \) d) e`)).toEqual(['a', String.raw`(b (c) \) d)`, 'e']);
  });

  it('takes the quotes off a word, with whatever stands in them', () => {
    expect(read(String.raw`x="a b; (c) \"d\""@example.com e`)).toEqual([
      'x=a b; (c) "d"@example.com',
      'e',
    ]);
    const [word] = tokenize('"boss@example.org"<info@example.com>').tokens;
    expect(word).toEqual({
      kind: 'word',
      text: 'boss@example.org<info@example.com>',
      unquoted: '<info@example.com>',
      runsOn: false,
    });
  });

  it('says what runs on into the next token', () => {
    const runningOn = (value: string) =>
      tokenize(value)
        .tokens.filter(({ runsOn }) => runsOn)
        .map(({ text }) => text);
    expect(runningOn('a(b)c "d"(e)(f)')).toEqual(['a', 'b', 'd', 'e']);
    expect(runningOn('a (b) c; (d); "e" f=(g')).toEqual(['f=']);
  });

  it('lets no quoted address close the comment that it stands in', () => {
    expect(read('spf=pass (domain of "a) x"@example.com) b')).toEqual([
      'spf=pass',
      '(domain of "a) x"@example.com)',
      'b',
    ]);
  });

  it('says when a quote or a comment never closes', () => {
    for (const whole of ['', 'a', 'a (b)', '"a" b', 'a) b', '(5" wide)', String.raw`(a\)) b`]) {
      expect(tokenize(whole).isWhole, whole).toBe(true);
    }
    for (const broken of ['a (b', '(a (b)', '"a', 'a="b c', '"a\\', '(a\\', String.raw`(a\)`]) {
      expect(tokenize(broken).isWhole, broken).toBe(false);
    }
    expect(read('a (b c')).toEqual(['a', '(b c)']);
    expect(read('a "b c')).toEqual(['a', 'b c']);
  });
});
