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

// 音名照調號寫（使用者：「用成學音樂的」）：F 大調的第 4 個音是 B♭，不是 A#。
// 第二個參數用物件：.map(noteName) 會把索引當第二個參數傳進來，用布林值的話索引 1、2… 會被當成要用降記號
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
export const pitchClassName = (pc, { flats = false } = {}) => (flats ? FLATS : SHARPS)[((pc % 12) + 12) % 12];
export const noteName = (midi, opts) => `${pitchClassName(midi, opts)}${Math.floor(midi / 12) - 1}`;

// 這個調用不用降記號：看「關係大調」的主音，F、B♭、E♭、A♭、D♭ 大調用降記號，其他用升記號（G♭／F# 取 F#）。
// 小調類（小調、五聲小調、藍調）的關係大調在主音上方小三度（D 小調 → F 大調）
const MINOR_LIKE = new Set(['minor', 'pentatonicMinor', 'blues']);
const FLAT_MAJORS = new Set([5, 10, 3, 8, 1]);
export function usesFlats(scaleId, root) {
  const major = MINOR_LIKE.has(scaleId) ? (root + 3) % 12 : root;
  return FLAT_MAJORS.has(major);
}
