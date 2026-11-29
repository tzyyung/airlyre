import { describe, it, expect } from 'vitest';
import { isFist, isFistMetrics } from './gesture.js';
import { FINGERS } from './fingers.js';

// 手腕在原點、手指往上的簡化手部；curled 的手指指尖折回掌心
// thumb：'folded' 大拇指橫壓在手指上（握拳）；'out' 大拇指往外伸（比讚）
function hand(curled, thumb = 'folded') {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  const cols = { index: -30, middle: -10, ring: 10, pinky: 30 };
  for (const f of FINGERS) {
    const x = cols[f.name];
    lm[f.mcp] = { x, y: -90 };
    lm[f.pip] = { x, y: -130 };
    lm[f.tip] = curled.includes(f.name) ? { x, y: -80 } : { x, y: -190 };
  }
  if (thumb === 'folded') {
    lm[3] = { x: -45, y: -60 };
    lm[4] = { x: -15, y: -85 }; // 指尖往小指那側壓
  } else {
    lm[3] = { x: -50, y: -70 };
    lm[4] = { x: -60, y: -120 }; // 指尖往外、往上伸
  }
  return lm;
}
const ALL = ['index', 'middle', 'ring', 'pinky'];

describe('isFist', () => {
  it('四指都收起來才算握拳', () => {
    expect(isFist(hand(ALL))).toBe(true);
    expect(isFist(hand(['middle', 'ring', 'pinky']))).toBe(false); // 食指伸出
    expect(isFist(hand([]))).toBe(false);
  });

  it('捏住時食指彎向拇指（離掌心遠），不算握拳', () => {
    const lm = hand(ALL);
    lm[8] = { x: -60, y: -110 }; // 食指尖伸向拇指，仍比第二指節靠近手腕
    lm[4] = { x: -62, y: -108 };
    expect(isFist(lm)).toBe(false);
  });

  it('比讚（四指收起、大拇指伸出）不算握拳', () => {
    expect(isFist(hand(ALL, 'out'))).toBe(false);
  });

  it('與手離鏡頭遠近無關', () => {
    const big = hand(ALL).map((p) => ({ x: p.x * 4, y: p.y * 4 }));
    expect(isFist(big)).toBe(true);
  });
});

// 實測資料（2026-11-29 使用者回報「握緊一點就不會觸發」時記錄）
// curl：食指、中指、無名指、小指；ip：食指尖到掌心 ÷ 手掌長度
// 當時還沒記錄大拇指，thumbCurl 固定填「收起」的 0.8，只用來驗證四指與食指的條件
describe('isFistMetrics：實測資料', () => {
  const fists = [
    { curl: [0.68, 0.66, 0.62, 0.69], indexPalm: 0.38, thumbCurl: 0.8 }, // 一般握拳
    { curl: [0.64, 0.53, 0.48, 0.57], indexPalm: 0.48, thumbCurl: 0.8 }, // 握緊：舊門檻 0.45 判不到
    { curl: [0.65, 0.53, 0.48, 0.57], indexPalm: 0.5, thumbCurl: 0.8 },
    { curl: [0.69, 0.62, 0.59, 0.67], indexPalm: 0.58, thumbCurl: 0.8 },
    { curl: [0.75, 0.67, 0.6, 0.66], indexPalm: 0.67, thumbCurl: 0.8 },
  ];
  const pinches = [
    { curl: [1.05, 0.7, 0.61, 0.65], indexPalm: 0.96, thumbCurl: 0.8 }, // 捏住、其他三指收起
    { curl: [1.03, 0.67, 0.6, 0.64], indexPalm: 0.95, thumbCurl: 0.8 },
    { curl: [0.92, 0.82, 0.83, 0.94], indexPalm: 0.63, thumbCurl: 0.8 },
    { curl: [0.85, 0.65, 0.57, 0.71], indexPalm: 1.04, thumbCurl: 0.8 },
    { curl: [0.71, 0.62, 0.57, 0.7], indexPalm: 0.82, thumbCurl: 0.8 },
  ];
  it('握拳（含握緊）都判定為握拳', () => {
    for (const m of fists) expect([m, isFistMetrics(m)]).toEqual([m, true]);
  });
  it('捏住（即使其他三指收起）都不算握拳', () => {
    for (const m of pinches) expect([m, isFistMetrics(m)]).toEqual([m, false]);
  });
});

// 實測資料（2026-11-29 使用者回報「側握拳不會觸發，只能正握拳」時的記錄）
// 被大拇指條件（當時門檻 1.0）擋掉的幀，大拇指比例集中在 1.00–1.10
describe('isFistMetrics：側握拳實測資料', () => {
  const sideFists = [
    { curl: [0.72, 0.63, 0.62, 0.68], indexPalm: 0.43, thumbCurl: 1.09 },
    { curl: [0.69, 0.62, 0.61, 0.67], indexPalm: 0.43, thumbCurl: 1.08 },
    { curl: [0.72, 0.62, 0.6, 0.66], indexPalm: 0.46, thumbCurl: 1.09 },
    { curl: [0.71, 0.64, 0.61, 0.68], indexPalm: 0.41, thumbCurl: 1.03 },
  ];
  it('側握拳判定為握拳', () => {
    for (const m of sideFists) expect([m, isFistMetrics(m)]).toEqual([m, true]);
  });
});
