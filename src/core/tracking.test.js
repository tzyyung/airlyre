import { describe, it, expect } from 'vitest';
import { assignHands } from './handAssign.js';

describe('assignHands：用位置追蹤左右手，不依賴標籤', () => {
  it('沿用上一幀最近的那隻手的編號', () => {
    const prev = new Map([['h1', { x: 100, y: 300 }], ['h2', { x: 900, y: 300 }]]);
    const keys = assignHands(prev, [{ x: 880, y: 310 }, { x: 120, y: 290 }], 400, () => 'new');
    expect(keys).toEqual(['h2', 'h1']);
  });

  it('距離太遠就當成新的手', () => {
    const prev = new Map([['h1', { x: 100, y: 300 }]]);
    let n = 0;
    const keys = assignHands(prev, [{ x: 1000, y: 300 }], 400, () => `n${++n}`);
    expect(keys).toEqual(['n1']);
  });

  it('兩隻手不會搶同一個編號', () => {
    const prev = new Map([['h1', { x: 500, y: 300 }]]);
    let n = 0;
    const keys = assignHands(prev, [{ x: 510, y: 300 }, { x: 520, y: 300 }], 400, () => `n${++n}`);
    expect(keys).toEqual(['h1', 'n1']);
  });
});
