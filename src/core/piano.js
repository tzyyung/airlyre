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

// ---- 兩隻手 8 個鍵（使用者選的，為了彈完整首《兩隻老虎》）----
// 每個鍵是音階的第幾級（0 = 主音 Do；負的是低八度）：左手 低 Sol Do Re Mi，右手 Fa Sol La 高 Do
export const PIANO8_DEGREES = [-3, 0, 1, 2, 3, 4, 5, 7];

// 音階第 k 級的音高（k 可以是負的或超過一個八度）
export function degreeMidi(steps, root, k, base = 60) {
  const n = steps.length;
  return base + root + steps[((k % n) + n) % n] + 12 * Math.floor(k / n);
}
export const piano8Notes = (steps, root) => PIANO8_DEGREES.map((k) => degreeMidi(steps, root, k));

// 這隻手彈哪一組：手腕在畫面左半邊彈左組（鍵 0–3），右半邊彈右組（鍵 4–7）
export const handGroup = (wristX, W) => (wristX < W / 2 ? 0 : 1);

// 手指（0 食指 … 3 小指）按到 8 個鍵裡的哪一個
export function key8OfFinger(lm, W) {
  const wx = Array.isArray(lm[0]) ? lm[0][0] : lm[0].x;
  const g = handGroup(wx, W);
  return keyOfFinger(lm).map((k) => g * 4 + k);
}
