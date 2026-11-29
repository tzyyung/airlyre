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

// 指尖按在哪個鍵上：左右要在鍵上，上下要在鍵頂往上 margin 個鍵高到鍵底往下 margin 個鍵高之間。
// 只看左右的話，手在鍵盤上方或下方也能彈（使用者：「手沒在鍵盤上也可以彈？」）。
// 實測（recordings/piano-right5.json，當時不管上下）：按下去那一刻指尖在鍵頂上方 0.7 到鍵底下方 0.65 個鍵高，中位在鍵底附近
export function keyUnderTip(p, rects, { margin = 0.3 } = {}) {
  const k = keyUnderX(p.x, rects);
  if (k < 0) return -1;
  const r = rects[k];
  return p.y >= r.y - margin * r.h && p.y <= r.y + (1 + margin) * r.h ? k : -1;
}

// 手指名稱（使用者：「你用手指頭來寫好了」——數字 1–5 不直覺，改寫名稱）。index 是鋼琴指法的號碼
export const FINGER_NAMES = ['', '拇指', '食指', '中指', '無名指', '小指'];
export const FINGER_SHORT = ['', '拇', '食', '中', '無', '小']; // 五線譜上空間小，寫一個字
export const HAND_NAMES = { L: '左手', R: '右手' };

// 起始位置（初學的五指位置）：右手拇指放 Do，其他手指依序往右；低音 Sol 用左手拇指。key 是第幾級
export const HOME_POSITION = { [-3]: { hand: 'L', finger: 1 }, 0: { hand: 'R', finger: 1 }, 1: { hand: 'R', finger: 2 }, 2: { hand: 'R', finger: 3 }, 3: { hand: 'R', finger: 4 }, 4: { hand: 'R', finger: 5 } };
export const homeOfKey = (i) => HOME_POSITION[PIANO_DEGREES[i]] ?? null;

// 指尖由上往下穿過鍵的中線（使用者：「用中指時，只測中指，以及中指有通過中指的按鍵就行」）：
// 照譜練習時，譜上要的那根手指只要經過要按的那個鍵就算，不一定要按到「往下多深」的門檻。
// prev → now 是這根指尖相鄰兩幀的位置；穿過的那一點要在鍵的左右範圍內
export function crossesKey(prev, now, r, frac = 0.5) {
  if (!prev) return false;
  const line = r.y + frac * r.h;
  if (!(prev.y < line && now.y >= line)) return false;
  const u = (line - prev.y) / (now.y - prev.y);
  const x = prev.x + u * (now.x - prev.x);
  return x >= r.x && x < r.x + r.w;
}
