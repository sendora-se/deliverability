import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readHeaders, type Problem } from '../src/index.ts';
import { gmail, headerOf } from './samples.ts';

const folder = resolve(import.meta.dirname, '..');
const readme = readFileSync(join(folder, 'README.md'), 'utf8');

/** The names that a table lists in its first column. */
function listedUnder(header: string): string[] {
  const table = new RegExp(`^\\| ${header} .*\\n\\| -.*\\n((?:\\|.*\\n)+)`, 'm').exec(readme)?.[1];
  return Array.from((table ?? '').matchAll(/^\| `(.+?)`/gm), ([, name = '']) => name).toSorted();
}

const keysOf = (...values: object[]): string[] =>
  [...new Set(values.flatMap((value) => Object.keys(value)))].toSorted();

describe('the README', () => {
  it('has an example that prints what it says', () => {
    const examples = Array.from(readme.matchAll(/^```ts\n(.*?)^```$/gms), ([, code = '']) => code);
    expect(examples).toHaveLength(1);
    for (const code of examples) {
      const printed = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: folder,
        encoding: 'utf8',
      });
      const promised = Array.from(code.matchAll(/ \/\/ (.*)$/gm), ([, text]) => text);
      expect(printed.trimEnd().split('\n')).toEqual(promised);
    }
  });

  it('lists each part of the report', () => {
    const report = readHeaders(headerOf(gmail));
    const { receiver, unproven, hops } = report;
    expect(listedUnder('Field')).toEqual(keysOf(report));
    expect(listedUnder('Verdicts')).toEqual(keysOf(unproven));
    expect(listedUnder('Verdict')).toEqual(
      keysOf(...receiver.spf, ...receiver.dkim, ...receiver.dmarc),
    );
    expect(listedUnder('Hop')).toEqual(keysOf(...hops));
  });

  it('explains each problem', () => {
    const problems: Record<Problem, true> = {
      'no-fields': true,
      'no-received': true,
      'top-missing': true,
      'lines-rewrapped': true,
      'fields-reordered': true,
      'too-long': true,
    };
    expect(listedUnder('Problem')).toEqual(keysOf(problems));
  });
});
