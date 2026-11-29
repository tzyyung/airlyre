import { describe, it, expect } from 'vitest';
import { pluckVisuals } from './fx.js';

const W = 1200;

describe('pluckVisuals：弦長與力度影響特效', () => {
  it('弦越長：擺幅越大、振動越慢、餘振越久、光圈越大、行進波跑越久', () => {
    const short = pluckVisuals(200, 0.6, W);
    const long = pluckVisuals(800, 0.6, W);
    expect(long.amp).toBeGreaterThan(short.amp);
    expect(long.visFreq).toBeLessThan(short.visFreq);
    expect(long.decay).toBeGreaterThan(short.decay);
    expect(long.rippleR).toBeGreaterThan(short.rippleR);
    expect(long.pulseTime).toBeGreaterThan(short.pulseTime);
  });

  it('力度越大：擺幅越大、粒子越多越快、發光越久、越白', () => {
    const soft = pluckVisuals(500, 0.35, W);
    const hard = pluckVisuals(500, 1, W);
    expect(hard.amp).toBeGreaterThan(soft.amp);
    expect(hard.particles).toBeGreaterThan(soft.particles);
    expect(hard.particleSpeed).toBeGreaterThan(soft.particleSpeed);
    expect(hard.flashMs).toBeGreaterThan(soft.flashMs);
    expect(hard.white).toBeGreaterThan(soft.white);
    expect(hard.decay).toBeGreaterThan(soft.decay);
  });

  it('視覺振動頻率不超過 18Hz（60fps 螢幕上更快會產生疊影）', () => {
    expect(pluckVisuals(10, 1, W).visFreq).toBeLessThanOrEqual(18);
    expect(pluckVisuals(5000, 1, W).visFreq).toBeGreaterThanOrEqual(4);
  });

  it('擺幅不超過弦長的六分之一，短弦不會甩得比自己還長', () => {
    const v = pluckVisuals(100, 1, W);
    expect(v.amp).toBeLessThanOrEqual(100 / 6);
  });
});
