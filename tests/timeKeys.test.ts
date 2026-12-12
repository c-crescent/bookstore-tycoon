import { describe, expect, it } from 'vitest';
import { speedForKey } from '../src/ui/timeKeys';

describe('time hotkeys', () => {
  it('space and 2 pause, and play at the speed from before', () => {
    for (const key of [' ', '2']) {
      expect(speedForKey(key, 4, 4)).toBe(0);
      expect(speedForKey(key, 0, 4)).toBe(4);
    }
  });

  it('1 goes one step slower and stops at 0.5×', () => {
    expect([4, 2, 1, 0.5].map((s) => speedForKey('1', s as 0.5 | 1 | 2 | 4, 1))).toEqual([2, 1, 0.5, 0.5]);
    expect(speedForKey('1', 0, 2)).toBe(1);
  });

  it('3 goes one step faster and stops at 4×', () => {
    expect([0.5, 1, 2, 4].map((s) => speedForKey('3', s as 0.5 | 1 | 2 | 4, 1))).toEqual([1, 2, 4, 4]);
    expect(speedForKey('3', 0, 1)).toBe(2);
  });

  it('leaves other keys alone', () => {
    expect(speedForKey('b', 1, 1)).toBeNull();
  });
});
