import { distance, pointSegmentDistance } from './geometry.js';

// 找出捏合點要抓的目標：優先抓端點（改長度＝改音高），其次抓弦身（整條移動）。
// 回傳的偏移量讓拖曳時保持抓取當下的相對位置，弦不會「跳」到手指上。
export function pickTarget(p, strings, { end, body }) {
  let best = null;
  for (const s of strings) {
    for (const part of ['a', 'b']) {
      const d = distance(p, s[part]);
      if (d <= end && (!best || best.part === 'body' || d < best.d)) {
        best = { stringId: s.id, part, d, offset: { x: s[part].x - p.x, y: s[part].y - p.y } };
      }
    }
  }
  if (best) return best;
  for (const s of strings) {
    const d = pointSegmentDistance(p, s.a, s.b);
    if (d <= body && (!best || d < best.d)) {
      best = {
        stringId: s.id, part: 'body', d,
        offsetA: { x: s.a.x - p.x, y: s.a.y - p.y },
        offsetB: { x: s.b.x - p.x, y: s.b.y - p.y },
      };
    }
  }
  return best;
}

export function applyDrag(s, target, p) {
  if (target.part === 'body') {
    s.a = { x: p.x + target.offsetA.x, y: p.y + target.offsetA.y };
    s.b = { x: p.x + target.offsetB.x, y: p.y + target.offsetB.y };
  } else {
    s[target.part] = { x: p.x + target.offset.x, y: p.y + target.offset.y };
  }
}

// 弦的中點被拖到畫面邊緣之外（留 margin 比例的邊）→ 刪除
export function isOffscreen(s, W, H, margin = 0.03) {
  const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
  return mx < margin * W || mx > (1 - margin) * W || my < margin * H || my > (1 - margin) * H;
}
