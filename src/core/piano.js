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
