import { describe, it, expect } from 'vitest';
import { FingerFSM } from './fingerFsm.js';

describe('FingerFSM：每根手指能不能撥弦', () => {
  const opts = { extendAt: 1.2, curlAt: 1.05, extendMs: 50 };

  it('伸直要持續 50ms 才算', () => {
    const f = new FingerFSM(opts);
    expect(f.update(1.4, 0)).toBe('curled');
    expect(f.update(1.4, 30)).toBe('curled');
    expect(f.update(1.4, 50)).toBe('extended');
  });

  it('收起立即生效', () => {
    const f = new FingerFSM(opts);
    f.update(1.4, 0);
    f.update(1.4, 50);
    expect(f.update(0.9, 66)).toBe('curled');
  });

  it('在兩個門檻之間維持原狀態，不會來回跳', () => {
    const f = new FingerFSM(opts);
    f.update(1.4, 0);
    f.update(1.4, 50);
    expect(f.update(1.1, 66)).toBe('extended');
    expect(f.update(1.15, 82)).toBe('extended');
    f.update(1.0, 98);
    expect(f.update(1.15, 200)).toBe('curled');
  });

  it('伸直途中又縮回，要重新計時', () => {
    const f = new FingerFSM(opts);
    f.update(1.4, 0);
    f.update(1.0, 30);
    f.update(1.4, 40);
    expect(f.update(1.4, 80)).toBe('curled');
    expect(f.update(1.4, 90)).toBe('extended');
  });
});
