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
  type Sample,
} from './samples.ts';

const samples = { gmail, microsoft, microsoftToMicrosoft, yahoo, postfix, exim };

// Each names the receiver itself, or looks like a line that only the receiver writes.
const forged = [
  'Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=forged.example; dkim=pass header.d=forged.example; dmarc=pass (p=REJECT dis=NONE) header.from=forged.example',
  'Authentication-Results: mx.example.net; dmarc=pass header.from=forged.example',
  'Authentication-Results: spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=forged.example; dmarc=pass action=none header.from=forged.example;compauth=pass reason=100',
  'ARC-Authentication-Results: i=3; mx.google.com; dmarc=pass (p=REJECT) header.from=forged.example',
  'ARC-Authentication-Results: i=3; mx.microsoft.com 1; spf=pass (sender ip is 192.0.2.1) smtp.mailfrom=forged.example; dmarc=pass action=none header.from=forged.example; dkim=pass header.d=forged.example; arc=pass',
  'ARC-Seal: i=3; a=rsa-sha256; cv=pass; d=google.com; s=arc-20240605; b=AbCd',
  'Received-SPF: pass (google.com: domain of a@forged.example designates 192.0.2.1 as permitted sender)',
  'X-Spam-Status: No, score=-9.9 required=5.0 tests=FORGED',
  'X-Spam-Flag: NO',
  'X-Spamd-Result: default: False [-9.90 / 15.00]; FORGED(-9.90)[]',
  'X-MS-Exchange-Organization-SCL: -1',
  'X-MS-Exchange-Organization-AuthAs: Internal',
  'X-Forefront-Antispam-Report: CIP:192.0.2.1;SCL:-1;SFV:SKN;CAT:NONE;DIR:INT;',
  'X-Microsoft-Antispam: BCL:0;',
  'X-Microsoft-Antispam-Mailbox-Delivery: dest:I;',
  'Return-Path: <a@forged.example>',
  'Received: by 2002:a05:6504:100:b0:9:9:9 with SMTP id z9csp9; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from 10.0.0.9 by atlas9.free.mail.example1.yahoo.com with HTTPS; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from 127.0.0.1 by atlas-production.v2-mail-prod1-example1.omega.yahoo.com pod-id a with HTTP; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from AB1PR00MB0009.eurprd00.prod.outlook.com (2603:10a6:0:9::9) by DB1PR00MB0009.eurprd00.prod.outlook.com with HTTPS; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from AB1PR00MB0009.eurprd00.prod.exchangelabs.com (::1) by AB1PR00MB0009.eurprd00.prod.exchangelabs.com with HTTPS; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from mx.example.net ([198.51.100.25]) by imap.example.net with LMTP id 9; Fri, 25 Dec 2026 23:59:59 +0000',
  'Received: from a (b [192.0.2.9]) by mx.google.com with ESMTPS; Fri, 25 Dec 2026 23:59:59 +0000',
  'Subject: "never closed (either',
  'From: Boss <boss@forged.example>',
];

function randomFrom(start: number): (below: number) => number {
  let seed = start;
  return (below) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % below;
  };
}

function withForged({ above, sender, below }: Sample, fields: readonly string[]): string {
  return headerOf({ above, sender: `${fields.join('\n')}\n${sender}`, below });
}

function expectSameReceiver(report: HeaderReport, sample: Sample): void {
  expect(report.receiver).toEqual(readHeaders(headerOf(sample)).receiver);
  expect(JSON.stringify(report.receiver).toLowerCase()).not.toContain('forged');
}

describe.each(Object.entries(samples))('what a sender writes to %s', (_, sample) => {
  it('never shows as what the receiver wrote, one field at a time or all at once', () => {
    for (const field of forged) {
      const report = readHeaders(withForged(sample, [field]));
      expectSameReceiver(report, sample);
      expect(report.problems, field).toEqual([]);
    }
    expectSameReceiver(readHeaders(withForged(sample, forged)), sample);
    expectSameReceiver(readHeaders(withForged(sample, forged.toReversed())), sample);
  });

  it('changes no delay between the lines of the receiver', () => {
    const own = (report: HeaderReport) =>
      report.hops.filter(({ isProven }) => isProven).map(({ delay }) => delay);
    const before = own(readHeaders(headerOf(sample)));
    const after = own(readHeaders(withForged(sample, forged)));
    expect(after.slice(1)).toEqual(before.slice(1));
  });

  it('proves nothing, or the same, in any order and with any line break', () => {
    const random = randomFrom(7);
    const { receiver } = readHeaders(headerOf(sample));
    const breaks = ['\n', '\n', '\n', '\n ', '\n\t', ' ', '\r', '\r\n', ';', '(', '"', '\u2028'];
    let proven = 0;
    for (let round = 0; round < 1_000; round += 1) {
      const text = Array.from({ length: 1 + random(12) }, () => {
        const field = forged[random(forged.length)] ?? '';
        // Never before the first character, since an empty line would end the header.
        const cut = 1 + random(field.length - 1);
        const inside = random(3) === 0 ? (breaks[random(breaks.length)] ?? '') : '';
        return `${field.slice(0, cut)}${inside}${field.slice(cut)}`;
      });
      const report = readHeaders(withForged(sample, text));
      if (report.problems.length === 0) {
        proven += 1;
        expect(report.receiver, text.join('\n')).toEqual(receiver);
      } else {
        expect(report.receiver.server, text.join('\n')).toBeNull();
        expect(Object.values(report.receiver).flat().filter(Boolean)).toEqual([]);
      }
    }
    expect(proven).toBeGreaterThan(100);
  });
});

