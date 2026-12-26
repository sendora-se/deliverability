# smtp-refusals

What it means when Gmail, Microsoft 365, Outlook.com or Yahoo refuses an
email, and what to do about it. The package holds more than 150 refusals as
data, each explained in English and Swedish. Give its decoder the reply from
a bounce or a log, and it looks for the refusal that fits.

Made by [Sendora](https://sendora.se).

## Install

```sh
npm install smtp-refusals
```

The package is an ES module with types, and depends on nothing. It runs in
Node.js 20.19 and newer, and in the browser.

## Decode a reply

```ts
import { decodeRefusal } from 'smtp-refusals';

const refusal = decodeRefusal(
  '550 5.1.1 The email account that you tried to reach does not exist. - gsmtp',
);

console.log(refusal?.provider); // Gmail
console.log(refusal?.kind); // address
console.log(refusal?.meaning.en); // The account does not exist.
console.log(refusal?.fix.en); // Check that the address is spelt correctly. If it is, stop sending to it.
```

Give the decoder the whole reply, with its codes. It may have several lines.
In a bounce, it stands after `Diagnostic-Code: smtp;`. The decoder logs
nothing and calls no network, so the reply stays with you.

For a reply that it does not know, `decodeRefusal` returns `undefined`. It
does the same for words that any server could have written, such as "User
unknown". If you know who replied, name the provider. The decoder can then
go by less, such as the code alone:

```ts
import { decodeRefusal } from 'smtp-refusals';

const refusal = decodeRefusal('421 4.7.28 Try again later', ['Gmail']);

console.log(refusal?.reply); // Gmail has detected an unusual rate of email.
console.log(refusal?.kind); // reputation
console.log(refusal?.meaning.sv); // Mejlen kommer i ovanligt hög takt. Gmail begränsar dem tillfälligt.
```

The decoder looks for these, in this order:

1. The provider's own mark, such as `RP-001`.
2. A sentence in the data, with the same code as in the reply.
3. The code alone, if all the provider's refusals with that code are of one
   kind. The `reply` that you get then differs from yours, as above. A code
   that ends in `.0` or `.7.1` never counts here, since providers use it for
   many things.

## What a refusal holds

| Field          | What it holds                                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `provider`     | `Gmail`, `Microsoft 365`, `Outlook.com` or `Yahoo`                                                                      |
| `code`         | The SMTP code, such as `550`                                                                                            |
| `enhancedCode` | The enhanced code, such as `5.1.1`, or a range, such as `5.7.606-649`                                                   |
| `marker`       | The provider's own mark, such as `RP-001`. In `TS*`, the asterisk stands for any ending                                 |
| `reply`        | The reply's first sentence, with `…` for each address, domain, IP address, number and id                                |
| `kind`         | What the refusal concerns, as the next table says                                                                       |
| `meaning`      | What the provider says with it, in English as `en` and in Swedish as `sv`                                               |
| `fix`          | What the sender can do about it, in both languages                                                                      |
| `source`       | The provider's page, as its `title`, `publisher`, `url`, `licence` and `checked`. `null` if a test email drew the reply |
| `checked`      | The day we last read the page, or last got the reply                                                                    |

A refusal leaves out `code`, `enhancedCode`, `marker` or `reply` where its
source gives none, but always has one of the first three. A page's `licence`
is `null` if it states none. In `meaning` and `fix`, a part between
backticks is code.

| `kind`           | What it concerns                        | What to do, unless the refusal's `fix` says otherwise                                   |
| ---------------- | --------------------------------------- | --------------------------------------------------------------------------------------- |
| `address`        | The address does not exist              | Check that the address is spelt correctly. If it is, stop sending to it.                |
| `mailbox`        | The mailbox is not taking email for now | Wait before you send to the address again. If you send it many emails, send fewer.      |
| `authentication` | SPF, DKIM and DMARC                     | Correct the domain's records for SPF, DKIM and DMARC in DNS. Then send the email again. |
| `reputation`     | The sender's reputation                 | Send fewer emails until the failures fall. Then increase slowly.                        |
| `server`         | The sending server                      | Correct the fault on the sending server, or contact the person who runs it.             |
| `message`        | The email's form and content            | Change what the reply points to, and send the email again.                              |
| `policy`         | The recipient's settings                | Contact the recipient in another way. Only the administrator there can change this.     |
| `temporary`      | Temporary failures at the recipient     | Wait. The sending server tries again by itself.                                         |

The package also exports `refusals`, the whole list, and `kinds`, which holds
each kind's `name` and `fix` in both languages. Its types are `Kind`,
`Provider`, `Refusal`, `Source` and `Texts`.

A minor version may add refusals, providers and kinds. So let your code take
one that it does not know.

## Use the data alone

`smtp-refusals/refusals.json` holds the data for any language. It is on
[GitHub](https://github.com/sendora-se/deliverability/blob/main/smtp-refusals/src/refusals.json)
too. An entry there says less than one of `refusals` in TypeScript:

- It leaves out `fix` where its kind's `fix` fits.
- It leaves out `checked` where its page has the day.
- Its `source` is a key in `sources`, or `test email`.

## Report a refusal

If a provider sends a refusal that the data lacks,
[open an issue](https://github.com/sendora-se/deliverability/issues/new/choose)
with the provider, the code and the reply. Everything in an issue is public
at once. So write `…` for each address, domain, IP address, number and id.
We add the refusal once we find it on the provider's page, or get it
ourselves with a test email.

## Upkeep

We read each provider's page again at least every six months. Each entry
shows the day we last did, or the day we last got the reply ourselves. We
read every report at least once a month, though we may not answer each one.
If we stop, we say so here and on npm, and leave the package in place.

## Sources

Each refusal comes from the provider's own page. We shortened each reply to
its first sentence, and wrote `…` for each address, domain, IP address,
number and id. The meanings and the advice are our own words. No provider
has checked or endorsed them.

| Page                                                                                                                                                                               | Publisher | Licence                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| [Gmail SMTP errors and codes](https://knowledge.workspace.google.com/admin/support/troubleshooting/gmail-smtp-errors-and-codes?hl=en)                                              | Google    | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                            |
| [Email nondelivery reports and SMTP errors in Exchange Online](https://learn.microsoft.com/en-us/troubleshoot/exchange/email-delivery/ndr/non-delivery-reports-in-exchange-online) | Microsoft | [CC BY 4.0](https://github.com/MicrosoftDocs/SupportArticles-docs/blob/main/LICENSE) |
| [Troubleshooting](https://substrate.office.com/ip-domain-management-snds/Postmaster/Troubleshooting), on Outlook.com                                                               | Microsoft | None stated                                                                          |
| [SMTP Error Codes](https://senders.yahooinc.com/smtp-error-codes/)                                                                                                                 | Yahoo     | None stated                                                                          |

From each page that states no licence, the data quotes one reply.

Portions of this page are modifications based on work created and
[shared by Google](https://developers.google.com/readme/policies) and used
according to terms described in the
[Creative Commons 4.0 Attribution License](https://creativecommons.org/licenses/by/4.0/).

## Licence

The code is under MIT, in `LICENSE`. The data is under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), in `LICENSE-DATA`,
except each `reply` whose `source` is `null` or states no licence. If you
reuse the data, write "smtp-refusals by Sendora, CC BY 4.0", with a link to
https://sendora.se.
