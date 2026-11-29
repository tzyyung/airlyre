// 節奏譜（節奏回聲）：把一段節奏（每一下在第幾拍）轉成音符與休止符，給畫面畫成一條線的節奏譜。
// 聲波版使用者覺得不明顯；節奏譜是正式樂譜的節奏部分，學會了可以直接延伸到五線譜。
// 規則：每個音最長一拍，下一下之前多出來的時間畫休止符（撥弦的聲音本來就不會一直延續）。
// 唱名（高大宜教學法常用）：四分音符 ta、八分音符 ti、十六分音符 ri、附點八分音符 tim。

const NOTE_VALUES = [
  { beats: 1, value: 'q', syllable: 'ta' },
  { beats: 0.75, value: '8.', syllable: 'tim' },
  { beats: 0.5, value: '8', syllable: 'ti' },
  { beats: 0.25, value: '16', syllable: 'ri' },
];
const REST_VALUES = [
  { beats: 2, value: 'h' },
  { beats: 1, value: 'q' },
  { beats: 0.5, value: '8' },
  { beats: 0.25, value: '16' },
];
const EPS = 1e-6;

// 把一段長度拆成休止符（從大到小），休止符不跨拍
function restsFor(start, length) {
  const out = [];
  let t = start, left = length;
  while (left > EPS) {
    const toBeat = Math.ceil(t - EPS) - t; // 到下一拍還有多少（剛好在拍上時是 0）
    const room = toBeat > EPS ? toBeat : left;
    const r = REST_VALUES.find((v) => v.beats <= Math.min(left, room) + EPS && (toBeat > EPS || Number.isInteger(t + EPS) || v.beats <= 1));
    out.push({ type: 'rest', start: t, beats: r.beats, value: r.value });
    t += r.beats;
    left -= r.beats;
  }
  return out;
}

// beats：每一下在第幾拍（由小到大）；bar：整個小節幾拍（4/4 就是 4）
export function rhythmToNotation(beats, bar = 4) {
  const out = [];
  if (beats[0] > EPS) out.push(...restsFor(0, beats[0]));
  beats.forEach((b, i) => {
    const next = i + 1 < beats.length ? beats[i + 1] : bar;
    const gap = next - b;
    const v = NOTE_VALUES.find((n) => n.beats <= gap + EPS) ?? NOTE_VALUES[NOTE_VALUES.length - 1];
    out.push({ type: 'note', start: b, beats: v.beats, value: v.value, syllable: v.syllable });
    if (gap - v.beats > EPS) out.push(...restsFor(b + v.beats, gap - v.beats));
  });
  return out;
}
