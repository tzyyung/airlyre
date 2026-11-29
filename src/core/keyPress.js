// 按鍵偵測（實驗中，按鍵測試畫面用）：判斷哪一根手指「按下去」。
// 使用者提議：畫 4 個鍵、他來按、收資料（recordings/piano-left.json，左手）。
//
// 量法：每根手指的指尖在畫面上相對自己的指根往下多少（手掌長為單位，2D），
// 跟這根手指「最近 windowMs 內最高的位置」比——看最近往下了多少，不看停在哪裡。
// 實測為什麼不能看停在哪裡：
//   - 只比「哪根指尖最低」：小指本來就最短、指尖天生比較低，按食指、中指、無名指時都被判成小指（84–100%）。
//   - 跟「放著不按」時的高度比：按中指時無名指、小指一直收著，整段都在「往下」的位置，被判成按著。
// 按下去：往下量超過 threshold，而且是四根裡最多的；回升到 threshold × releaseFrac 以下才算放開（一下只算一次）。
// 實測（windowMs 200、threshold 0.15）：單根手指按 20/24 判對（食指、中指幾乎全對，無名指和小指會互相帶動），
// 放著不按誤判 1 次。
// 即時版實測（recordings/piano-left-live.json）：食指 4/4、中指 5/7、無名指 8/12、小指 10/14、四指輪流 13/14。
// 無名指與小指約三成混淆：判錯的那幾次 3D 彎曲角度也是小指比較大（例 18° 對 38°），手指真的被帶著動或追蹤弄混，
// 2D、3D 都分不開。使用者決定維持 4 個鍵；照譜練習曾讓無名指與小指互相按錯也算對，結果按錯也往下跳，使用者要求按錯就停住，已拿掉。

export const FINGER_TIPS = [
  { name: 'index', mcp: 5, tip: 8 },
  { name: 'middle', mcp: 9, tip: 12 },
  { name: 'ring', mcp: 13, tip: 16 },
  { name: 'pinky', mcp: 17, tip: 20 },
];
// 加上拇指的五根（實驗中：鋼琴的五指位置要用拇指，使用者問「鋼琴家真的是這樣彈的嗎」後先測拇指）。
// 拇指尖相對拇指根部（第 2 點）往下多少；拇指按下去偏側面，這個量法準不準要看實測
export const FIVE_TIPS = [{ name: 'thumb', mcp: 2, tip: 4 }, ...FINGER_TIPS];

// 每根手指指尖相對指根往下多少（手掌長為單位）。lm：畫面座標的 21 點（{x, y} 或 [x, y]）
export function tipDrops(lm, tips = FINGER_TIPS) {
  const p = (i) => (Array.isArray(lm[i]) ? { x: lm[i][0], y: lm[i][1] } : lm[i]);
  const palm = Math.hypot(p(9).x - p(0).x, p(9).y - p(0).y) || 1;
  return tips.map((f) => (p(f.tip).y - p(f.mcp).y) / palm);
}

export class KeyPressDetector {
  constructor({ windowMs = 200, threshold = 0.15, releaseFrac = 0.5, tips = FINGER_TIPS } = {}) {
    Object.assign(this, { windowMs, threshold, releaseFrac, tips });
    this.history = []; // [{ t, drops: [每根手指] }]
    this.down = tips.map(() => false);
  }

  // 每幀餵一次；回傳這一幀新按下去的手指（tips 裡的第幾根）陣列，以及每根手指目前的往下量。
  // only：只看這一根（照譜練習時譜上要的那根）。不用「四根裡最多的」：旁邊的手指漂移得比較多時，
  // 該按的那根按了也不算、漂移的那根反而被判成按錯（使用者：「如果是中指時，就只追蹤中指的，不然就會漂移按到」）
  update(t, lm, { only = null } = {}) {
    const drops = tipDrops(lm, this.tips);
    this.history.push({ t, drops });
    while (this.history.length && t - this.history[0].t > this.windowMs) this.history.shift();
    const depth = drops.map((d, i) => d - Math.min(...this.history.map((h) => h.drops[i])));
    const max = Math.max(...depth);
    const pressed = [];
    depth.forEach((d, i) => {
      if (this.down[i]) {
        if (d < this.threshold * this.releaseFrac) this.down[i] = false;
      } else if (d > this.threshold && (only === null ? d === max : i === only)) {
        this.down[i] = true;
        pressed.push(i);
      }
    });
    return { pressed, depth };
  }

  reset() {
    this.history = [];
    this.down = this.tips.map(() => false);
  }
}
