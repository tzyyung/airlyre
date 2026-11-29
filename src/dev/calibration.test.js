import { existsSync } from 'node:fs';
import { poseSvg } from './poseIcon.js';
import { describe, it, expect } from 'vitest';
import { Calibration, CALIBRATION_STEPS, PINCH_TEST_STEPS, FINGER_TEST_STEPS } from './calibration.js';

describe('Calibration', () => {
  const steps = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }];
  it('依序準備、記錄，結束後 done', () => {
    const c = new Calibration({ steps, prepMs: 100, recMs: 200 });
    expect(c.status(0)).toBeNull();
    c.start(1000);
    expect(c.status(1050)).toMatchObject({ phase: 'prep', step: { id: 'a' } });
    expect(c.status(1150)).toMatchObject({ phase: 'rec', step: { id: 'a' } });
    expect(c.status(1350)).toMatchObject({ phase: 'prep', step: { id: 'b' } });
    expect(c.status(1450)).toMatchObject({ phase: 'rec', step: { id: 'b' } });
    expect(c.status(1700)).toEqual({ phase: 'done' });
  });

  it('只在記錄階段收資料，並標上手勢名稱', () => {
    const c = new Calibration({ steps, prepMs: 100, recMs: 200 });
    c.start(0);
    c.record(50, { x: 1 });
    c.record(150, { x: 2 });
    c.record(450, { x: 3 });
    c.record(900, { x: 4 });
    expect(c.data).toEqual([{ label: 'a', x: 2 }, { label: 'b', x: 3 }]);
  });

  it('開始時間在未來：倒數期間算第一步的準備，不會出錯', () => {
    const c = new Calibration({ steps, prepMs: 100, recMs: 200 });
    c.start(1000);
    expect(c.status(500)).toMatchObject({ phase: 'prep', step: { id: 'a' }, remainingMs: 600 });
    c.record(600, { x: 1 });
    expect(c.data).toEqual([]);
  });
});

describe('校正手勢的示意圖（使用者要求：換姿勢前先畫出來）', () => {
  it('每個校正步驟都附姿勢描述，而且畫得出圖', () => {
    for (const step of [...CALIBRATION_STEPS, ...PINCH_TEST_STEPS, ...FINGER_TEST_STEPS]) {
      expect(step.pose, step.id).toBeTruthy();
      expect(poseSvg(step.pose), step.id).toMatch(/^<svg[\s\S]*<\/svg>$/);
      // 提示都是「雙手…」：要畫兩隻手（使用者要求）
      expect((poseSvg(step.pose).match(/<image /g) ?? []).length, step.id).toBe(2);
      // 用到的 emoji 圖檔都要在 public/emoji/ 裡
      for (const code of [step.pose.emoji].flat()) {
        expect(existsSync(new URL(`../../public/emoji/emoji_u${code}.svg`, import.meta.url)), `${step.id} ${code}`).toBe(true);
      }
    }
  });

  it('準備時間比記錄時間長（使用者回報：記錄太長、換下一個姿勢太快）', () => {
    const c = new Calibration();
    expect(c.prepMs).toBeGreaterThan(c.recMs);
  });
});

describe('校正完成的提示（使用者回報：一直留在畫面上）', () => {
  it('做完後顯示「完成」3 秒，之後收起來；錄到的資料保留', () => {
    const c = new Calibration({ steps: [{ id: 'a', text: 'A' }], prepMs: 100, recMs: 100 });
    c.start(0);
    c.record(150, { x: 1 });
    expect(c.status(250)).toEqual({ phase: 'done' });
    expect(c.status(200 + 3000 + 1)).toBeNull();
    expect(c.data).toHaveLength(1);
  });
});
