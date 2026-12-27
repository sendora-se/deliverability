import { describe, expect, it } from 'vitest';
import { readMicrosoft } from '../src/microsoft.ts';

const report =
  'CIP:192.0.2.1;CTRY:SE;LANG:en;SCL:5;SRV:;IPV:NLI;SFV:SPM;H:mail.example.com;PTR:out.example.com;CAT:SPM;SFTY:9.25;SFS:(13230040)(1);DIR:INB;';

describe('readMicrosoft', () => {
  it("gathers the codes from each of Microsoft's fields", () => {
    expect(
      readMicrosoft(
        [
          { name: 'x-ms-exchange-organization-scl', value: '6' },
          { name: 'x-microsoft-antispam', value: 'BCL:7;ARA:13230040|2092899012;' },
          { name: 'x-forefront-antispam-report', value: report },
          { name: 'x-microsoft-antispam-mailbox-delivery', value: 'ucf:0;auth:0;dest:J;ENG:(1);' },
        ],
        [{ result: 'fail', reason: '001' }],
      ),
    ).toEqual({
      scl: 6,
      bcl: 7,
      category: 'SPM',
      filter: 'SPM',
      safetyTip: '9.25',
      ipList: 'NLI',
      direction: 'INB',
      compauth: { result: 'fail', reason: '001' },
      folder: 'junk',
    });
  });

  it('gives null for what the fields lack', () => {
    expect(
      readMicrosoft([{ name: 'x-forefront-antispam-report', value: 'SCL:-1;CAT:;' }], []),
    ).toEqual({
      scl: -1,
      bcl: null,
      category: null,
      filter: null,
      safetyTip: null,
      ipList: null,
      direction: null,
      compauth: null,
      folder: null,
    });
    expect(readMicrosoft([{ name: 'subject', value: report }], [])).toBeNull();
    expect(readMicrosoft([], [{ result: 'none', reason: null }])).toMatchObject({
      compauth: { result: 'none', reason: null },
    });
  });

  it('leaves out a code that stands twice, since the sender chooses the name after H', () => {
    const value = report.replace('H:mail.example.com', 'H:x;SFV:NSPM;CAT:NONE;SCL:-1');
    expect(readMicrosoft([{ name: 'x-forefront-antispam-report', value }], [])).toMatchObject({
      scl: null,
      category: null,
      filter: null,
      ipList: 'NLI',
    });
  });
});
