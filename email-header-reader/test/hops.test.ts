import { describe, expect, it } from 'vitest';
import { readHops } from '../src/hops.ts';
import { readReceived } from '../src/received.ts';

/** Reads lines with these times, the oldest first, of which the last few are the receiver's. */
function clocksOf(times: (string | null)[], proven = 1): [number | null, number | null][] {
  const lines = times.map((time) =>
    readReceived(`from a by b with SMTP; ${time === null ? '' : `25 Dec 2026 ${time} +0000`}`),
  );
  return readHops(lines.toReversed(), proven).map(({ delay, clockOff }) => [delay, clockOff]);
}

describe('readHops', () => {
  it("gives each server's step, the first one first, with the seconds since the one before", () => {
    const lines = [
      'from mx.example.net (mx.example.net [192.0.2.2]) by imap.example.net with LMTP; Fri, 25 Dec 2026 10:11:15 +0000',
      'from mail.example.com (out.example.com [192.0.2.1]) by mx.example.net with ESMTPS; Fri, 25 Dec 2026 11:11:14 +0100',
      'by mail.example.com with HTTP; Fri, 25 Dec 2026 05:10:12 -0500',
    ];
    expect(readHops(lines.map(readReceived), 2)).toEqual([
      {
        helo: null,
        host: null,
        address: null,
        by: 'mail.example.com',
        protocol: 'HTTP',
        time: '2026-12-25T10:10:12.000Z',
        delay: null,
        clockOff: null,
        isProven: false,
      },
      {
        helo: 'mail.example.com',
        host: 'out.example.com',
        address: '192.0.2.1',
        by: 'mx.example.net',
        protocol: 'ESMTPS',
        time: '2026-12-25T10:11:14.000Z',
        delay: 62,
        clockOff: null,
        isProven: true,
      },
      {
        helo: 'mx.example.net',
        host: 'mx.example.net',
        address: '192.0.2.2',
        by: 'imap.example.net',
        protocol: 'LMTP',
        time: '2026-12-25T10:11:15.000Z',
        delay: 1,
        clockOff: null,
        isProven: true,
      },
    ]);
  });

  it('says how far off a clock is, and counts no delay from it', () => {
    expect(clocksOf(['10:00:00', '10:05:01', '10:00:02', '10:00:03'])).toEqual([
      [null, null],
      [null, 299],
      [2, null],
      [1, null],
    ]);
    expect(clocksOf(['10:00:00', '09:55:03', '10:00:05'])).toEqual([
      [null, null],
      [null, -297],
      [5, null],
    ]);
    expect(clocksOf(['10:05:00', '10:00:03', '10:00:05'])).toEqual([
      [null, 297],
      [null, null],
      [2, null],
    ]);
  });

  it('goes by the clock of the receiver, however many lines the sender wrote', () => {
    const forged = ['12:00:00', '12:00:01', '12:00:02', '12:00:03'];
    expect(clocksOf([...forged, '10:00:01', '10:00:02'], 2)).toEqual([
      [null, 7199],
      [null, 7200],
      [null, 7201],
      [null, 7202],
      [null, null],
      [1, null],
    ]);
    expect(clocksOf(['10:00:00', '10:00:04', '10:00:03', '10:00:05'], 3)).toEqual([
      [null, null],
      [4, null],
      [null, -1],
      [1, null],
    ]);
  });

  it('goes by most of the clocks where no line is proven', () => {
    expect(clocksOf(['10:00:00', '10:00:01', '09:00:00'], 0)).toEqual([
      [null, null],
      [1, null],
      [null, -3601],
    ]);
  });

  it('counts past a line without a time', () => {
    expect(clocksOf(['10:00:00', null, '10:00:07'])).toEqual([
      [null, null],
      [null, null],
      [7, null],
    ]);
    expect(clocksOf([null, null], 2)).toEqual([
      [null, null],
      [null, null],
    ]);
    expect(clocksOf([], 0)).toEqual([]);
  });

  it('never gives a delay below zero, and flags each hop that has neither a delay nor a clock that agrees', () => {
    let seed = 1;
    const random = (below: number): number => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % below;
    };
    for (let round = 0; round < 500; round += 1) {
      const times = Array.from({ length: 1 + random(8) }, () => `10:00:0${String(random(9))}`);
      const clocks = clocksOf(times, random(times.length + 1));
      const agreeing = clocks.filter(([, clockOff]) => clockOff === null);
      expect(agreeing.length, times.join()).toBeGreaterThan(0);
      expect(agreeing.slice(1).every(([delay]) => delay !== null && delay >= 0)).toBe(true);
      expect(clocks.every(([, clockOff]) => clockOff !== 0)).toBe(true);
    }
  });
});
