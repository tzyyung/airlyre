// 從人像輪廓（分割遮罩）找出「沒有偵測到臉的人」的頭，玩偶模式給他們畫小狗頭。
// 原因：臉部模型是近距離版（BlazeFace short-range，官方文件），離鏡頭遠、側臉、低頭的人常偵測不到，
// 臉就露出來（使用者回報：有第 2 個人了，為什麼沒有小熊頭）。實測：同一畫面遮罩裡有 2 個人，臉只偵測到 1 張；
// 把偵測門檻從 0.5 降到 0.2 也一樣只有 1 張。遮罩不管距離和臉的方向都會把人標出來。
//
// 座標一律是鏡頭畫面的 0–1（未鏡像），和臉、手的原始關鍵點相同。
// 找頭：從夠寬的那一列（身體最寬處的 20% 以上，跳過舉起的細前臂）往下，一列一列數人像像素；寬度突然變寬（肩膀）或高度超過寬度的 1.3 倍就停，
// 停下之前的部分當成頭；頭下面不遠處要接到肩膀才算（腳、手也會是一塊人像）。手舉過頭時最上面會是手：追蹤得到的手先從遮罩扣掉（exclude）。

// on：每個像素是不是人（0/1），w×h；faces：偵測到的臉中心 [{ x, y }]；exclude：要扣掉的框 [{ x0, y0, x1, y1 }]
export function findHeads(on, w, h, { faces = [], exclude = [], minArea = 0.004, shoulderJump = 1.8, maxAspect = 1.3, minStart = 0.2, neckFrac = 0.8 } = {}) {
  const px = on.slice();
  for (const b of exclude) {
    const x0 = Math.max(0, Math.floor(b.x0 * w)), x1 = Math.min(w - 1, Math.ceil(b.x1 * w));
    const y0 = Math.max(0, Math.floor(b.y0 * h)), y1 = Math.min(h - 1, Math.ceil(b.y1 * h));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) px[y * w + x] = 0;
  }
  // 連通區塊（上下左右相連）
  const lab = new Int32Array(w * h);
  const comps = [];
  for (let s = 0; s < w * h; s++) {
    if (!px[s] || lab[s]) continue;
    const id = comps.length + 1;
    const pts = [];
    const stack = [s];
    lab[s] = id;
    while (stack.length) {
      const p = stack.pop();
      pts.push(p);
      const x = p % w;
      if (x > 0 && px[p - 1] && !lab[p - 1]) { lab[p - 1] = id; stack.push(p - 1); }
      if (x < w - 1 && px[p + 1] && !lab[p + 1]) { lab[p + 1] = id; stack.push(p + 1); }
      if (p >= w && px[p - w] && !lab[p - w]) { lab[p - w] = id; stack.push(p - w); }
      if (p < w * (h - 1) && px[p + w] && !lab[p + w]) { lab[p + w] = id; stack.push(p + w); }
    }
    comps.push(pts);
  }
  const heads = [];
  comps.forEach((pts, i) => {
    if (pts.length < minArea * w * h) return;
    const id = i + 1;
    // 已經有偵測到的臉在這個人身上：小熊會蓋，不用小狗
    const hasFace = faces.some((f) => {
      const fx = Math.round(f.x * w), fy = Math.round(f.y * h);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = fx + dx, y = fy + dy;
        if (x >= 0 && x < w && y >= 0 && y < h && lab[y * w + x] === id) return true;
      }
      return false;
    });
    if (hasFace) return;
    // 每一列有幾個人像像素（不用最左到最右：手臂在頭旁邊時跨度會被撐大，看起來像肩膀）
    const rows = new Map();
    for (const p of pts) {
      const x = p % w, y = (p - x) / w;
      const r = rows.get(y);
      if (r) { r.sum += x; r.n++; } else rows.set(y, { sum: x, n: 1 });
    }
    const ys = [...rows.keys()].sort((a, b) => a - b);
    const bodyW = Math.max(...ys.map((y) => rows.get(y).n));
    // 頭頂從夠寬的那一列開始：舉起的前臂很細（不到身體最寬處的 minStart），先跳過
    let k = ys.findIndex((y) => rows.get(y).n >= minStart * bodyW);
    const top = ys[k];
    let maxW = 0, sumX = 0, n = 0;
    for (let j = 0; k < ys.length; k++, j++) {
      const r = rows.get(ys[k]);
      if (j >= 2 && r.n > shoulderJump * maxW) break; // 肩膀
      if (j >= 2 && j + 1 > maxAspect * Math.max(maxW, r.n)) break; // 夠高了
      maxW = Math.max(maxW, r.n);
      sumX += r.sum;
      n += r.n;
    }
    if (!n) return;
    const height = ys[k - 1] - top + 1;
    // 頭下面不遠處（neckFrac 個頭寬內，容許脖子）要接到肩膀（突然變寬）才算頭。
    // 只有腳、手在畫面裡時也是一塊人像，細長、下面沒有肩膀（使用者回報：腳變狗頭）
    const below = ys.filter((y) => y > ys[k - 1] && y <= ys[k - 1] + neckFrac * maxW + 1);
    if (!below.some((y) => rows.get(y).n >= shoulderJump * maxW)) return;
    heads.push({ x: (sumX / n + 0.5) / w, y: (top + height / 2) / h, width: maxW / w, height: height / h });
  });
  return heads;
}
