import { describe, expect, it } from 'vitest';
import { readHeaders, type HeaderReport } from '../src/index.ts';
import {
  exim,
  gmail,
  headerOf,
  microsoft,
  microsoftToMicrosoft,
  postfix,
  yahoo,
} from './samples.ts';

/** What the receiver found, without the words and the comments that it used. */
function summaryOf({ receiver }: HeaderReport) {
  return {
    server: receiver.server,
    spf: receiver.spf.map(({ result, domain }) => [result, domain]),
    dkim: receiver.dkim.map(({ result, domain, selector }) => [result, domain, selector]),
    dmarc: receiver.dmarc.map(({ result, domain, policy, action }) => [
      result,
      domain,
      policy,
      action,
    ]),
  };
}

const delaysIn = ({ hops }: HeaderReport) => hops.map(({ delay }) => delay);

describe('readHeaders', () => {
  it("proves Gmail's verdicts by ARC's copy, which stands above the line where it took the email", () => {
    const report = readHeaders(headerOf(gmail));
    expect(summaryOf(report)).toEqual({
      server: 'mx.google.com',
      spf: [['pass', 'example.com']],
      dkim: [['pass', 'example.com', 'mail']],
      dmarc: [['pass', 'example.com', 'reject', 'none']],
    });
    expect(report.receiver.dmarc[0]?.field).toBe('arc-authentication-results');
    expect(report.unproven.spf.map(({ field, server }) => [field, server])).toEqual([
      ['received-spf', 'google.com'],
      ['authentication-results', 'mx.google.com'],
    ]);
    expect(report.from).toBe('example.com');
    expect(report.problems).toEqual([]);
    expect(report.hops.map(({ by, isProven }) => [by, isProven])).toEqual([
      ['mail.example.com', false],
      ['mx.google.com', true],
      ['2002:a05:6504:100:b0:1:2:3', true],
    ]);
    expect(delaysIn(report)).toEqual([null, 5, 1]);
  });

  it("proves Microsoft's verdicts, and its own fields below the sender's", () => {
    const report = readHeaders(headerOf(microsoft));
    expect(summaryOf(report)).toEqual({
      server: 'DB1PEPF00000004.mail.protection.outlook.com',
      spf: [['pass', 'example.com']],
      dkim: [['pass', 'example.com', null]],
      dmarc: [['pass', 'example.com', null, 'none']],
    });
    expect(report.receiver.microsoft).toEqual({
      scl: 1,
      bcl: 2,
      category: 'NONE',
      filter: 'NSPM',
      safetyTip: null,
      ipList: 'NLI',
      direction: 'INB',
      compauth: { result: 'pass', reason: '100' },
      folder: 'inbox',
    });
    expect(report.unproven).toEqual({ spf: [], dkim: [], dmarc: [], spam: [], microsoft: null });
    expect(delaysIn(report)).toEqual([null, 5, 1, 0, 2]);
    expect(report.hops.map(({ isProven }) => isProven)).toEqual([false, true, true, true, true]);
  });

  it("proves the receiver's verdicts where Microsoft sent the email too, and none of the sender's", () => {
    const honest = readHeaders(headerOf(microsoftToMicrosoft));
    expect(summaryOf(honest)).toEqual({
      server: 'DB1PEPF00000004.mail.protection.outlook.com',
      spf: [['pass', 'example.com']],
      dkim: [['pass', 'example.com', null]],
      dmarc: [['pass', 'example.com', 'reject', 'none']],
    });
    expect(honest.receiver.microsoft).toMatchObject({ scl: 1, compauth: { result: 'pass' } });
    expect(delaysIn(honest)).toEqual([null, 1, 2, 1, 1, 2]);
    expect(honest.hops.map(({ isProven }) => isProven)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
    ]);

    const { above, sender, below } = microsoftToMicrosoft;
    const forged = readHeaders(
      headerOf({
        above: above.replaceAll(/pass/gi, 'fail'),
        sender: sender.replaceAll(/none/g, 'pass'),
        below,
      }),
    );
    for (const check of ['spf', 'dkim', 'dmarc'] as const) {
      expect(honest.unproven[check].map(({ result }) => result)).toEqual(['none']);
      expect(forged.receiver[check].map(({ result }) => result)).toEqual(['fail']);
      expect(forged.unproven[check].map(({ result }) => result)).toEqual(['pass']);
    }
  });

  it("proves Yahoo's verdicts, and names it by the server that has a name", () => {
    const report = readHeaders(headerOf(yahoo));
    expect(summaryOf(report)).toEqual({
      server: 'atlas1.free.mail.example1.yahoo.com',
      spf: [['pass', 'example.com']],
      dkim: [['fail', 'example.com', 'mail']],
      dmarc: [['pass', 'example.com', 'reject', null]],
    });
    expect(report.hops.at(-2)).toMatchObject({
      helo: 'mail.example.com',
      address: '192.0.2.1',
      by: '10.0.0.2',
    });
    const onOneServer = headerOf(yahoo).replace(
      'from 10.0.0.1\n by atlas1.free.mail.example1.yahoo.com pod-id NONE with HTTPS',
      'from 127.0.0.1\n by atlas-production.v2-mail-prod1-example1.omega.yahoo.com pod-id a with HTTP',
    );
    expect(readHeaders(onOneServer).receiver).toEqual({
      ...report.receiver,
      server: 'atlas-production.v2-mail-prod1-example1.omega.yahoo.com',
    });
  });

  it("proves what stands above Postfix's own line, and not the verdicts right below it", () => {
    const report = readHeaders(headerOf(postfix));
    expect(summaryOf(report)).toEqual({
      server: 'mx.example.net',
      spf: [['pass', 'example.com']],
      dkim: [],
      dmarc: [],
    });
    expect(report.unproven.dkim).toMatchObject([{ result: 'pass', server: 'mx.example.net' }]);
    expect(report.unproven.dmarc).toMatchObject([
      { result: 'pass', policy: 'none', server: 'mx.example.net' },
    ]);
  });

  it('proves nothing that Exim adds at the end, where anyone can have written it', () => {
    const report = readHeaders(headerOf(exim));
    expect(report.receiver).toEqual({
      server: 'mx.example.net',
      spf: [],
      dkim: [],
      dmarc: [],
      spam: [],
      microsoft: null,
    });
    expect(report.unproven.spam).toMatchObject([{ isSpam: false, score: 0.8 }]);
  });

  it('gives every verdict of the receiver, but a copy in another field only once', () => {
    const results = (name: string, server: string, value: string) =>
      `${name}: ${server}; ${value}\n`;
    const report = readHeaders(
      [
        results(
          'ARC-Authentication-Results',
          'i=1; mx.example.net',
          'dkim=pass header.d=example.com header.s=a; dkim=pass header.d=example.com header.s=a; spf=pass smtp.mailfrom=example.com',
        ),
        results(
          'Authentication-Results',
          'mx.example.net',
          'dkim=pass header.d=example.com header.s=a',
        ),
        results(
          'Authentication-Results',
          'mx.example.net',
          'dkim=pass header.d=example.com header.s=b',
        ),
        results('Authentication-Results', 'mx.example.net', 'spf=none smtp.helo=mail.example.com'),
        'Received-SPF: pass (mx.example.net: domain of a@example.com designates 192.0.2.1)\n',
        headerOf(exim),
      ].join(''),
    );
    expect(summaryOf(report)).toEqual({
      server: 'mx.example.net',
      spf: [
        ['pass', 'example.com'],
        ['none', 'mail.example.com'],
      ],
      dkim: [
        ['pass', 'example.com', 'a'],
        ['pass', 'example.com', 'a'],
        ['pass', 'example.com', 'b'],
      ],
      dmarc: [],
    });
  });

  it('proves what SpamAssassin puts at the top', () => {
    const status = 'X-Spam-Status: Yes, score=7.1 required=5.0 tests=BAYES_99\nX-Spam-Flag: YES\n';
    const { receiver, unproven } = readHeaders(status + headerOf(exim));
    expect(receiver.spam).toMatchObject([{ isSpam: true, score: 7.1, threshold: 5 }]);
    expect(unproven.spam).toMatchObject([{ isSpam: false, score: 0.8 }]);
  });

  it('gives the same report whichever character ends a line, and with the body below', () => {
    const report = readHeaders(headerOf(microsoft));
    const crlf = headerOf(microsoft).replaceAll('\n', '\r\n');
    expect(readHeaders(crlf)).toEqual(report);
    expect(readHeaders(`${crlf}\r\nHello\r\n\r\n${headerOf(gmail)}`)).toEqual(report);
  });

  it('takes the domain from the address in From, never from the name beside it', () => {
    for (const [value, domain] of [
      ['info@Example.com', 'example.com'],
      ['"boss@example.org" <info@example.com>', 'example.com'],
      ['"<boss@example.org>" <info@example.com>', 'example.com'],
      ['boss@example.org <info@example.com>', 'example.com'],
      ['Info (boss@example.org) <info@example.com>', 'example.com'],
      ['"info (a)"@example.com', 'example.com'],
      ['=?utf-8?q?Exempel?= <info@xn--exmpel-cua.example>', 'xn--exmpel-cua.example'],
      ['a@example.com, b@example.com', 'example.com'],
      ['a@example.com, b@example.org', null],
      ['<a@example.org> <info@example.com>', null],
      ['info@example.com (Example)', 'example.com'],
      ['info@example.com,', 'example.com'],
      ['info@example.com(x).example.org', null],
      ['<info@example.com(x).example.org>', null],
      ['info@example.com .example.org', null],
      ['Example', null],
      ['<>', null],
    ]) {
      expect(readHeaders(`Subject: a\nFrom: ${String(value)}`).from, String(value)).toBe(domain);
    }
    expect(readHeaders('From: a@example.com\nFrom: b@example.org').from).toBeNull();
    expect(readHeaders('Subject: a').from).toBeNull();
  });
});
