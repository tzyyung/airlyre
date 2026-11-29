import { describe, it, expect } from 'vitest';
import { judgeRhythm } from './rhythm.js';
import { rhythmEcho } from './lessons/rhythmEcho.js';

const pat = [0, 600, 900, 1200]; // 一拍、半拍、半拍

describe('節奏判定：只比相鄰兩下的間隔', () => {
  it('整段都晚 120ms（鏡頭與辨識延遲）也算對：延遲在算間隔時抵銷', () => {
    expect(judgeRhythm(pat, pat.map((t) => t + 120 + 5000)).correct).toBe(true);
  });

  it('人手的小誤差（每下 ±40ms）算對', () => {
    expect(judgeRhythm(pat, [0, 640, 880, 1230]).correct).toBe(true);
  });

  it('下數不對：提示撥了幾下、要撥幾下', () => {
    expect(judgeRhythm(pat, [0, 600, 900])).toMatchObject({ correct: false, hint: 'count', tapped: 3, need: 4 });
  });

  it('整段太快：提示趕拍；太慢：提示拖拍', () => {
    expect(judgeRhythm(pat, pat.map((t) => t * 0.7)).hint).toBe('rushing');
    expect(judgeRhythm(pat, pat.map((t) => t * 1.35)).hint).toBe('dragging');
  });

  it('總長差不多但節奏不一樣（把半拍、半拍撥成一拍、空一下）：節奏不對', () => {
    expect(judgeRhythm(pat, [0, 400, 800, 1200])).toMatchObject({ correct: false, hint: 'uneven' });
  });
});

describe('節奏回聲關卡', () => {
  it('每題的示範音和作答弦對得上，等級越高拍子越快', () => {
    const ex = rhythmEcho({ rng: () => 0.3 });
    const q1 = ex.newQuestion(1), q3 = ex.newQuestion(3);
    expect(q3.beatMs).toBeLessThan(q1.beatMs);
    expect(ex.promptNotes(q1).map((n) => n.at)).toEqual(q1.onsets);
    expect(ex.promptNotes(q1).every((n) => n.key === 'r')).toBe(true);
    expect(ex.layout(q1, 1000, 800).map((s) => s.key)).toEqual(['r']);
  });

  it('照題目撥就答對', () => {
    const ex = rhythmEcho({ rng: () => 0.5 });
    const q = ex.newQuestion(2);
    expect(ex.judge(q, q.onsets.map((t) => t + 3000)).correct).toBe(true);
  });

  it('連續兩題不會出一模一樣的節奏', () => {
    const ex = rhythmEcho({ rng: () => 0 });
    expect(ex.newQuestion(1).beats).not.toBe(ex.newQuestion(1).beats);
  });
});
