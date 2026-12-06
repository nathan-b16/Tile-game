import { describe, expect, test } from '@jest/globals';
import { isTooOld } from '../updateGate';

describe('update required', () => {
  test('a build below the minimum is too old; one that cannot be read never blocks', () => {
    expect(isTooOld('5', 6)).toBe(true);
    expect(isTooOld('6', 6)).toBe(false);
    expect(isTooOld('12', 6)).toBe(false);
    expect(isTooOld(null, 6)).toBe(false);
    expect(isTooOld('abc', 6)).toBe(false);
    // 0: any build that has the check can play.
    expect(isTooOld('1', 0)).toBe(false);
  });
});