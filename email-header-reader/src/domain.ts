const DOMAIN = /^[\p{L}\p{N}_](?:[\p{L}\p{M}\p{N}._-]*[\p{L}\p{M}\p{N}])?$/u;

// What Microsoft and Postfix write where an email or an address has no name.
const NO_NAMES = new Set(['none', 'unknown']);

/** The domain of an address, or a domain alone, in lower case. Gives null for anything else. */
export function domainOf(text: string | null | undefined): string | null {
  const address = text ?? '';
  const name = address
    .slice(address.lastIndexOf('@') + 1)
    .replace(/^</, '')
    .replace(/>$/, '')
    .replace(/\.$/, '')
    .toLowerCase();
  // Only quotes allow a space. With a quote in its domain and one in its selector, a sender can make
  // an address of all that stands between the two.
  const isOneWord = !/\s/.test(address);
  // A name has a letter, and an IP address may have none.
  const isDomain = name.length <= 253 && /\p{L}/u.test(name) && DOMAIN.test(name);
  return isOneWord && isDomain && !NO_NAMES.has(name) ? name : null;
}
