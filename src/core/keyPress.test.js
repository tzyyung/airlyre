import { describe, it, expect } from 'vitest';
import { KeyPressDetector, tipDrops } from './keyPress.js';
import PIANO from './fixtures/piano-left-2026-11-29.json';
import RIGHT5 from './fixtures/piano-right5-2026-11-29.json';
import { FIVE_TIPS } from './keyPress.js';

// fixture 每幀 [t, 第 0、5、8、9、12、13、16、17、20 點的 x, y]；還原成 21 點（其他點用不到，補 0）
const KEEP = [0, 5, 8, 9, 12, 13, 16, 17, 20];
function frames(step) {
  return PIANO.steps[step].map(([t, ...xy]) => {
    const lm = Array.from({ length: 21 }, () => [0, 0]);
    KEEP.forEach((k, i) => { lm[k] = [xy[2 * i], xy[2 * i + 1]]; });
    return { t, lm };
  });
}
const run = (step) => {
  const det = new KeyPressDetector();
  return frames(step).flatMap(({ t, lm }) => det.update(t, lm).pressed);
};

describe('tipDrops：指尖相對指根往下多少（手掌長為單位）', () => {
  it('指尖在指根下面是正的，上面是負的', () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
    lm[9] = { x: 0, y: -100 }; // 手掌長 100
    lm[5] = { x: 0, y: -100 }; lm[8] = { x: 0, y: -150 }; // 食指伸直朝上
    lm[13] = { x: 0, y: -100 }; lm[16] = { x: 0, y: -50 }; // 無名指彎下來
    const d = tipDrops(lm);
    expect(d[0]).toBeCloseTo(-0.5);
    expect(d[2]).toBeCloseTo(0.5);
  });
});

describe('KeyPressDetector：真手實測（左手，按鍵測試）', () => {
  const targets = { pianoLIndex: 0, pianoLMiddle: 1, pianoLRing: 2, pianoLPinky: 3 };

  it('每根手指按 4 下：大部分判成那根手指', () => {
    for (const [step, f] of Object.entries(targets)) {
      const got = run(step);
      const ok = got.filter((i) => i === f).length;
      expect([step, got.length >= 4, ok / got.length >= 0.6]).toEqual([step, true, true]);
    }
  });

  it('中指不會被其他手指帶動：全對', () => {
    const got = run('pianoLMiddle');
    expect(got.length).toBeGreaterThanOrEqual(4);
    expect(got.every((i) => i === 1)).toBe(true);
  });

  it('只比「哪根指尖最低」不行：小指最短、天生最低（這條規則存在的原因）', () => {
    const lowest = frames('pianoLMiddle').map(({ lm }) => {
      const ys = [8, 12, 16, 20].map((k) => lm[k][1]);
      return ys.indexOf(Math.max(...ys));
    });
    expect(lowest.filter((i) => i === 3).length / lowest.length).toBeGreaterThan(0.9);
  });

  it('放著不按：最多誤判 1 次', () => {
    expect(run('pianoLHover').length).toBeLessThanOrEqual(1);
  });

  it('按住不放只算一次：往下量回升到門檻一半以下才算放開', () => {
    const det = new KeyPressDetector({ windowMs: 200, threshold: 0.15 });
    const lm = (indexDrop) => {
      const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
      p[9] = { x: 0, y: -100 };
      for (const [mcp, tip] of [[5, 8], [9, 12], [13, 16], [17, 20]]) { p[mcp] = { x: 0, y: -100 }; p[tip] = { x: 0, y: -150 }; }
      p[8] = { x: 0, y: -150 + indexDrop * 100 };
      return p;
    };
    const presses = [];
    let t = 0;
    for (const d of [0, 0, 0.1, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0, 0, 0, 0, 0, 0, 0.3]) {
      presses.push(...det.update(t, lm(d)).pressed);
      t += 33;
    }
    expect(presses).toEqual([0, 0]); // 第一下按住很久只算一次；放開後再按算第二次
  });

  it('只看某一根（照譜練習）：旁邊的手指動得比較多也只算那一根；其他手指不算', () => {
    const lm = (drops) => {
      const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
      p[9] = { x: 0, y: -100 };
      [[5, 8], [9, 12], [13, 16], [17, 20]].forEach(([mcp, tip], i) => { p[mcp] = { x: 0, y: -100 }; p[tip] = { x: 0, y: -150 + drops[i] * 100 }; });
      return p;
    };
    // 按中指（1），無名指（2）跟著往下更多
    const frames = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0.2, 0.3, 0], [0, 0.25, 0.35, 0]];
    const all = new KeyPressDetector();
    const onlyMiddle = new KeyPressDetector();
    const a = [], b = [];
    frames.forEach((d, k) => { a.push(...all.update(k * 33, lm(d)).pressed); b.push(...onlyMiddle.update(k * 33, lm(d), { only: 1 }).pressed); });
    expect(a).toEqual([2]); // 不限定：判成動最多的無名指
    expect(b).toEqual([1]); // 只看中指：中指
  });
});

// 右手五指含拇指（空中鋼琴的五指位置、拇指判斷的依據）
describe('KeyPressDetector：真手實測（右手五指含拇指）', () => {
  const KEEP5 = [0, 2, 4, 5, 8, 9, 12, 13, 16, 17, 20];
  const run5 = (step) => {
    const det = new KeyPressDetector({ tips: FIVE_TIPS });
    return RIGHT5.steps[step].flatMap(([t, ...xy]) => {
      const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
      KEEP5.forEach((k, i) => { lm[k] = { x: xy[2 * i], y: xy[2 * i + 1] }; });
      return det.update(t, lm).pressed;
    });
  };
  const share = (got, f) => got.filter((x) => x === f).length / got.length;

  it('拇指判斷得到：拇指那一步大部分判成拇指', () => {
    const got = run5('pianoR5Thumb');
    expect(got.length).toBeGreaterThanOrEqual(4);
    expect(share(got, 0)).toBeGreaterThanOrEqual(0.7);
  });

  it('無名指、小指那兩步大部分判對', () => {
    expect(share(run5('pianoR5Ring'), 3)).toBeGreaterThanOrEqual(0.6);
    expect(share(run5('pianoR5Pinky'), 4)).toBeGreaterThanOrEqual(0.6);
  });

  it('五指輪流（拇指到小指）：至少完整出現兩輪', () => {
    const seq = run5('pianoR5Seq').join('');
    expect(seq.split('01234').length - 1).toBeGreaterThanOrEqual(2);
  });
});