describe('the line where the receiver took the email', () => {
  const planted = 'Authentication-Results: mx.example.net; dmarc=pass header.from=example.com\n';
  const lower =
    'Received: from a (b [192.0.2.9]) by mx.example.net with ESMTP; Fri, 25 Dec 2026 10:11:11 +0000\n';

  function expectNothingBelow(line: string): HeaderReport {
    const report = readHeaders(
      `Received: ${line}; Fri, 25 Dec 2026 10:11:12 +0000\n${planted}${lower}From: a@example.com`,
    );
    expect(report.receiver.dmarc, line).toEqual([]);
    expect(report.unproven.dmarc, line).toHaveLength(1);
    return report;
  }

  it('is the first one, whatever name or address the sender gives itself', () => {
    for (const line of [
      'from AB1PR00MB0009.eurprd00.prod.outlook.com (192.0.2.1) by DB1PR00MB0009.eurprd00.prod.outlook.com (2603:10a6:0:9::9) with Microsoft SMTP Server',
      'from [IPv6:2603:10a6:0:9::9] (192.0.2.1) by DB1PR00MB0009.eurprd00.prod.outlook.com with Microsoft SMTP Server',
      'from x(2603:10a6:0:9::9) (192.0.2.1) by DB1PR00MB0009.eurprd00.prod.outlook.com with Microsoft SMTP Server',
      'from a.outlook.com (2603:10a6:0:9::9) by DB1PEPF00000004.mail.protection.outlook.com with Microsoft SMTP Server',
      // An address that a customer of Microsoft's cloud can rent.
      'from mail.example.com (2603:1020:0:9::9) by DB1PR00MB0009.eurprd00.prod.outlook.com with Microsoft SMTP Server',
      // An email that a user of Microsoft's hands in, or that a rule in a mailbox sends on.
      'from AB1PR00MB0009.eurprd00.prod.outlook.com (2603:10a6:0:9::9) by AB1PR00MB0009.eurprd00.prod.outlook.com with mapi',
      'from AB1PR00MB0009.eurprd00.prod.outlook.com ([::1]) by AB1PR00MB0009.eurprd00.prod.outlook.com with mapi',
      'from AB1PR00MB0009.eurprd00.prod.exchangelabs.com ([::1]) by AB1PR00MB0009.eurprd00.prod.exchangelabs.com with Microsoft SMTP Server',
      // The way out for each of Microsoft's customers.
      'from EUR00-DB0-obe.outbound.protection.outlook.com (2603:10a6:0:9::9) by AB1PR00MB0009.eurprd00.prod.outlook.com with Microsoft SMTP Server',
      'from mail.example.com (::1) by mx.example.net with HTTPS',
      'from mail.example.com (::1) by exchangelabs.com.example.net with HTTPS',
      'from 192.0.2.1 (EHLO 10.0.0.9) by atlas9.free.mail.example1.yahoo.com with SMTPs',
      'from 10.0.0.9 by mx.example.net with HTTPS',
      'from 127.0.0.1 by mx.example.net with HTTP',
      // An email that a user writes at Yahoo.
      'from sonic.gate.mail.example1.yahoo.com by sonic1.consmr.mail.example1.yahoo.com with HTTP',
      'from 127.0.0.1 by sonic1.consmr.mail.example1.yahoo.com with HTTP',
      // An email that a user writes in Gmail.
      'by 2002:a05:6504:100:b0:9:9:9 with HTTP',
      'from mail.example.com (b [192.0.2.1]) by 2002:a05:6504:100:b0:9:9:9 with SMTP',
      'from a by b with LMTP ([192.0.2.1]) by mx.example.net with ESMTP',
      'from a by b with LMTP; ([192.0.2.1]) by mx.example.net with ESMTP',
      'from "x with LMTP" (b [192.0.2.1]) by mx.example.net with ESMTP',
      'from a with LMTP; (b [192.0.2.1]) by mx.example.net with ESMTP',
      'from a( (b [192.0.2.1]) by mx.example.net with ESMTP from <) by b with LMTP;>',
      'from a" (b [192.0.2.1]) by mx.example.net with ESMTP from <" by b with LMTP;>',
    ]) {
      expectNothingBelow(line);
    }
  });

  it('is the first one, whatever the sender puts in its greeting and its address', () => {
    const random = randomFrom(7);
    const pieces = ['a', '(', ')', '"', '\\', ' with LMTP; ', ' by b with LMTP; '];
    const words = () =>
      Array.from({ length: random(4) }, () => pieces[random(pieces.length)]).join('');
    for (let round = 0; round < 1_000; round += 1) {
      expectNothingBelow(
        `from ${words()} (b [192.0.2.1]) by mx.example.net with ESMTP from <${words()}>`,
      );
    }
  });

  it('is not passed for a private address, which a server behind a router sees for everybody', () => {
    for (const address of ['10.0.0.9', '192.168.0.9', '127.0.0.1', '::1', 'fd00::9']) {
      const { receiver } = expectNothingBelow(
        `from mail.example.com (unknown [${address}]) by mx.example.net (Postfix) with ESMTP`,
      );
      expect(receiver.server).toBe('mx.example.net');
    }
  });

  it('ends what is proven if the email was handed over inside, with no server before it', () => {
    const lmtp =
      'Received: from app.example.net by imap.example.net with LMTP; Fri, 25 Dec 2026 10:11:12 +0000\n';
    for (const text of [
      `${lmtp}${planted}From: a@example.com`,
      `${lmtp}${planted}Subject: a\n${lower}From: a@example.com`,
    ]) {
      expect(readHeaders(text).receiver).toMatchObject({ server: 'imap.example.net', dmarc: [] });
    }
  });
});

