import { distance } from './geometry.js';
import { FINGERS } from './fingers.js';

// 握拳的量測值（也給除錯記錄用）：
//   curl：每根手指 指尖到手腕 ÷ 第二指節到手腕（< 1 代表折回掌心）
//   indexPalm：食指尖到掌心中央 ÷ 手掌長度
//   thumbCurl：大拇指尖到小指根 ÷ 大拇指第二節到小指根（握拳時指尖橫壓向小指側 < 1；比讚時往外伸 > 1）
export function fistMetrics(lm) {
  const curl = FINGERS.map((f) => distance(lm[0], lm[f.tip]) / Math.max(1e-6, distance(lm[0], lm[f.pip])));
  const ids = [0, 5, 9, 13, 17];
  const c = { x: ids.reduce((a, i) => a + lm[i].x, 0) / 5, y: ids.reduce((a, i) => a + lm[i].y, 0) / 5 };
  const indexPalm = distance(lm[8], c) / Math.max(1e-6, distance(lm[0], lm[9]));
  const thumbCurl = distance(lm[4], lm[17]) / Math.max(1e-6, distance(lm[3], lm[17]));
  return { curl, indexPalm, thumbCurl };
}

// 握拳判斷（門檻來自實測，見 gesture.test.js 的實測資料）：
//   1. 四指都折回掌心（curl < 1）
//   2. 食指明顯折起（curl < 0.8）：捏住時食指只微彎（實測 0.85–1.15），這是區分握拳與捏住的主要依據
//   3. 食指尖靠近掌心（indexPalm < 0.7）：曾設 0.45，握緊時指節轉向鏡頭、比例變大（實測 0.45–0.70）判不到
//   4. 大拇指收起（thumbCurl < 1.12）：沒有這條時，比讚（四指收起、大拇指伸出）會被當成握拳（使用者回報）
//      曾設 1.0：側握拳時大拇指朝向鏡頭，投影後比例 1.00–1.10，被誤擋（使用者回報）
//      1.12 是從未標記資料暫定的值。這四個條件都用 2D 畫面座標，手的朝向一變比例就變；
//      之後改用 3D world landmarks 並依校正資料重定門檻
export function isFistMetrics({ curl, indexPalm, thumbCurl }) {
  return curl.every((r) => r < 1) && curl[0] < 0.8 && indexPalm < 0.7 && thumbCurl < 1.12;
}

export function isFist(lm) {
  return isFistMetrics(fistMetrics(lm));
}
