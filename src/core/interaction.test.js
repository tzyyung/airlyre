import { describe, it, expect } from 'vitest';
import { fingerRatio, FINGERS } from './fingers.js';
import { pickTarget, applyDrag, isOffscreen } from './editor.js';
import { Plucker } from './plucker.js';

// 手腕在原點、手指往上（y 負方向）伸展的簡化手部
function hand({ curled = [] } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  const cols = { index: -30, middle: -10, ring: 10, pinky: 30 };
  for (const f of FINGERS) {
    const x = cols[f.name];
    lm[f.mcp] = { x, y: -90 };
    lm[f.pip] = { x, y: -130 };
    lm[f.tip] = curled.includes(f.name) ? { x, y: -70 } : { x, y: -190 };
  }
  return lm;
}

describe('fingerRatio', () => {
  // 伸直判斷由 FingerFSM 決定（伸直 > 1.2、收起 < 1.05），這裡只確認比例本身
  it('伸直的手指比例大於 1.2，收起的小於 1.05', () => {
    const lm = hand({ curled: ['middle'] });
    const r = Object.fromEntries(FINGERS.map((f) => [f.name, fingerRatio(lm, f)]));
    expect(r.index).toBeGreaterThan(1.2);
    expect(r.middle).toBeLessThan(1.05);
  });

  it('與手離鏡頭遠近無關', () => {
    const lm = hand({ curled: ['ring'] });
    const big = lm.map((p) => ({ x: p.x * 3, y: p.y * 3 }));
    for (const f of FINGERS) expect(fingerRatio(big, f)).toBeCloseTo(fingerRatio(lm, f));
  });
});

describe('editor', () => {
  const strings = [{ id: 7, a: { x: 100, y: 100 }, b: { x: 500, y: 100 } }];
  const radii = { end: 30, body: 20 };

  it('靠近端點時抓端點', () => {
    expect(pickTarget({ x: 110, y: 90 }, strings, radii)).toMatchObject({ stringId: 7, part: 'a' });
    expect(pickTarget({ x: 495, y: 115 }, strings, radii)).toMatchObject({ stringId: 7, part: 'b' });
  });

  it('靠近弦身時抓整條弦', () => {
    expect(pickTarget({ x: 300, y: 112 }, strings, radii)).toMatchObject({ stringId: 7, part: 'body' });
  });

  it('離弦太遠時什麼都不抓', () => {
    expect(pickTarget({ x: 300, y: 200 }, strings, radii)).toBeNull();
  });

  it('拖曳端點只動該端，拖曳弦身整條平移', () => {
    const s = { id: 1, a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
    const end = pickTarget({ x: 98, y: 2 }, [s], radii);
    applyDrag(s, end, { x: 150, y: 50 });
    expect(s.a).toEqual({ x: 0, y: 0 });
    expect(s.b).toEqual({ x: 152, y: 48 }); // 保持抓取時的偏移
    const body = pickTarget({ x: 50, y: 20 }, [s], radii);
    applyDrag(s, body, { x: 60, y: 30 });
    expect(s.a).toEqual({ x: 10, y: 10 });
    expect(s.b).toEqual({ x: 162, y: 58 });
  });

  it('弦的中點拖出畫面邊緣視為要刪除', () => {
    const W = 1000, H = 600;
    expect(isOffscreen({ a: { x: -100, y: 300 }, b: { x: 20, y: 300 } }, W, H, 0.03)).toBe(true);
    expect(isOffscreen({ a: { x: 100, y: 300 }, b: { x: 300, y: 300 } }, W, H, 0.03)).toBe(false);
  });
});

describe('Plucker 靈敏度與診斷', () => {
  const string = { id: 1, a: { x: 0, y: 100 }, b: { x: 200, y: 100 } };

  it('力度有下限，輕撥也聽得到', () => {
    const pl = new Plucker({ minSpeed: 0, rearmDistance: 0, fullSpeed: 2000, minVelocity: 0.35 });
    pl.update('t', { x: 50, y: 99 }, 0, [string]);
    const [ev] = pl.update('t', { x: 50, y: 101 }, 33, [string]);
    expect(ev.velocity).toBeGreaterThanOrEqual(0.35);
  });

  it('稍微超出弦端一點也算撥到', () => {
    const pl = new Plucker({ minSpeed: 0, rearmDistance: 0, endMargin: 0.05 });
    pl.update('t', { x: 205, y: 80 }, 0, [string]);
    expect(pl.update('t', { x: 205, y: 120 }, 16, [string])).toHaveLength(1);
  });

  it('記錄被擋掉的原因', () => {
    const pl = new Plucker({ minSpeed: 150, rearmDistance: 0, maxGapMs: 150 });
    pl.update('t', { x: 50, y: 99 }, 0, [string]);
    pl.update('t', { x: 50, y: 101 }, 33, [string]); // 太慢
    pl.update('t', { x: 50, y: 140 }, 60, [string]); // 同一側，沒穿過
    pl.update('t', { x: 50, y: 60 }, 400, [string]); // 穿過，但間隔太久
    expect(pl.stats.slow).toBe(1);
    expect(pl.stats.gap).toBe(1);
    expect(pl.stats.hit).toBe(0);
  });
});
