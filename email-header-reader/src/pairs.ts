import { unescaped, type Token } from './tokens.ts';

/** What a field says of something, which may be the sender's own words. */
export interface Value {
  value: string;
  /**
   * Whether it ends where it seems to. The owner of `example.org` can send from
   * `example.com(x).example.org`, which seems to end before the comment.
   */
  isWhole: boolean;
}

/** A `key=value` in a field. */
export interface Pair extends Value {
  /** In lower case. */
  key: string;
  /** What stands in parentheses right after the value. */
  comment: string | null;
}

/** Reads `key=value` pairs. RFC 8601 allows spaces and comments around each `=`, `.` and `/`. */
export function readPairs(tokens: readonly Token[]): Pair[] {
  const pairs: Pair[] = [];
  let key: string[] = [];
  // A word that turns out to be no key may be the rest of the value before it.
  const dropKey = () => {
    const last = pairs.at(-1);
    if (key.length > 0 && last !== undefined) {
      last.isWhole = false;
    }
    key = [];
  };
  for (const { kind, text, unquoted, runsOn } of tokens) {
    const last = pairs.at(-1);
    const equals = unquoted.includes('=') ? text.indexOf('=') : -1;
    if (kind === 'comment') {
      if (last !== undefined && last.value !== '' && key.length === 0) {
        last.comment ??= unescaped(text);
      }
    } else if (equals === -1 && last?.value === '') {
      last.value = text;
      last.isWhole &&= !runsOn;
    } else {
      const part = equals === -1 ? text : text.slice(0, equals);
      if (part !== '' && !/^[./]/.test(part) && !/[./]$/.test(key.at(-1) ?? '')) {
        dropKey();
      }
      key.push(part);
      if (equals !== -1) {
        pairs.push({
          key: key.join('').toLowerCase(),
          value: text.slice(equals + 1),
          isWhole: !runsOn,
          comment: null,
        });
        key = [];
      }
    }
  }
  dropKey();
  return pairs;
}

/** Whether it names nobody. An email with no envelope sender has `<>`. */
export function isEmpty({ value, isWhole }: Value): boolean {
  return isWhole && (value === '' || value === '<>');
}

/**
 * The pairs with this key that have a value. One with the fallback key counts too if it stands
 * first, since a server that writes both puts it last.
 */
export function valuesOf(pairs: readonly Pair[], key: string, fallback = key): Pair[] {
  const found = pairs.filter((pair) => [key, fallback].includes(pair.key) && !isEmpty(pair));
  return found.filter((pair, index) => index === 0 || pair.key === key);
}

/**
 * What all of these say. Gives null if they differ or if one is not whole. A sender can make its
 * greeting or its selector look like more pairs, so any one of them may be the sender's own.
 */
export function agreedOn(
  values: readonly Value[],
  read: (value: string) => string | null = (value) => value,
): string | null {
  const [found = null, ...others] = new Set(
    values.map(({ value, isWhole }) => (isWhole ? read(value) : null)),
  );
  return others.length === 0 ? found : null;
}

/** What all pairs with this key say, if they agree. */
export function valueOf(pairs: readonly Pair[], key: string): string | null {
  return agreedOn(valuesOf(pairs, key));
}

/**
 * Whether a key stands in a quote or a comment too. If the sender's greeting opens one and its
 * address closes it, the pair in there is the server's own, and the one outside is the sender's.
 */
export function isHidden(key: string, tokens: readonly Token[], pairs: readonly Pair[]): boolean {
  const words = tokens.map(({ text }) => text.toLowerCase()).join(' ');
  const written = words.split(`${key}=`).length - 1;
  return written > pairs.filter((pair) => pair.key === key).length;
}
