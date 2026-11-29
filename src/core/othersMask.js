// 玩偶模式：沒有小熊頭的人整個塗成剪影色（使用者選的）。
// 原因：第二個人沒有小熊頭（使用者回報）。實測他低頭看東西時，臉部模型、姿態模型、裁切放大後找臉都抓不太到
// （姿態模型 25 次 0 次、裁切 8 種只有 1 種），只有人像遮罩每次都找得到。
// 試過用輪廓猜頭畫小狗：只露出腳時把腳畫成狗頭。塗整個人就不用猜頭在哪；腳被塗掉也無妨。
//
// 做法：遮罩分成一塊塊的人（上下左右相連），身上有偵測到的臉（小熊會蓋）的那塊不塗，其他塊都塗。
// 已知限制：兩個人在畫面上連在一起時是同一塊，有臉的那個人身上沒塗，另一個人也不會被塗。
// 座標：faces 是鏡頭畫面的 0–1（未鏡像），和遮罩同一個方向。

// alpha：每個像素是人的程度（0–255），w×h；回傳每個像素要不要塗（0/1）
export function othersMask(alpha, w, h, faces = [], { on = 128, minArea = 0.002 } = {}) {
  const lab = new Int32Array(w * h);
  const sizes = [0];
  for (let s = 0; s < w * h; s++) {
    if (alpha[s] < on || lab[s]) continue;
    const id = sizes.length;
    let n = 0;
    const stack = [s];
    lab[s] = id;
    while (stack.length) {
      const p = stack.pop();
      n++;
      const x = p % w;
      if (x > 0 && alpha[p - 1] >= on && !lab[p - 1]) { lab[p - 1] = id; stack.push(p - 1); }
      if (x < w - 1 && alpha[p + 1] >= on && !lab[p + 1]) { lab[p + 1] = id; stack.push(p + 1); }
      if (p >= w && alpha[p - w] >= on && !lab[p - w]) { lab[p - w] = id; stack.push(p - w); }
      if (p < w * (h - 1) && alpha[p + w] >= on && !lab[p + w]) { lab[p + w] = id; stack.push(p + w); }
    }
    sizes.push(n);
  }
  // 有臉的那幾塊：臉的中心附近（±2 像素，臉中心可能剛好落在遮罩的縫上）屬於哪一塊
  const owned = new Set();
  for (const f of faces) {
    const fx = Math.round(f.x * w), fy = Math.round(f.y * h);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = fx + dx, y = fy + dy;
      if (x >= 0 && x < w && y >= 0 && y < h && lab[y * w + x]) owned.add(lab[y * w + x]);
    }
  }
  const keep = new Uint8Array(w * h);
  const minPx = minArea * w * h; // 太小的雜點不塗
  for (let i = 0; i < w * h; i++) {
    const id = lab[i];
    if (id && !owned.has(id) && sizes[id] >= minPx) keep[i] = 1;
  }
  return keep;
}
