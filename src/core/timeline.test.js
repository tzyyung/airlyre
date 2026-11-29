import { describe, it, expect } from 'vitest';
import { timeToX, envelope, wavePoints, tapMarks } from './timeline.js';

describe('節奏時間軸', () => {
  it('時間對應到畫面位置', () => {
    expect(timeToX(500, 0, 1000, 100, 300)).toBe(200);
  });

  it('聲波：撥下去那一刻最大，之後變小；撥之前沒有聲音', () => {
    expect(envelope(-1, [0])).toBe(0);
    expect(envelope(0, [0])).toBe(1);
    expect(envelope(300, [0])).toBeLessThan(envelope(100, [0]));
  });

  it('聲波的點都在 -1..1 之間，而且涵蓋整段時間', () => {
    const pts = wavePoints([0, 500], 0, 1500);
    expect(pts[0].t).toBe(0);
    expect(pts.at(-1).t).toBe(1500);
    expect(pts.every((p) => Math.abs(p.y) <= 1)).toBe(true);
  });

  it('玩家撥的每一下：以第一下對齊，對準的是對、偏掉或多撥的是錯', () => {
    const marks = tapMarks([0, 600, 1200], [5000, 5610, 5900, 6500]);
    expect(marks.map((m) => m.ok)).toEqual([true, true, false, false]);
    expect(marks[1].t).toBe(610);
  });
});
