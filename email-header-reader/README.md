# email-header-reader

Reads the header of an email, as text copied from a mail program. You get how
long each server took, the SPF, DKIM, DMARC and spam verdicts, and
Microsoft's own fields. The report keeps what the receiving server wrote
apart from what the sender may have written.

Made by [Sendora](https://sendora.se).

## Install

```sh
npm install email-header-reader
```

The package is an ES module with types, and depends on nothing. It runs in
Node.js 20.19 and newer, and in the browser.

## Read a header

```ts
import { readHeaders } from 'email-header-reader';

const report = readHeaders(`
Authentication-Results: mx.example.net; dmarc=fail (p=REJECT) header.from=example.com
Received: from mail.example.org (mail.example.org [192.0.2.1])
  by mx.example.net with ESMTPS; Fri, 25 Dec 2026 10:12:16 +0000
Authentication-Results: mx.example.net; dmarc=pass header.from=example.com
Received: from laptop by mail.example.org with ESMTPSA;
  Fri, 25 Dec 2026 10:11:12 +0000
From: Example <info@example.com>
Subject: Hello
`);

console.log(report.receiver.server); // mx.example.net
console.log(report.receiver.dmarc[0]?.result); // fail
console.log(report.unproven.dmarc[0]?.result); // pass
console.log(report.hops[1]?.delay); // 64
```

The sender of this email wrote a `pass` in the receiving server's name.
That verdict stands below the line where the server took the email, so it
is in `unproven`.

## What is proven

A sender can write any field, so a field's name and content prove nothing.
Its place does. Each server adds its fields above those that it was given.
So `readHeaders` goes down from the top, to the `Received` field where the
receiving server took the email from outside:

- `receiver` holds the verdicts down to there. Only the receiving server can
  have written them.
- `unproven` holds all other verdicts. Anyone on the way can have written
  them, so show them as claims.

On its way down, it passes the steps between two servers of Gmail, Microsoft
365, Outlook.com or Yahoo, and a delivery by LMTP. Where a server's verdicts
end up depends on where it writes them:

| Receiving server                           | Where its verdicts are                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Gmail                                      | `receiver`. Gmail writes them twice, so they are in `unproven` too                                  |
| Microsoft 365 and Outlook.com              | `receiver`, with Microsoft's own fields                                                             |
| Yahoo                                      | `receiver`                                                                                          |
| Postfix with OpenDKIM, OpenDMARC or Rspamd | `unproven`, since they write below the `Received` field of Postfix                                  |
| Exchange on an organisation's own servers  | `unproven`, since nothing shows who wrote its spam confidence level                                 |
| Any other                                  | `receiver` if it writes them above its own `Received` field, as RFC 8601 asks. Otherwise `unproven` |

Do you run the receiving server, and does it remove each
`Authentication-Results` field that comes with its own name, as RFC 8601
demands? Then you can also trust a verdict in `unproven` whose `server` is
that name and whose `field` is `authentication-results`.

Give `readHeaders` the whole header, from its first line. It takes for
granted that the receiving server wrote a `Received` field, as RFC 5321
demands.

## What it cannot tell you

- Whether an email is safe. A fraudster can pass SPF, DKIM and DMARC with a
  domain of their own.
- Whether a verdict is right. The report repeats what each server wrote. The
  package checks no signature and looks up no DNS record.
- What happened before the receiving server took the email. A sender can
  write headers of its own, and they look like any others. So take
  `unproven`, and each hop whose `isProven` is `false`, as claims.
- Whether the text is as the servers left it. Whoever gives it to you can
  have changed it.

So use the report to explain an email, never to decide whether to let one in.

One case is uncertain in `receiver` too. A server should put the sender's
address in quotes if it holds a space or a semicolon. If the receiving server
does not, the sender can add words to that server's own line, and nobody can
tell them apart.

## What the report holds

| Field      | What it holds                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `receiver` | What only the receiving server can have written: its name as `server`, and its verdicts            |
| `unproven` | The verdicts that anyone on the way can have written                                               |
| `hops`     | The servers that the email went through, the first one first                                       |
| `from`     | The domain of the address in `From`. `null` if there is none, or if there are addresses in several |
| `problems` | What makes the header hard to read                                                                 |

`receiver` and `unproven` both have these:

| Verdicts    | What they hold                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| `spf`       | A list, with a verdict for each check                                                                        |
| `dkim`      | A list, with a verdict for each signature                                                                    |
| `dmarc`     | A list, with a verdict for each check                                                                        |
| `spam`      | A list of what SpamAssassin, amavis or Rspamd made of the email, with the score, the threshold and the rules |
| `microsoft` | What Microsoft made of it, such as the spam confidence level and the category. `null` if there is nothing    |

A verdict on SPF, DKIM or DMARC has these:

| Verdict    | What it holds                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `result`   | Such as `pass` or `fail`. It is `other` for a word that no standard has                                                      |
| `word`     | The result as the server wrote it, such as `hardfail`                                                                        |
| `domain`   | The domain that was checked. It is `null` too where the sender's words make it uncertain, as in `example.com(x).example.org` |
| `detail`   | The server's reason or comment, such as `body hash did not verify`                                                           |
| `server`   | The server that the field names as its own. Microsoft names none                                                             |
| `field`    | The field that holds the verdict                                                                                             |
| `selector` | The signature's selector, for DKIM alone                                                                                     |
| `policy`   | What the domain's record asks for, for DMARC alone: `none`, `quarantine` or `reject`                                         |
| `action`   | What the server says that it did because of the result, for DMARC alone                                                      |

A hop has these:

| Hop        | What it holds                                                                   |
| ---------- | ------------------------------------------------------------------------------- |
| `helo`     | What the sending server called itself                                           |
| `host`     | The name that the receiving server found for the address                        |
| `address`  | The IP address that the receiving server saw                                    |
| `by`       | What the receiving server calls itself                                          |
| `protocol` | How the email was handed over, such as `ESMTPS`                                 |
| `time`     | When the server took the email, in ISO 8601 and UTC                             |
| `delay`    | Seconds since the nearest earlier hop whose clock agrees                        |
| `clockOff` | How many seconds the hop's clock is off, at the least. Below zero, it is behind |
| `isProven` | Whether only the receiving server can have written the line                     |

A value is `null` where the header does not say, or leaves it uncertain. The
comments on the types say more, such as what each of Microsoft's codes means.

## Clocks that disagree

A server with a wrong clock can seem to take an email before it was sent.
`readHeaders` gives no such delay. It takes the longest run of hops whose
times agree, and counts the receiving server's own hops first. A hop outside
that run has no `delay`, and `clockOff` says how far off its clock is.

## Headers that are hard to read

| Problem            | What it means                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `no-fields`        | The text holds no header                                                                                        |
| `no-received`      | The header has no `Received` field                                                                              |
| `top-missing`      | Other text stands right above the first field, so the header's first lines may be missing                       |
| `lines-rewrapped`  | A program has moved the line breaks, or a quote or a comment never closes, so a line may only look like a field |
| `fields-reordered` | A program has sorted the fields                                                                                 |
| `too-long`         | The header goes on past 256 KB, and the rest was not read                                                       |

With any of these but `too-long`, nothing is proven, and all verdicts are in
`unproven`. Ask for the header again, copied from the email's source.

## Show it safely

Any text in the report can be the sender's, so escape it before you put it
in a page. A character that nobody sees, such as one that turns the text
around, has become U+FFFD. A header made to do harm can hold thousands of
hops and verdicts, so limit how many you show.

`readHeaders` never throws, logs nothing and calls no network. It reads the
first 256 KB, and no text of that size takes it long, however it is made.

## Report a problem

If `readHeaders` gets a header wrong,
[open an issue](https://github.com/sendora-se/deliverability/issues/new/choose).
Everything in an issue is public at once, and a header holds addresses,
names and ids. So never paste a real one. Write its lines again with made-up
values, such as `person@example.com` and `192.0.2.1`.

## Upkeep

We read every report at least once a month, though we may not answer each
one. If we stop, we say so here and on npm, and leave the package in place.

## Licence

MIT, in `LICENSE`.
