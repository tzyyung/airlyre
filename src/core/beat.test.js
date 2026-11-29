import { describe, it, expect } from 'vitest';
import { quantize, clicksBetween, slotSec, LoopRecorder, LOOP_SLOTS } from './beat.js';

const bpm = 120; // 一格（八分音符）0.25 秒

describe('節拍量化：聲音對齊到半拍，只往後不往前', () => {
  it('剛好在格子上（晚 0.03 秒）：馬上發聲', () => {
    expect(quantize(10.53, { start: 10, bpm })).toEqual({ at: 10.53, slot: 2 });
  });
  it('沒對準：延到下一格', () => {
    const q = quantize(10.6, { start: 10, bpm });
    expect(q.slot).toBe(3);
    expect(q.at).toBeCloseTo(10.75);
  });
  it('發聲時間永遠不早於動作', () => {
    for (let t = 10; t < 12; t += 0.013) expect(quantize(t, { start: 10, bpm }).at).toBeGreaterThanOrEqual(t);
  });
  it('一格的長度：120 拍時半拍 0.25 秒', () => expect(slotSec(120)).toBeCloseTo(0.25));
});

describe('節拍聲：每拍一聲，每小節第一拍重', () => {
  it('第 0–16 格：8 聲，第 0、8 格是重拍', () => {
    const c = clicksBetween(0, 16);
    expect(c.map((x) => x.slot)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
    expect(c.filter((x) => x.accent).map((x) => x.slot)).toEqual([0, 8]);
  });
});

describe('循環錄音', () => {
  it('按下後從下一小節開始錄 2 小節，錄完一直重播', () => {
    const r = new LoopRecorder();
    r.arm(3);                 // 第 3 格按下 → 第 8 格（下一小節）開始錄
    r.tick(5);
    expect(r.state).toBe('armed');
    r.record(5, 'early');     // 還沒開始錄：不記
    r.tick(8);
    expect(r.state).toBe('recording');
    r.record(8, 'a');
    r.record(13, 'b');
    expect(r.bar(17)).toBe(2);
    r.tick(8 + LOOP_SLOTS);
    expect(r.state).toBe('idle');
    // 下一輪：第 24 格是 a、第 29 格是 b
    expect(r.due(24, 32).map((x) => [x.slot, x.note])).toEqual([[24, 'a'], [29, 'b']]);
  });

  it('再錄一層會疊上去，對齊第一層的起點', () => {
    const r = new LoopRecorder();
    r.arm(0); r.tick(8); r.record(8, 'a'); r.tick(24);
    r.arm(30);                // 下一小節是第 32 格（和第一層差 24 格，不是 16 的倍數）
    r.tick(32); r.record(34, 'b'); r.tick(48);
    // 每一層都照實際錄下的位置重播：a 在第 8 格錄的 → 第 40 格；b 在第 34 格錄的 → 第 50 格
    expect(r.due(40, 56).map((x) => [x.slot, x.note])).toEqual([[40, 'a'], [50, 'b']]);
  });

  it('沒撥任何音的一層不留下；清除後全部歸零', () => {
    const r = new LoopRecorder();
    r.arm(0); r.tick(8); r.tick(24);
    expect(r.layers).toHaveLength(0);
    r.arm(24); r.tick(32); r.record(33, 'x'); r.tick(48);
    expect(r.layers).toHaveLength(1);
    r.clear();
    expect(r.due(0, 64)).toEqual([]);
  });
});

describe('循環錄音：排程提前時，第一輪重播不能少掉開頭的音', () => {
  it('錄音還沒結束（還在 recording），就排到下一輪開頭的格子：也要播出剛錄的音', () => {
    const r = new LoopRecorder();
    r.arm(0); r.tick(8); r.record(8, 'first'); r.tick(23); // 錄音範圍是第 8–23 格，現在第 23 格
    expect(r.state).toBe('recording');
    expect(r.due(24, 25).map((x) => x.note)).toEqual(['first']);
  });
});
