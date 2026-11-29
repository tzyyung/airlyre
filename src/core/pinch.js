import { distance } from './geometry.js';

// 捏合比例 = 拇指尖到食指尖距離 ÷ 手掌大小（手腕到中指根部）。
// 用比例而不是絕對距離，手離鏡頭遠近不影響判定。
// landmarks 需為等比例座標（像素），不能直接用 0..1 正規化座標（16:9 畫面 x、y 尺度不同）。
// scale：手的尺寸（見 handScale）；沒給就用掌長
export function pinchRatio(lm, scale) {
  const palm = scale ?? distance(lm[0], lm[9]);
  if (palm < 1e-6) return Infinity;
  return distance(lm[4], lm[8]) / palm;
}

export const pinchPoint = (lm) => ({ x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 });

// 手的尺寸（捏合比例的分母），依可信的點選尺：
//   1. 手腕(0)、中指根部(9)都在鏡頭內 → 掌長；同時學這隻手的「掌長 ÷ 掌寬」、記下最後一次掌長
//   2. 手腕或中指根部出界，食指根部(5)、小指根部(17)都在 → 掌寬 × 學到的比例
//      （實測：手腕出界時 MediaPipe 猜的手腕往畫面內拉，掌長縮短約 18%，比例被放大成誤放開）
//      手轉側面時掌寬會變窄，所以不低於最後一次掌長的 floor 倍
//   3. 連食指根部或小指根部也出界 → 沿用最後一次掌長（手離鏡頭的距離短時間內變化不大）
//   4. 還沒學過這隻手：掌寬 × 一般人的比例（defaultK）；量不到掌寬就用食指根部到中指根部 × defaultK59；
//      都量不到 → null（呼叫端應暫停）
// out：出界的關鍵點編號集合；memo：每隻手自己的狀態 { k, last }，由這個函式更新
// defaultK：還沒學過這隻手時用的「掌長 ÷ 掌寬」（實測兩隻手 1.40、1.53）
export function handScale(lm, out, memo, { learn = 0.1, floor = 0.8, defaultK = 1.45, defaultK59 = 3.9 } = {}) {
  const has = (i) => !out.has(i);
  const width = distance(lm[5], lm[17]);
  if (has(0) && has(9)) {
    const palm = distance(lm[0], lm[9]);
    if (has(5) && has(17) && width > 1e-6 && palm > 1e-6) memo.k = memo.k ? memo.k * (1 - learn) + (palm / width) * learn : palm / width;
    memo.last = palm;
    return palm;
  }
  if (!memo.last) {
    // 手一出現，尺的點就在畫面外（從下方或側邊進來常見，實測會先暫停約 0.6–1 秒）：先用一般人的比例估。
    // 估不準時比例只會偏大 ⇒ 比較難判成捏住，不會造成誤放開（還沒捏住就沒有放開可言）
    if (has(5) && has(17) && width > 1e-6) return defaultK * width;
    // 小指根部也出界（從側邊進來）：用食指根部到中指根部，這兩點在手掌中央，很少同時出界
    // （實測張開時掌長約是它的 3.8–4.0 倍，recordings/pose-calibration.json、edge-test.json）
    const knuckles = distance(lm[5], lm[9]);
    return has(5) && has(9) && knuckles > 1e-6 ? defaultK59 * knuckles : null;
  }
  if (has(5) && has(17) && memo.k) return Math.max(memo.k * width, memo.last * floor);
  return memo.last;
}

// 指尖貼邊的暫停（時間遲滯）：離鏡頭邊緣 enter 以內就暫停；要連續 resumeMs 都在 exit 以外才恢復。
// 實測（recordings/wrist-out-test.json）：指尖接近邊緣時 MediaPipe 的位置每幀亂跳
// （離邊緣的距離一幀內從 −0.11 跳到 0.09），夾在中間的幀比例被讀成 0.56–1.2，使用者其實一直捏著。
// 只用空間遲滯擋不住這種跳法，要看「穩定回來多久」。
// memo：每隻手自己的狀態 { out, okSince }
export function tipsOutNext(memo, tipMargin, t, { enter = 0.03, exit = 0.04, resumeMs = 200 } = {}) {
  if (tipMargin < enter) { memo.out = true; memo.okSince = null; return true; }
  if (!memo.out) return false;
  if (tipMargin < exit) { memo.okSince = null; return true; }
  memo.okSince ??= t;
  if (t - memo.okSince >= resumeMs) memo.out = false;
  return memo.out;
}

// 抓取提示圈（捏下去就會抓到這條弦）：手指真的在靠近時才顯示。
// 只看「拇指與食指中點碰到弦」不夠：手張很開時中點也可能剛好落在弦上（使用者回報：手指張開也出現提示）
export function showsGrabHint(ratio, state, { near = 0.45 } = {}) {
  return state === 'pinchPending' || ratio < near;
}
