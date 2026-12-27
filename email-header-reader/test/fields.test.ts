import { describe, expect, it } from 'vitest';
import { readFields } from '../src/fields.ts';

const header = [
  'Received: from mail.example.com (192.0.2.1)',
  '\tby mx.example.net; Fri, 25 Dec 2026',
  ' 10:11:12 +0000',
  'Subject:Hello',
  'X-Empty:',
  'From: info@example.com',
];

const fields = [
  {
    name: 'received',
    value: 'from mail.example.com (192.0.2.1) by mx.example.net; Fri, 25 Dec 2026 10:11:12 +0000',
  },
  { name: 'subject', value: 'Hello' },
  { name: 'x-empty', value: '' },
  { name: 'from', value: 'info@example.com' },
];

describe('readFields', () => {
  it('joins the lines of a field, whichever character ends a line', () => {
    for (const end of ['\r\n', '\n']) {
      expect(readFields(header.join(end))).toEqual({ fields, problems: [] });
    }
  });

  it('reads a header that was pasted with an indentation, or below other text and an empty line', () => {
    const indented = header.map((line) => `    ${line}`).join('\n');
    expect(readFields(`\n  \n${indented}`)).toEqual({ fields, problems: [] });
    const nonBreaking = header.map((line) => `\u00A0${line}`).join('\n');
    expect(readFields(`\uFEFF${nonBreaking}`)).toEqual({ fields, problems: [] });
    expect(readFields(`Here it is:\n\n${header.join('\n')}`)).toEqual({ fields, problems: [] });
    const mbox = `From info@example.com Fri Dec 25 10:11:12 2026\n${header.join('\n')}`;
    expect(readFields(mbox)).toEqual({ fields, problems: [] });
  });

  it('reads nothing below the first empty line, since the sender writes the body', () => {
    for (const empty of ['', ' ', '\t']) {
      const text = [...header, empty, 'Authentication-Results: mx.example.net; dmarc=pass'];
      expect(readFields(text.join('\n'))).toEqual({ fields, problems: [] });
    }
  });

  it('says when text stands right above the first field, which may be the end of a field', () => {
    const text = `by mx.example.net; Fri, 25 Dec 2026 10:11:12 +0000\n${header.join('\n')}`;
    expect(readFields(text)).toEqual({ fields, problems: ['top-missing'] });
  });

  it('joins lines that a program has wrapped again, and says so', () => {
    const text = [
      'Received: from mail.example.com (192.0.2.1) by mx.example.net; Fri, 25 Dec 2026',
      '10:11:12 +0000',
      'X-Forefront-Antispam-Report:',
      'CIP:192.0.2.1;CTRY:SE;',
      'DIR:INB;',
      'DKIM-Signature: v=1; h=From:',
      'Subject:Date:To; bh=',
      '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=',
      'From: info@example.com',
    ];
    expect(readFields(text.join('\n'))).toEqual({
      fields: [
        fields[0],
        { name: 'x-forefront-antispam-report', value: 'CIP:192.0.2.1;CTRY:SE; DIR:INB;' },
        {
          name: 'dkim-signature',
          value: 'v=1; h=From: Subject:Date:To; bh= 47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=',
        },
        { name: 'from', value: 'info@example.com' },
      ],
      problems: ['lines-rewrapped'],
    });
  });

  it('shows a character that nobody sees, since it can make one domain look like another', () => {
    for (const hidden of ['\u202E', '\u200B', '\u00AD', '\u2066', '\0', '\u007F', '\uD800']) {
      expect(readFields(`From: info@exam${hidden}ple.com`).fields).toEqual([
        { name: 'from', value: 'info@exam\uFFFDple.com' },
      ]);
    }
    for (const hidden of ['\r', '\u0085', '\u2028', '\v']) {
      const text = `X-Copy: a${hidden}Received: from x\r\nFrom: info@example.com`;
      expect(readFields(text).fields).toHaveLength(2);
    }
  });

  it('stops at 256 KB, and leaves out the field that it did not read to its end', () => {
    const long = ' b\n'.repeat(90_000);
    for (const start of ['', 'b', 'bb']) {
      const cut = `${header.join('\n')}\nX-Long: ${start}\n${long}`;
      expect(readFields(cut)).toEqual({ fields, problems: ['too-long'] });
    }
    const cutInName = `${header.join('\n')}\nX-Lost: a\n${'b'.repeat(300_000)}`;
    expect(readFields(cutInName)).toEqual({ fields, problems: ['too-long'] });
    const longBody = `${header.join('\n')}\n\n${long}`;
    expect(readFields(longBody)).toEqual({ fields, problems: [] });
  });

  it('finds no fields in a text without a header', () => {
    for (const text of ['', '  \n\n', 'Hello,\nHow are you?', 'https://example.com/a:b']) {
      expect(readFields(text)).toEqual({ fields: [], problems: ['no-fields'] });
    }
  });
});
