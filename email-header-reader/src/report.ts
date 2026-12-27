/** What `readHeaders` found in a header. Any text in it may be the sender's: escape it as such. */
export interface HeaderReport {
  /** What only the receiving server can have written. Trust nothing else in the report. */
  receiver: Receiver;
  /**
   * The verdicts that anyone on the way can have written, the sender included. They may still be
   * true: many servers put their own below the line that shows where they took the email.
   */
  unproven: Verdicts;
  /** The servers that the email went through, the first one first. */
  hops: Hop[];
  /** The domain of the address in `From`. `null` if there is none, or addresses in several. */
  from: string | null;
  problems: Problem[];
}

/**
 * What makes the header hard to read. With any but `too-long`, `receiver` is empty.
 *
 * - `no-fields`: the text holds no header.
 * - `no-received`: the header has no `Received` field, which each server on the way adds.
 * - `top-missing`: other text stands right above the first field, which may be the end of a field.
 * - `lines-rewrapped`: a program has moved the line breaks, or a quote or a comment never closes, so
 *   a line may only look like a field.
 * - `fields-reordered`: a field of the sender's, such as `From`, stands above the first `Received`,
 *   so a program has sorted the fields.
 * - `too-long`: the header goes on past 256 KB, and the rest was not read.
 */
export type Problem =
  'no-fields' | 'no-received' | 'top-missing' | 'lines-rewrapped' | 'fields-reordered' | 'too-long';

/** The verdicts that one part of the header holds. */
export interface Verdicts {
  spf: Verdict[];
  dkim: DkimVerdict[];
  dmarc: DmarcVerdict[];
  spam: SpamVerdict[];
  microsoft: MicrosoftVerdict | null;
}

/**
 * The server that took the email in from outside, and what it wrote. A verdict that it repeats in
 * another field, such as in ARC's copy, is here once.
 */
export interface Receiver extends Verdicts {
  /** What the server calls itself. `null` if nothing is proven, or if the server gives no name. */
  server: string | null;
}

/**
 * What a check came to. `other` stands for a word that no standard has. `bestguesspass` is
 * Microsoft's: the domain has no DMARC record, but would have passed with one.
 */
export type Result =
  | 'pass'
  | 'fail'
  | 'softfail'
  | 'neutral'
  | 'none'
  | 'policy'
  | 'temperror'
  | 'permerror'
  | 'bestguesspass'
  | 'other';

/** What a server found when it checked SPF, DKIM or DMARC. */
export interface Verdict {
  result: Result;
  /** The result as the server wrote it, such as `hardfail` for `fail`. */
  word: string;
  /**
   * The domain that was checked, in lower case. For SPF it is the envelope sender's, or the one in
   * `HELO`. For DKIM it is the signature's, and for DMARC the one in `From`. `null` if the field
   * names none, or if it does not show for certain which. The owner of `example.org` can send from
   * `example.com(x).example.org`, to pass for `example.com`.
   */
  domain: string | null;
  /** The server's reason or comment, such as `body hash did not verify`. */
  detail: string | null;
  /** The server that the field names as its own. Microsoft names none. */
  server: string | null;
  /** The name of the field that holds the verdict, in lower case. */
  field: string;
}

/** What a server found when it checked one DKIM signature. */
export interface DkimVerdict extends Verdict {
  selector: string | null;
}

/** What a server found when it checked DMARC. */
export interface DmarcVerdict extends Verdict {
  /** What the domain's record asks for: `none`, `quarantine` or `reject`. */
  policy: string | null;
  /**
   * What the server says that it did because of the result, such as `none` or `quarantine`.
   * Microsoft's `oreject` is an email that it took in, though the record asks for `reject`.
   */
  action: string | null;
}

/** What a spam filter made of the email. The field names no server. */
export interface SpamVerdict {
  /** `null` if the filter only gives a score, as Rspamd does unless it would refuse the email. */
  isSpam: boolean | null;
  score: number | null;
  /** The score at which SpamAssassin calls an email spam, and at which Rspamd refuses it. */
  threshold: number | null;
  /** The filter's rules that fit the email, with the points that each gave. */
  rules: { name: string; score: number | null }[];
  /** The name of the field that holds the verdict, in lower case. */
  field: string;
}

/**
 * What Microsoft 365 or Outlook.com made of the email. Each code is as Microsoft writes it, and
 * `null` if the header lacks it. The codes are Microsoft's to change, so expect new ones.
 */
