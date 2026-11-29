// 空中鋼琴（使用者選的：維持 4 個鍵、先做自由彈）。按鍵判斷見 core/keyPress.js。

// 4 個鍵的音：從主音往上照音階取（大調是 Do Re Mi Fa）；音階不到 4 個音就往上一個八度接著取
export function pianoNotes(steps, root, count = 4, base = 60) {
  return Array.from({ length: count }, (_, i) => base + root + steps[i % steps.length] + 12 * Math.floor(i / steps.length));
}

// 每根手指（0 食指 … 3 小指）按到第幾個鍵：照四根手指的指根在畫面上由左到右的順序。
// 這樣不用判斷是左手還是右手、手心朝哪邊（畫面是鏡像，左手由左到右是小指 → 食指，右手相反）。
// lm：畫面座標的 21 點（{x, y} 或 [x, y]）
const MCP = [5, 9, 13, 17];
export function keyOfFinger(lm) {
  const x = (i) => (Array.isArray(lm[i]) ? lm[i][0] : lm[i].x);
  const order = MCP.map((m, f) => ({ f, x: x(m) })).sort((a, b) => a.x - b.x);
  const keys = [0, 0, 0, 0];
  order.forEach((o, k) => { keys[o.f] = k; });
  return keys;
}

// ---- 連續的鍵盤：手指按在哪個鍵上就是哪個鍵（使用者同意，照真的鋼琴）----
// 曾經是兩隻手各 4 個鍵、每根手指固定一個鍵：做不到鋼琴的換指（例「5 6 5 4 3 1」用 4 5 4 3 2 1，手要張開）。
// 9 個鍵是音階的第幾級（0 = Do；負的是低八度）：低 Sol 低 La 低 Ti Do Re Mi Fa Sol La
export const PIANO_DEGREES = [-3, -2, -1, 0, 1, 2, 3, 4, 5];

// 音階第 k 級的音高（k 可以是負的或超過一個八度）
export function degreeMidi(steps, root, k, base = 60) {
  const n = steps.length;
  return base + root + steps[((k % n) + n) % n] + 12 * Math.floor(k / n);
}
export const pianoKeyboardNotes = (steps, root) => PIANO_DEGREES.map((k) => degreeMidi(steps, root, k));

// 指尖在哪個鍵的正上方（rects：由左到右的鍵）；不在任何鍵上回傳 -1
export function keyUnderX(x, rects) {
  return rects.findIndex((r) => x >= r.x && x < r.x + r.w);
}
