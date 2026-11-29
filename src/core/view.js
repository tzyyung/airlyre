// 畫面模式：使用者不想出現在畫面上時，用剪影、玩偶或只畫手取代鏡頭影像。
export const VIEWS = {
  camera: { name: '鏡頭' },
  silhouette: { name: '剪影' },
  puppet: { name: '玩偶' },
  hands: { name: '只有手' },
  // 風景：程式畫的夜景＋手，臉的位置用小熊頭；不畫鏡頭影像、不做人像分割（省 GPU 給手部追蹤）
  scenery: { name: '風景' },
};

// 隱私規則：
//   鏡頭 → 畫影像
//   玩偶 → 偵測到過臉之後才畫影像；臉暫時偵測不到時，玩偶頭停在最後的位置繼續蓋著
//         （還沒偵測到過臉時先用剪影，避免一開始就露臉）
//   其他、不認得的模式 → 一律不畫
export const drawsCameraImage = (view, faceSeen = false) => view === 'camera' || (view === 'puppet' && faceSeen);

// 人像遮罩（每個像素是「是人」的信心值 0–1）轉成單色剪影的 RGBA
export function maskToRGBA(mask, [r, g, b], out = new Uint8ClampedArray(mask.length * 4)) {
  for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
    out[j] = r;
    out[j + 1] = g;
    out[j + 2] = b;
    out[j + 3] = Math.round(Math.min(1, Math.max(0, mask[i])) * 255);
  }
  return out;
}

import { OneEuroFilter } from './oneEuro.js';

// 玩偶頭不抖：位置、大小、角度各用 One Euro Filter（靜止時壓抖動、移動時跟得上）
export class PoseSmoother {
  constructor({ minCutoff = 1.0, beta = 0.015 } = {}) {
    const mk = (b) => new OneEuroFilter({ minCutoff, beta: b });
    this.f = { cx: mk(beta), cy: mk(beta), r: mk(beta), angle: mk(beta * 50) };
    this.lastAngle = null;
  }
  reset() {
    for (const f of Object.values(this.f)) f.reset();
    this.lastAngle = null;
  }
  update(p, t) {
    // 角度先展開（跨過 ±π 時接續），避免繞一大圈
    let a = p.angle;
    if (this.lastAngle !== null) {
      while (a - this.lastAngle > Math.PI) a -= 2 * Math.PI;
      while (a - this.lastAngle < -Math.PI) a += 2 * Math.PI;
    }
    this.lastAngle = a;
    return {
      cx: this.f.cx.filter(p.cx, t),
      cy: this.f.cy.filter(p.cy, t),
      r: this.f.r.filter(p.r, t),
      angle: this.f.angle.filter(a, t),
    };
  }
}
