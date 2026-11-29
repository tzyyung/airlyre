import { describe, it, expect } from 'vitest';
import { timeToX, tapMarks } from './timeline.js';

describe('節奏時間軸', () => {
  it('時間對應到畫面位置', () => {
    expect(timeToX(500, 0, 1000, 100, 300)).toBe(200);
  });

  it('玩家撥的每一下：以第一下對齊，對準的是對、偏掉或多撥的是錯', () => {
    const marks = tapMarks([0, 600, 1200], [5000, 5610, 5900, 6500]);
    expect(marks.map((m) => m.ok)).toEqual([true, true, false, false]);
    expect(marks[1].t).toBe(610);
  });
});
