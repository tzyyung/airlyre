import { describe, it, expect } from 'vitest';
import { rhythmToNotation } from './notation.js';
import { rhythmEcho } from './lessons/rhythmEcho.js';

const brief = (ev) => ev.map((e) => (e.type === 'note' ? e.value : `r${e.value}`)).join(' ');

describe('節奏譜：把節奏轉成音符與休止符', () => {
  it('四拍各一下：四個四分音符，唱名 ta', () => {
    const n = rhythmToNotation([0, 1, 2, 3]);
    expect(brief(n)).toBe('q q q q');
    expect(n.every((e) => e.syllable === 'ta')).toBe(true);
  });

  it('第 0、2、3 拍：四分音符、四分休止符、四分、四分', () => {
    expect(brief(rhythmToNotation([0, 2, 3]))).toBe('q rq q q');
  });

  it('半拍：八分音符，唱名 ti', () => {
    const n = rhythmToNotation([0, 0.5, 1, 2]);
    expect(brief(n)).toBe('8 8 q q rq');
    expect(n[0].syllable).toBe('ti');
  });

  it('附點八分＋十六分（tim、ri）', () => {
    expect(brief(rhythmToNotation([0, 0.75, 1, 2]))).toBe('8. 16 q q rq');
  });

  it('切分：第 0、1.5 拍 → 四分、八分休止符、八分', () => {
    expect(brief(rhythmToNotation([0, 1.5, 2, 3]))).toBe('q r8 8 q q');
  });

  it('每一段加起來剛好一個小節（4 拍），音符與休止符不重疊', () => {
    const ex = rhythmEcho({ rng: Math.random });
    for (let lv = 1; lv <= 3; lv++) for (let i = 0; i < 20; i++) {
      const n = rhythmToNotation(ex.newQuestion(lv).beats);
      expect(n.reduce((s, e) => s + e.beats, 0)).toBeCloseTo(4);
      n.forEach((e, k) => { if (k) expect(e.start).toBeCloseTo(n[k - 1].start + n[k - 1].beats); });
    }
  });
});
