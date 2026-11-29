// 風景背景：不畫鏡頭影像（房間不會出現），也不需要人像分割（省下背景執行緒的 GPU 給手部追蹤）。
// 程式畫的夜色：漸層天空、月亮、星星、三層山。偏暗、低彩度，弦與手的亮色線條才清楚。
// 形狀用固定種子產生：同一個尺寸每次都一樣，視窗大小改變時才重畫。

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 一條山稜線：從左到右的點（x 0→W），y 在 base ± amp 之間起伏
export function ridge(W, H, { seed, base, amp, steps = 14 }) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * W;
    // 兩種頻率疊加，看起來比較像山而不是鋸齒
    const y = base * H - amp * H * (0.6 * Math.sin(i * 0.9 + seed) + 0.4 * (r() * 2 - 1));
    pts.push([x, y]);
  }
  return pts;
}

export const SCENERY = {
  sky: ['#0b1026', '#1b2350', '#3a3168'],
  moon: { x: 0.8, y: 0.2, r: 0.035, color: '#f5f0dc' },
  stars: 70,
  // 由遠到近：越近越暗
  layers: [
    { seed: 3, base: 0.62, amp: 0.07, color: '#2a2f5e' },
    { seed: 11, base: 0.72, amp: 0.06, color: '#1d2147' },
    { seed: 23, base: 0.84, amp: 0.05, color: '#11142e' },
  ],
};

// 畫到給定的 2D context（呼叫端快取成一張畫布，每幀直接貼上）
export function drawScenery(ctx, W, H, s = SCENERY) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  s.sky.forEach((c, i) => g.addColorStop(i / (s.sky.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const r = rng(7);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < s.stars; i++) {
    ctx.globalAlpha = 0.25 + r() * 0.5;
    ctx.beginPath();
    ctx.arc(r() * W, r() * H * 0.55, 0.6 + r() * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const m = s.moon, mr = m.r * Math.min(W, H) * 2;
  const glow = ctx.createRadialGradient(m.x * W, m.y * H, mr * 0.5, m.x * W, m.y * H, mr * 3);
  glow.addColorStop(0, 'rgba(245, 240, 220, 0.18)');
  glow.addColorStop(1, 'rgba(245, 240, 220, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = m.color;
  ctx.beginPath();
  ctx.arc(m.x * W, m.y * H, mr, 0, Math.PI * 2);
  ctx.fill();

  for (const layer of s.layers) {
    const pts = ridge(W, H, layer);
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
}
