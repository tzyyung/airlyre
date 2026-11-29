import { describe, it, expect } from 'vitest';
import { othersMask } from './othersMask.js';

const W = 80, H = 45;
const rect = (a, x0, y0, x1, y1, v = 255) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * W + x] = v; };
const count = (keep) => keep.reduce((s, v) => s + v, 0);

describe('othersMask：沒有小熊頭的人塗成剪影（使用者選的）', () => {
  it('兩個人，前面的人有偵測到臉：只塗另一個人', () => {
    const a = new Uint8Array(W * H);
    rect(a, 5, 5, 35, 45);   // 前面的人
    rect(a, 60, 30, 70, 45); // 後面低頭的人（臉偵測不到）
    const keep = othersMask(a, W, H, [{ x: 20 / W, y: 15 / H }]);
    expect(keep[35 * W + 65]).toBe(1);
    expect(keep[20 * W + 20]).toBe(0);
    expect(count(keep)).toBe(10 * 15);
  });

  it('沒有偵測到任何臉：每個人都塗（例如只露出腳，也一起塗掉）', () => {
    const a = new Uint8Array(W * H);
    rect(a, 5, 5, 35, 45);
    rect(a, 60, 30, 70, 45);
    expect(count(othersMask(a, W, H, []))).toBe(30 * 40 + 10 * 15);
  });

  it('臉的中心剛好落在遮罩縫上（差 2 像素內）：仍算那個人有臉', () => {
    const a = new Uint8Array(W * H);
    rect(a, 10, 10, 30, 40);
    expect(count(othersMask(a, W, H, [{ x: 20 / W, y: 8.5 / H }]))).toBe(0);
  });

  it('不夠像人的像素（低於門檻）與太小的雜點不塗', () => {
    const a = new Uint8Array(W * H);
    rect(a, 10, 10, 40, 40, 100); // 半透明：不算人
    rect(a, 60, 5, 62, 7);        // 2×2 雜點
    expect(count(othersMask(a, W, H, []))).toBe(0);
  });

  it('已知限制：兩個人連在一起時是同一塊，有臉的那個人在，整塊都不塗', () => {
    const a = new Uint8Array(W * H);
    rect(a, 5, 5, 35, 45);
    rect(a, 35, 30, 50, 45); // 貼著前面的人
    expect(count(othersMask(a, W, H, [{ x: 20 / W, y: 15 / H }]))).toBe(0);
  });
});
