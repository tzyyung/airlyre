// 五線譜（照譜練習用，使用者：「鋼琴譜應該也要照正式的來」）：高音譜號、調號、拍號、音符位置、指法。
// 歌是大調的簡譜（1–7 加八度），所以音名從「主音的字母 + 第幾級」算，調號內的升降不另外標。

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

// 大調調號：升記號幾個或降記號幾個（照五度圈）。flats：這個調用不用降記號（見 pitch.js usesFlats）
const SHARP_COUNT = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6 };
const FLAT_COUNT = { 5: 1, 10: 2, 3: 3, 8: 4, 1: 5 };
export function keySignature(root, flats) {
  return flats && FLAT_COUNT[root] !== undefined ? { type: 'flat', count: FLAT_COUNT[root] } : { type: 'sharp', count: SHARP_COUNT[root] ?? 0 };
}

// 高音譜號上調號的位置（照慣例的順序；0 = 第一線 E4，每一格 1）
export const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4]; // F5 C5 G5 D5 A4 E5 B4
export const FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1]; // B4 E5 A4 D5 G4 C5 F4

// 主音的字母（C=0 … B=6）：照調號寫法，F# 是 F、B♭ 是 B
const SHARP_LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // C C# D D# E F F# G G# A A# B
const FLAT_LETTER = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]; // C D♭ D E♭ E F G♭ G A♭ A B♭ B
export const rootLetter = (root, flats) => (flats ? FLAT_LETTER : SHARP_LETTER)[root];

// 簡譜的音在高音譜號上的位置（0 = 第一線 E4，往上一線或一間加 1；負的是下加線那邊）。
// 主音在第 4 個八度（中央 C 那一個八度），和鍵盤的音一致
export function staffStep(note, root, flats) {
  const n = 4 * 7 + rootLetter(root, flats) + (note.d - 1) + 7 * note.o;
  return n - (4 * 7 + 2); // E4
}

// 符桿方向：第三線（B4，位置 4）以下朝上，以上（含第三線）朝下
export const stemUp = (step) => step < 4;

// 要不要畫加線：回傳要畫的加線位置（偶數位置是線）
export function ledgerSteps(step) {
  const out = [];
  for (let s = -2; s >= step; s -= 2) out.push(s);
  for (let s = 10; s <= step; s += 2) out.push(s);
  return out;
}

// 鋼琴指法（1 拇指、2 食指、3 中指、4 無名指、5 小指）：8 個鍵的配置是
// 左手 低Sol Do Re Mi = 5 4 3 2，右手 Fa Sol La 高Do = 2 3 4 5
export const KEY_FINGERING = [5, 4, 3, 2, 2, 3, 4, 5];
export const keyHand = (key) => (key < 4 ? 'left' : 'right');
export { LETTERS };
