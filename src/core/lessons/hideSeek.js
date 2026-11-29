import { pitchMatch } from './pitchMatch.js';

// 音高捉迷藏：有一個看不見的音藏在某個長度，拉弦時提示冷熱，對準了放開。
export function hideSeek(opts) {
  const base = pitchMatch(opts);
  return {
    ...base,
    id: 'hideSeek',
    questions: 5,
    maxTries: 5,
    // 拉弦途中的提示：差幾個半音
    liveHint(q, midi) {
      const d = Math.abs(midi - q.target);
      return d === 0 ? 'found' : d <= 2 ? 'hot' : d <= 5 ? 'warm' : 'cold';
    },
  };
}
