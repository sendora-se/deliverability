import type { Field } from './fields.ts';
import type { Compauth, MicrosoftVerdict } from './report.ts';

const FOLDERS = new Map<string | undefined, 'inbox' | 'junk'>([
  ['I', 'inbox'],
  ['J', 'junk'],
]);

/**
 * Reads `KEY:value;KEY:value`. A key that stands twice is left out, since the sender can choose the
 * values that repeat its own name, such as `H:`.
 */
function readCodes(value: string): ReadonlyMap<string, string> {
  const codes = new Map<string, string>();
  const repeated = new Set<string>();
  for (const part of value.split(';')) {
    const [key = '', code = ''] = part.split(':', 2);
    const name = key.trim().toUpperCase();
    if (codes.has(name)) {
      repeated.add(name);
    }
    codes.set(name, code.trim());
  }
  return new Map([...codes].filter(([name, code]) => code !== '' && !repeated.has(name)));
}

function levelOf(text: string | undefined): number | null {
  return text !== undefined && /^-?\d+$/.test(text) ? Number(text) : null;
}

/** Reads the fields that only Microsoft writes. Gives null if there are none. */
export function readMicrosoft(
  fields: readonly Field[],
  [compauth]: readonly Compauth[],
): MicrosoftVerdict | null {
  const valueOf = (name: string) => fields.find((field) => field.name === name)?.value;
  const report = readCodes(valueOf('x-forefront-antispam-report') ?? '');
  const antispam = readCodes(valueOf('x-microsoft-antispam') ?? '');
  const delivery = readCodes(valueOf('x-microsoft-antispam-mailbox-delivery') ?? '');
  const verdict: MicrosoftVerdict = {
    scl: levelOf(valueOf('x-ms-exchange-organization-scl') ?? report.get('SCL')),
    bcl: levelOf(antispam.get('BCL')),
    category: report.get('CAT') ?? null,
    filter: report.get('SFV') ?? null,
    safetyTip: report.get('SFTY') ?? null,
    ipList: report.get('IPV') ?? null,
    direction: report.get('DIR') ?? null,
    compauth: compauth ?? null,
    folder: FOLDERS.get(delivery.get('DEST')) ?? null,
  };
  return Object.values(verdict).some((value) => value !== null) ? verdict : null;
}