export interface MicrosoftVerdict {
  /**
   * The spam confidence level (`SCL`), from -1 to 9. At -1 the email went past the filter, 0 and 1
   * are not spam, and from 5 it is spam. It decides on an Exchange server, but in Microsoft's cloud
   * `category` does.
   */
  scl: number | null;
  /**
   * The bulk complaint level (`BCL`), from 0 to 9. 0 is no bulk sender, 1 to 3 draw few complaints,
   * 4 to 7 some, and 8 and 9 many.
   */
  bcl: number | null;
  /**
   * What the filter took the email for (`CAT`):
   *
   * - `NONE`: nothing.
   * - `SPM`, `HSPM`: spam, and spam with high confidence. `OSPM`: spam sent from inside.
   * - `BULK`: bulk mail.
   * - `PHSH`, `HPHSH` or `HPHISH`: phishing, and phishing with high confidence. `INTOS`: phishing
   *   from inside the organisation.
   * - `SPOOF`: a forged sender.
   * - `BIMP`, `DIMP`, `UIMP`, `GIMP`: a sender that poses as a brand, a domain or a person, or as a
   *   contact that the mailbox knows.
   * - `MALW`, `AMP`: malware. `SAP`: an attachment that Safe Attachments stopped. `FTBP`: an
   *   attachment of a type that the organisation blocks.
   */
  category: string | null;
  /**
   * What the filter did (`SFV`):
   *
   * - `NSPM`: it found no spam. `SPM`: it found spam.
   * - `SFE`, `BLK`: skipped, for a sender that the user trusts, or has blocked.
   * - `SKA`, `SKB`: skipped, for a sender that the organisation's policy allows, or blocks.
   * - `SKI`: skipped, for an IP address on the organisation's allow list.
   * - `SKN`, `SKS`: skipped, since a rule had marked the email as no spam, or as spam.
   * - `SKQ`: skipped, for an email released from quarantine.
   */
  filter: string | null;
  /**
   * The warning shown to the reader (`SFTY`). `9.19` is a domain that poses as another, `9.20` a
   * person who poses as another, and `9.25` a sender's first email to the reader.
   */
  safetyTip: string | null;
  /**
   * The list that has the sending IP address (`IPV`). `CAL` is the organisation's allow list, and
   * `NLI` is none.
   */
  ipList: string | null;
  /** Where the email went (`DIR`): `INB` is in, `OUT` out, and `INT` within the organisation. */
  direction: string | null;
  /** Microsoft's own verdict on who sent the email, which weighs in more than DMARC. */
  compauth: Compauth | null;
  /**
   * Where the email was put. Microsoft does not document the field, so this rests on headers that
   * people have published.
   */
  folder: 'inbox' | 'junk' | null;
}

/** Microsoft's composite authentication (`compauth`). */
export interface Compauth {
  /** `pass`, `softpass`, `fail` or `none`. */
  result: string;
  /**
   * Three digits. The first tells most: `0` and `6` failed, `1` and `7` passed, `2` passed in part,
   * `3` was not checked, and `4` and `9` went past the check. `5` is a bounce, which DMARC does not
   * stop.
   */
  reason: string | null;
}

/** One server's step, as a `Received` field tells it. Trust it only if `isProven`. */
export interface Hop {
  /** What the sending server called itself. */
  helo: string | null;
  /** The name that the receiving server found for the sending address. */
  host: string | null;
  /** The address that the receiving server saw. */
  address: string | null;
  /**
   * What the receiving server calls itself. If the line seems to name two servers, this and
   * `protocol` are `null`, since the sender may have written one of the names.
   */
  by: string | null;
  /** How the email was handed over, such as `ESMTPS`. */
  protocol: string | null;
  /** When the server took the email, in ISO 8601 and UTC. `null` if the date cannot be read. */
  time: string | null;
  /**
   * Seconds since the nearest earlier hop whose clock agrees. `null` if there is none, or if this
   * hop's own clock does not agree with the others.
   */
  delay: number | null;
  /**
   * How many seconds this hop's clock is off, at the least: above zero if it is ahead of the
   * others, and below if it is behind. `null` if it agrees, or if the hop has no time.
   */
  clockOff: number | null;
  /** Whether the receiving server wrote this line, so that the sender cannot have. */
  isProven: boolean;
}
