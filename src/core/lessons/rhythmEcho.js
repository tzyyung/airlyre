// 節奏回聲：同一條弦先撥出一段節奏，玩家照著撥一次。
// 判定只比相鄰兩下的間隔（見 core/rhythm.js），不受鏡頭與辨識延遲影響。
// 等級越高：拍子越快、出現半拍與切分音。題目的拍點單位是「拍」。
import { judgeRhythm } from '../rhythm.js';

const BEAT_MS = { 1: 700, 2: 600, 3: 500 };
const PATTERNS = {
  1: [[0, 1, 2], [0, 1, 2, 3], [0, 2, 3], [0, 1, 3]],
  2: [[0, 1, 1.5, 2], [0, 0.5, 1, 2], [0, 1, 2, 2.5, 3], [0, 0.5, 1, 1.5, 2]],
  3: [[0, 1.5, 2, 3], [0, 0.75, 1, 2], [0, 1, 1.75, 2, 3], [0, 0.5, 1.5, 2]],
};

export function rhythmEcho({ root = 0, rng = Math.random } = {}) {
  let prev = null;
  const midi = 60 + root; // 中音區的主音，聽得清楚
  return {
    id: 'rhythmEcho',
    answerType: 'rhythm',
    questions: 6,
    maxTries: 2,
    maxLevel: 3,
    newQuestion(level) {
      const lv = Math.min(3, Math.max(1, level));
      const pool = PATTERNS[lv].filter((p) => p !== prev);
      const beats = pool[Math.floor(rng() * pool.length)];
      prev = beats;
      const beatMs = BEAT_MS[lv];
      return { beats, beatMs, onsets: beats.map((b) => b * beatMs), midi };
    },
    // 答案：玩家撥這條弦的時間點（ms）
    judge: (q, taps) => judgeRhythm(q.onsets, taps),
    promptNotes: (q) => q.onsets.map((at) => ({ midi: q.midi, at, key: 'r' })),
    promptMs: (q) => q.onsets[q.onsets.length - 1] + 900,
    // 撥滿題目的下數就判定；停下來超過這麼久也判定（撥太少）
    waitMs: (q) => 2 * q.beatMs + 600,
    layout(q, W, H) {
      return [{ key: 'r', label: '跟著撥', midi: q.midi, a: { x: W * 0.3, y: H * 0.55 }, b: { x: W * 0.7, y: H * 0.55 } }];
    },
  };
}
