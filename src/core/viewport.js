// 影像以「填滿」方式畫到畫布上（類似 object-fit: cover），並左右鏡像（像照鏡子）。
// 回傳把 0..1 正規化座標轉成畫布像素座標的函式。
export function coverMapper(vw, vh, cw, ch) {
  const s = Math.max(cw / vw, ch / vh);
  const dw = vw * s, dh = vh * s;
  const dx = (cw - dw) / 2, dy = (ch - dh) / 2;
  return (nx, ny) => ({ x: dx + (1 - nx) * dw, y: dy + ny * dh });
}
