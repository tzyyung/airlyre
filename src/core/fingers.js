import { distance } from './geometry.js';

// 四根可以撥弦的手指（不含拇指）：指根、第二指節、指尖的關鍵點編號
export const FINGERS = [
  { name: 'index', mcp: 5, pip: 6, tip: 8 },
  { name: 'middle', mcp: 9, pip: 10, tip: 12 },
  { name: 'ring', mcp: 13, pip: 14, tip: 16 },
  { name: 'pinky', mcp: 17, pip: 18, tip: 20 },
];

// 3D 伸直比例：同一個公式，用 MediaPipe 的 3D 座標（worldLandmarks，公尺）算，不受手指朝向影響。
// 2D 版在手指對著鏡頭伸直時，指尖和指節在畫面上疊在一起，比例會掉到跟彎起來一樣（使用者回報：伸食指對著鏡頭就判成沒伸直）。
// 實測（recordings/finger-orientation.json、pose-calibration.json）：
//   伸直（張開、朝上、指向鏡頭、指向鏡頭快速劃過）最低 1.06；彎著（各種握拳、比讚）最高 1.04
//   四根手指張開最低 1.33、握拳最高 1.04 ⇒ 門檻 FINGER_3D：超過 1.12 算伸直、低於 0.95 算彎起來
export const FINGER_3D = { extendAt: 1.12, curlAt: 0.95, extendMs: 50 };
export function fingerRatio3D(wlm, finger) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const pip = d(wlm[0], wlm[finger.pip]);
  return pip < 1e-9 ? 0 : d(wlm[0], wlm[finger.tip]) / pip;
}

// 伸直比例（2D）：指尖到手腕 ÷ 第二指節到手腕。3D 座標拿不到時才用（手指對著鏡頭時不準）
export function fingerRatio(lm, finger) {
  const pip = distance(lm[0], lm[finger.pip]);
  return pip < 1e-6 ? 0 : distance(lm[0], lm[finger.tip]) / pip;
}
