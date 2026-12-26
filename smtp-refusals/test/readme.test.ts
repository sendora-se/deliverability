import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kinds, refusals } from '../src/index.ts';

const folder = resolve(import.meta.dirname, '..');
const readme = readFileSync(join(folder, 'README.md'), 'utf8');

function rowsUnder(header: string): string[][] {
  // A row of dashes follows a table's header.
  const table = new RegExp(`^\\| ${header} .*\\n\\| -.*\\n((?:\\|.*\\n)+)`, 'm').exec(readme)?.[1];
  return (table ?? '')
    .trimEnd()
    .split('\n')
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
}

describe('the README', () => {
  it('has examples that print what they say', () => {
    const examples = [...readme.matchAll(/^```ts\n(.*?)^```$/gms)].map(([, code = '']) => code);
    expect(examples).toHaveLength(2);
    for (const code of examples) {
      const printed = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: folder,
        encoding: 'utf8',
      });
      const promised = Array.from(code.matchAll(/ \/\/ (.*)$/gm), ([, text]) => text);
      expect(printed.trimEnd().split('\n')).toEqual(promised);
    }
  });

  it('lists each field that a refusal can have', () => {
    const fields = new Set(refusals.flatMap((refusal) => Object.keys(refusal)));
    const listed = rowsUnder('Field').map(([field]) => field);
    expect(listed.toSorted()).toEqual([...fields].map((field) => `\`${field}\``).toSorted());
  });

  it("gives each kind's name and advice as the data does", () => {
    expect(rowsUnder('`kind`')).toEqual(
      Object.entries(kinds).map(([kind, { name, fix }]) => [`\`${kind}\``, name.en, fix.en]),
    );
  });

  it('credits each page behind the data, with its publisher and its licence', () => {
    const pages = [...new Set(refusals.map(({ source }) => source))].filter(
      (page) => page !== null,
    );
    const credited = rowsUnder('Page').map(([page = '', publisher, licence = '']) => {
      const [, title, url] = /^\[(.*?)\]\((.*?)\)/.exec(page) ?? [];
      return { title, publisher, url, isCcBy: licence.startsWith('[CC BY 4.0](') };
    });
    expect(new Set(credited)).toEqual(
      new Set(
        pages.map(({ title, publisher, url, licence }) => ({
          title,
          publisher,
          url,
          isCcBy: licence === 'CC-BY-4.0',
        })),
      ),
    );
  });

  it('claims no more refusals than the data holds', () => {
    const [, claimed] = /more than (\d+) refusals/.exec(readme) ?? [];
    expect(refusals.length).toBeGreaterThan(Number(claimed));
  });
});
