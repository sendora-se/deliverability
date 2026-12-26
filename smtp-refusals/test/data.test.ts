import { describe, expect, it } from 'vitest';
import { kinds, refusals, type Refusal, type Texts } from '../src/index.ts';

const PROVIDERS = ['Microsoft 365', 'Outlook.com', 'Gmail', 'Yahoo'];

const FIELDS = [
  ...['provider', 'code', 'enhancedCode', 'marker', 'reply'],
  ...['kind', 'meaning', 'fix', 'source', 'checked'],
];

const MONTH_AND_DAY = /^20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;

// An email or a web address, an IP address of either version, or an id.
const PRIVATE =
  /@|:\/\/|\bwww\.|\d+(?:\.\d+){3}|[0-9a-f]{1,4}::?[0-9a-f]{1,4}:|(?=[a-z-]*\d)[0-9a-z-]{14}/i;

const codeIn = (text: string) => text.match(/`[^`]*`/g) ?? [];

function nameOf({ provider, code, enhancedCode, marker, reply }: Refusal): string {
  return [provider, code, enhancedCode, marker, reply]
    .filter((part) => part !== undefined)
    .join(' ');
}

function expectBothLanguages(texts: Texts, name: string): void {
  expect(Object.keys(texts), name).toEqual(['en', 'sv']);
  for (const text of [texts.en, texts.sv]) {
    expect(text, name).toMatch(/^[A-ZÅÄÖ].*[.]$/);
    expect(text.split('`').length % 2, name).toBe(1);
  }
  expect(codeIn(texts.en), name).toEqual(codeIn(texts.sv));
}

describe('the refusals', () => {
  it('each name a provider and a kind, and a code or a marker to know the reply by', () => {
    for (const refusal of refusals) {
      const name = nameOf(refusal);
      expect(FIELDS, name).toEqual(expect.arrayContaining(Object.keys(refusal)));
      expect(PROVIDERS, name).toContain(refusal.provider);
      expect(Object.keys(kinds), name).toContain(refusal.kind);
      expect(refusal.code ?? '550', name).toMatch(/^[45]\d\d$/);
      expect(refusal.enhancedCode ?? '5.1.1', name).toMatch(
        /^[45]\.\d{1,3}\.\d{1,3}(?:-\d{1,3})?$/,
      );
      expect(refusal.code ?? refusal.enhancedCode ?? refusal.marker, name).toBeDefined();
    }
    expect(new Set(refusals.map(nameOf)).size).toBe(refusals.length);
  });

  it('say what they mean and what to do in English and Swedish, with the same code in both', () => {
    for (const refusal of refusals) {
      expectBothLanguages(refusal.meaning, nameOf(refusal));
      expectBothLanguages(refusal.fix, nameOf(refusal));
    }
    for (const [kind, { name, fix }] of Object.entries(kinds)) {
      expect(name.en, kind).not.toBe('');
      expect(name.sv, kind).not.toBe('');
      expectBothLanguages(fix, kind);
    }
  });

  it('have … in the reply for each address, web address, IP address and id', () => {
    for (const refusal of refusals) {
      const reply = refusal.reply ?? '';
      expect(reply, reply).not.toMatch(PRIVATE);
    }
  });

  it('give the day that their source was last read', () => {
    for (const refusal of refusals) {
      expect(refusal.checked, nameOf(refusal)).toMatch(MONTH_AND_DAY);
      expect(refusal.checked, nameOf(refusal)).toBe(refusal.source?.checked ?? refusal.checked);
    }
  });

  it('quote one reply at most from a page that states no licence', () => {
    const quoted = refusals.filter(
      ({ reply, source }) => reply !== undefined && source?.licence === null,
    );
    expect(quoted.map(({ source }) => source?.url)).toEqual([
      ...new Set(quoted.map(({ source }) => source?.url)),
    ]);
    expect(quoted).not.toEqual([]);
  });

  it('hold only a code and the first sentence of a reply that a test email drew', () => {
    for (const { reply = '' } of refusals.filter(({ source }) => source === null)) {
      expect(reply).toMatch(/^[^.\d@]+[.]$/);
    }
  });
});
