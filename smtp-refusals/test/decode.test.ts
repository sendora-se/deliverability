import { describe, expect, it } from 'vitest';
import { decodeRefusal, refusals, type Refusal } from '../src/index.ts';

/** The reply as a server would send it: the first code of a range, and an address in place of `…`. */
function sent({ code, enhancedCode, marker, reply }: Refusal): string {
  return [
    code,
    enhancedCode?.replace(/-\d+$/, ''),
    marker?.endsWith('*') ? `[${marker.slice(0, -1)}04]` : marker,
    reply?.replaceAll('…', '192.0.2.1'),
  ]
    .filter((part) => part !== undefined)
    .join(' ');
}

describe('decodeRefusal', () => {
  it('finds each refusal from its own words, given its provider', () => {
    for (const refusal of refusals) {
      expect(decodeRefusal(sent(refusal), [refusal.provider]), sent(refusal)).toBe(refusal);
    }
  });

  it('finds the provider too, unless any server could have written the reply', () => {
    for (const refusal of refusals) {
      const found = decodeRefusal(sent(refusal));
      if (found === undefined) {
        expect((refusal.reply ?? '').split(' ').length, sent(refusal)).toBeLessThan(6);
      } else {
        expect(found, sent(refusal)).toBe(refusal);
      }
    }
    expect(decodeRefusal('452 4.5.3 Error: too many recipients')).toBeUndefined();
    expect(decodeRefusal('550 5.1.1 User unknown')).toBeUndefined();
    expect(
      decodeRefusal('554 5.7.1 <info@example.com>: Recipient address rejected: Access denied'),
    ).toBeUndefined();
  });

  it('reads a reply of several lines, each with its codes, that says mail where the page says email', () => {
    expect(
      decodeRefusal(
        [
          '550-5.7.26 This mail has been blocked because the sender is',
          '550-5.7.26 unauthenticated. Gmail requires all senders to authenticate.',
          '550 5.7.26 r12-20020a17090a1b0c00b0025c0123456789 - gsmtp',
        ].join('\r\n'),
      )?.reply,
    ).toBe('This email has been blocked because the sender is unauthenticated.');
    expect(
      decodeRefusal(
        "550-5.1.1 The email account that you tried to reach does not exist. Please try 550-5.1.1 double-checking the recipient's email address",
      )?.kind,
    ).toBe('address');
    expect(
      decodeRefusal('550-The mail account that you tried\n550 to reach does not exist.'),
    ).toBeUndefined();
  });

  it('takes the sentence that the reply opens with, and the longer of two that open alike', () => {
    expect(
      decodeRefusal(
        '503 5.5.1 EHLO/HELO first. An email transaction protocol command was issued out of sequence. - gsmtp',
      )?.reply,
    ).toBe('EHLO/HELO first.');
    expect(decodeRefusal('555 5.5.2 Syntax error, goodbye. - gsmtp')?.reply).toBe(
      'Syntax error, goodbye.',
    );
  });

  it('tells replies with the same words apart by their codes', () => {
    const rate =
      'The user you are trying to contact is receiving email at a rate that prevents additional messages from being delivered.';
    expect(decodeRefusal(`450 4.2.1 ${rate}`)?.code).toBe('450');
    expect(decodeRefusal(`550 5.2.1 ${rate}`)?.code).toBe('550');
    expect(decodeRefusal('5.7.511 Access denied, banned sender')?.fix.en).toContain('delist@');
    expect(decodeRefusal('5.7.800 Access denied, banned sender')?.fix.en).toContain('support');
  });

  it('knows a marker whatever stands around it', () => {
    expect(
      decodeRefusal("421 RP-001 (SNT004-MC1F34) Unfortunately, some messages weren't sent.")
        ?.provider,
    ).toBe('Outlook.com');
    expect(
      decodeRefusal('421 4.7.0 [TSS04] Messages temporarily deferred due to user complaints')?.kind,
    ).toBe('reputation');
    expect(decodeRefusal('553 5.7.1 [PH01] Message not accepted for policy reasons')?.kind).toBe(
      'message',
    );
    expect(decodeRefusal('421 RP-0011')).toBeUndefined();
    expect(decodeRefusal('421 TS04')).toBeUndefined();
  });

  it("tells Outlook.com's replies from Microsoft 365's by their marks, though both use the same codes", () => {
    const either = ['Microsoft 365', 'Outlook.com'] as const;
    for (const mark of ['(S123)', '(S1234)']) {
      const reply = `451 4.7.610 Something new ${mark}`;
      expect(decodeRefusal(reply), mark).toBeUndefined();
      expect(decodeRefusal(reply, either), mark).toBeUndefined();
      expect(decodeRefusal(`550 5.7.515 Something new ${mark}`)?.provider, mark).toBe(
        'Outlook.com',
      );
    }
    const reply = '451 4.7.610 Something new (S12345)';
    expect(decodeRefusal(reply)?.provider).toBe('Microsoft 365');
    expect(decodeRefusal(reply, either)?.provider).toBe('Microsoft 365');
  });

  it("goes by the code alone when the words are new, if the provider's refusals with it are of one kind", () => {
    expect(decodeRefusal('550 5.7.620 Your address is blocked')?.enhancedCode).toBe('5.7.606-649');
    expect(decodeRefusal('5.7.605')).toBeUndefined();
    expect(decodeRefusal('5.7.650')).toBeUndefined();
    expect(decodeRefusal('421 4.7.28 Too fast', ['Gmail'])?.reply).toBe(
      'Gmail has detected an unusual rate of email.',
    );
    expect(decodeRefusal('421 4.7.28 Too fast')).toBeUndefined();
    expect(decodeRefusal('550 5.2.1 Something new - gsmtp')).toBeUndefined();
    expect(decodeRefusal('550 5.7.1 Something new', ['Microsoft 365'])).toBeUndefined();
    expect(decodeRefusal('552 5.6.0 Something new', ['Gmail'])).toBeUndefined();
  });

  it('reads no code from an IP address, and no refusal from a reply that is none', () => {
    expect(decodeRefusal('Connection from 5.7.511.4 timed out')).toBeUndefined();
    expect(decodeRefusal('Connection from 192.5.7.511 timed out')).toBeUndefined();
    expect(decodeRefusal('250 2.0.0 OK')).toBeUndefined();
    expect(decodeRefusal('')).toBeUndefined();
  });

  it('looks only among the providers that it is given', () => {
    const reply = '550 5.1.1 The email account that you tried to reach does not exist.';
    expect(decodeRefusal(reply, ['Yahoo'])).toBeUndefined();
    expect(decodeRefusal(reply, [])).toBeUndefined();
    expect(decodeRefusal(reply, ['Yahoo', 'Gmail'])?.provider).toBe('Gmail');
    expect(decodeRefusal(`${reply} - gsmtp`, ['Yahoo'])).toBeUndefined();
    expect(decodeRefusal('451 4.7.610 Something new (S123)', ['Microsoft 365'])?.provider).toBe(
      'Microsoft 365',
    );
  });
});
