// 節奏時間軸（節奏廣場）：時間與畫面位置的換算、玩家每一下對不對。
// 曾經把節奏畫成聲波，使用者覺得不明顯，改成節奏譜（core/notation.js）。

// 時間 t（ms）在 [t0, t1] 區間對應到畫面 x
export const timeToX = (t, t0, t1, x0, x1) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);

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
