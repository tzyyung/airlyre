import { describe, it, expect } from 'vitest';
import { VIEWS, drawsCameraImage, maskToRGBA, PoseSmoother, puppetFacesToDraw } from './view.js';
import { normalizeSettings, DEFAULT_SETTINGS } from './settings.js';

describe('畫面模式與隱私', () => {
  it('「鏡頭」一定畫影像；「玩偶」偵測到過臉（有玩偶頭可以蓋）才畫；其他一律不畫', () => {
    expect(Object.keys(VIEWS).sort()).toEqual(['camera', 'hands', 'puppet', 'scenery', 'silhouette']);
    for (const faceTracked of [true, false]) {
      expect(drawsCameraImage('camera', faceTracked)).toBe(true);
      expect(drawsCameraImage('puppet', faceTracked)).toBe(faceTracked);
      expect(drawsCameraImage('silhouette', faceTracked)).toBe(false);
      expect(drawsCameraImage('hands', faceTracked)).toBe(false);
      // 風景：不畫鏡頭影像，房間不會出現
      expect(drawsCameraImage('scenery', faceTracked)).toBe(false);
    }
  });

  it('不認得的模式當成不畫影像（保守）', () => {
    expect(drawsCameraImage('nope')).toBe(false);
    expect(drawsCameraImage(undefined)).toBe(false);
  });

  it('預設不露臉；設定讀回時驗證畫面模式', () => {
    expect(drawsCameraImage(DEFAULT_SETTINGS.view)).toBe(false);
    expect(normalizeSettings({ view: 'puppet' }).view).toBe('puppet');
    expect(normalizeSettings({ view: 'xx' }).view).toBe(DEFAULT_SETTINGS.view);
  });
});

describe('maskToRGBA：人像遮罩轉成單色剪影', () => {
  it('信心值決定透明度，顏色固定', () => {
    const out = maskToRGBA(new Float32Array([0, 0.5, 1]), [10, 20, 30]);
    expect([...out]).toEqual([10, 20, 30, 0, 10, 20, 30, 128, 10, 20, 30, 255]);
  });

  it('可以重複使用同一塊記憶體', () => {
    const buf = new Uint8ClampedArray(8);
    const out = maskToRGBA(new Float32Array([1, 0]), [1, 2, 3], buf);
    expect(out).toBe(buf);
  });
});

describe('PoseSmoother：玩偶頭不抖動', () => {
  const pose = (cx, angle = 0) => ({ cx, cy: 300, r: 120, angle });

  it('靜止時的偵測雜訊（±6px）被壓到很小', () => {
    const sm = new PoseSmoother();
    let out;
    for (let i = 0; i < 90; i++) out = sm.update(pose(500 + (i % 2 ? 6 : -6)), i / 30);
    expect(Math.abs(out.cx - 500)).toBeLessThan(1.5);
  });

  it('真的移動時跟得上（不會一直落後）', () => {
    const sm = new PoseSmoother();
    let out;
    for (let i = 0; i <= 30; i++) out = sm.update(pose(500 + i * 10), i / 30); // 每秒 300px
    expect(800 - out.cx).toBeLessThan(40);
  });

  it('角度跨過 ±π 時不會繞一大圈', () => {
    const sm = new PoseSmoother();
    sm.update(pose(500, Math.PI - 0.05), 0);
    const out = sm.update(pose(500, -Math.PI + 0.05), 1 / 30);
    expect(Math.abs(Math.cos(out.angle) - Math.cos(Math.PI))).toBeLessThan(0.01);
  });

  it('reset 後直接採用新位置', () => {
    const sm = new PoseSmoother();
    sm.update(pose(100), 0);
    sm.reset();
    expect(sm.update(pose(900), 1).cx).toBe(900);
  });
});

describe('多張臉時哪些要蓋小熊', () => {
  const me = { cx: 500, cy: 300, r: 180 };
  const handBox = { x0: 900, y0: 200, x1: 1200, y1: 600 };

  it('手背被誤認成臉（中心在手的範圍裡）：不蓋（使用者截圖：手背上多了一隻小熊）', () => {
    const handAsFace = { cx: 1050, cy: 400, r: 120 };
    expect(puppetFacesToDraw([me, handAsFace], [handBox])).toEqual([0]);
  });

  it('手經過自己臉前面：最大的那張臉照樣蓋（不能讓臉露出來）', () => {
    expect(puppetFacesToDraw([me], [{ x0: 400, y0: 200, x1: 700, y1: 500 }])).toEqual([0]);
  });

  it('第二個人入鏡（不在手的範圍裡）：兩張都蓋', () => {
    expect(puppetFacesToDraw([me, { cx: 1300, cy: 300, r: 140 }], [handBox])).toEqual([0, 1]);
  });
});
