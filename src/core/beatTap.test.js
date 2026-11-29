import { describe, it, expect } from 'vitest';
import { judgeBeats, calibrateOffset } from './beatTap.js';
import { beatTap } from './lessons/beatTap.js';

describe('跟著拍子撥：判定', () => {
  const targets = [0, 600, 1200, 1800];

  it('扣掉校正量出的延遲後判定：整體晚 150ms、延遲也是 150ms → 全部完美', () => {
    const r = judgeBeats(targets, targets.map((t) => t + 150), { offsetMs: 150 });
    expect(r).toMatchObject({ correct: true, perfect: 4, good: 0, miss: 0 });
  });

  it('沒扣延遲時同一段會被判成沒撥到（證明校正是必要的）', () => {
    expect(judgeBeats(targets, targets.map((t) => t + 150)).miss).toBe(4);
  });

  it('70ms 內完美、140ms 內不錯、超過算沒撥到；多撥的不會配到兩個目標', () => {
    const r = judgeBeats(targets, [20, 700, 1350, 1810, 1820]);
    expect(r).toMatchObject({ perfect: 2, good: 1, miss: 1, extra: 2 });
  });

  it('撥中 75% 以上才過關', () => {
    expect(judgeBeats(targets, [0, 600, 1200]).correct).toBe(true);
    expect(judgeBeats(targets, [0, 600]).correct).toBe(false);
  });
});

describe('延遲校正', () => {
  const clicks = [0, 667, 1333, 2000, 2667, 3333, 4000, 4667];

  it('取每一下與最近節拍聲差值的中位數（偶爾一下特別晚不影響）', () => {
    const taps = clicks.map((c, i) => c + (i === 3 ? 260 : 120));
    expect(calibrateOffset(clicks, taps)).toBe(120);
  });

  it('配到的太少（沒跟著撥）：回傳 null，要重做', () => {
    expect(calibrateOffset(clicks, [100, 800])).toBeNull();
  });
});

describe('跟著拍子撥：關卡', () => {
  it('目標拍在兩小節內；等級越高越快；預備拍時間包含一小節', () => {
    const ex = beatTap({ rng: () => 0.2 });
    const q1 = ex.newQuestion(1), q3 = ex.newQuestion(3);
    expect(q3.beatMs).toBeLessThan(q1.beatMs);
    for (const q of [q1, q3]) expect(Math.max(...q.beats)).toBeLessThan(8);
    expect(ex.promptMs(q1)).toBeGreaterThanOrEqual(4 * q1.beatMs);
    expect(ex.judge(q1, q1.targets).correct).toBe(true);
  });
});
