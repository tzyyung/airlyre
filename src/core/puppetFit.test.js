import { describe, it, expect } from 'vitest';
import { fitPuppet, FACE_POINTS, HEAD_SCALE, EYE_OFFSET } from './puppetFit.js';

// 畫面座標的臉：兩眼、兩頰（只用這幾點決定小熊頭）
const face = ({ eyeL, eyeR, sideL, sideR }) => ({ eyeL, eyeR, sideL, sideR });

describe('fitPuppet：依頭的比例決定小熊頭（不壓扁、不為了蓋頭髮而放大）', () => {
  it('使用者標示的目標大小（2026-11-29 截圖上的藍圈）', () => {
    // 截圖量到：兩眼 (475,535)(706,527)、兩頰 (335,613)(885,598)
    // 使用者畫的藍圈：上緣約 245、下緣約 855、左緣約 310、右緣約 855、中心約 (583,550)
    const p = fitPuppet(face({ eyeL: { x: 475, y: 535 }, eyeR: { x: 706, y: 527 }, sideL: { x: 335, y: 613 }, sideR: { x: 885, y: 598 } }));
    expect(Math.abs(p.cx - 583)).toBeLessThan(15);
    expect(Math.abs(p.cy - 550)).toBeLessThan(15);
    expect(Math.abs(p.cy - p.r - 245)).toBeLessThan(25); // 上緣
    expect(Math.abs(p.cy + p.r - 855)).toBeLessThan(25); // 下緣
    expect(Math.abs(p.cx - p.r - 310)).toBeLessThan(25); // 左緣
  });

  it('只有一個半徑（形狀不變形），大小跟著臉寬', () => {
    const a = fitPuppet(face({ eyeL: { x: 450, y: 400 }, eyeR: { x: 550, y: 400 }, sideL: { x: 380, y: 450 }, sideR: { x: 620, y: 450 } }));
    expect(Object.keys(a).sort()).toEqual(['angle', 'cx', 'cy', 'r']);
    expect(a.r).toBeCloseTo(240 * HEAD_SCALE);
    const b = fitPuppet(face({ eyeL: { x: 450, y: 400 }, eyeR: { x: 550, y: 400 }, sideL: { x: 260, y: 450 }, sideR: { x: 740, y: 450 } }));
    expect(b.r).toBeCloseTo(2 * a.r);
  });

  it('中心在兩眼中點往下巴方向移一點', () => {
    const p = fitPuppet(face({ eyeL: { x: 450, y: 400 }, eyeR: { x: 550, y: 400 }, sideL: { x: 380, y: 450 }, sideR: { x: 620, y: 450 } }));
    expect(p.cx).toBeCloseTo(500);
    expect(p.cy).toBeCloseTo(400 + EYE_OFFSET * p.r);
    expect(p.angle).toBeCloseTo(0);
  });

  it('頭歪時：角度跟著兩眼，中心沿著歪的方向往下移', () => {
    const th = 0.3;
    const rot = (x, y) => ({ x: 500 + Math.cos(th) * (x - 500) - Math.sin(th) * (y - 400), y: 400 + Math.sin(th) * (x - 500) + Math.cos(th) * (y - 400) });
    const p = fitPuppet(face({ eyeL: rot(450, 400), eyeR: rot(550, 400), sideL: rot(380, 450), sideR: rot(620, 450) }));
    expect(p.angle).toBeCloseTo(th);
    const expected = rot(500, 400 + EYE_OFFSET * p.r);
    expect(p.cx).toBeCloseTo(expected.x);
    expect(p.cy).toBeCloseTo(expected.y);
  });

  it('列出要從 478 個關鍵點取用的點（給追蹤器用）', () => {
    expect(Object.keys(FACE_POINTS).sort()).toEqual(['eyeA', 'eyeB', 'sideA', 'sideB']);
  });
});
