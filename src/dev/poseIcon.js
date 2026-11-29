// 校正時的手勢示意圖：用 Noto Emoji 的手勢圖（public/emoji/，Apache 2.0，來源與授權見該目錄 README）。
// 先前自己畫的圖使用者看不懂（畫出手做不到的姿勢、握拳像一疊盤子），改用專門設計來一眼看懂的 emoji。
// 姿勢描述：
//   emoji：Noto 檔名裡的碼位（例如 '1f44d' = 👍）；兩隻手不同時給 [左, 右]（例如 🤜🤛）
//   mark：'squeeze'（用力）| 'wiggle'（其他手指動一動）| undefined
// 提示都是「雙手…」，所以畫兩隻手；同一個 emoji 時翻其中一隻，兩隻手對稱（flip：'left' 預設 | 'right'）。
const MARK = '#7dd3fc';
const SIZE = 96;
const GAP = 34;
const W = SIZE * 2 + GAP;
const H = 124;
const TOP = (H - SIZE) / 2;

// 跟著網站的子路徑走：放在 GitHub Pages（/airlyre/）時，寫死 /emoji/ 會找不到檔案
export const emojiUrl = (code) => `${import.meta.env.BASE_URL}emoji/emoji_u${code}.svg`;

function marks(mark) {
  const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${MARK}" stroke-width="3.5" stroke-linecap="round"/>`;
  if (mark === 'squeeze') {
    // 用力：兩隻手外側的短線
    return [[10, 42, 2, 36], [8, 62, 0, 62], [10, 82, 2, 88], [W - 10, 42, W - 2, 36], [W - 8, 62, W, 62], [W - 10, 82, W - 2, 88]]
      .map((a) => line(...a)).join('');
  }
  if (mark === 'wiggle') {
    // 其他手指動一動：兩隻手上方的弧線
    return [SIZE / 2, SIZE + GAP + SIZE / 2]
      .map((cx) => [-14, 0, 14].map((dx) => `<path d="M ${cx + dx - 6} 9 q 6 -7 12 0" fill="none" stroke="${MARK}" stroke-width="3" stroke-linecap="round"/>`).join(''))
      .join('');
  }
  return '';
}

export function poseSvg(pose) {
  const [left, right] = Array.isArray(pose.emoji) ? pose.emoji : [pose.emoji, pose.emoji];
  // 翻哪一隻決定大拇指朝中間還是朝外：實測張開、捏住時拇指朝中間；比讚時拇指在外側（pose.flip = 'right'）
  const same = !Array.isArray(pose.emoji);
  const flipLeft = same && pose.flip !== 'right';
  const flipRight = same && pose.flip === 'right';
  const img = (code, x, flip) =>
    `<image href="${emojiUrl(code)}" x="${flip ? -(x + SIZE) : x}" y="${TOP}" width="${SIZE}" height="${SIZE}"${flip ? ' transform="scale(-1 1)"' : ''}/>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-hidden="true">`
    + `<g>${img(left, 0, flipLeft)}</g><g>${img(right, SIZE + GAP, flipRight)}</g>${marks(pose.mark)}</svg>`;
}
