import { describe, it, expect } from 'vitest';
import { ridge, SCENERY } from './scenery.js';

describe('風景背景', () => {
  it('同樣的尺寸每次畫出一樣的山（視窗不變就不用重畫）', () => {
    expect(ridge(1440, 785, SCENERY.layers[0])).toEqual(ridge(1440, 785, SCENERY.layers[0]));
  });

  it('山從畫面左邊延伸到右邊，而且都在畫面下半部（不擋住上方的弦）', () => {
    for (const layer of SCENERY.layers) {
      const pts = ridge(1440, 785, layer);
      expect(pts[0][0]).toBe(0);
      expect(pts.at(-1)[0]).toBe(1440);
      expect(Math.min(...pts.map(([, y]) => y))).toBeGreaterThan(785 * 0.45);
    }
  });
});
