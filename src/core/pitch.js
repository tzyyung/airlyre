// 弦長 → 頻率：f = f0 × (longest / L)，與長度成反比（真實弦的物理關係）。
// 範圍夾在 f0 到 f0 × maxRatio 之間（maxRatio 4 = 兩個八度）。
export function lengthToFrequency(length, { longest, f0, maxRatio }) {
  const ratio = Math.min(maxRatio, Math.max(1, longest / Math.max(length, 1e-6)));
  return f0 * ratio;
}

export const PENTATONIC_MAJOR = [0, 2, 4, 7, 9];
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);
export const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);

// 量化到音階（以 C 為主音），回傳最近的音
export function quantizeToScale(freq, scale, root = 0) {
  const m = freqToMidi(freq);
  let best = null;
  for (let oct = Math.floor(m / 12) - 1; oct <= Math.floor(m / 12) + 1; oct++) {
    for (const deg of scale) {
      const cand = oct * 12 + root + deg;
      if (best === null || Math.abs(cand - m) < Math.abs(best - m)) best = cand;
    }
  }
  return { midi: best, freq: midiToFreq(best) };
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (midi) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
