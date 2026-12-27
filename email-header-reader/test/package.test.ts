import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = resolve(import.meta.dirname, '..');

describe('the package', () => {
  it('imports only its own files, so that a browser can run it', async () => {
    const imports: string[] = [];
    for (const file of await readdir(join(folder, 'src'))) {
      if (file.endsWith('.ts')) {
        const text = await readFile(join(folder, 'src', file), 'utf8');
        const names = text.matchAll(/^(?:import\b.*|export\b.*|\}) from '(.+)';$/gm);
        imports.push(...Array.from(names, ([, name = '']) => name));
        expect(text, file).not.toMatch(/\b(?:import|require)\(|^import '/m);
      }
    }
    expect(imports.filter((name) => !name.startsWith('./'))).toEqual([]);
    expect(imports).toContain('./report.ts');
  });

  it('depends on no other package', async () => {
    const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as object;
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(manifest).not.toHaveProperty(field);
    }
  });
});
