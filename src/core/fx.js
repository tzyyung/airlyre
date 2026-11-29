// 撥弦特效參數：由弦長（px）與力度（0..1）決定，畫面寬度 W 當尺度單位。
// 弦長的對應參照真實弦：長弦擺幅大、振得慢、延續久；短弦抖得快（呼應音高）。
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function pluckVisuals(length, velocity, W) {
  const ref = 0.4 * W;                      // 參考弦長：畫面寬 40%
  const r = clamp(length / ref, 0.15, 3);   // 相對長度
  const v = clamp(velocity, 0, 1);

  return {
    // 擺幅：隨長度近似線性、隨力度增加；上限為弦長 1/4
    // 使用者回報長弦擺太大：原本 (8 + 36v) × r^0.8，滿力度長弦約 84px，改為約 42px
    amp: Math.min(length / 6, (6 + 22 * v) * Math.sqrt(r)),
    // 視覺振動頻率：與長度成反比，夾在 4–18Hz（60fps 下更快會疊影）
    visFreq: clamp(9 / r, 4, 18),
    // 餘振時間常數（秒）
    decay: (0.35 + 0.45 * v) * (0.6 + 0.5 * Math.sqrt(r)),
    // 發光持續時間常數（毫秒）與白熱程度（0 = 弦本色，1 = 白）
    flashMs: 140 + 260 * v,
    white: clamp((v - 0.35) / 0.5, 0, 1),
    // 光圈半徑：隨長度放大但收斂（實測連撥長弦時半徑到 180px，疊在一起很亂）
    rippleR: (24 + 64 * v) * Math.pow(r, 0.35),
    // 粒子
    particles: Math.round(6 + 30 * v),
    particleSpeed: 60 + 380 * v,
    particleSize: 1.2 + 2.6 * v,
    // 行進波：從撥點跑到最遠端所需時間（秒），長弦跑得久
    pulseTime: 0.12 + 0.18 * r,
    pulseBright: 0.4 + 0.6 * v,
  };
}
