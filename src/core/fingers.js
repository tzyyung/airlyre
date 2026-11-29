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

// 勾弦：指尖相對手腕的移動速度（手掌長／秒）。快速來回劃弦時食指會一伸一彎，劃過弦的那一刻常常正在彎
// （實測 3D、2D 都顯示真的彎了），只允許伸直的手指撥就會漏掉。指尖相對手腕動得快，代表正在勾或刷，也算撥弦。
// 實測（使用者存的三份紀錄）：勾過弦的那一刻 10% 低於 6.6、中位 12.6；手在動但手指形狀不變時中位 3.0、90% 低於 5.3
// ⇒ 門檻 FLICK_SPEED 6。手指一直彎著、整隻手移過弦時指尖跟著手腕動，相對速度小，不會誤撥（使用者回報過收起的手指誤撥）
export const FLICK_SPEED = 6;
export function relativeTipSpeed(prevLm, lm, finger, dtMs) {
  const palm = distance(lm[0], lm[9]);
  if (palm < 1e-6 || dtMs <= 0) return 0;
  const rx = lm[finger.tip].x - lm[0].x, ry = lm[finger.tip].y - lm[0].y;
  const px = prevLm[finger.tip].x - prevLm[0].x, py = prevLm[finger.tip].y - prevLm[0].y;
  return Math.hypot(rx - px, ry - py) / palm / (dtMs / 1000);
}
