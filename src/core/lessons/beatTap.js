// 跟著拍子撥：先響一小節預備拍，接著兩小節裡有幾個目標拍，圓圈縮到弦上的那一刻撥。
// 判定見 core/beatTap.js（扣掉校正量出的延遲）。答案是「相對第一小節開頭」的撥弦時間（ms，已扣延遲）。
import { judgeBeats } from '../beatTap.js';

const BPM = { 1: 90, 2: 100, 3: 110 };
const PATTERNS = { // 兩小節（8 拍）裡的目標拍
  1: [[0, 2, 4, 6], [0, 1, 2, 4, 6], [0, 2, 3, 4, 6], [0, 1, 2, 3, 4, 6]],
  2: [[0, 1, 1.5, 2, 4, 5, 6], [0, 0.5, 1, 2, 4, 4.5, 5, 6], [0, 2, 2.5, 3, 4, 6, 6.5]],
  3: [[0, 1.5, 2, 3.5, 4, 6], [0, 0.5, 1.5, 2, 4, 5.5, 6], [0, 1, 1.75, 2, 4, 5, 5.75, 6]],
};
export const COUNT_IN_BEATS = 4;
export const PHRASE_BEATS = 8;
export const LEAD_MS = 300; // 從開始排程到預備拍第一聲（讓排程來得及送到音訊執行緒）

export function beatTap({ root = 0, rng = Math.random } = {}) {
  let prev = null;
  return {
    id: 'beatTap',
    answerType: 'beat',
    questions: 6,
    maxTries: 2,
    maxLevel: 3,
    newQuestion(level) {
      const lv = Math.min(3, Math.max(1, level));
      const pool = PATTERNS[lv].filter((p) => p !== prev);
      const beats = pool[Math.floor(rng() * pool.length)];
      prev = beats;
      const beatMs = 60000 / BPM[lv];
      return { beats, beatMs, bpm: BPM[lv], targets: beats.map((b) => b * beatMs), midi: 60 + root };
    },
    judge: (q, taps) => judgeBeats(q.targets, taps),
    // 預備拍：前置時間＋一小節；作答期間是兩小節（主程式照音訊時鐘排程）
    promptMs: (q) => LEAD_MS + COUNT_IN_BEATS * q.beatMs,
    layout(q, W, H) {
      return [{ key: 'b', label: '跟著拍子撥', midi: q.midi, a: { x: W * 0.3, y: H * 0.55 }, b: { x: W * 0.7, y: H * 0.55 } }];
    },
  };
}
