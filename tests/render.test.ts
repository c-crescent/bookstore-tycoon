import { describe, expect, it } from 'vitest';
import { blend } from '../src/render/blend';
import type { RenderFrame } from '../src/sim/snapshot';

const frame = (x: number, id = 1): RenderFrame => ({
  tick: 0, busy: [], fixtures: [], staff: [{ id: 99, x, y: 1, isOwner: false, role: 'stock' as const }],
  customers: [{ id, x, y: 2, segment: 's', marker: 'none', phase: 'seek', tip: '' }],
});

describe('blend', () => {
  it('moves tokens part of the way from the previous frame', () => {
    const f = blend(frame(3), frame(1), 0.5);
    expect(f.customers[0]!.x).toBe(2);
    expect(f.staff[0]!.x).toBe(2);
  });
  it('draws new arrivals and big jumps where they are', () => {
    expect(blend(frame(3, 2), frame(1, 1), 0.5).customers[0]!.x).toBe(3);
    expect(blend(frame(10), frame(1), 0.5).customers[0]!.x).toBe(10);
  });
});
