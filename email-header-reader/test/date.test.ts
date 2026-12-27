import { describe, expect, it } from 'vitest';
import { readDate } from '../src/date.ts';

function read(text: string): string | null {
  const time = readDate(text);
  return time === null ? null : new Date(time).toISOString();
}

describe('readDate', () => {
  it('reads each way that servers write a date', () => {
    for (const text of [
      'Fri, 25 Dec 2026 10:11:12 +0000',
      'Fri, 25 Dec 2026 11:11:12 +0100 (CET)',
      'Fri, 25 Dec 2026 02:11:12 -0800 (PST)',
      'Fri, 25 Dec 2026 15:41:12 +0530',
      '25 Dec 2026 10:11:12 -0000',
      'Fri,25 December 2026 10:11:12 GMT',
      'fri 25 dec 26 10:11:12.345 +0000',
      '25 Dec 126 05:11:12 EST',
      '2026-12-25 10:11:12.345678901 +0000 UTC m=+1.234567890',
    ]) {
      expect(read(text), text).toBe('2026-12-25T10:11:12.000Z');
    }
    expect(read('1 Jan 2027 0:30 +0100')).toBe('2026-12-31T23:30:00.000Z');
    expect(read('31 Dec 1998 23:59:60 +0000')).toBe('1999-01-01T00:00:00.000Z');
    expect(read('1 Jul 99 12:00:00 +0000')).toBe('1999-07-01T12:00:00.000Z');
  });

  it('gives no time for a date that does not exist, or whose zone nobody can tell', () => {
    for (const text of [
      '',
      'Fri, 25 Dec 2026',
      'Fri, 25 Dec 2026 10:11:12',
      'Fri, 25 Dec 2026 10:11:12 CET',
      'Fri, 25 Dec 2026 10:11:12 constructor',
      '30 Feb 2026 10:11:12 +0000',
      '0 Dec 2026 10:11:12 +0000',
      '25 Foo 2026 10:11:12 +0000',
      '25 Dec 2026 24:11:12 +0000',
      '25 Dec 2026 10:60:12 +0000',
      '25 Dec 2026 10:11:61 +0000',
      '2026-13-25 10:11:12 +0000',
      'on Fri, 25 Dec 2026 10:11:12 +0000',
    ]) {
      expect(read(text), text).toBeNull();
    }
  });
});
