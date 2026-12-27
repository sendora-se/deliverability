import { readAuthentication } from './authentication.ts';
import { readFields, type Field } from './fields.ts';
import { readFrom } from './from.ts';
import { readHops } from './hops.ts';
import { readMicrosoft } from './microsoft.ts';
import { readReceived } from './received.ts';
import { findReceiver } from './receiver.ts';
import type { HeaderReport, Verdict, Verdicts } from './report.ts';
import { readSpam } from './spam.ts';

export type {
  Compauth,
  DkimVerdict,
  DmarcVerdict,
  HeaderReport,
  Hop,
  MicrosoftVerdict,
  Problem,
  Receiver,
  Result,
  SpamVerdict,
  Verdict,
  Verdicts,
} from './report.ts';

function verdictsIn(
  fields: readonly Field[],
  join: <T extends Verdict>(lists: T[][]) => T[],
): Verdicts {
  const found = fields.map(readAuthentication);
  return {
    spf: join(found.map(({ spf }) => spf)),
    dkim: join(found.map(({ dkim }) => dkim)),
    dmarc: join(found.map(({ dmarc }) => dmarc)),
    spam: readSpam(fields),
    microsoft: readMicrosoft(
      fields,
      found.flatMap(({ compauth }) => compauth),
    ),
  };
}

/** Leaves out a verdict that a field above holds too, as where a server writes a copy for ARC. */
function withoutCopies<T extends Verdict>(lists: T[][]): T[] {
  const above = new Set<string>();
  return lists.flatMap((list) => {
    const keyed = list.map((verdict) => {
      const { result, domain, selector } = { selector: null, ...verdict };
      return { verdict, key: JSON.stringify([result, domain, selector]) };
    });
    const fresh = keyed.filter(({ key }) => !above.has(key));
    for (const { key } of keyed) {
      above.add(key);
    }
    return fresh.map(({ verdict }) => verdict);
  });
}

/**
 * Reads the header of an email, as text pasted from a mail program. Give it the whole header, from
 * its first line: the servers write from the top, so the first lines are the receiving server's.
 * It never throws, and it neither logs nor sends anything.
 */
export function readHeaders(text: string): HeaderReport {
  const { fields, problems: found } = readFields(text);
  const { server, fields: proven, problems } = findReceiver(fields, found);
  const receiversOwn = fields.filter((field) => proven.has(field));
  const received = fields.filter(({ name }) => name === 'received');
  return {
    receiver: { server, ...verdictsIn(receiversOwn, withoutCopies) },
    unproven: verdictsIn(
      fields.filter((field) => !proven.has(field)),
      (lists) => lists.flat(),
    ),
    hops: readHops(
      received.map(({ value }) => readReceived(value)),
      received.filter((field) => proven.has(field)).length,
    ),
    from: readFrom(fields),
    problems,
  };
}
