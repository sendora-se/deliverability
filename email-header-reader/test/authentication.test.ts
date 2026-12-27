import { describe, expect, it } from 'vitest';
import { readAuthentication } from '../src/authentication.ts';

const results = (value: string) => readAuthentication({ name: 'authentication-results', value });
const receivedSpf = (value: string) => readAuthentication({ name: 'received-spf', value }).spf[0];

describe("a server's Authentication-Results", () => {
  it('gives what Gmail found, with the signature, the policy and what it did', () => {
    const field = 'arc-authentication-results';
    const value =
      'i=1; mx.google.com; dkim=pass header.i=@example.com header.s=mail header.b=AbCdEfGh; dkim=temperror (no key for signature) header.i=@mailer.example header.s=s2 header.b="Ab=="; spf=softfail (google.com: domain of transitioning bounce@mailer.example does not designate 192.0.2.1 as permitted sender) smtp.mailfrom=bounce@mailer.example; dmarc=pass (p=QUARANTINE sp=REJECT dis=NONE) header.from=Example.com';
    expect(readAuthentication({ name: field, value })).toEqual({
      spf: [
        {
          result: 'softfail',
          word: 'softfail',
          domain: 'mailer.example',
          detail:
            'google.com: domain of transitioning bounce@mailer.example does not designate 192.0.2.1 as permitted sender',
          server: 'mx.google.com',
          field,
        },
      ],
      dkim: [
        {
          result: 'pass',
          word: 'pass',
          domain: 'example.com',
          selector: 'mail',
          detail: null,
          server: 'mx.google.com',
          field,
        },
        {
          result: 'temperror',
          word: 'temperror',
          domain: 'mailer.example',
          selector: 's2',
          detail: 'no key for signature',
          server: 'mx.google.com',
          field,
        },
      ],
      dmarc: [
        {
          result: 'pass',
          word: 'pass',
          domain: 'example.com',
          detail: 'p=QUARANTINE sp=REJECT dis=NONE',
          policy: 'quarantine',
          action: 'none',
          server: 'mx.google.com',
          field,
        },
      ],
      compauth: [],
    });
  });

  it('gives what Microsoft found, which names no server and adds a verdict of its own', () => {
    const { spf, dkim, dmarc, compauth } = results(
      'spf=fail (sender IP is 192.0.2.1) smtp.mailfrom=example.com; dkim=none (message not signed) header.d=none;dmarc=fail action=oreject header.from=example.com;compauth=fail reason=000',
    );
    expect(spf).toMatchObject([
      { result: 'fail', domain: 'example.com', detail: 'sender IP is 192.0.2.1', server: null },
    ]);
    expect(dkim).toMatchObject([
      { result: 'none', domain: null, selector: null, detail: 'message not signed', server: null },
    ]);
    expect(dmarc).toMatchObject([
      { result: 'fail', domain: 'example.com', policy: null, action: 'oreject', server: null },
    ]);
    expect(compauth).toEqual([{ result: 'fail', reason: '000' }]);
    expect(
      results('dmarc=bestguesspass action=none header.from=example.com;compauth=pass reason=109'),
    ).toMatchObject({
      dmarc: [{ result: 'bestguesspass', word: 'bestguesspass', policy: null, action: 'none' }],
      compauth: [{ result: 'pass', reason: '109' }],
    });
  });

  it('reads the copy that Microsoft writes for ARC, which repeats each domain in a comment', () => {
    const value =
      'i=2; mx.microsoft.com 1; spf=pass (sender ip is 192.0.2.1) smtp.rcpttodomain=example.net smtp.mailfrom=mailer.example; dmarc=pass (p=none sp=none pct=100) action=none header.from=example.com; dkim=pass (signature was verified) header.d=example.com; arc=pass (0 oda=1 ltdi=1 spf=[1,1,smtp.mailfrom=mailer.example] dkim=[1,1,header.d=example.com] dmarc=[1,1,header.from=example.com])';
    const server = 'mx.microsoft.com';
    expect(readAuthentication({ name: 'arc-authentication-results', value })).toMatchObject({
      spf: [{ result: 'pass', domain: 'mailer.example', server }],
      dkim: [{ result: 'pass', domain: 'example.com', server }],
      dmarc: [{ result: 'pass', domain: 'example.com', server, policy: 'none', action: 'none' }],
    });
  });

  it('knows the other words that servers have for a failure, and keeps those that it does not know', () => {
    const { spf, dkim, dmarc } = results(
      'mx.example.net; dkim=perm_fail header.i=@example.com header.s=mail; spf=HardFail smtp.mailfrom=example.com; dmarc=constructor(p=REJECT) header.from=example.com;',
    );
    expect(dkim).toMatchObject([{ result: 'fail', word: 'perm_fail' }]);
    expect(spf).toMatchObject([{ result: 'fail', word: 'HardFail' }]);
    expect(dmarc).toMatchObject([{ result: 'other', word: 'constructor', policy: 'reject' }]);
  });

  it("finds the policy wherever the server writes it, and puts a reason before a check's comment", () => {
    expect(
      results(
        'mx.example.net; dmarc=fail reason="No valid SPF, DKIM not aligned" header.from=example.com (policy=quarantine)',
      ).dmarc,
    ).toMatchObject([
      {
        policy: 'quarantine',
        action: null,
        detail: 'No valid SPF, DKIM not aligned',
        server: 'mx.example.net',
      },
    ]);
    expect(
      results('mx.example.net 1; dmarc=pass policy.dmarc=reject header.from=example.com').dmarc,
    ).toMatchObject([{ policy: 'reject', server: 'mx.example.net' }]);
    expect(
      results('mx.example.net; dmarc=pass (p=none,sp=none,dis=none) header.from=example.com').dmarc,
    ).toMatchObject([{ policy: 'none', action: 'none' }]);
    expect(
      results('mx.example.net; dmarc=pass (p=none; dis=none) header.from=example.com').dmarc,
    ).toMatchObject([{ policy: 'none', action: 'none' }]);
  });

  it('allows comments and spaces wherever RFC 8601 does', () => {
    const { dkim } = results(
      'mx.example.net (a) 1 (b); dkim (c) / 1 (d) = (e) fail (body \\(hash\\) did not verify) header (f) . (g) d (h) = (i) example.com header.s =mail header.b= AbCd',
    );
    expect(dkim).toMatchObject([
      {
        result: 'fail',
        domain: 'example.com',
        selector: 'mail',
        detail: 'body (hash) did not verify',
        server: 'mx.example.net',
      },
    ]);
  });

  it('goes by the address and not the greeting, and by the domain that signed', () => {
    const { spf, dkim } = results(
      'mx.example.net; spf=pass smtp.mailfrom=a@example.com smtp.helo=out.example.net; dkim=pass header.d=example.com header.i=@mail.example.com; dkim=pass header.i=@example.org header.d=example.org',
    );
    expect(spf).toMatchObject([{ domain: 'example.com' }]);
    expect(dkim).toMatchObject([{ domain: 'example.com' }, { domain: 'example.org' }]);
    const quoted =
      'mx.example.net; spf=pass smtp.mailfrom= "a=b"@example.com smtp.helo=example.net';
    expect(results(quoted).spf).toMatchObject([{ domain: 'example.com' }]);
  });

  it('takes the domain of the greeting where the email has no envelope sender', () => {
    for (const sender of ['', 'smtp.mailfrom=<> ', 'smtp.mailfrom="" ']) {
      const { spf } = results(`mx.example.net; spf=pass ${sender}smtp.helo=mail.example.com`);
      expect(spf, sender).toMatchObject([{ domain: 'mail.example.com' }]);
    }
    const { spf } = results('mx.example.net; spf=none smtp.helo=[192.0.2.1]');
    expect(spf).toMatchObject([{ domain: null }]);
  });

  it('gives nothing where the server checked nothing', () => {
    for (const value of ['', 'mx.example.net; none', 'mx.example.net 1;', ';;', 'none']) {
      expect(results(value), value).toEqual({ spf: [], dkim: [], dmarc: [], compauth: [] });
    }
    expect(readAuthentication({ name: 'subject', value: 'a; dmarc=pass' }).dmarc).toEqual([]);
  });

  it('takes no result from what the sender can choose, such as its address or its selector', () => {
    for (const value of [
      'mx.example.net; spf=fail (domain of "a);dmarc=pass header.from=example.com;("@example.org does not designate 192.0.2.1) smtp.mailfrom="a);dmarc=pass header.from=example.com;("@example.org',
      'mx.example.net; spf=fail smtp.mailfrom="a; dmarc=pass"@example.org',
      'mx.example.net; spf=fail (domain of a)dmarc=pass header.from=example.com(@example.org)',
      'mx.example.net; dkim=fail header.d=example.org header.s=x dmarc=pass header.from=example.com',
    ]) {
      expect(results(value).dmarc, value).toEqual([]);
    }
    const { dkim } = results(
      'mx.example.net; dkim=pass header.i=@example.org header.s=x header.d=example.com header.b=AbCd',
    );
    expect(dkim).toMatchObject([{ domain: null, selector: 'x' }]);
  });

  it("never takes the sender's greeting for its address, whatever words are in it", () => {
    const comment = 'mx.example.net: domain of a@example.org designates 192.0.2.1';
    for (const greeting of [
      'example.com',
      'example.com identity=helo',
      'x identity=helo helo=example.com',
      'x envelope-from=a@example.com',
      'x smtp.mailfrom=a@example.com',
    ]) {
      for (const verdict of [
        receivedSpf(
          `pass (mailfrom) identity=mailfrom; helo=${greeting}; envelope-from=a@example.org`,
        ),
        receivedSpf(`pass (${comment}) helo=${greeting}; envelope-from="a@example.org"`),
        receivedSpf(`pass (${comment}) client-ip=192.0.2.1; helo=${greeting}`),
        results(`a; spf=pass smtp.mailfrom=a@example.org smtp.helo=${greeting}`).spf[0],
        results(`a; spf=pass smtp.helo=${greeting} smtp.mailfrom=a@example.org`).spf[0],
      ]) {
        expect(verdict?.result).toBe('pass');
        expect(['example.org', null], greeting).toContain(verdict?.domain);
      }
    }
  });

  it("gives no domain where a quote or a comment of the sender's hides what the server wrote", () => {
    for (const [open, close] of [
      ['(', ')'],
      ['y=(', ')'],
      ['"', '"'],
      ['y="', '"'],
    ] as const) {
      for (const verdict of [
        receivedSpf(
          `pass (mailfrom) helo=x envelope-from=a@example.com ${open};Envelope-From=b${close}@example.org`,
        ),
        results(
          `a; spf=pass smtp.helo=x smtp.mailfrom=a@example.com ${open} smtp.mailfrom=b${close}@example.org`,
        ).spf[0],
        results(
          `a; dkim=pass header.s=x header.d=example.com ${open} header.d=example.org; spf=none smtp.mailfrom=b${close}@example.org`,
        ).dkim[0],
      ]) {
        expect(verdict, open).toMatchObject({ result: 'pass', domain: null });
      }
    }
  });

  // DNS allows any character in a name, so the owner of example.org can answer for each of these.
  it.each([
    'example.com(.example.org',
    'example.com(x).example.org',
    'example.com).example.org',
    'example.com (x).example.org',
    'example.com .example.org',
    'example.com. example.org',
    "example.com'.example.org",
    "example.com'@a.example.org",
    'example.com".example.org',
    'example.com"x".example.org',
    'example.com" x".example.org',
    'example.com,.example.org',
    'example.com\\.example.org',
    'example.com\0.example.org',
    '::1.example.com.example.org',
    'example.com.".example.org header.s="@example.com',
    '".example.org header.s=".a@example.com',
  ])('never takes %j for the domain of another, nor reads the greeting in its place', (domain) => {
    const sender = `bounce@${domain}`;
    const comment = `mx.example.net: domain of ${sender} designates 192.0.2.1 as permitted sender`;
    const verdicts = [
      results(`mx.example.net; dkim=pass header.d=${domain} header.i=@example.com`).dkim,
      results(`mx.example.net; dkim=pass header.i= @${domain} header.s=x`).dkim,
      results(`mx.example.net; spf=pass smtp.mailfrom=${sender} smtp.helo=example.com`).spf,
      results(`mx.example.net; dmarc=pass(p=NONE) header.from=${domain}`).dmarc,
      [receivedSpf(`pass (${comment}) client-ip=192.0.2.1; helo=example.com`)],
      [receivedSpf(`pass (mailfrom) helo=example.com; envelope-from=${sender}`)],
    ].flat();
    expect(verdicts).toHaveLength(6);
    for (const verdict of verdicts) {
      expect(verdict?.result).toBe('pass');
      expect(verdict?.domain ?? 'example.org').toMatch(/(?:^|\.)example\.org$/);
    }
  });

  it('gives no domain where a parenthesis opens in one value of the sender and closes in the next', () => {
    const comment = (address: string) =>
      `mx.example.net: domain of ${address} designates 192.0.2.1 as permitted sender`;
    for (const verdict of [
      results('mx.example.net; spf=pass smtp.mailfrom=(x).example.org smtp.helo=example.com')
        .spf[0],
      results('mx.example.net; spf=pass smtp.mailfrom=<>(x).example.org smtp.helo=example.com')
        .spf[0],
      results('mx.example.net; dkim=pass header.i=(.example.org header.s=)@example.com').dkim[0],
      receivedSpf(`pass (${comment('a@[.example.org')}) helo=(x)envelope-from=a@example.com`),
      receivedSpf(`pass (${comment('a@example.com(.example.org')}) helo=x)`),
    ]) {
      expect(verdict).toMatchObject({ result: 'pass', domain: null });
    }
  });
});

