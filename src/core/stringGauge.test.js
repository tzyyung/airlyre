import { describe, it, expect } from 'vitest';
import { gauge, lineWidthFor, brightnessFactor, sustainFactor } from './stringGauge.js';

const range = { minLen: 100, maxLen: 1000 };

describe('弦的粗細跟著長度（音高）走：低音弦粗、高音弦細', () => {
  it('最短 0、最長 1，中間依長度增加；超出範圍時夾住', () => {
    expect(gauge(100, range)).toBe(0);
    expect(gauge(1000, range)).toBe(1);
    expect(gauge(550, range)).toBeCloseTo(0.5);
    expect(gauge(50, range)).toBe(0);
    expect(gauge(5000, range)).toBe(1);
  });

  it('長弦畫得比短弦粗', () => {
    expect(lineWidthFor(gauge(900, range))).toBeGreaterThan(lineWidthFor(gauge(200, range)));
  });

  it('聲音和畫面一致：越粗越暗、餘音越長；變化幅度有限，不會蓋過撥弦位置與力度的差別', () => {
    expect(brightnessFactor(1)).toBeLessThan(brightnessFactor(0));
    expect(sustainFactor(1)).toBeGreaterThan(sustainFactor(0));
    expect(brightnessFactor(0)).toBe(1);
    expect(brightnessFactor(1)).toBeGreaterThanOrEqual(0.6);
    expect(sustainFactor(0)).toBeGreaterThanOrEqual(0.8);
    expect(sustainFactor(1)).toBeCloseTo(1.2);
  });
});
