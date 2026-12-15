import { describe, expect, it } from 'vitest';
import { showMyApprovals } from './approvals';

describe('showMyApprovals', () => {
  it('needs the server count, then approval rights or something waiting', () => {
    expect(showMyApprovals(null, ['exam.marks'])).toBe(false);
    expect(showMyApprovals(0, [])).toBe(false);
    expect(showMyApprovals(0, ['exam.marks'])).toBe(true);
    expect(showMyApprovals(4, [])).toBe(true);
  });
});