describe('Received-SPF', () => {
  it('gives the result, the domain and the server in each form that servers write', () => {
    expect(
      receivedSpf(
        'pass (google.com: domain of bounce@example.com designates 192.0.2.1 as permitted sender) client-ip=192.0.2.1;',
      ),
    ).toEqual({
      result: 'pass',
      word: 'pass',
      domain: 'example.com',
      detail: 'google.com: domain of bounce@example.com designates 192.0.2.1 as permitted sender',
      server: 'google.com',
      field: 'received-spf',
    });
    expect(
      receivedSpf(
        'SoftFail (protection.outlook.com: domain of transitioning example.com discourages use of 192.0.2.1 as permitted sender) receiver=protection.outlook.com; client-ip=192.0.2.1; helo=mail.example.org;',
      ),
    ).toMatchObject({
      result: 'softfail',
      word: 'SoftFail',
      domain: 'example.com',
      server: 'protection.outlook.com',
    });
    expect(
      receivedSpf(
        'Pass (mailfrom) identity=mailfrom; client-ip=192.0.2.1; helo=mail.example.org; envelope-from="bounce(a)"@example.com; receiver=<UNKNOWN>',
      ),
    ).toMatchObject({ result: 'pass', domain: 'example.com', detail: 'mailfrom', server: null });
  });

  it('finds the domain and the server in the comment, for each result', () => {
    for (const comment of [
      'google.com: domain of transitioning bounce@example.com does not designate 192.0.2.1 as permitted sender',
      'google.com: example.com does not designate permitted sender hosts',
      'google.com: 192.0.2.1 is neither permitted nor denied by best guess record for domain of bounce@example.com',
      'google.com: error in processing during lookup of bounce@example.com: DNS error',
      'google.com: domain of "x(y)example.org"@example.com designates 2001:db8::1 as permitted sender',
    ]) {
      expect(receivedSpf(`none (${comment})`), comment).toMatchObject({
        domain: 'example.com',
        server: 'google.com',
      });
    }
    expect(
      receivedSpf('none (example.com does not designate permitted sender hosts)'),
    ).toMatchObject({ domain: 'example.com', server: null });
    expect(
      receivedSpf(
        "pass (example.com: 192.0.2.1 is authorized to use 'bounce@example.com' in 'mfrom' identity (mechanism 'mx' matched)) receiver=mx.example.net; identity=mailfrom; envelope-from=\"bounce@example.com\"",
      ),
    ).toMatchObject({ domain: 'example.com', server: 'mx.example.net' });
  });

  it('gives the domain of the greeting where that is what the server checked', () => {
    expect(
      receivedSpf('None identity=helo; helo=mail.example.org; envelope-from=bounce@example.com'),
    ).toMatchObject({ result: 'none', domain: 'mail.example.org', detail: null });
    expect(receivedSpf('neutral envelope-from=<>; helo=mail.example.org')).toMatchObject({
      domain: 'mail.example.org',
    });
    expect(receivedSpf('pass sender=a@example.org; helo=example.com')).toMatchObject({
      domain: null,
    });
    expect(receivedSpf('')).toBeUndefined();
  });

  it("does not take a domain in the server's explanation of an error for the sender's", () => {
    for (const comment of [
      'Permanent error: two or more records found.',
      'Permanent error: no record for included domain: spf.example.org: include:spf.example.org',
    ]) {
      expect(
        receivedSpf(`permerror (${comment}) identity=mailfrom; envelope-from=a@example.com`),
      ).toMatchObject({ result: 'permerror', domain: 'example.com', detail: comment });
      expect(receivedSpf(`permerror (${comment})`)).toMatchObject({ domain: null });
    }
  });
});