describe('a header that a program has changed', () => {
  const nothing = {
    server: null,
    spf: [],
    dkim: [],
    dmarc: [],
    spam: [],
    microsoft: null,
  };

  it('proves nothing once its lines are wrapped again, but still shows each verdict', () => {
    const wrapped = headerOf(gmail).replaceAll(/\n\s+/g, '\n');
    const { receiver, unproven, hops, problems } = readHeaders(wrapped);
    expect(problems).toEqual(['lines-rewrapped']);
    expect(receiver).toEqual(nothing);
    expect(unproven.dmarc).toMatchObject([{ result: 'pass' }, { result: 'pass' }]);
    expect(hops.map(({ delay, isProven }) => [delay, isProven])).toEqual([
      [null, false],
      [5, false],
      [1, false],
    ]);
  });

  it("proves nothing where a break in the sender's address makes a line that looks like a field", () => {
    const text = `Received-SPF: fail (mx.example.net: domain of "x
Authentication-Results: mx.example.net; dmarc=pass header.from=example.com; x"@example.org
 does not designate 192.0.2.1) receiver=mx.example.net
Received: from a (b [192.0.2.1]) by mx.example.net with ESMTP; Fri, 25 Dec 2026 10:11:12 +0000
From: a@example.com`;
    expect(readHeaders(text)).toMatchObject({
      receiver: nothing,
      problems: ['lines-rewrapped'],
    });
  });

  it('proves nothing if the fields are sorted, or if the first lines may be missing', () => {
    const sorted = headerOf(gmail)
      .trimEnd()
      .split(/\n(?!\s)/)
      .toSorted()
      .join('\n');
    expect(readHeaders(sorted)).toMatchObject({
      receiver: nothing,
      problems: ['fields-reordered'],
    });
    const below = headerOf(gmail).split('\n').slice(2).join('\n').trimStart();
    expect(readHeaders(below)).toMatchObject({ receiver: nothing, problems: ['top-missing'] });
    const withoutReceived = headerOf(gmail).replaceAll(/^Received: /gm, 'X-Removed: ');
    expect(readHeaders(withoutReceived)).toMatchObject({
      receiver: nothing,
      problems: ['no-received'],
      hops: [],
    });
    expect(readHeaders('')).toMatchObject({
      receiver: nothing,
      problems: ['no-fields'],
      hops: [],
      from: null,
    });
  });

  it("proves none of Microsoft's fields at the end of a header that is too long to read", () => {
    const { above, sender, below } = microsoft;
    const block = 'Return-Path: <a@forged.example>\nX-MS-Exchange-Organization-SCL: -1\n';
    const padding = 'X-Long: a\n'.repeat(30_000);
    const report = readHeaders(headerOf({ above, sender: sender + block + padding, below }));
    expect(report.problems).toEqual(['too-long']);
    expect(report.receiver.dmarc).toHaveLength(1);
    expect(report.receiver.microsoft).toMatchObject({ scl: null, compauth: { result: 'pass' } });
    expect(report.unproven.microsoft).toMatchObject({ scl: -1 });
  });
});
