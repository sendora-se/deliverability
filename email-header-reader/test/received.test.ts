import { describe, expect, it } from 'vitest';
import { readReceived } from '../src/received.ts';

const date = 'Fri, 25 Dec 2026 10:11:12 +0000';
const time = Date.UTC(2026, 11, 25, 10, 11, 12);

describe('readReceived', () => {
  it.each([
    [
      'Postfix',
      `from mail.example.com (out.example.com [192.0.2.1]) (using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) key-exchange x25519) (No client certificate requested) by mx.example.net (Postfix) with ESMTPS id 4cVxYz1Q2wz9rxN for <person@example.net>; ${date} (UTC)`,
      ['mail.example.com', 'out.example.com', '192.0.2.1', 'mx.example.net', 'ESMTPS'],
    ],
    [
      'Postfix, for an address without a name',
      `from mail.example.com (unknown [IPv6:2001:db8::25]) by mx.example.net (Postfix) with ESMTP id 4cVxYz1Q2wz9rxN; ${date}`,
      ['mail.example.com', null, '2001:db8::25', 'mx.example.net', 'ESMTP'],
    ],
    [
      'Sendmail',
      `from mail.example.com (user@out.example.com [192.0.2.1] (may be forged)) by mx.example.net (8.18.1/8.18.1) with ESMTPS id 5BPAB for <person@example.net>; ${date}`,
      ['mail.example.com', 'out.example.com', '192.0.2.1', 'mx.example.net', 'ESMTPS'],
    ],
    [
      'Exim',
      `from out.example.com ([192.0.2.1]:34567 helo=mail.example.com) by mx.example.net with esmtps (TLS1.3) tls TLS_AES_256_GCM_SHA384 (Exim 4.98) (envelope-from <info@example.com>) id 1tQabc-000001-2x; ${date}`,
      ['mail.example.com', 'out.example.com', '192.0.2.1', 'mx.example.net', 'esmtps'],
    ],
    [
      'Exim, for an address without a name',
      `from [192.0.2.1] (helo=[198.51.100.7]) by mx.example.net with smtp; ${date}`,
      ['[198.51.100.7]', null, '192.0.2.1', 'mx.example.net', 'smtp'],
    ],
    [
      'Gmail',
      `from mail.example.com (mail.example.com. [192.0.2.1]) by mx.google.com with ESMTPS id a1-20si1234567pge for <person@example.net> (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384 bits=256/256); ${date}`,
      ['mail.example.com', 'mail.example.com', '192.0.2.1', 'mx.google.com', 'ESMTPS'],
    ],
    [
      'Microsoft',
      `from mail.example.com (192.0.2.1) by AB1PEPF00012345.mail.protection.outlook.com (10.167.240.1) with Microsoft SMTP Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id 15.20.9000.1 via Frontend Transport; ${date}`,
      [
        'mail.example.com',
        null,
        '192.0.2.1',
        'AB1PEPF00012345.mail.protection.outlook.com',
        'Microsoft SMTP Server',
      ],
    ],
    [
      'Exchange',
      `from EX1.example.net ([fe80::1]) by EX2.example.net ([fe80::2%12]) with mapi id 15.02.1544.004; ${date}`,
      ['EX1.example.net', null, 'fe80::1', 'EX2.example.net', 'mapi'],
    ],
    [
      'Yahoo',
      `from 192.0.2.1 (EHLO mail.example.com) by 10.0.0.1 with SMTPs (version=TLS1_3 cipher=TLS_AES_128_GCM_SHA256); ${date}`,
      ['mail.example.com', null, '192.0.2.1', '10.0.0.1', 'SMTPs'],
    ],
    [
      'qmail',
      `from out.example.com (HELO mail.example.com) (user@192.0.2.1) by 0 with SMTP; ${date}`,
      ['mail.example.com', 'out.example.com', '192.0.2.1', '0', 'SMTP'],
    ],
    [
      'KumoMTA',
      `from mail.example.com (192.0.2.1:34567) by mx.example.net (KumoMTA 192.0.2.25) with ESMTPS id 0123456789abcdef for <person@example.net>; ${date}`,
      ['mail.example.com', null, '192.0.2.1', 'mx.example.net', 'ESMTPS'],
    ],
    [
      'a mail that begins at the server',
      `by mail.example.com (Postfix, from userid 1000) id 4cVxYz1Q2wz9rxN; ${date}`,
      [null, null, null, 'mail.example.com', null],
    ],
    [
      'a line without a server',
      `(qmail 1234 invoked by uid 89); ${date}`,
      [null, null, null, null, null],
    ],
  ])('reads the line of %s', (_, value, [helo, host, address, by, protocol]) => {
    expect(readReceived(value)).toEqual({
      hasFrom: value.startsWith('from '),
      helo,
      host,
      address,
      by,
      protocol,
      time,
    });
  });

  it('never takes what the sender calls itself for the address that the server saw', () => {
    for (const line of [
      'from [198.51.100.7] (unknown [192.0.2.1]) by mx.example.net',
      'from 198.51.100.7(198.51.100.7) (192.0.2.1) by mx.example.net',
      'from unknown (HELO 198.51.100.7) (192.0.2.1) by mx.example.net',
      'from unknown (192.0.2.1 EHLO [198.51.100.7]) by mx.example.net',
      'from [192.0.2.1] (helo=198.51.100.7 ident=198.51.100.7@198.51.100.7) by mx.example.net',
      'from x (198.51.100.7 [192.0.2.1]) by mx.example.net',
      'from x (192.0.2.1) (envelope-sender <info@[198.51.100.7]>) by mx.example.net',
    ]) {
      const { address, host, by } = readReceived(line);
      expect([address, host, by], line).toEqual(['192.0.2.1', null, 'mx.example.net']);
    }
    expect(readReceived('from [198.51.100.7] by mx.example.net').address).toBeNull();
  });

  it('reads a sender that calls itself by the words of the line', () => {
    const { helo, address } = readReceived('from by (unknown [192.0.2.1]) by mx.example.net');
    expect([helo, address]).toEqual(['by', '192.0.2.1']);
    const { protocol } = readReceived('from a by mx.example.net for <"x with LMTP y"@example.net>');
    expect(protocol).toBeNull();
  });

  it('names no server where the sender may have written the name', () => {
    for (const line of [
      'from with LMTP; ([192.0.2.1]) by mx.example.net with ESMTP',
      'from a with LMTP; ([192.0.2.1]) by mx.example.net with ESMTP',
      'from a by b with LMTP ([192.0.2.1]) by mx.example.net with ESMTP',
      'from a BY b with LMTP; ([192.0.2.1]) by mx.example.net with ESMTP',
      'from by by b with LMTP ([192.0.2.1]) by mx.example.net with ESMTP',
      'from a( ([192.0.2.1]) by mx.example.net with ESMTP from <a) by b with LMTP;>',
      'from a" ([192.0.2.1]) by mx.example.net with ESMTP from <a" b"y" b with LMTP;>',
      'from a" ([192.0.2.1]) by mx.example.net with ESMTP from <a" "b\\y" b with LMTP;>',
    ]) {
      expect(readReceived(line), line).toMatchObject({ by: null, protocol: null });
    }
    const { by, protocol } = readReceived('from a by b with ESMTP for <by@example.net>');
    expect([by, protocol]).toEqual(['b', 'ESMTP']);
  });

  it('reads the time at the end where a server writes no semicolon before it', () => {
    const mail = 'Fri, 25 Dec 2026 10:11:12.345 +0000 (UTC)';
    const go = '2026-12-25 10:11:12.345678901 +0000 UTC m=+1234.567890123';
    const recipient = 'for <"person@example.net" <person@example.net>>';
    for (const line of [
      // SendGrid
      `by recvd-1a2b3c4d5e-6f7g8 with SMTP id recvd-1a2b3c4d5e-6f7g8-1-694D0E10-1A ${go}`,
      `from MTIzNDU2 (unknown) by geopod-ismtpd-1 (SG) with HTTP id AbCdEfGhIjKlMnOpQrStUv ${mail}`,
      `from MTIzNDU2 (unknown) by geopod-ismtpd-1 (SG) with HTTP id AbCdEfGhIjKlMnOpQrStUv for <person@example.net>; ${mail}`,
      `from mail.example.com (unknown [192.0.2.1]) by mx0001p1xyz1.example.net with SMTP id AbCdEfGh ${mail}`,
      // Salesforce
      `from 127.0.0.1 (localhost. [127.0.0.1]) by eaas-1 (EaaS) id <AbCd.1@example.net> ${recipient} Fri, 25 Dec 2026 10:11:12 GMT (GMT)`,
    ]) {
      expect(readReceived(line).time, line).toBe(time);
    }
  });

  it('never takes a time from what a sender may have written', () => {
    const forged = 'Fri, 25 Dec 2026 12:00:00 +0000';
    for (const line of [
      `from a id b ${forged} by mx.example.net with SMTP`,
      `from a by b id c ${forged} ([192.0.2.1]) by mx.example.net with SMTP id d`,
      `from a (b [192.0.2.1]) ${forged}`,
      `from a by mx.example.net with SMTP for <a id b ${forged}>`,
      `from a by mx.example.net with SMTP id b for <a> ${forged} <b@example.net>`,
      `from a by mx.example.net with SMTP id b for <"a> ${forged}"@example.net>`,
      `from a by mx.example.net with SMTP id b for <"a> id ${forged}>; ${date}`,
    ]) {
      expect(readReceived(line).time, line).toBeNull();
    }
    const twoTimes = `from a by b id c for <"a" <b>> ${forged} "" <a@example.net>> ${date}`;
    expect(readReceived(twoTimes).time).toBe(time);
  });

  it('takes the first date after the line, whatever stands after it', () => {
    const forged = 'Fri, 25 Dec 2026 12:00:00 +0000';
    expect(readReceived(`from a by b; ${date}; ${forged}`).time).toBe(time);
    expect(readReceived(`from a by b; reason; ${date}`).time).toBe(time);
    expect(readReceived(`from "a; ${forged}" by b; ${date}`).time).toBe(time);
    expect(readReceived('from a by b').time).toBeNull();
  });
});
