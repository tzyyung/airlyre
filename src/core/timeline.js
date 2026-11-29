// 節奏時間軸（節奏廣場）：把節奏畫成「聲波」，看得出什麼時候該撥（使用者要求）。
// 每一下畫成一段衰減的聲波：撥下去最大、慢慢變小，跟撥弦的聲音一樣。

// 時間 t（ms）在 [t0, t1] 區間對應到畫面 x
export const timeToX = (t, t0, t1, x0, x1) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);

// 聲波的包絡：時間 t 時，前面每一下的聲音還剩多少（0–1）
export function envelope(t, onsets, decayMs = 160) {
  let a = 0;
  for (const o of onsets) if (t >= o) a = Math.max(a, Math.exp(-(t - o) / decayMs));
  return a;
}

// 畫聲波用的點：[{ t, y }]，y 在 -1..1 之間（包絡 × 振盪）
export function wavePoints(onsets, t0, t1, { steps = 240, cycleMs = 40, decayMs = 160 } = {}) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    out.push({ t, y: envelope(t, onsets, decayMs) * Math.sin((2 * Math.PI * t) / cycleMs) });
  }
  return out;
}

// 玩家撥的每一下對不對（節奏回聲）：以第一下對齊題目第一下，誤差在容許範圍內算對
export function tapMarks(onsets, taps, { tolMs = 90, tolFrac = 0.22 } = {}) {
  if (!taps.length) return [];
  const beat = onsets.length > 1 ? onsets[1] - onsets[0] : 500;
  return taps.map((tap, i) => {
    const rel = tap - taps[0];
    const want = onsets[i];
    const ok = want !== undefined && Math.abs(rel - want) <= Math.max(tolMs, tolFrac * beat);
    return { t: rel, ok };
  });
}
