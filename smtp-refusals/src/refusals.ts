import data from './refusals.json' with { type: 'json' };

export type Provider = 'Microsoft 365' | 'Outlook.com' | 'Gmail' | 'Yahoo';

/** What a refusal concerns. */
export type Kind =
  | 'address'
  | 'mailbox'
  | 'authentication'
  | 'reputation'
  | 'server'
  | 'message'
  | 'policy'
  | 'temporary';

/** The same text in British English and in Swedish. A part between backticks is code. */
export interface Texts {
  en: string;
  sv: string;
}

/** A provider's own page about its replies. */
export interface Source {
  title: string;
  publisher: string;
  url: string;
  /** The page's licence as SPDX writes it, or null for a page that states none. */
  licence: string | null;
  /** The day that the page was last read, such as `2026-12-25`. */
  checked: string;
}

export interface Refusal {
  provider: Provider;
  /** The SMTP code, such as `550`. Left out where the source gives none. */
  code?: string;
  /** The enhanced code, such as `5.1.1`, or a range as the provider writes it, such as `5.7.606-649`. */
  enhancedCode?: string;
  /** The provider's own mark, such as `RP-001`. In `TS*`, the asterisk stands for any ending. */
  marker?: string;
  /**
   * The first sentence of the reply, with `…` for each address, domain, IP address, number and id.
   * Left out where the source quotes none.
   */
  reply?: string;
  kind: Kind;
  /** What the provider says with it. */
  meaning: Texts;
  /** What the sender can do about it. */
  fix: Texts;
  /** Null for a reply that a test email drew. */
  source: Source | null;
  /** The day that the source was last read, or that a test email last drew the reply. */
  checked: string;
}

/** Each kind's name, and what a sender can do about most refusals of that kind. */
export const kinds: Readonly<Record<Kind, { name: Texts; fix: Texts }>> = data.kinds;

type Entry = Omit<Refusal, 'fix' | 'source' | 'checked'> & { fix?: Texts } & (
    { source: keyof typeof data.sources } | { source: 'test email'; checked: string }
  );

/** Every refusal in the data. Among a provider's refusals with the same code, the most general one comes first. */
export const refusals: readonly Refusal[] = (data.refusals as Entry[]).map((entry) => {
  const fix = entry.fix ?? kinds[entry.kind].fix;
  if (entry.source === 'test email') {
    return { ...entry, fix, source: null };
  }
  const source = data.sources[entry.source];
  return { ...entry, fix, source, checked: source.checked };
});
