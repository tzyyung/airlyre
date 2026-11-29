import { describe, it, expect } from 'vitest';
import { stretchChoice } from './choice.js';

// 水平選項弦：左端 (100, 200)、右端 (500, 200)，目標是往外多拉 150px
const home = { a: { x: 100, y: 200 }, b: { x: 500, y: 200 } };

describe('stretchChoice：捏住一端往外拉長，拉到目標就選定', () => {
  it('抓右端往右拉：右端跟著移動、左端不動，回報進度', () => {
    const r = stretchChoice(home, 'b', { x: 575, y: 200 }, 150);
    expect(r.a).toEqual({ x: 100, y: 200 });
    expect(r.b.x).toBeCloseTo(575);
    expect(r.progress).toBeCloseTo(0.5);
  });

  it('拉到目標距離：進度到 1', () => {
    expect(stretchChoice(home, 'b', { x: 650, y: 200 }, 150).progress).toBe(1);
    expect(stretchChoice(home, 'b', { x: 900, y: 200 }, 150).progress).toBe(1);
  });

  it('上下晃動不影響：只看沿著弦方向的距離', () => {
    const r = stretchChoice(home, 'b', { x: 575, y: 320 }, 150);
    expect(r.b.y).toBeCloseTo(200);
    expect(r.progress).toBeCloseTo(0.5);
  });

  it('往回推不會讓弦變短（最短就是原本的長度）', () => {
    const r = stretchChoice(home, 'b', { x: 300, y: 200 }, 150);
    expect(r.b.x).toBeCloseTo(500);
    expect(r.progress).toBe(0);
  });

  it('抓左端往左拉也可以', () => {
    const r = stretchChoice(home, 'a', { x: -50, y: 200 }, 150);
    expect(r.a.x).toBeCloseTo(-50);
    expect(r.b).toEqual({ x: 500, y: 200 });
    expect(r.progress).toBe(1);
  });
});
