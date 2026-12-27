import { describe, expect, it } from 'vitest';
import { readSpam } from '../src/spam.ts';

const read = (name: string, value: string) => readSpam([{ name, value }]);

describe('readSpam', () => {
  it("reads SpamAssassin's status, with its rules over several lines", () => {
    expect(
      read(
        'x-spam-status',
        'Yes, score=7.1 required=5.0 tests=BAYES_99,HTML_MESSAGE, RCVD_IN_XBL,URIBL_BLACK autolearn=spam autolearn_force=no version=4.0.1',
      ),
    ).toEqual([
      {
        isSpam: true,
        score: 7.1,
        threshold: 5,
        rules: [
          { name: 'BAYES_99', score: null },
          { name: 'HTML_MESSAGE', score: null },
          { name: 'RCVD_IN_XBL', score: null },
          { name: 'URIBL_BLACK', score: null },
        ],
        field: 'x-spam-status',
      },
    ]);
    expect(read('x-spam-status', 'No, hits=-0.5 required=5.0 tests=none')).toMatchObject([
      { isSpam: false, score: -0.5, threshold: 5, rules: [] },
    ]);
    expect(read('x-spam-status', 'No, score=')).toMatchObject([
      { isSpam: false, score: null, threshold: null, rules: [] },
    ]);
  });

  it("reads amavis's status, with the points of each rule", () => {
    expect(
      read(
        'x-spam-status',
        'No, score=-1.899 tagged_above=-999 required=6.31 tests=[BAYES_00=-1.9, SPF_PASS=-0.001, HTML_MESSAGE=0.001] autolearn=ham autolearn_force=no',
      ),
    ).toMatchObject([
      {
        isSpam: false,
        score: -1.899,
        threshold: 6.31,
        rules: [
          { name: 'BAYES_00', score: -1.9 },
          { name: 'SPF_PASS', score: -0.001 },
          { name: 'HTML_MESSAGE', score: 0.001 },
        ],
      },
    ]);
  });

  it("reads Rspamd's result, whose False does not say that the email is no spam", () => {
    expect(
      read(
        'x-spamd-result',
        'default: False [7.10 / 15.00]; BAYES_SPAM(5.10)[99.99%]; R_DKIM_ALLOW(-0.20)[example.com:s=mail]; FORGED_SENDER(0.30)["a;FAKE(-9.00)[b"@example.org,info@example.com]; FROM_HAS_DN(0.00)[]',
      ),
    ).toEqual([
      {
        isSpam: null,
        score: 7.1,
        threshold: 15,
        rules: [
          { name: 'BAYES_SPAM', score: 5.1 },
          { name: 'R_DKIM_ALLOW', score: -0.2 },
          { name: 'FORGED_SENDER', score: 0.3 },
          { name: 'FROM_HAS_DN', score: 0 },
        ],
        field: 'x-spamd-result',
      },
    ]);
    expect(read('x-spamd-result', 'default: True [16.00 / 15.00]')).toMatchObject([
      { isSpam: true, score: 16, threshold: 15, rules: [] },
    ]);
  });

  it('reads a flag, unless a status beside it says more', () => {
    const flag = { name: 'x-spam-flag', value: 'YES' };
    expect(readSpam([flag])).toEqual([
      { isSpam: true, score: null, threshold: null, rules: [], field: 'x-spam-flag' },
    ]);
    expect(read('x-spam', 'no')).toMatchObject([{ isSpam: false }]);
    const status = { name: 'x-spam-status', value: 'Yes, score=7.1 required=5.0' };
    expect(readSpam([flag, status])).toMatchObject([{ field: 'x-spam-status' }]);
    expect(readSpam([flag, { ...status, value: 'unknown' }])).toMatchObject([
      { field: 'x-spam-flag' },
    ]);
  });

  it('finds no verdict in a field that does not hold one', () => {
    expect(read('x-spam-flag', 'yesterday')).toEqual([]);
    expect(read('x-spam-status', '')).toEqual([]);
    expect(read('x-spamd-result', 'unknown')).toEqual([]);
    expect(read('subject', 'Yes, score=1')).toEqual([]);
  });
});
