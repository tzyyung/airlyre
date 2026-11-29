// 校正模式（開發用，按 K 啟動）：依序提示手勢，每個先準備再記錄，資料標上手勢名稱。
// 每個手勢附示意圖（pose：Noto Emoji 的手勢圖，見 poseIcon.js），準備時先顯示出來。
// 用來依實測資料決定手勢判斷的量法與門檻，資料也會做成回歸測試。
export const CALIBRATION_STEPS = [
  { id: 'thumbsUp', text: '雙手比讚', pose: { emoji: '1f44d', flip: 'right' } },
  { id: 'fist', text: '雙手輕輕握拳', pose: { emoji: '270a' } },
  { id: 'fistTight', text: '雙手用力握緊', pose: { emoji: '270a', mark: 'squeeze' } },
  { id: 'fistThumbSide', text: '雙手握拳，大拇指貼在拳頭側邊', pose: { emoji: '270a' } },
  // 側握拳這一步已拿掉：提示圖與文字使用者都看不懂，使用者選擇不做（側握拳的實測資料已在 gesture.test.js）
  { id: 'thumbsUpSideView', text: '雙手側面比讚', pose: { emoji: '1f44d', flip: 'right' } },
  { id: 'pinchCurled', text: '雙手捏住，其他三指收起', pose: { emoji: '1f90f' } },
  { id: 'open', text: '雙手張開', pose: { emoji: '1f590' } },
];

// 捏合測試（按 J）：只動其他三指時，捏合會不會被誤判成放開（使用者回報）
export const PINCH_TEST_STEPS = [
  { id: 'pinchStill', text: '雙手捏住，不要動', pose: { emoji: '1f44c' } },
  { id: 'pinchWiggle', text: '雙手捏住，另外三根手指動一動，不要放開', pose: { emoji: '1f44c', mark: 'wiggle' } },
];

// 手指方向測試（按 F）：食指伸直對著鏡頭時，2D 比例會跟彎起來一樣小（使用者回報：伸食指對著鏡頭就判成沒伸直）。
// 錄 2D 與 3D 的數據，比較哪一種能把「指向鏡頭的伸直食指」和「握拳」分開
export const FINGER_TEST_STEPS = [
  { id: 'pointCamera', text: '食指伸直，指向鏡頭', pose: { emoji: '1faf5' } },
  { id: 'pointUp', text: '食指伸直，朝上', pose: { emoji: '261d' } },
  { id: 'pointCameraSwipe', text: '食指伸直指向鏡頭，左右快速劃過', pose: { emoji: '1faf5', mark: 'wiggle' } },
  { id: 'fistTest', text: '雙手握拳', pose: { emoji: '270a' } },
];

// 按鍵測試（按 G）：畫面上畫 4 個鍵，用一隻手的四根手指按（使用者提議：先畫鍵、他來按、收資料；先用左手）。
// 收資料用來決定「哪一根手指按下去」要怎麼判斷；判斷規則（實驗中）見 core/keyPress.js，判斷成按下去的鍵會亮。
// key：要按的鍵（0–3，由左到右）；'all' 是輪流按；null 是放著不按（對照組）。
// 畫面是鏡像：左手從左到右是小指 → 食指，右手是食指 → 小指
// 手指對應第幾個鍵（由左到右）。thumb：有拇指時 i 是 0 拇指 … 4 小指（5 個鍵），沒有時 0 食指 … 3 小指（4 個鍵）
export const pianoKeyOf = (hand, i, { thumb = false } = {}) => {
  const n = thumb ? 5 : 4;
  return hand === 'left' ? n - 1 - i : i;
};

export function pianoTestSteps(hand = 'left', { thumb = false } = {}) {
  const name = hand === 'left' ? '左手' : '右手';
  const keyOf = (i) => pianoKeyOf(hand, i, { thumb });
  const fingers = [...(thumb ? [['Thumb', '拇指']] : []), ['Index', '食指'], ['Middle', '中指'], ['Ring', '無名指'], ['Pinky', '小指']];
  const p = `piano${hand === 'left' ? 'L' : 'R'}${thumb ? '5' : ''}`;
  const n = fingers.length;
  const order = Array.from({ length: n }, (_, i) => i + 1).join('、');
  const from = hand === 'left' ? `${fingers[n - 1][1]}到${fingers[0][1]}` : `${fingers[0][1]}到${fingers[n - 1][1]}`;
  return [
    { id: `${p}Hover`, text: `${name}放在鍵的上方，不要按`, key: null },
    ...fingers.map(([id, zh], i) => ({ id: `${p}${id}`, text: `${name}${zh}按第 ${keyOf(i) + 1} 個鍵，按 4 下`, key: keyOf(i) })),
    { id: `${p}Seq`, text: `${name}${n === 5 ? '五' : '四'}根手指輪流按 ${order}（${from}）`, key: 'all' },
  ];
}
// 第一輪：左手四指（recordings/piano-left*.json）。第二輪：右手五指含拇指（鋼琴五指位置，右手由左到右是拇指 → 小指）
export const PIANO_HAND = 'right';
export const PIANO_THUMB = true;
export const PIANO_KEYS = PIANO_THUMB ? 5 : 4;
export const PIANO_TEST_STEPS = pianoTestSteps(PIANO_HAND, { thumb: PIANO_THUMB });

export class Calibration {
  // 準備 4 秒、記錄 2 秒：使用者回報記錄太長、換下一個姿勢太快
  constructor({ steps = CALIBRATION_STEPS, prepMs = 4000, recMs = 2000 } = {}) {
    Object.assign(this, { steps, prepMs, recMs });
    this.doneMs = 3000;
    this.startT = null;
    this.data = [];
  }

  start(t) {
    this.startT = t;
    this.data = [];
  }

  get active() {
    return this.startT !== null;
  }

  // 目前進度：{ phase: 'prep' | 'rec' | 'done', step, remainingMs }
  status(t) {
    if (this.startT === null) return null;
    const per = this.prepMs + this.recMs;
    const elapsed = t - this.startT;
    // 還沒開始（開始時間設在未來）：算第一步的準備，多等的時間加進倒數
    if (elapsed < 0) return { phase: 'prep', step: this.steps[0], remainingMs: this.prepMs - elapsed };
    const i = Math.floor(elapsed / per);
    // 做完：「校正完成」顯示 doneMs 後收起來（曾經一直留在畫面上，使用者回報）；資料保留
    if (i >= this.steps.length) return elapsed < per * this.steps.length + this.doneMs ? { phase: 'done' } : null;
    const inStep = elapsed - i * per;
    const step = this.steps[i];
    return inStep < this.prepMs
      ? { phase: 'prep', step, remainingMs: this.prepMs - inStep }
      : { phase: 'rec', step, remainingMs: per - inStep };
  }

  // 記錄中才收資料
  record(t, entry) {
    const s = this.status(t);
    if (s?.phase === 'rec') this.data.push({ label: s.step.id, ...entry });
  }
}
