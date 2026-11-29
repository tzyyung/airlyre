import { describe, it, expect } from 'vitest';
import { findHeads } from './maskHeads.js';

const W = 160, H = 90;
// 畫一個人：圓頭＋寬的身體（像素座標）
function person(on, { cx, top, headR, bodyW, neck = 0 }) {
  const neckTop = top + 2 * headR - 1, bodyTop = neckTop + neck;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inHead = (x - cx) ** 2 + (y - (top + headR)) ** 2 <= headR ** 2;
    const inNeck = y >= neckTop && y < bodyTop && Math.abs(x - cx) <= headR * 0.6;
    const inBody = y >= bodyTop && Math.abs(x - cx) <= bodyW / 2;
    if (inHead || inNeck || inBody) on[y * W + x] = 1;
  }
}
const blank = () => new Uint8Array(W * H);

describe('findHeads：從人像輪廓找沒偵測到臉的人的頭', () => {
  it('一個人：頭的位置和大小大致正確（肩膀不算進頭）', () => {
    const on = blank();
    person(on, { cx: 100, top: 40, headR: 6, bodyW: 34 });
    const [hd] = findHeads(on, W, H);
    expect(hd.x * W).toBeCloseTo(100.5, 0);
    expect(hd.y * H).toBeGreaterThan(40);
    expect(hd.y * H).toBeLessThan(40 + 12);
    expect(hd.width * W).toBeLessThan(16);
    expect(hd.width * W).toBeGreaterThan(9);
  });

  it('兩個人、其中一個已偵測到臉：只回傳另一個', () => {
    const on = blank();
    person(on, { cx: 40, top: 10, headR: 12, bodyW: 60 });
    person(on, { cx: 125, top: 50, headR: 6, bodyW: 30 });
    const heads = findHeads(on, W, H, { faces: [{ x: 40 / W, y: 22 / H }] });
    expect(heads).toHaveLength(1);
    expect(heads[0].x * W).toBeCloseTo(125.5, 0);
  });

  it('臉的中心落在輪廓邊緣外一點點也算有臉', () => {
    const on = blank();
    person(on, { cx: 80, top: 20, headR: 8, bodyW: 40 });
    expect(findHeads(on, W, H, { faces: [{ x: 80 / W, y: 18.5 / H }] })).toHaveLength(0);
  });

  it('太小的雜點不算人', () => {
    const on = blank();
    for (let y = 10; y < 13; y++) for (let x = 10; x < 13; x++) on[y * W + x] = 1;
    expect(findHeads(on, W, H)).toHaveLength(0);
  });

  it('舉過頭的細前臂跳過；比較寬的手掌要先扣掉（追蹤得到的手），頭才不會跑到手上', () => {
    const on = blank();
    person(on, { cx: 80, top: 40, headR: 6, bodyW: 34 });
    for (let y = 22; y < 52; y++) for (let x = 95; x < 98; x++) on[y * W + x] = 1; // 舉起的前臂連到身體
    expect(findHeads(on, W, H)[0].y * H).toBeGreaterThan(40); // 前臂細，跳過
    for (let y = 12; y < 24; y++) for (let x = 91; x < 102; x++) on[y * W + x] = 1; // 手掌
    expect(findHeads(on, W, H)).toHaveLength(0); // 手掌夠寬、下面是細手臂不是肩膀：沒扣掉的話這個人蓋不到（已知限制）
    const fixed = findHeads(on, W, H, { exclude: [{ x0: 90 / W, y0: 11 / H, x1: 103 / W, y1: 25 / H }] });
    expect(fixed[0].y * H).toBeGreaterThan(40);
  });
  it('有脖子的人也找得到頭（肩膀在頭下面不遠處）', () => {
    const on = blank();
    person(on, { cx: 80, top: 30, headR: 7, bodyW: 40, neck: 4 });
    const [hd] = findHeads(on, W, H);
    expect(hd.y * H).toBeGreaterThan(30);
    expect(hd.y * H).toBeLessThan(46);
  });

  it('只有腳在畫面裡（使用者回報：腳變狗頭）：細長、下面沒有肩膀，不算頭', () => {
    const on = blank();
    // 立起來的腳掌＋小腿（寬 9、高 40），最下面接一段橫的大腿（實際截圖的樣子）
    for (let y = 30; y < 70; y++) for (let x = 60; x < 69; x++) on[y * W + x] = 1;
    for (let y = 70; y < 80; y++) for (let x = 20; x < 69; x++) on[y * W + x] = 1;
    expect(findHeads(on, W, H)).toHaveLength(0);
  });

  it('頭下面沒有身體（只有一顆圓形）也不算：分不出是頭還是別的東西', () => {
    const on = blank();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - 80) ** 2 + (y - 40) ** 2 <= 64) on[y * W + x] = 1;
    expect(findHeads(on, W, H)).toHaveLength(0);
  });
});
