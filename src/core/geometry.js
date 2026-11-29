// 線段 p1→p2（指尖移動路徑）與 q1→q2（弦）的交點。
// 回傳 t（沿路徑的位置 0..1）、u（沿弦的位置 0..1）、side（穿越方向的正負號），沒交點回傳 null。
// uMargin：弦兩端往外延伸的容錯比例（撥在弦端外一點點也算），回傳的 u 仍夾在 0..1。
export function segmentIntersection(p1, p2, q1, q2, uMargin = 0) {
  const rx = p2.x - p1.x, ry = p2.y - p1.y;
  const sx = q2.x - q1.x, sy = q2.y - q1.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = q1.x - p1.x, qpy = q1.y - p1.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t < 0 || t > 1 || u < -uMargin || u > 1 + uMargin) return null;
  return { t, u: Math.min(1, Math.max(0, u)), side: Math.sign(denom) };
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// 點到線段的最短距離
export function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return distance(p, a);
  const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + u * dx), p.y - (a.y + u * dy));
}
