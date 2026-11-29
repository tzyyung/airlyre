// 跟著拍子撥（節拍挑戰）：判定撥弦時間點準不準，以及延遲校正。
// 時間都是 performance.now() 的毫秒。延遲（鏡頭、辨識、聲音輸出、個人習慣）用校正量出的總延遲扣掉，
// 不依賴瀏覽器回報的輸出延遲（getOutputTimestamp / outputLatency 在 Safari、Firefox 有回報不準的已知問題，
// 換耳機也會變），所以換了耳機或喇叭要重新校正。

// 每個目標拍配對最近、還沒用過的一下撥弦；在 good 內算撥到，perfect 內算完美
export function judgeBeats(targets, taps, { offsetMs = 0, perfect = 70, good = 140 } = {}) {
  const adj = taps.map((t) => t - offsetMs);
  const used = new Set();
  const errors = [];
  let nPerfect = 0, nGood = 0;
  for (const target of targets) {
    let best = -1, bestErr = Infinity;
    adj.forEach((t, i) => {
      if (used.has(i)) return;
      const e = t - target;
      if (Math.abs(e) < Math.abs(bestErr)) { best = i; bestErr = e; }
    });
    if (best >= 0 && Math.abs(bestErr) <= good) {
      used.add(best);
      errors.push(bestErr);
      if (Math.abs(bestErr) <= perfect) nPerfect++; else nGood++;
    } else errors.push(null);
  }
  const hits = nPerfect + nGood;
  const hitRatio = targets.length ? hits / targets.length : 0;
  return {
    correct: hitRatio >= 0.75,
    perfect: nPerfect,
    good: nGood,
    miss: targets.length - hits,
    extra: taps.length - used.size,
    hitRatio,
    errors,
  };
}

// 延遲校正：每一下撥弦配最近的節拍聲（±300ms 內），取差值的中位數；配到的不到 minTaps 下就回傳 null（重做）
export function calibrateOffset(clicks, taps, { window = 300, minTaps = 5 } = {}) {
  const diffs = [];
  for (const t of taps) {
    let best = null;
    for (const c of clicks) if (best === null || Math.abs(t - c) < Math.abs(best)) best = t - c;
    if (best !== null && Math.abs(best) <= window) diffs.push(best);
  }
  if (diffs.length < minTaps) return null;
  diffs.sort((a, b) => a - b);
  const m = diffs.length >> 1;
  return diffs.length % 2 ? diffs[m] : (diffs[m - 1] + diffs[m]) / 2;
}
