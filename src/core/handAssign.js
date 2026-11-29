// 用手腕位置把這一幀偵測到的手對應到上一幀的手（貪婪法：距離最近的先配）。
// 不用 MediaPipe 的左右手標籤：標籤偶爾會判反，會被誤當成「一隻手消失、新手出現」。
// prev: Map(key → 上一幀手腕位置)；detections: 這一幀的手腕位置；回傳每隻手的 key。
export function assignHands(prev, detections, maxDist, newKey) {
  const pairs = [];
  detections.forEach((p, i) => {
    for (const [key, q] of prev) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= maxDist) pairs.push({ i, key, d });
    }
  });
  pairs.sort((a, b) => a.d - b.d);
  const keys = new Array(detections.length).fill(null);
  const usedKeys = new Set();
  for (const { i, key } of pairs) {
    if (keys[i] !== null || usedKeys.has(key)) continue;
    keys[i] = key;
    usedKeys.add(key);
  }
  return keys.map((k) => k ?? newKey());
}
