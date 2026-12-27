# Email deliverability

Open packages for working out why an email did not arrive. They work
whichever service sends your email.

Made by [Sendora](https://sendora.se).

| Package                                      | What it does                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [`smtp-refusals`](smtp-refusals)             | Says what it means when Gmail, Microsoft 365, Outlook.com or Yahoo refuses an email, and what to do about it             |
| [`email-header-reader`](email-header-reader) | Reads an email's headers: how long each server took, and what the receiving server found about SPF, DKIM, DMARC and spam |

Each package is on npm, and its folder here has its README.

## Report a problem

[Open an issue](https://github.com/sendora-se/deliverability/issues/new/choose)
if something does not work, or if a provider sends a refusal that
`smtp-refusals` lacks. Everything in an issue is public at once. So never
paste a real email's headers, and write `…` for each address, domain, IP
address, number and id.

Report a vulnerability by mail instead, as [SECURITY.md](SECURITY.md) says.

We write this repository from our own sources at each release, so it takes
no pull requests.

## Upkeep

We read every report at least once a month, though we may not answer each
one. If we stop, we say so here and on npm, and leave the package in place.

## Licence

The code is under MIT, as [LICENSE](LICENSE) says. The data in
`smtp-refusals` is under CC BY 4.0, as [LICENSE-DATA](LICENSE-DATA) says.
[Its README](smtp-refusals#sources) lists the pages that the data comes
from, and says how to credit it.
