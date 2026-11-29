// 一隻手一幀的訊號：從關鍵點算出手的狀態機需要的輸入。
// 原本寫在 main.js 裡沒有測試，今天好幾個問題（小指被切到就暫停、手腕出界比例被放大、
// 指尖在邊緣亂跳、左手移出去弦不見）都出在這裡，所以搬出來、用實測資料做回歸測試。
//
// 依訊號分別判斷可不可信：
// - 拇指尖(4)、食指尖(8)離鏡頭邊緣 0.03 以內：看不到有沒有捏，整隻手暫停（含時間遲滯，見 tipsOutNext）
// - 當尺用的點（手腕、中指根部、食指根部、小指根部）出界：換備用的尺（handScale），捏合照常判定
// - 其他點出界：捏合照常判定；握拳沿用上一幀、不算其他三指的移動速度（呼叫端依 cut 處理）
// - 任何一點離邊緣 5% 以內（nearEdge）：這時消失多半是從邊緣出去的，手的狀態機會等比較久才算離開
// 座標：raw 是鏡頭畫面的 0–1（判斷出界用；螢幕畫布會裁掉鏡頭的一部分，畫布邊緣不等於鏡頭邊緣）；
//       lm 是畫布上的像素座標（等比例，算比例用）
import { pinchRatio, handScale, tipsOutNext } from './pinch.js';

export const EDGE_OUT = 0.015;   // 這麼靠邊就算出界
export const NEAR_EDGE = 0.05;   // 這麼靠邊時消失，算從邊緣出去

const margin = (p) => Math.min(p.x, 1 - p.x, p.y, 1 - p.y);

// 只看位置、不需要記憶的部分
export function edgeSignals(raw) {
  const out = new Set();
  let nearest = Infinity;
  raw.forEach((p, i) => {
    const m = margin(p);
    if (m < EDGE_OUT) out.add(i);
    nearest = Math.min(nearest, m);
  });
  return {
    out,
    tipMargin: Math.min(margin(raw[4]), margin(raw[8])),
    nearEdge: nearest < NEAR_EDGE,
  };
}

// memo：每隻手自己的狀態（指尖遲滯、學到的手掌比例），由這個函式更新
export function handReading({ raw, lm, memo, t }) {
  const { out, tipMargin, nearEdge } = edgeSignals(raw);
  memo.tips ??= {};
  memo.scale ??= {};
  const tipsOut = tipsOutNext(memo.tips, tipMargin, t);
  const scale = handScale(lm, out, memo.scale);
  const ratio = scale === null ? Infinity : pinchRatio(lm, scale);
  return {
    out,
    cut: out.size > 0,
    nearEdge,
    // 指尖貼邊，或當尺用的點出界又還沒學過這隻手的尺寸（沒有可信的尺）：暫停
    atEdge: tipsOut || scale === null,
    scale,
    ratio,
  };
}
