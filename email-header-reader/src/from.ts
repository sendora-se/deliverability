import { domainOf } from './domain.ts';
import type { Field } from './fields.ts';
import { tokenize } from './tokens.ts';

/**
 * The domain of the address that an email says it is from. Gives null if it says none, or several.
 * A name in quotes does not count, since a sender may put another's address there.
 */
export function readFrom(fields: readonly Field[]): string | null {
  const text = fields
    .filter(({ name }) => name === 'from')
    .flatMap(({ value }) => tokenize(value).tokens)
    .filter(({ kind }) => kind === 'word')
    .map(({ unquoted }) => unquoted)
    .join(' ');
  const words = text.split(/[\s,]+/).filter((word) => word !== '');
  // Without brackets, a word beside the address may be the rest of its domain.
  const bare = words.every((word) => word.includes('@')) ? words : [];
  const addresses = text.match(/<[^<>]*>/g) ?? bare;
  const [domain = null, ...others] = new Set(addresses.map(domainOf));
  return others.length === 0 ? domain : null;
}
