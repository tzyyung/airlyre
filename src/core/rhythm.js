// 節奏判定（節奏回聲關卡）：只比「相鄰兩下的間隔」，不比絕對時間。
// 從手撥下去到程式知道，中間有鏡頭、辨識的延遲（約 0.1 秒）；每一下延遲都差不多，算間隔時就抵銷了，
// 所以不需要先校正延遲。
//
// patternMs：題目每一下的時間（ms，從 0 開始）；tapsMs：玩家每一下的時間（任意起點）
// 每個間隔容許 max(tolMs, tolFrac × 該間隔)；整段太快或太慢（總長度差超過 15%）另外提示
export function judgeRhythm(patternMs, tapsMs, { tolMs = 90, tolFrac = 0.22 } = {}) {
  const need = patternMs.length;
  if (tapsMs.length !== need) return { correct: false, hint: 'count', tapped: tapsMs.length, need };
  const ioi = (xs) => xs.slice(1).map((x, i) => x - xs[i]);
  const want = ioi(patternMs);
  const got = ioi(tapsMs);
  const errors = got.map((g, i) => g - want[i]);
  const ok = errors.every((e, i) => Math.abs(e) <= Math.max(tolMs, tolFrac * want[i]));
  if (ok) return { correct: true, hint: null, errors };
  const span = (xs) => xs[xs.length - 1] - xs[0];
  const ratio = span(tapsMs) / span(patternMs);
  const hint = ratio < 0.85 ? 'rushing' : ratio > 1.15 ? 'dragging' : 'uneven';
  return { correct: false, hint, errors };
}
